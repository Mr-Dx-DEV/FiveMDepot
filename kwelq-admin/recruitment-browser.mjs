/* global document,window,innerWidth,getComputedStyle */
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import console from 'node:console';
import {local} from '../apps/local.mjs';
import {chrome} from './enquiry-local.mjs';
import {applicantPage,ownerPage,lab} from './recruitment-local.mjs';

const engine=readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8');
const browser=await chrome(),server=await local(0),issues=[];
let layouts=0,scans=0,journeys=0;
function watch(page){
  page.setDefaultTimeout(4500);
  page.on('pageerror',()=>issues.push('Page error'));
  page.on('request',r=>{
    if(r.method()!=='GET'||(!r.url().startsWith(server.origin+'/')&&!r.url().startsWith('https://owner.invalid/')))
      issues.push('Unexpected request');
  });
  page.on('console',m=>{if(/fictional-document|private annotation|Fictional CV|sample@example/i.test(m.text()))issues.push('Console disclosure')});
}
async function check(page,scan=false){
  const problems=await page.evaluate(async()=>{
    await document.fonts.ready;
    const bad=[];
    if(document.documentElement.scrollWidth>innerWidth)bad.push('overflow');
    for(const el of document.querySelectorAll('input,textarea,button,select,summary')){
      const rect=el.getBoundingClientRect();
      if(rect.width&&(rect.left<-1||rect.right>innerWidth+1))bad.push(el.tagName);
    }
    if(window.matchMedia('(prefers-reduced-motion:reduce)').matches&&document.getAnimations().some(a=>a.playState==='running'))bad.push('motion');
    return bad;
  });
  layouts++;
  if(problems.length)issues.push([page.viewportSize().width,problems]);
  if(!scan)return;
  if(!await page.evaluate(()=>!!window.axe))await page.evaluate(engine+'\n;void 0;');
  const violations=await page.evaluate(async()=>{
    const result=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});
    return result.violations.map(v=>[v.id,v.nodes.map(n=>n.target).slice(0,3)]);
  });
  scans++;
  if(violations.length)issues.push([page.viewportSize().width,violations]);
}
async function activate(locator){
  await locator.focus();
  await locator.press('Enter');
}
const focused=locator=>locator.evaluate(e=>document.activeElement===e);
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const wait=(p,text)=>p.getByText(text,{exact:true}).first().waitFor();
async function apply(state,site,options){
  const p=await applicantPage(browser,server,state,site,options);watch(p);
  const panel=p.locator('.kq-application'),field=name=>panel.locator('[data-field='+name+']');
  const submit=button(p,'Submit sample'),consent=field('rosterConsent');
  assert.equal(await field('specialization').inputValue(),site==='agency'?'Web applications':'FiveM scripting');
  await field('name').focus();await p.keyboard.press('Tab');
  assert.ok(await focused(field('email')));
  assert.ok(await field('email').evaluate(el=>parseFloat(getComputedStyle(el).outlineWidth)>=2));
  await activate(submit);
  assert.ok(await focused(consent));
  await p.keyboard.press('Space');
  await field('cv').fill('https://outside.invalid/private');
  await activate(submit);
  await panel.getByText(/Sample unavailable/).waitFor();
  assert.equal(state.inbox.applications(state.owners.get(site)).length,0);
  await field('cv').fill('https://example.invalid/fictional-document');
  if(site==='agency'){
    await panel.locator('.kq-check input').first().check();
    await activate(submit);
    await wait(p,'Choose a link or the fictional PDF.');
    await field('cv').fill('');
  }
  await check(p,true);
  await activate(submit);await panel.getByText(/Sample received/).waitFor();
  assert.equal(await field('name').inputValue(),'');
  assert.equal(await field('cv').inputValue(),'');
  assert.ok(!await consent.isChecked());
  assert.ok(!await p.evaluate(async()=>(await window.recruitment({site:'agency',action:'list'})).ok));
  assert.ok(await p.evaluate(()=>!window.sessionStorage.length&&!JSON.stringify(window.localStorage).includes('fictional-document')));
  assert.equal(state.inbox.applications(state.owners.get(site)).length,1);
  await p.close();
}
async function review(state,options){
  const p=await ownerPage(browser,state,options);watch(p);
  const act=name=>activate(button(p,name)),row=p.locator('#rows button'),detail=p.locator('#detail');
  await row.waitFor();
  await check(p,true);
  const search=p.locator('#search');
  await search.fill('Lua');await search.press('Enter');await wait(p,'0 applications');
  await search.fill('web');await search.press('Enter');await row.waitFor();
  await activate(row);await p.locator('#reveal').waitFor();
  assert.ok(await focused(detail));
  assert.equal(await p.locator('a:not(.rail a),.rail a:not([href="/reviews"],[href="/requests"],[href="/"],[href="/projects"],[href="/overview"],[href="/meetings"]),iframe,object,embed').count(),0);
  await act('Show private CV');await p.locator('#cv:not(:empty)').waitFor();
  assert.ok(await p.locator('#cv').evaluate(el=>el.textContent.includes('Fictional CV')));
  if(options.viewport.width===1440){
    await p.locator('#cv:empty').waitFor({state:'attached',timeout:33000});
  }else await act('Hide private CV');
  assert.equal(await p.locator('#cv').textContent(),'');
  await act('Start review');await wait(p,'In review.');
  await p.locator('#status').selectOption('pending');await wait(p,'0 applications');
  await p.locator('#status').selectOption('reviewing');await row.waitFor();
  await act('Reset');assert.equal(await p.locator('#status').inputValue(),'all');
  await activate(row);await p.locator('#detail textarea').fill('TEST DATA private annotation');
  await act('Save private note');await wait(p,'TEST DATA private annotation');
  await act('Reject');await act('Cancel');await button(p,'Accept').waitFor();
  await check(p,true);
  await act('Accept');await act('Confirm acceptance');await button(p,'Accept brief').waitFor();
  assert.ok(!/private annotation|sample@example|Show private CV/.test(await detail.innerText()));
  await act('Accept brief');await button(p,'Save draft assignment').waitFor();
  await act('Save draft assignment');
  assert.ok(await focused(p.locator('[type=number]')));
  await p.locator('[type=number]').fill('12345');
  await p.getByLabel('Currency').selectOption('BDT');
  await act('Save draft assignment');await wait(p,'Assignment saved as a draft.');
  assert.equal(state.inbox.plans(state.owners.get('agency'))[0].minor,12345);
  assert.equal(state.inbox.plans(state.owners.get('store')).length,0);
  await check(p,true);
  await act('Store');await p.locator('#rows button').filter({hasText:'Gaming'}).waitFor();
  await activate(row);await button(p,'Show private CV').waitFor();
  assert.ok(!/fictional-document|Studio/.test(await detail.innerText()));
  await act('Show private CV');await p.locator('#cv:not(:empty)').waitFor();
  assert.ok(await p.locator('#cv').evaluate(el=>el.textContent.includes('fictional-document')&&!el.querySelector('a')));
  assert.ok(await p.evaluate(()=>!window.localStorage.length&&!window.sessionStorage.length&&!window.location.search));
  await check(p,true);
  await act('Reject');await act('Confirm rejection');await wait(p,'Profile and attachments removed.');
  assert.equal(await p.locator('#cv').count(),0);
  await check(p);
  state.owners.clear();
  await act('Reset');await p.locator('#message[data-error=true]').waitFor();
  assert.equal(await detail.innerText(),'');
  assert.equal(await row.count(),0);
  await p.close();journeys++;
}
try{
  for(const width of [320,390,768,1440]){
    const state=lab(),options={viewport:{width,height:860},colorScheme:[320,768].includes(width)?'dark':'light',
      hasTouch:width<700,reducedMotion:width<700?'reduce':'no-preference'};
    try{
      for(const site of ['agency','store'])await apply(state,site,options);
      await review(state,options);
    }finally{state.inbox.close()}
  }
  console.log({journeys,layouts,scans,problems:issues.length});
  assert.deepEqual(issues,[]);
}finally{await browser.close();await server.close()}

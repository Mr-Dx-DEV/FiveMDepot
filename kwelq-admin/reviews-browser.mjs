/* global document,window,innerWidth,getComputedStyle */
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import console from 'node:console';
import {local} from '../apps/local.mjs';
import {chrome} from './enquiry-local.mjs';
import {ownerPage,lab} from './recruitment-local.mjs';
import {reviewPage} from './reviews-local.mjs';

const engine=readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8');
const browser=await chrome(),server=await local(0,true),issues=[];
let scans=0,layouts=0,journeys=0;
function watch(page){
  page.setDefaultTimeout(5000);
  page.on('pageerror',()=>issues.push('Page error'));
  page.on('request',r=>{
    if(r.method()!=='GET'||(!r.url().startsWith(server.origin+'/')&&!r.url().startsWith('https://owner.invalid/')))
      issues.push('Unexpected request');
  });
  page.on('console',m=>{if(/TEST DATA|private annotation/.test(m.text()))issues.push('Console disclosure')});
}
async function check(page,scan=true){
  const problems=await page.evaluate(async()=>{
    await document.fonts.ready;
    const bad=[];
    if(document.documentElement.scrollWidth>innerWidth)bad.push('overflow');
    for(const el of document.querySelectorAll('input,textarea,button,select,summary,.kq-opinion,.kq-stats')){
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
    return result.violations.map(v=>[v.id,v.nodes.map(n=>[n.target,n.failureSummary]).slice(0,4)]);
  });
  scans++;
  if(violations.length)issues.push([layouts,page.viewportSize().width,violations]);
}
async function press(el){await el.focus();await el.press('Enter')}
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
const active=el=>el.evaluate(e=>document.activeElement===e);
async function submit(state,site,options){
  const p=await reviewPage(browser,server,state,site,options);watch(p);
  const form=p.locator('.kq-submit'),stars=form.locator('input[type=radio]');
  const send=btn(p,'Submit sample review');
  await check(p);
  assert.equal(await form.locator('option').count(),site==='agency'?7:30);
  assert.equal(await form.locator('[data-selection]').textContent(),await form.locator('option:checked').textContent());
  assert.equal(await p.locator('.kq-opinion,.kq-stats').count(),0);
  await stars.first().focus();await p.keyboard.press('Space');
  for(let i=1;i<5;i++){
    await p.keyboard.press('ArrowRight');
    assert.ok(await stars.nth(i).isChecked());
    assert.equal(await form.locator('output').textContent(),(i+1)+' out of 5 stars');
  }
  if(site==='agency')await p.keyboard.press('ArrowRight');
  assert.ok(await stars.nth(site==='agency'?0:4).evaluate(e=>parseFloat(getComputedStyle(e.parentElement).outlineWidth)>=2));
  await p.keyboard.press('Tab');assert.ok(await active(form.locator('[data-display]')));
  await form.locator('[data-display]').fill('TEST DATA Alias');
  await form.locator('[data-text]').fill('TEST DATA sample@example.invalid');
  await press(send);assert.ok(await active(form.locator('[data-privacy-ok]')));
  await p.keyboard.press('Space');await p.keyboard.press('Tab');await p.keyboard.press('Space');
  await press(send);await form.getByText(/Sample not accepted/).waitFor();
  await form.locator('[data-text]').fill('TEST DATA fictional '+site+' feedback');
  await press(send);await form.getByText(/Pending manual review/).waitFor();
  assert.equal(await stars.evaluateAll(all=>all.filter(s=>s.checked).length),0);
  assert.equal(await form.locator('[data-text]').inputValue(),'');
  assert.equal(await p.locator('.kq-opinion,.kq-stats').count(),0);
  assert.ok(await p.evaluate(()=>!window.moderation&&!window.sessionStorage.length&&!JSON.stringify(window.localStorage).includes('TEST DATA')));
  return p;
}
async function moderate(state,options){
  const agency=await submit(state,'agency',options),store=await submit(state,'store',options);
  const owner=await ownerPage(browser,state,options);watch(owner);
  await press(owner.locator('a[href="/reviews"]'));await owner.locator('#rows button').waitFor();
  const act=name=>press(btn(owner,name)),row=owner.locator('#rows button');
  const reload=async p=>{await press(btn(p,'Refresh reviews'));await p.locator('.kq-review-list:not([aria-busy])').waitFor({state:'attached'})};
  const status=owner.locator('#status'),score=owner.locator('#score'),search=owner.locator('#search');
  const wait=text=>owner.getByText(text,{exact:true}).first().waitFor();
  await score.selectOption('5');await wait('0 reviews');
  await score.selectOption('1');await row.waitFor();
  await status.selectOption('pending');await owner.locator('#subject').selectOption('web');
  await search.fill('missing');await search.press('Enter');await wait('0 reviews');
  await search.fill('fictional');await search.press('Enter');await row.waitFor();
  await act('Reset');await press(row);await owner.locator('blockquote').waitFor();
  assert.ok(await active(owner.locator('#detail')));
  assert.ok(await owner.evaluate(async()=>!(await window.recruitment({action:'list',site:'agency',status:'all',search:''})).ok));
  await check(owner);
  const privateNote='TEST DATA private annotation';
  await owner.getByLabel(/Private owner note/).fill(privateNote);
  await act('Save private note');await wait(privateNote);
  const approve=async()=>{
    await act('Approve review');assert.ok(await active(owner.locator('#detail input[type=checkbox]')));
    await owner.keyboard.press('Space');await act('Approve review');await wait('Approved for the synthetic preview.');
  };
  await approve();
  await owner.getByLabel(/Visible with this review/).fill('TEST DATA owner reply');
  await act('Publish sample response');await wait('Response added.');
  await reload(agency);await agency.locator('.kq-reply').waitFor();
  assert.equal(await agency.locator('.kq-stats strong').textContent(),'1 / 5');
  assert.ok(!/private annotation|test-owner|verified/.test(await agency.locator('.kq-review-list').innerText()));
  assert.equal(await agency.locator('meter[value="1"]').count(),1);
  await check(agency);
  await agency.getByLabel('Show reviews for').selectOption('cloud');
  await agency.locator('.kq-review-list').getByText(/No verified/).waitFor();
  await agency.getByLabel('Show reviews for').selectOption('web');await agency.locator('.kq-reply').waitFor();
  await owner.getByLabel('Decision reason').selectOption('privacy');
  await act('Hide review');await wait('Review hidden.');
  await reload(agency);assert.equal(await agency.locator('.kq-opinion,.kq-stats').count(),0);
  await approve();await reload(agency);await agency.locator('.kq-opinion').waitFor();
  assert.ok((await owner.locator('ol').innerText()).includes('hidden privacy'));
  await act('Store');await row.filter({hasText:'5 / 5'}).waitFor();
  await press(row);await owner.locator('blockquote').waitFor();
  assert.ok(!(await owner.locator('#detail').innerText()).includes(privateNote));
  await owner.getByLabel('Decision reason').selectOption('irrelevant');
  await act('Reject review');await wait('Review rejected.');
  await check(owner);
  await reload(store);assert.equal(await store.locator('.kq-opinion,.kq-stats').count(),0);
  await check(store,false);
  state.owners.clear();await act('Reset');await owner.locator('#message[data-error=true]').waitFor();
  assert.equal(await owner.locator('blockquote').count(),0);
  const denied=await owner.goto('https://owner.invalid/');assert.equal(denied.status(),403);
  state.inbox.close();
  await reload(agency);await agency.getByText(/Reviews unavailable/).waitFor();
  assert.equal(await agency.locator('.kq-opinion').count(),0);
  await Promise.all([owner.close(),agency.close(),store.close()]);journeys++;
}
try{
  for(const width of [320,390,768,1440]){
    await moderate(lab(),{viewport:{width,height:880},hasTouch:width<700,
      colorScheme:[320,768].includes(width)?'dark':'light',reducedMotion:width<700?'reduce':'no-preference'});
  }
  console.log({journeys,layouts,scans,problems:issues.length});if(issues.length)console.log(JSON.stringify(issues));assert.deepEqual(issues,[]);
}finally{await browser.close();await server.close()}

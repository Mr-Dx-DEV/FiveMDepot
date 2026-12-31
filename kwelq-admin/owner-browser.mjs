/* global document,window,innerWidth */
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import console from 'node:console';
import {local} from '../apps/local.mjs';
import {chrome} from './enquiry-local.mjs';
import {ownerPage,customerPage,lab} from './recruitment-local.mjs';
import {preview} from './owner-local.mjs';


const engine=readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8');
const browser=await chrome(),server=await local(0,true),issues=[];
let scans=0,layouts=0,journeys=0;
function watch(page){
  page.setDefaultTimeout(5000);
  page.on('pageerror',()=>issues.push('Page error'));
  page.on('request',r=>{
    if(r.method()!=='GET'||(!r.url().startsWith(server.origin+'/')&&!r.url().startsWith('https://owner.invalid/')&&!r.url().startsWith('https://customer.invalid/')))
      issues.push('Unexpected request');
  });
  page.on('console',m=>{if(/TEST DATA|sample@example/.test(m.text()))issues.push('Console disclosure')});
}
async function check(page,scan=true){
  const problems=await page.evaluate(async()=>{
    await document.fonts.ready;
    const bad=[];
    if(document.documentElement.scrollWidth>innerWidth)bad.push('overflow');
    for(const el of document.querySelectorAll('input,textarea,button,select,summary,a,.guide-example,.kq-time,.slot')){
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

const nav=(p,path)=>press(p.locator('.rail a[href="'+path+'"]'));
const wait=(p,text)=>p.locator('#message').filter({hasText:text}).waitFor();
async function journey(width,theme,combined){
  const state=lab({seed:false});
  const opts={viewport:{width,height:820},colorScheme:theme,reducedMotion:'reduce'};
  const page=combined?await preview(browser,state,server,opts):await ownerPage(browser,state,opts,'/overview');
  watch(page);
  const act=label=>press(btn(page,label));
  const field=name=>page.locator('#detail').getByLabel(name);
  const heading=name=>page.getByRole('heading',{name,exact:true}).waitFor();
  const site=combined?'agency':'store';
  const applicant=state.inbox.submit(state.developers.get(site),'application',{
    name:'TEST DATA Fictional developer',email:'sample@example.invalid',skills:'TEST DATA CSS',
    experience:'TEST DATA web prototype',introduction:'TEST DATA sample introduction',
    availability:'Under 10 hours',specialization:combined?'Web applications':'FiveM scripting',rosterConsent:true,
    cv:'https://example.invalid/document'
  });
  try{
    await wait(page,'No records');
    await page.keyboard.press('Tab');assert.ok(await active(page.locator('.jump')));
    await page.keyboard.press('Enter');assert.ok(await active(page.locator('main')));
    await check(page);
    if(!combined){await act('Store');await heading('Store overview')}
    await act('Refresh');await page.locator('.tile[href="/"] b').filter({hasText:'1'}).waitFor();
    await press(page.locator('.tile[href="/"]'));
    await press(page.locator('#rows button'));
    await act('Show private CV');await page.locator('#cv:not(:empty)').waitFor();
    await act('Accept');await act('Confirm acceptance');await wait(page,'Accepted.');
    assert.throws(()=>state.inbox.readCV(state.owners.get(site),applicant));
    await nav(page,'/projects');await wait(page,'0 projects');
    assert.equal(await page.evaluate(async site=>(await window.projectsDesk({site,command:{action:'list',q:'',status:''}})).ok,
      combined?'store':'agency'),false);
    await press(page.locator('summary'));
    await page.locator('[name=topic]').fill('TEST DATA Fictional studio');
    await page.locator('[name=details]').fill('TEST DATA private project description');
    await act('Create sample');await wait(page,'Fictional enquiry recorded');
    assert.ok(await active(page.locator('#detail')));
    await check(page);
    await field('Next status').selectOption('Accepted');await act('Apply status');await wait(page,'Status updated locally.');
    await field('Scope').fill('TEST DATA Prototype');
    await field('Timeline').fill('TEST DATA One sprint');
    await field('Delivery terms').fill('TEST DATA staged preview');
    await field('Price in minor units (100 = 1.00)').fill('12345');await field('Currency').selectOption('BDT');
    await act('Save plan');await wait(page,'Draft plan saved.');
    await field('Accepted developer').selectOption('developer-'+applicant);
    await act('Assign developer');await wait(page,'Assignment recorded locally.');
    assert.ok((await page.locator('#detail dl').innerText()).includes('BDT 123.45'));
    await field('Fictional reply').fill('TEST DATA local communication');
    await act('Record local reply');await wait(page,'Reply recorded');
    await check(page);
    await act('Back to queue');assert.ok(await active(page.locator('#search')));
    await page.locator('#search').fill('missing');await page.keyboard.press('Enter');await wait(page,'0 projects');
    await act('Reset');await wait(page,'1 project');await page.locator('#status').selectOption('New');await wait(page,'0 projects');
    await page.locator('#status').selectOption('Accepted');await wait(page,'1 project');
    await act(theme==='dark'?'Light mode':'Dark mode');
    const selected=theme==='dark'?'light':'dark';
    await page.locator('html[data-theme='+selected+']').waitFor();
    await nav(page,'/');await press(page.locator('#rows button'));
    await page.locator('#detail h3').filter({hasText:'Draft assignment'}).waitFor();
    assert.ok((await page.locator('#detail').innerText()).includes(combined?'BDT 123.45':'12345 minor units'));
    await nav(page,'/overview');await page.locator('.recent li').first().waitFor();
    assert.equal(await page.locator('html').getAttribute('data-theme'),selected);
    assert.doesNotMatch(await page.locator('main').innerText(),/TEST DATA|@|Fictional studio/);
    assert.deepEqual(await page.locator('.tile b').allTextContents(),['1','1','0','0','0']);
    assert.equal(await page.locator('.tile[data-active=true]').count(),0);
    await check(page);
    for(const [path,headingText] of [['/reviews','Customer reviews'],['/requests','Support conversations'],['/meetings','Meeting requests']]){
      await nav(page,path);await heading(headingText);
      assert.equal(await page.locator('body').getAttribute('data-workspace'),site);
      await check(page);
    }
    await nav(page,'/projects');await press(page.locator('#rows button'));
    await page.locator('#detail blockquote').waitFor();
    await act(combined?'Store':'Agency');await wait(page,'0 projects');
    assert.doesNotMatch(await page.locator('main').innerText(),/Fictional studio|123\.45/);
    assert.ok(await page.evaluate(()=>!window.localStorage.length&&!window.sessionStorage.length&&!window.location.search));
    await nav(page,'/overview');await wait(page,'No records');
    state.owners.delete(site);
    assert.equal(await page.evaluate(async site=>(await window.ownerSettings({site})).ok,site),false);
    state.owners.clear();await act('Refresh');await page.locator('#message[data-error=true]').waitFor();
    assert.equal(await page.locator('.tile').count(),0);
    const denied=await page.goto('https://owner.invalid/projects');
    assert.equal(denied.status(),403);
    const customer=await customerPage(browser,state,site,opts);
    assert.equal(await customer.evaluate(()=>typeof window.projectsDesk),'undefined');
    await assert.rejects(customer.goto('https://customer.invalid/overview'));
    await customer.context().close();journeys++;
  }finally{
    state.inbox.close();
    for(const ctx of browser.contexts())await ctx.close();
  }
}
try{
  for(const [width,theme,combined] of [[320,'dark',true],[390,'light',false],[768,'dark',false],[1440,'light',true]]){
    await journey(width,theme,combined);
  }
  assert.deepEqual(issues,[]);
  console.log({journeys,layouts,scans,issues:issues.length});
}finally{await browser.close();await server.close()}

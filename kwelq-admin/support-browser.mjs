/* global document,window,innerWidth */
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import console from 'node:console';
import {local} from '../apps/local.mjs';
import {chrome} from './enquiry-local.mjs';
import {ownerPage,customerPage,lab} from './recruitment-local.mjs';


const engine=readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8');
const browser=await chrome(),server=await local(0),issues=[];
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
    for(const el of document.querySelectorAll('input,textarea,button,select,summary,.guide-example,.kq-time,.slot')){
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

const act=(p,label)=>press(btn(p,label));
const field=(p,key)=>p.locator('[data-key='+key+']');
const stamp=(p,state)=>p.locator('.stamp').filter({hasText:state}).waitFor();
async function selectRow(p,label){
  await act(p,'Refresh all');
  const row=p.locator('#rows button').filter({hasText:label});
  await press(row);
  await p.locator('#detail h2').filter({hasText:label}).waitFor();
}
async function inputTime(p,time,zone){
  await p.locator('[data-slot=date]').fill('2031-06-17');
  await p.locator('[data-slot=time]').fill(time);
  await p.locator('[data-slot=zone]').selectOption(zone);
}
async function propose(p,alias,time,zone){
  await act(p,'Meetings');await act(p,'Request a meeting');
  await field(p,'topic').fill('TEST DATA '+alias);
  await field(p,'name').fill('TEST DATA Client');
  await field(p,'email').fill('sample@example.invalid');
  await inputTime(p,time,zone);
  await field(p,'message').fill('TEST DATA proposed discussion');
  await act(p,'Send proposal');
  assert.ok(await active(p.locator('#detail input[type=checkbox]')));
  await p.keyboard.press('Space');
  await check(p);
  await act(p,'Send proposal');
  await stamp(p,'Pending owner approval');
  assert.ok((await p.locator('.slot').innerText()).includes('10:00 UTC'));
}
async function journey(options){
  const state=lab();
  try{
    const client=await customerPage(browser,state,'agency',options);
    const shop=await customerPage(browser,state,'store',options);
    const owner=await ownerPage(browser,state,options);
    for(const p of [owner,client,shop])watch(p);
    await press(owner.locator('a[href="/requests"]'));
    await owner.locator('#message').filter({hasText:'0 requests'}).waitFor();
    assert.ok(await client.evaluate(()=>!window.recruitment&&!window.moderation));
    assert.equal(await client.evaluate(async()=>(await window.requestsDesk({site:'store',command:{action:'list',kind:'ticket'}})).ok),false);
    for(const [p,name] of [[client,'Project'],[shop,'Resource']]){
      await act(p,'New support request');
      assert.ok(await active(field(p,'topic')));
      await field(p,'topic').fill('TEST DATA '+name);
      await field(p,'message').fill('TEST DATA support question');
      await p.locator('#detail input[type=checkbox]').check();
      await act(p,'Open request');await stamp(p,'Open');
    }
    await selectRow(owner,'Project');
    assert.equal(await owner.getByText(/TEST DATA Resource/).count(),0);
    await field(owner,'message').fill('TEST DATA private answer');
    await act(owner,'Send reply');await stamp(owner,'Answered');
    await check(owner);
    await selectRow(client,'Project');
    await client.getByText('TEST DATA private answer',{exact:true}).waitFor();
    await act(client,'Close request');await stamp(client,'Closed');
    await field(client,'message').fill('TEST DATA reopen support');
    await act(client,'Send reply');await stamp(client,'Open');
    await owner.locator('#status').selectOption('open');
    await owner.locator('#search').fill('project');await owner.locator('#search').press('Enter');
    await press(owner.locator('#rows button'));
    await owner.getByText('TEST DATA reopen support',{exact:true}).waitFor();
    await act(owner,'Store');await selectRow(owner,'Resource');
    assert.equal(await owner.getByText(/private answer/).count(),0);
    await act(owner,'Close request');await stamp(owner,'Closed');
    await propose(client,'Studio call','16:00','Asia/Dhaka');
    await propose(shop,'Product call','10:00','UTC');
    await act(owner,'Agency');await owner.locator('[aria-pressed=true]').filter({hasText:'Agency'}).waitFor();
    await press(owner.locator('a[href="/meetings"]'));await owner.waitForURL('**/meetings');await selectRow(owner,'Studio call');
    await act(owner,'Confirm meeting');await stamp(owner,'Confirmed');
    await check(owner);
    await act(owner,'Store');await selectRow(owner,'Product call');
    await act(owner,'Confirm meeting');await owner.locator('.problem').waitFor();
    assert.ok(!(await owner.locator('#detail').innerText()).includes('Studio call'));
    await inputTime(owner,'11:00','UTC');
    await act(owner,'Propose new time');await stamp(owner,'New time proposed');
    await selectRow(shop,'Product call');await act(shop,'Accept proposed time');await stamp(shop,'Pending owner approval');
    await selectRow(owner,'Product call');await act(owner,'Confirm meeting');await stamp(owner,'Confirmed');
    await inputTime(owner,'12:00','UTC');
    await act(owner,'Release and propose new time');await stamp(owner,'New time proposed');
    await field(owner,'message').fill('TEST DATA cannot meet');
    await act(owner,'Reject with message');await stamp(owner,'Rejected');
    await selectRow(shop,'Product call');await stamp(shop,'Rejected');
    await shop.getByText('TEST DATA cannot meet',{exact:true}).waitFor();
    await check(shop);
    assert.ok(await shop.evaluate(()=>!window.localStorage.length&&!window.sessionStorage.length&&!window.location.search));
    state.owners.clear();
    await act(owner,'Refresh all');await owner.locator('#message[data-error=true]').waitFor();
    assert.equal(await owner.locator('#detail').innerText(),'');
    await Promise.all([client.close(),owner.close(),shop.close()]);
    journeys++;
  }finally{state.inbox.close()}
}

async function guides(options){
  const p=await browser.newPage({...options,serviceWorkers:'block',acceptDownloads:false});watch(p);
  await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(server.origin+'/')?r.continue():r.abort());
  // Never access the machine clipboard. Test both success and denied selection fallback.
  await p.addInitScript(()=>{
    Object.defineProperty(window.navigator,'clipboard',{value:{writeText:async value=>{
      if(window.denied)throw Error('denied');
      window.sampleCopy=value;
    }}});
  });
  const go=path=>p.goto(server.origin+path);
  await go('/docs/');
  await p.keyboard.press('/');
  const find=p.getByRole('searchbox');
  assert.ok(await active(find));
  await find.fill('player identifiers');await find.press('Enter');
  await press(p.locator('.kq-results a'));await p.waitForURL('**/docs/troubleshooting');
  await press(p.locator('.guide-jumps a[href="#worksheet"]'));
  assert.ok(await active(p.locator('#worksheet')));
  const copy=p.locator('.guide-example button');
  await press(copy);await p.getByText('Copied ✓',{exact:true}).waitFor();
  assert.ok(await p.evaluate(()=>window.sampleCopy===document.querySelector('pre code').textContent));
  await p.evaluate(()=>{window.denied=true});
  await press(copy);await p.getByText('Selected · copy manually').waitFor();
  assert.ok(await p.evaluate(()=>window.getSelection().toString()===window.sampleCopy));
  await check(p);
  await press(p.locator('.guide-crumb a'));await p.waitForURL('**/docs/');
  await press(p.locator('.doc-paths a[href="/docs/products"]'));
  await p.waitForURL('**/docs/products');await check(p);
  await press(p.locator('.guide-jumps a[href="/support/products"]'));await p.waitForURL('**/support/products');
  await press(p.locator('main a[href="/support/contact#support-note"]'));
  await p.waitForURL('**/support/contact#support-note');
  const draft=p.locator('#support-note');
  await draft.locator('select').selectOption({label:'Compatibility'});
  await draft.locator('textarea').fill('TEST DATA fictional question');
  await press(draft.locator('[type=button]'));
  assert.match(await draft.locator('output').innerText(),/Nothing was sent/);
  await go('/support/faq');await find.fill('resource crashes');await find.press('Enter');
  await press(p.locator('.support-results a[href="/support/faq"]'));await p.waitForURL('**/support/faq');
  await press(p.locator('summary').filter({hasText:'meeting'}));await check(p);
  await press(p.locator('details[open] a[href="/support/agency"]'));
  await press(p.locator('main a[href="/agency/contact#meeting"]'));
  await p.waitForURL('**/agency/contact#meeting');
  await press(p.locator('.kq-proposal summary'));await inputTime(p,'10:00','UTC');
  await check(p);
  assert.ok(await btn(p,'Booking closed').isDisabled());
  await act(p,'Clear sample');assert.equal(await p.locator('[data-slot=date]').inputValue(),'');
  assert.ok(await active(p.locator('[data-slot=date]')));
  await p.close();
}
try{
  for(const width of [320,390,768,1440]){
    const options={viewport:{width,height:880},hasTouch:width<700,
      colorScheme:[320,768].includes(width)?'dark':'light',reducedMotion:width<700?'reduce':'no-preference'};
    await journey(options);await guides(options);
  }
  console.log({journeys,layouts,scans,problems:issues.length});if(issues.length)console.log(JSON.stringify(issues));
  assert.deepEqual(issues,[]);
}finally{await browser.close();await server.close()}

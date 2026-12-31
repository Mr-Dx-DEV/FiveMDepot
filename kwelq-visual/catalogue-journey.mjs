/* global document,window,innerWidth,console,URL */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';
import {local} from '../apps/local.mjs';

const engine=readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8');
const browser=await playwright.chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1'
]});
const problems=[];
let layouts=0,scans=0,journeys=0;
async function check(p){
  const issues=await p.evaluate(async()=>{
    await document.fonts.ready;
    await new Promise(done=>window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>done(true))));
    const errors=[];
    if(document.documentElement.scrollWidth>innerWidth)errors.push('overflow');
    for(const el of document.querySelectorAll('.market :is(button,input,select),.market-foot a,.market h1,.market h2,.market dd,.bar .ink,#navigation a')){
      const rect=el.getBoundingClientRect();
      if(!rect.width)continue;
      if(rect.left<0||rect.right>innerWidth+1||el.scrollWidth>el.clientWidth+2)errors.push(el.tagName+' '+el.textContent.slice(0,20));
    }
    if(document.querySelector('.bar .ink').offsetHeight>58)errors.push('header wrap');
    if(window.matchMedia('(prefers-reduced-motion:reduce)').matches&&document.getAnimations().some(a=>a.playState==='running'))errors.push('motion');
    return errors;
  });
  if(issues.length)problems.push([p.viewportSize().width,p.url(),issues]);
  layouts++;
}
async function audit(p){
  if(!await p.evaluate(()=>!!window.axe))await p.evaluate(engine+'\n;void 0;');
  const ids=await p.evaluate(async()=>{
    const result=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});
    return result.violations.map(v=>[v.id,v.nodes.map(n=>n.target).slice(0,3)]);
  });
  if(ids.length)problems.push([p.url(),ids]);
  scans++;
}
async function run(server,review){
  const root=server.origin+'/store/';
  for(const touch of [true,false]){
    const width=touch?375:1440;
    const p=await browser.newPage({viewport:{width,height:900},colorScheme:touch?'dark':'light',
      hasTouch:touch,reducedMotion:touch?'reduce':'no-preference',serviceWorkers:'block'});
    p.setDefaultTimeout(4500);
    await p.route('**/*',r=>{
      const req=r.request();
      if(new URL(req.url()).origin===server.origin&&req.method()==='GET')return r.continue();
      problems.push('Unexpected request');return r.abort();
    });
    p.on('pageerror',e=>problems.push(e.message));
    p.on('response',r=>{if(r.status()>=400)problems.push([r.status(),r.url()]);});
    const activate=async el=>{
      if(touch)return el.tap();
      await el.focus();await p.keyboard.press('Enter');
    };
    const navigate=async el=>Promise.all([p.waitForEvent('domcontentloaded'),activate(el)]);
    const sweep=async()=>{
      for(const w of [320,360,390,600,740,741,940,941,1024,1081,1120,1121,1161,1440,1920]){
        await p.setViewportSize({width:w,height:900});await check(p);
      }
      await p.setViewportSize({width,height:900});
    };
    await p.goto(root);
    await p.locator('.n3-filter input').fill('redm wagons');
    assert.equal(await p.locator('.n3xdir-tabs a:visible').count(),1);
    await navigate(p.locator('.market-jump'));
    await sweep();await audit(p);
    const input=p.locator('.market-query input');
    await p.keyboard.press('/');
    assert.ok(await input.evaluate(el=>document.activeElement===el));
    await input.fill('no-such-match');
    await navigate(p.locator('.market-tools [type=submit]'));
    assert.ok(await p.locator('.market-empty').isVisible());
    await navigate(p.locator('.market-empty a'));
    if(touch){await activate(p.locator('.market-toggle'));await check(p);}
    const choose=(name,val)=>p.locator('.market-tools [name='+name+']').selectOption(val);
    await choose('game',review?'fivem':'redm');
    if(!review){
      await input.fill('wagons');
      await navigate(p.locator('.market-tools [type=submit]'));
      assert.equal(await p.locator('.market-topic h2').innerText(),'Wagons');
      await navigate(p.locator('.market-topic a'));
      assert.equal(await p.locator('.kq-options details[open] strong').innerText(),'Wagons');
      await check(p);await audit(p);
    }else{
      await choose('framework','qbox');
      await choose('kind','free');
      await navigate(p.locator('.market-tools [type=submit]'));
      const quick=p.locator('.market-foot button');
      assert.equal(await quick.count(),1);
      await activate(quick);
      const dialog=p.locator('dialog[open]');
      assert.match(await dialog.innerText(),/Mr-Dx-DEV/);
      await check(p);await audit(p);
      await p.keyboard.press('Escape');
      assert.ok(await quick.evaluate(el=>document.activeElement===el));
      await activate(quick);
      await navigate(dialog.locator('a'));
      assert.match(await p.locator('h1').innerText(),/Employment for LB Phone/);
      await sweep();await audit(p);
      await navigate(p.locator('.market-back'));
      assert.equal(await p.locator('[name=framework]').inputValue(),'qbox');
      assert.equal(await quick.count(),1);
      await navigate(p.locator('.market-clear'));
      if(touch)await activate(p.locator('.market-toggle'));
      await choose('kind','paid');await choose('sort','high');
      await navigate(p.locator('.market-tools [type=submit]'));
      assert.equal(await p.locator('.market-foot strong').first().innerText(),'USD 19.99');
      await navigate(p.locator('.market-pages a').nth(1));
      assert.equal(await p.locator('.market-pages .current').innerText(),'2');
      assert.equal(await p.locator('[name=sort]').inputValue(),'high');
      assert.equal(await p.locator('[name=kind]').inputValue(),'paid');
      await navigate(p.locator('.market-card>a').first());
      await check(p);await audit(p);
      await navigate(p.locator('.game-help a[href="/docs/installation"]'));
      assert.equal(new URL(p.url()).pathname,'/docs/installation');
    }
    await p.close();journeys++;
  }
  // The full filtering form and detail links also work without client scripting.
  const plain=await browser.newPage({javaScriptEnabled:false,serviceWorkers:'block',viewport:{width:360,height:800}});
  await plain.route('**/*',r=>{
    if(new URL(r.request().url()).origin===server.origin&&r.request().method()==='GET')return r.continue();
    problems.push('Unexpected script-free request');return r.abort();
  });
  await plain.goto(root+'store');
  await plain.locator('[name=q]').fill(review?'lb phone':'wagons');
  await plain.locator('.market-tools [type=submit]').click();
  if(review){
    assert.equal(await plain.locator('.market-card').count(),1);
    assert.equal(await plain.locator('.market-foot button:visible').count(),0);
    await plain.locator('.market-foot a').click();
    assert.match(await plain.locator('h1').innerText(),/Employment for LB Phone/);
  }else assert.equal(await plain.locator('.market-topic h2').innerText(),'Wagons');
  await plain.close();
}
try{
  for(const review of [false,true]){
    const server=await local(0,review);
    try{await run(server,review);}finally{await server.close();}
  }
  assert.deepEqual(problems,[]);
  console.log({layouts,journeys,scans,problems});
}finally{await browser.close();}

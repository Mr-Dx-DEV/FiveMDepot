/* global document, window, innerWidth, console, URL */
// Run against fresh in-memory sources. Only the loopback origin may receive GETs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';
import {local} from '../apps/local.mjs';

const engine=readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8');
const server=await local(0);
const browser=await playwright.chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1'
]});
const issues=[];
const home=server.origin+'/agency/';
const slugs=['web','ai','automation','cloud','games','consulting'];
let steps=0,briefs=0,layouts=0,scans=0;
async function page(options){
  const p=await browser.newPage({serviceWorkers:'block',...options});
  p.setDefaultTimeout(5000);
  p.on('pageerror',error=>issues.push(error.message));
  p.on('response',r=>{if(r.status()>=400)issues.push(r.status());});
  await p.route('**/*',r=>{
    const request=r.request(),url=new URL(request.url());
    if(url.origin===server.origin&&request.method()==='GET'&&!url.search)return r.continue();
    issues.push('Unexpected request');return r.abort();
  });
  return p;
}
async function audit(p){
  await p.evaluate(engine+'\n;void 0;');
  const ids=await p.evaluate(async()=>{
    const result=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});
    return result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]);
  });
  assert.deepEqual(ids,[],p.url()+' '+JSON.stringify(ids));
  scans++;
}
async function layout(p){
  const problems=await p.evaluate(async()=>{
    await document.fonts.ready;
    const faults=[];
    if(document.documentElement.scrollWidth>innerWidth)faults.push('overflow');
    for(const node of document.querySelectorAll('.selector button,.walkthrough button,.walkthrough span,[data-step],.brief-guides p')){
      const rect=node.getBoundingClientRect();
      if(!rect.width)continue;
      if(rect.left<0||rect.right>innerWidth+1||node.scrollWidth>node.clientWidth+2)faults.push(node.textContent);
      // Read layout height before fractional transforms on the pressed control.
      if(node.matches('button')&&node.offsetHeight<44)faults.push('tap size');
    }
    for(const extra of document.querySelectorAll('.copy:has(.process) > :is(.kq-expertise,.kq-enquiry)')){
      if(extra.clientWidth<extra.parentElement.clientWidth*.95)faults.push('compressed service panel');
    }
    return faults;
  });
  assert.deepEqual(problems,[],p.url()+' '+p.viewportSize().width+' '+problems);
  layouts++;
}
async function walk(p,touch){
  const button=p.locator('.walkthrough button'),current=p.locator('[aria-current=step]');
  const advance=()=>touch?button.tap():p.keyboard.press('Enter');
  if(!touch)await button.focus();
  const notes=[];
  for(let i=0;i<3;i++){
    await advance();
    const note=await current.getAttribute('data-step');
    assert.equal(await p.locator('.walkthrough [role=status]').innerText(),'Step '+(i+1)+' of 3 · '+note);
    if(!touch)assert.ok(await button.evaluate(el=>document.activeElement===el&&el.matches(':focus-visible')));
    notes.push(note);
    steps++;
  }
  assert.equal(new Set(notes).size,3);
  await layout(p);
  await advance();
  assert.equal(await current.count(),0);
  return notes;
}
try{
  for(const touch of [true,false]){
    const p=await page({viewport:{width:touch?320:1440,height:900},hasTouch:touch,
      colorScheme:touch?'dark':'light',reducedMotion:touch?'reduce':'no-preference'});
    for(const [index,slug] of slugs.entries()){
      await p.goto(home);
      const buttons=p.locator('.sculpture .switcher button');
      assert.equal(await buttons.count(),6);
      if(touch)await buttons.nth(index).tap();
      else {
        await buttons.first().focus();
        if(index>=3)await p.keyboard.press('ArrowDown');
        for(let j=0;j<index%3;j++)await p.keyboard.press('ArrowRight');
        assert.ok(await buttons.nth(index).evaluate(el=>document.activeElement===el));
      }
      assert.equal(await buttons.nth(index).getAttribute('aria-pressed'),'true');
      const link=p.locator('.flow:visible');
      assert.equal(await link.getAttribute('href'),'/agency/services/'+slug);
      const notes=await walk(p,touch);
      if(index===0){
        await p.locator('.walkthrough button').click();
        await buttons.nth(1).click();
        assert.equal(await p.locator('[aria-current=step]').count(),0);
        await buttons.first().click();
      }
      if(touch)await link.tap();
      else {await link.focus();await p.keyboard.press('Enter');}
      await p.waitForURL(home+'services/'+slug);
      const title=await p.locator('h1').innerText();
      assert.deepEqual(await walk(p,touch),notes);
      if(slug==='cloud'){
        await p.locator('.walkthrough button').click();
        await audit(p);
      }
      if(!touch){
        for(const width of [375,600,601,768,851,959,960,1024,1280,1920]){
          await p.setViewportSize({width,height:900});
          await layout(p);
        }
        await p.setViewportSize({width:1440,height:900});
      }
      const brief=p.locator('.copy > .actions a.button');
      if(touch)await brief.tap();
      else {await brief.focus();await p.keyboard.press('Enter');}
      await p.waitForURL(home+'quote#brief-'+slug);
      const draft=p.locator('.draft'),topic=draft.locator('select');
      assert.equal(await topic.inputValue(),title);
      assert.equal(await p.locator('.brief-guides p:visible strong').innerText(),title);
      assert.equal(await p.locator('.kq-intake :is(input,select,textarea,button):enabled').count(),0);
      assert.equal(await p.locator('.kq-intake select').inputValue(),'');
      assert.equal(await draft.locator('[name],[type=submit]').count(),0);
      if(slug==='cloud')await audit(p);
      await layout(p);
      const sample='Sample task for a fictional project.';
      await draft.locator('textarea').fill(sample);
      await draft.locator('button[type=button]').click();
      assert.match(await draft.locator('output').innerText(),/Nothing was sent/);
      await topic.selectOption({label:'Developer request'});
      assert.equal(await draft.locator('output').innerText(),'');
      assert.equal(await p.locator('.brief-guides p:visible').count(),0);
      assert.equal(await draft.locator('textarea').inputValue(),sample);
      await topic.selectOption({label:title});
      await draft.locator('[type=reset]').click();
      await p.locator('.brief-guides .selected').waitFor({state:'detached'});
      assert.equal(await topic.inputValue(),'');
      assert.equal(await draft.locator('textarea').inputValue(),'');
      assert.deepEqual(await p.evaluate(()=>[window.localStorage.length,window.sessionStorage.length]),[0,0]);
      briefs++;
    }
    await p.goto(home);
    await p.locator('.kq-enquiry .button').click();
    await p.waitForURL(home+'quote#brief-finish');
    assert.equal(await p.locator('.draft select').inputValue(),'Finish an AI-started site or app');
    await p.goto(home+'quote');
    await p.goto(home+'quote#brief-unknown');
    assert.equal(await p.locator('.draft select').inputValue(),'');
    await p.close();
  }
  const plain=await page({javaScriptEnabled:false});
  await plain.goto(home);
  assert.equal(await plain.locator('.practice .directory a:visible').count(),6);
  assert.equal(await plain.locator('.walkthrough button:visible').count(),0);
  await plain.goto(home+'services/web');
  assert.equal(await plain.locator('.process li:visible').count(),3);
  await plain.locator('.copy > .actions a.button').click();
  assert.ok(await plain.locator('#brief-web').isVisible());
  await plain.close();
  const fallback=await page({reducedMotion:'reduce'});
  await fallback.addInitScript(()=>{window.HTMLCanvasElement.prototype.getContext=()=>null;});
  await fallback.goto(home);
  assert.ok(await fallback.locator('.sculpture img').isVisible());
  await fallback.locator('.sculpture .switcher button').last().click();
  await walk(fallback,false);
  await fallback.close();
  assert.deepEqual(issues,[]);
  console.log({steps,briefs,layouts,scans,issues});
}finally{await browser.close();await server.close();}

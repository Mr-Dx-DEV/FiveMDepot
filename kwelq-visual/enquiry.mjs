/* global getComputedStyle */
import assert from 'node:assert/strict';
import console from 'node:console';
import {URL} from 'node:url';
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';
import {local} from './target.mjs';

const server=await local(8869);
const browser=await playwright.chromium.launch({channel:'chrome',headless:true,
  args:['--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1']});
const errors=[];
const ratios=[];
let cases=0;
try {
  for(const width of [320,500,1440]) for(const colorScheme of ['light','dark']){
    const p=await browser.newPage({viewport:{width,height:900},colorScheme,reducedMotion:'reduce',serviceWorkers:'block'});
    p.setDefaultTimeout(3500);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{
      if(new URL(r.request().url()).origin===server.origin && r.request().method()==='GET')return r.continue();
      errors.push('Network action blocked');
      return r.abort();
    });
    await p.goto(server.origin+'/agency/');
    if(width<940)await p.locator('.menu').click();
    await p.locator('#navigation a[href="/agency/contact"]').click();
    const link=p.locator('.kq-enquiry a.button');
    await link.scrollIntoViewIfNeeded();
    for(const state of ['rest','hover','focus']){
      if(state==='hover')await link.hover();
      else await p.mouse.move(0,0);
      if(state==='focus'){
        await link.focus();
        await p.keyboard.press('Tab');
        await p.keyboard.press('Shift+Tab');
        assert.ok(await link.evaluate(e=>e.matches(':focus-visible')&&parseFloat(getComputedStyle(e).outlineWidth)>=3));
      }
      const ratio=await link.evaluate(el=>{
        const lum=c=>c.match(/[\d.]+/g).slice(0,3).map(n=>Number(n)/255).reduce((sum,x,i)=>sum+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4),0);
        const style=getComputedStyle(el);
        return (lum(style.color)+.05)/(lum(style.backgroundColor)+.05);
      });
      assert.ok(ratio>4.5,[width,colorScheme,state,ratio].join(' '));
      ratios.push(ratio);
    }
    await p.keyboard.press('Enter');
    await p.waitForURL('**/agency/quote');
    const form=p.locator('form.draft');
    const reply=form.locator('input[type=email]');
    assert.equal(await reply.getAttribute('required'),null);
    for(const address of ['', 'test@example.com','invalid']){
      await p.reload();
      const draft='TEST DATA '.padEnd(44,'X');
      await form.locator('select').selectOption({label:'Other need or problem'});
      await form.locator('textarea').fill(draft);
      if(address)await reply.fill(address);
      await form.locator('button[type=button]').click();
      if(address==='invalid')assert.equal(await reply.getAttribute('aria-invalid'),'true');
      else assert.equal(await form.locator('output').innerText(),'Draft checked locally. Nothing was sent.');
      await form.locator('button[type=reset]').click();
      for(const field of [reply,form.locator('textarea'),form.locator('select')])assert.equal(await field.inputValue(),'');
      assert.equal(await form.locator('output').innerText(),'');
      cases++;
    }
    await p.close();
  }
  assert.deepEqual(errors,[]);
  console.log({cases,states:ratios.length,minimumContrast:Math.min(...ratios).toFixed(2),errors});
}finally{await browser.close();await server.close()}

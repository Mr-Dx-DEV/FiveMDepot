/* global document, innerWidth, getComputedStyle */
import assert from 'node:assert/strict';
import {URL} from 'node:url';
import console from 'node:console';
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';
import {local} from './target.mjs';

const server=await local(8871);
const browser=await playwright.chromium.launch({channel:'chrome',headless:true,
  args:['--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1']});
let states=0,links=0;
const errors=[];
try{
  for(const width of [400,1440]) for(const colorScheme of ['light','dark']){
    const p=await browser.newPage({viewport:{width,height:900},colorScheme,reducedMotion:'reduce',serviceWorkers:'block'});
    p.setDefaultTimeout(4200);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{
      if(new URL(r.request().url()).origin===server.origin)return r.continue();
      errors.push('Blocked outside request');
      return r.abort();
    });
    await p.goto(server.origin+'/docs/');
    const input=p.getByRole('searchbox',{name:'Search guides'});
    const gutter=(await p.locator('.kq-library').boundingBox()).x;
    for(const [term,count] of [['nonsenseword246',0],['compatibility',1]]){
      await input.fill(term);
      await p.keyboard.press('Enter');
      await p.waitForURL('**/docs/search?q='+term);
      await p.evaluate(()=>document.fonts.ready);
      assert.equal(await input.inputValue(),term);
      assert.equal(await input.getAttribute('aria-describedby'),'query-summary');
      assert.equal(await p.locator('#query-summary').innerText(),count+(count===1?' result':' results')+' for “'+term+'”');
      assert.equal(await p.locator('html').getAttribute('data-appearance'),colorScheme);
      const result=p.locator('.kq-results a');
      assert.equal(await result.count(),count);
      if(!count)assert.match(await p.locator('.kq-results').innerText(),/No matches/);
      const layout=await p.evaluate(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        const box=rect('.kq-library');
        return [box.left,innerWidth-box.right,rect('.finder').left,rect('.kq-results').left,document.documentElement.scrollWidth];
      });
      assert.ok(gutter>=16 && layout.slice(0,4).every(x=>Math.abs(x-gutter)<1),String(layout));
      assert.equal(layout[4],width);
      states++;
      if(count){
        await result.focus();
        assert.ok(await result.evaluate(a=>parseFloat(getComputedStyle(a).outlineWidth)>=3));
        await p.keyboard.press('Enter');
        await p.waitForURL('**/docs/compatibility');
        assert.equal(await p.locator('h1').innerText(),'Check compatibility');
        links++;
      }
    }
    await p.close();
  }
  assert.deepEqual(errors,[]);
  console.log({states,links,errors});
}finally{await browser.close();await server.close()}

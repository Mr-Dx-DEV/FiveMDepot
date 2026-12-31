/* global document,innerWidth,getComputedStyle,window,console,URL */
import assert from 'node:assert/strict';
import {local} from '../apps/local.mjs';
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';
const server=await local(0);
const browser=await playwright.chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1'
]});
const issues=[];
const widths=[320,375,400,768,1024,1280,1440,1920];
const paths=['agency/','agency/quote','agency/services/ai','agency/contact','store/','store/free/fivem','store/free/redm',
  'docs/','docs/compatibility','docs/search?q=compatibility','support/','support/agency','support/contact','support/search?q=agency'];
let checks=0,menus=0;
try{
  for(const colorScheme of ['light','dark']){
    const p=await browser.newPage({colorScheme,reducedMotion:'reduce',serviceWorkers:'block'});
    p.setDefaultTimeout(4500);
    await p.route('**/*',r=>{
      if(new URL(r.request().url()).origin===server.origin)return r.continue();
      issues.push('outside request');return r.abort();
    });
    p.on('pageerror',e=>issues.push(e.message.slice(0,90)));
    p.on('response',r=>{if(r.status()>=400)issues.push([new URL(r.url()).pathname,r.status()])});
    const go=async path=>{
      await p.goto(server.origin+'/'+path);
      await p.evaluate(()=>document.fonts.ready);
    };
    for(const path of paths){
      await go(path);
      for(const width of widths){
        await p.setViewportSize({width,height:900});
        const faults=await p.evaluate(async scheme=>{
          await new Promise(resolve=>window.requestAnimationFrame(()=>window.requestAnimationFrame(resolve)));
          const problems=[];
          if(document.documentElement.dataset.appearance!==scheme)problems.push('theme');
          if(document.documentElement.scrollWidth>innerWidth)problems.push('overflow');
          const box=el=>el.getBoundingClientRect();
          const visible=s=>[...document.querySelectorAll(s)].filter(el=>box(el).width>0&&box(el).height>0);
          const header=visible('.bar .brand,.bar .tools,.bar .menu,.bar #navigation').map(box).sort((a,b)=>a.x-b.x);
          if(header.some((r,i)=>r.x<0||r.right>innerWidth+1||i&&r.left<header[i-1].right-1))problems.push('header');
          if(visible('.kq-specialties summary span').some(el=>box(el).height>parseFloat(getComputedStyle(el).lineHeight)+1))problems.push('wrapped index');
          for(const el of visible('footer a,footer strong,.kq-intake input,.kq-intake select,.kq-intake textarea,.help-routes a,.guide-layout aside a,.category-cover h1,.agency-journey h3')){
            if(box(el).left<0||box(el).right>innerWidth+1||el.clientWidth&&el.scrollWidth>el.clientWidth+3)
              problems.push(el.tagName+' '+el.textContent.slice(0,20));
          }
          if(document.querySelectorAll('.site-end nav').length!==3||!document.querySelector('.site-end').textContent.includes('support@kwelq.com'))problems.push('footer');
          if(document.querySelector('.kq-intake button:enabled'))problems.push('intake');
          return problems;
        },colorScheme);
        if(faults.length)issues.push([path,width,colorScheme,faults]);
        checks++;
        if(path.endsWith('/')&&[320,768,1280].includes(width)){
          const launcher=p.locator('.launcher summary');
          await launcher.focus();await p.keyboard.press('Enter');
          assert.equal(await p.locator('.launcher a:visible').count(),4);
          const bounds=await p.locator('.launcher .platforms').boundingBox();
          if(bounds.x<0||bounds.x+bounds.width>width+1)issues.push([path,width,'launcher']);
          await p.keyboard.press('Escape');
          assert.ok(await launcher.evaluate(e=>e===document.activeElement));
          if(width<940){
            await p.locator('.menu').focus();await p.keyboard.press('Space');
            assert.ok(await p.locator('#navigation').isVisible());
            await p.keyboard.press('Tab');
            assert.ok(await p.evaluate(()=>document.activeElement.closest('#navigation')!==null&&parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=3));
            await p.keyboard.press('Escape');
          }else assert.ok(await p.locator('#navigation').isVisible());
          menus++;
        }
      }
    }
    await p.setViewportSize({width:400,height:820});
    await go('docs/compatibility');
    const guide=p.locator('.guide-toggle');
    await guide.locator('summary').click();
    assert.equal(await guide.locator('[aria-current=page]').count(),1);
    await guide.locator('summary').click();
    const check=p.getByRole('checkbox').first();
    await check.focus();await p.keyboard.press('Space');
    assert.match(await p.locator('.guide-count').innerText(),/1 of 3/);
    await p.getByRole('button',{name:'Clear checks'}).click();
    assert.equal(await check.isChecked(),false);
    assert.ok(await check.evaluate(e=>e===document.activeElement));
    await p.locator('.kq-guide nav[aria-label="Related help"] a').first().click();
    await p.waitForURL('**/docs/installation');
    await p.locator('.kq-guide nav[aria-label="Related help"] a').first().click();
    await p.waitForURL('**/docs/compatibility');
    await go('store/');
    const filter=p.locator('.n3-filter input');
    await filter.fill('no-such-game');
    assert.equal(await p.locator('#games a[data-game]:visible').count(),0);
    await p.locator('[data-clear-filter]').click();
    assert.equal(await p.locator('#games a[data-game]:visible').count(),9);
    assert.ok(await filter.evaluate(el=>document.activeElement===el));
    await go('support/');
    await p.locator('.help-routes a').first().click();
    await p.waitForURL('**/agency/contact');
    await go('support/search?q=nomatch6543');
    await p.locator('.support-results a[href="/support/products"]').click();
    await p.waitForURL('**/support/products');
    await go('agency/quote');
    await p.locator('.draft-jump').click();
    assert.ok(await p.locator('#draft-check').evaluate(e=>document.activeElement===e));
    for(const [width,height,ratio] of [[640,360,2],[320,450,4]]){
      // CSS viewport equivalents of browser zoom at a 1280px baseline.
      await p.setViewportSize({width,height});
      for(const path of ['agency/quote','store/','docs/compatibility','support/']){
        await go(path);
        if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))issues.push([path,ratio,'reflow']);
      }
    }
    await p.close();
  }
  console.log({checks,menus,reflow:16,issues:issues.slice(0,12)});
  assert.equal(issues.length,0);
}finally{await browser.close();await server.close()}

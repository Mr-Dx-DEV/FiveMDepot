// Focused browser journeys. Use an isolated headless profile and synthetic values.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import console from 'node:console';
import { chrome } from '../scripts/identity-chrome.mjs';
import { local } from './local.mjs';

const folder='.wrangler/km02c-final/states/';
mkdirSync(folder,{recursive:true});
const site=await local();
try {
  const browser=await chrome(mkdtempSync(folder+'../motion-'),false,{origin:site.origin,storefront:true,resolver:'EXCLUDE 127.0.0.1'});
  try {
    const {evaluate,go,click,cdp,wait,fill}=await browser.page();
    await cdp('Emulation.setScrollbarsHidden',{hidden:true});
    const metrics=[];
    const key=async (key,n)=>{
      for(const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:n,...(key==='Enter'&&type==='keyDown'?{text:'\r'}:{})});
    };
    const check=async expr=>assert.ok(await evaluate(expr),expr);
    for(const width of [1440,390,320,768]){
      const mobile=width<600;
      await cdp('Emulation.setDeviceMetricsOverride',{width,height:mobile?844:940,mobile,deviceScaleFactor:1});
      await cdp('Emulation.setTouchEmulationEnabled',{enabled:mobile});
      const snap=async name=>{
        await pause(460);
        await check('document.documentElement.scrollWidth<=innerWidth');
        if(width!==390 && width!==1440) return;
        const {data}=await cdp('Page.captureScreenshot',{captureBeyondViewport:true});
        writeFileSync(folder+name+'-'+width+'.png',Buffer.from(data,'base64'));
      };
      const press=async selector=>{
        if (!mobile) return click(selector);
        await evaluate('document.fonts.ready.then(()=>true)');
        await wait('!document.getAnimations().some(a=>a.animationName==="lift" && a.playState==="running")');
        await evaluate('document.querySelector('+JSON.stringify(selector)+').scrollIntoView({block:"center",behavior:"instant"})');
        await pause(145);
        const {x,y}=await evaluate('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
        await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
        await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await pause(90);
      };
      await go('/agency/');
      await check('document.querySelector("canvas").offsetWidth>0');
      await evaluate('document.querySelector(".switcher button").focus()');
      await key('ArrowRight',39);
      await check('document.querySelector(".sculpture").dataset.switch==="1"');
      await pause(690);
      const stats=await evaluate(`new Promise(resolve=>{
        const start=performance.now(), deltas=[];
        let last=start;
        document.querySelector('.switcher button:last-child').click();
        function sample(now){
          if(now>last) deltas.push(now-last);
          last=now;
          if(now-start<670) return requestAnimationFrame(sample);
          const sorted=deltas.sort((a,b)=>a-b);
          resolve({frames:sorted.length,p95:Math.round(sorted[Math.floor(sorted.length*.95)]),max:Math.round(sorted.at(-1))});
        }
        requestAnimationFrame(sample);
      })`);
      metrics.push({width,...stats});
      await check('document.querySelector(".selector [data-panel]:not([hidden]) a").pathname.endsWith("/automation")');
      await snap('agency-automation');
      await click('.selector [data-panel]:not([hidden]) a');
      await wait('location.pathname.endsWith("/automation") && !!document.querySelector(".process")');
      await pause(440);
      await snap('agency-process');
      await go('/agency/');
      if(mobile){
        await press('.menu');
        await check('document.querySelector(".menu").getAttribute("aria-expanded")==="true"');
        await snap('agency-menu');
      }
      await go('/docs/');
      await evaluate('document.querySelector(".launcher summary").focus()');
      await key('Enter',13);
      await wait('document.querySelector(".launcher").open');
      await check('document.querySelectorAll(".launcher nav a").length===4 && document.querySelector(".launcher nav").offsetWidth>0');
      await snap('platforms');
      await key('Escape',27);
      await check('!document.querySelector(".launcher").open');
      await go('/store/games/redm');
      await snap('store-redm');
      await go('/support/orders');
      await press('.guidance button:last-child');
      await check('document.querySelector(".guidance [role=status]").innerText.includes("Prepare")');
      await snap('support-feedback');
      await go('/agency/portfolio/employment');
      await press('.chapters button:last-child');
      await check('document.querySelector(".chapters").innerText.includes("paycheck")');
      await snap('case-payslips');
      await go('/store/');
      await press('.cuts button:nth-child(2)');
      await check('document.querySelector(".night").dataset.switch==="1"');
      await pause(750);
      await snap('store-employment');
      await press('.cuts button:last-child');
      await check('document.querySelector(".feature:not([hidden])").innerText.toLowerCase().includes("devyn")');
      await pause(750);
      await snap('store-backitems');
      await press('.quick');
      await wait('!!document.querySelector("dialog[open] input")');
      await snap('store-search');
      await key('Escape',27);
      await go('/store/store');
      await evaluate('document.querySelector("[name=framework]").value="qbox";document.querySelector("[name=framework]").dispatchEvent(new Event("input",{bubbles:true}));true');
      await check('document.querySelectorAll(".results article:not([hidden])").length===1 && document.querySelector(".pending").textContent.includes("1 matching")');
      await snap('store-filter');
      await evaluate('document.querySelector("[name=framework]").value="esx"; document.querySelector("[name=framework]").dispatchEvent(new Event("input",{bubbles:true}))');
      await check('document.querySelector(".pending").textContent.includes("No matches")');
      await click('.listing form button');
      await wait('!!document.querySelector(".no-results")');
      await snap('store-empty');
      await go('/store/resources/employment-lb-phone');
      await press('.expand');
      await check('document.querySelector(".viewer").open');
      await snap('store-viewer');
      await key('Escape',27);
      await press('.media .switcher button:nth-child(2)');
      await check('document.querySelectorAll(".originals a").length===4 && document.querySelector(".originals a").href.endsWith("/v1.2.0/docs/images/dashboard.png")');
      await snap('store-screenshots');
      await press('.media .switcher button:last-child');
      await check('document.querySelector(".media").innerText.includes("OneSync")');
      await snap('store-dependencies');
      await go('/store/resources/devyn-backitems');
      await press('.media .switcher button:nth-child(2)');
      await check('document.querySelector(".originals a").href.endsWith("/a48684effb24ed54a5f25ada8217fc5ae75e2721#readme")');
      await snap('backitems-source');
      await go('/docs/configuration');
      // Exercise clipboard success and failure feedback without writing to the OS clipboard.
      await evaluate('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async value=>{window.sample=value}}});true');
      await press('.copy-path');
      await check('window.sample==="config/server.lua" && document.querySelector(".copy-path").textContent.includes("Copied")');
      await snap('docs-copy');
      await evaluate('navigator.clipboard.writeText=async()=>{throw Error("denied")};true');
      await click('.copy-path');
      await check('window.getSelection().toString()==="config/server.lua"');
      await snap('docs-manual');
      await go('/docs/');
      if(width<=850) await evaluate('document.querySelector(".guide-toggle summary").click()');
      await evaluate('document.querySelector("aside nav summary").click()');
      await check('!document.querySelector("aside nav details").open');
      await snap('docs-index');
      for(const [path,term] of [['docs','config'],['support','refund']]){
        await go('/'+path+'/');
        await fill('q',term);
        await evaluate('document.querySelector(".finder input").focus()');
        await key('ArrowDown',40);
        await check('document.activeElement.closest(".suggestions")!==null');
        await snap(path+'-suggest');
        await key('Escape',27);
        await check('document.activeElement.matches(".finder input") && document.querySelector(".suggestions").hidden');
      }
      await press('.paths button:last-child');
      await check('location.pathname.endsWith("/support/")');
      await check('document.querySelector(".paths").innerText.includes("Agency enquiries")');
      await evaluate('document.querySelector(".band details:nth-of-type(2) summary").click()');
      await snap('support-journey');
      await go('/support/contact');
      await click('.draft button');
      await check('document.activeElement.matches("[aria-invalid=true]")');
      await snap('support-error');
      await evaluate('document.querySelector("select").selectedIndex=1;document.querySelector("[type=email]").value="demo@example.com";document.querySelector("textarea").value="Synthetic draft with sample details.";document.querySelector("textarea").dispatchEvent(new Event("input",{bubbles:true}));true');
      await click('.draft button');
      await check('document.querySelector("output").textContent.includes("Nothing was sent")');
      await snap('support-draft');
      console.log('Focused motion passed',width,stats);
    }
    await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    for(const path of ['/agency/','/store/','/support/','/docs/']){
      await go(path);
      await evaluate('document.querySelector(".switcher button:last-child,nav details summary").click()');
      await check('!document.getAnimations().some(a=>a.playState==="running")');
    }
    assert.deepEqual(browser.violations,[]);
    assert.ok(!browser.events.some(e=>/^([45]..|POST) /.test(e)));
    writeFileSync(folder+'../animation.json',JSON.stringify(metrics,null,2));
  } finally {browser.close();}
} finally {await site.close();}

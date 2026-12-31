import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { chrome } from '../scripts/identity-chrome.mjs';
import { local } from './local.mjs';
import console from 'node:console';

const root='.wrangler/km02c-final/after';
mkdirSync(root,{recursive:true});
const site=await local();
try {
  const browser=await chrome(mkdtempSync('.wrangler/km02c-final/qa-'),false,{origin:site.origin,storefront:true,resolver:'EXCLUDE 127.0.0.1'});
  try {
    const page=await browser.page();
    const {evaluate,cdp,go,click,wait}=page;
    const pages=[];
    for(const id of ['agency','store','docs','support']){
      const map=await (await globalThis.fetch(site.origin+'/'+id+'/sitemap.xml')).text();
      for(const [,path] of map.matchAll(/<loc>https:\/\/[^/]+(.*?)<\/loc>/g)) pages.push('/'+id+path);
    }
    assert.equal(pages.length,61);
    const metrics=[];
    const contrast=`[...document.querySelectorAll('.button,.btn-primary,.finder button,.draft button[type=button]')].filter(el=>el.offsetWidth>0).every(el=>{
      const style=getComputedStyle(el);
      const lum=value=>value.match(/[0-9]+/g).slice(0,3).map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
      const a=lum(style.color),b=lum(style.backgroundColor);
      return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5;
    })`;
    await cdp('Emulation.setScrollbarsHidden',{hidden:true});
    for(const width of [1440,390,320,768,1024]){
      await cdp('Emulation.setDeviceMetricsOverride',{width,height:width<600?844:940,mobile:width<600,deviceScaleFactor:1});
      const capture=['/agency/','/store/','/docs/','/support/','/agency/quote','/agency/portfolio/employment','/store/store','/store/resources/employment-lb-phone','/docs/products/employment-lb-phone','/support/contact'];
      for(const path of [1440,768,390].includes(width)?pages:capture){
        await go(path);
        await evaluate('document.fonts.ready.then(()=>true)');
        await wait('[...document.images].every(i=>i.loading==="lazy" || i.naturalWidth>0)');
        assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth && innerWidth==='+width+' && visualViewport.scale===1 && document.querySelectorAll("h1").length===1'),true,width+' '+path);
        assert.equal(await evaluate('localStorage.length+sessionStorage.length+document.cookie.length'),0);
        assert.equal(await evaluate('document.querySelectorAll("a[href*=checkout],a[href*=package],a[href*=account]").length'),0);
        if(path==='/store/') assert.ok(browser.events.includes('200 /store/n3x.webp'));
        if(path==='/store/') assert.ok(await evaluate('[...document.querySelectorAll(".card-body strong")].every(el=>el.offsetHeight<32)'));
        assert.ok(await evaluate(contrast),path+' button contrast');
        if(capture.includes(path)&&[390,768,1440].includes(width)){
          await evaluate('new Promise(resolve=>setTimeout(()=>resolve(true),document.querySelector(".night,.hero")?1030:690))');
          await evaluate('Promise.all([...document.images].map(i=>{i.loading="eager";return i.decode()})).then(()=>true)');
          if(/^\/[^/]+\/$/.test(path)){
            const timing=await evaluate('({loadMs:Math.round(performance.getEntriesByType("navigation")[0].loadEventEnd),bytes:performance.getEntriesByType("resource").reduce((a,b)=>a+b.encodedBodySize,0)})');
            metrics.push({path,width,...timing});
          }
          const {data}=await cdp('Page.captureScreenshot',{captureBeyondViewport:true});
          writeFileSync(root+'/'+path.slice(1).replaceAll('/','-').replace(/-$/,'')+'-'+width+'.png',Buffer.from(data,'base64'));
        }
      }
      await go('/agency/');
      const key=async (key,code)=>{for(const type of ['keyDown','keyUp']) await cdp('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code});};
      await key('Tab',9);
      assert.equal(await evaluate('document.activeElement.className'),'skip');
      if(width<941){
        await click('.menu');
        assert.ok(await evaluate('document.querySelector("#navigation").offsetHeight>0'));
        await key('Escape',27);
        assert.ok(await evaluate('!document.querySelector("#navigation").offsetHeight'));
      }
      await click('header .button');
      await wait('location.pathname==="/agency/quote" && document.querySelector(".draft button:enabled")!==null');
      assert.equal(await evaluate('document.querySelector(".draft").checkValidity()'),false);
      await evaluate('document.querySelector("select").selectedIndex=1;document.querySelector("[type=email]").value="demo@example.com";document.querySelector("textarea").value="Synthetic test of a sample project brief."');
      await click('.draft button');
      assert.match(await evaluate('document.querySelector("output").textContent'),/Nothing was sent/);
      await click('.draft button');
      assert.match(await evaluate('document.querySelector("output").textContent'),/paused/);
      await go('/docs/');
      await page.fill('q','payday');
      await click('.finder button');
      await wait('location.pathname==="/docs/search" && !!document.querySelector("a.card[href*=troubleshooting]")');
      await go('/store/store');
      await page.fill('q','Backitems');
      await click('form button');
      await wait('location.search.includes("Backitems") && document.querySelectorAll(".results article").length===1');
      await click('.results a');
      await wait('location.pathname==="/store/resources/devyn-backitems"');
      await click('a[href="/docs/products/devyn-backitems"]');
      await wait('location.pathname==="/docs/products/devyn-backitems"');
      await go('/store/');
      await click('.quick');
      await wait('document.activeElement===document.querySelector("dialog input")');
      await key('Escape',27);
      await wait('!document.querySelector("dialog").open');
      await go('/support/faq');
      await evaluate('document.querySelector(".copy details summary").click()');
      assert.ok(await evaluate('document.querySelector(".copy details").open'));
      await go('/docs/');
      if(width<=850) await evaluate('document.querySelector(".guide-toggle summary").click()');
      assert.ok(await evaluate('document.querySelector("aside nav").offsetHeight>0'));
      console.log('Chrome passed',width);
    }
    await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    for(const path of ['/agency/','/store/','/docs/','/support/']){
      await go(path);
      assert.equal(await evaluate('document.getAnimations().filter(a=>a.playState==="running").length'),0,path);
    }
    assert.deepEqual(browser.violations,[]);
    assert.ok(!browser.events.some(e=>/^([45]..|POST) /.test(e)),browser.events.filter(e=>/^[45].. /.test(e)).slice(0,6).join());
    writeFileSync('.wrangler/km02c-final/metrics.json',JSON.stringify(metrics,null,2));
  }finally{browser.close();}
}finally{await site.close()}

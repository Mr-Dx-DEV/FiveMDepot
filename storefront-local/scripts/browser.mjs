import assert from 'node:assert/strict';
import console from 'node:console';
import process from 'node:process';
import { mkdirSync,mkdtempSync } from 'node:fs';
import { resolve } from 'node:path';
import { chrome } from '../../scripts/identity-chrome.mjs';
import { local } from './local.mjs';
import inventory from '../inventory.json' with {type:'json'};

mkdirSync('.wrangler/storefront',{recursive:true});
const dir = mkdtempSync(resolve('.wrangler/storefront/qa-'));
const review = process.argv.includes('--review');
const details = review ? inventory.categories.flatMap(c=>c.products)
  .sort((a,b)=>(b.title?.length??0)-(a.title?.length??0)).slice(0,2)
  .map(p=>'/products/n3x-'+p.packageId) : [];
const site = await local(0,review);
try {
  const browser = await chrome(dir,false,{origin:site.origin,storefront:true,resolver:'EXCLUDE 127.0.0.1'});
  try {
    const page = await browser.page();
    for (const width of [390,1440,320]) {
      await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:width<600});
      for (const path of ['/','/store','/c/scripts','/c/props','/docs/product-details','/services','/contact',
        '/c/free-assets','/resources/employment-lb-phone','/resources/devyn-backitems',
        ...details]) {
        await page.go(path);
        assert.equal(await page.evaluate('document.querySelector(".mast .logo")?.textContent'),'N3X — A Kwelq Brand',browser.events.slice(-4).join(','));
        assert.equal(await page.evaluate('document.documentElement.scrollWidth<=innerWidth'),true,path+' overflow '+width);
        assert.equal(await page.evaluate("document.querySelectorAll('h1').length===1 && [...document.images].every(i=>i.naturalWidth>0)"),true,path);
        assert.equal(await page.evaluate("localStorage.length+sessionStorage.length+document.cookie.length"),0);
        assert.equal(await page.evaluate("document.querySelectorAll('a[href*=package],a[href*=checkout],a[href*=account]').length"),0);
        if(path==='/c/free-assets') assert.equal(await page.evaluate("document.querySelectorAll('.results article').length===2 && [...document.querySelectorAll('.results article')].every(a=>a.querySelector('h2').offsetWidth>=a.offsetWidth-55)"),true,'card title width');
        if(path.startsWith('/products/')) assert.equal(await page.evaluate("document.body.innerText.includes('Unavailable')"),true);
        if(width!==320) await page.screenshot((path.slice(1).replaceAll('/','-')||'home')+'-'+width);
      }
      await page.go('/');
      for (const type of ['keyDown','keyUp']) await page.cdp('Input.dispatchKeyEvent',{type,key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
      assert.equal(await page.evaluate('document.activeElement.className'),'skip');
      await page.go('/store');
      await page.evaluate("document.querySelector('input').focus();true");
      await page.evaluate("document.querySelector('select[name=framework]').value='qbox';true");
      await page.cdp('Input.insertText',{text:'phone'});
      for (const type of ['keyDown','keyUp']) await page.cdp('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',text:type==='keyDown'?'\r':'',windowsVirtualKeyCode:13});
      await page.wait("location.search.includes('q=phone') && document.readyState==='complete'");
      assert.equal(await page.evaluate("document.querySelector('input').value"),'phone');
      assert.equal(await page.evaluate("document.querySelector('select[name=framework]').value"),'qbox');
      assert.equal(await page.evaluate("document.querySelectorAll('.results article').length===1 && document.querySelector('.results').innerText.includes('Employment')"),true);
      console.log('Passed layout, keyboard, search and storage checks at',width);
    }
    assert.deepEqual(browser.violations,[]);
    assert.equal(browser.events.some(v=>/^(4|5)\d\d |^GET \/api/.test(v)),false);
    console.log('Screenshots',dir);
  } finally {browser.close();}
} finally {await site.close();}

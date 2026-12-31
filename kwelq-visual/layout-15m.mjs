/* global document,innerWidth,window,console,URL */
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import {Buffer} from 'node:buffer';
/* global Request,Response */
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';
import {read,digest,exactTree,sites} from './verify-15b.mjs';
const root=resolve(process.argv[2]);
const bytes=read(join(root,'release-manifest.json'));
assert.equal(digest(bytes),process.argv[3]);
const {candidate}=JSON.parse(bytes);
const base=join(root,'candidate');
exactTree(base,candidate);
const apps=new Map();
for(const host of Object.values(sites)){
  apps.set(host,(await import(pathToFileURL(join(base,host,'dist/index.js')).href)).default);
}
const browser=await playwright.chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND','--no-proxy-server'
]});
let layouts=0;
const issues=[];
try{
  const ctx=await browser.newContext({serviceWorkers:'block'});
  await ctx.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(!apps.has(url.host)||route.request().method()!=='GET'){
      issues.push('blocked browser request');return route.abort();
    }
    const res=await apps.get(url.host).fetch(new Request(url),{ASSETS:{fetch(req){
      const path=new URL(req.url).pathname;
      const key=url.host+'/dist/assets'+path;
      assert.ok(Object.hasOwn(candidate,key));
      const type={css:'text/css',js:'text/javascript',woff2:'font/woff2',webp:'image/webp'}[path.split('.').pop()];
      return new Response(read(join(base,key)),{headers:{'content-type':type}});
    }}});
    if(!res.ok)issues.push([url.pathname,res.status]);
    await route.fulfill({body:Buffer.from(await res.arrayBuffer()),status:res.status,headers:Object.fromEntries(res.headers)});
  });
  const page=await ctx.newPage();
  page.on('pageerror',()=>issues.push('script error'));
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:850});
    await page.emulateMedia({reducedMotion:width===320?'reduce':'no-preference',colorScheme:width===390?'dark':'light'});
    for(const host of Object.values(sites)){
      for(const path of host===sites.agency?['/','/privacy','/legal','/terms','/contact']:['/']){
        await page.goto('https://'+host+path);
        const result=await page.evaluate(async()=>{
          await document.fonts.ready;
          const links=Array.from(document.querySelectorAll('footer .fine a'));
          return {overflow:document.documentElement.scrollWidth-innerWidth,
            bad:links.filter(a=>!a.offsetWidth||a.getBoundingClientRect().right>innerWidth+1).length,
            heading:!!document.querySelector('h1'),disabled:[...document.querySelectorAll('.kq-application input,.kq-application textarea,.kq-application select')].every(el=>el.matches(':disabled')),
            brand:!!document.querySelector('header .brand .kq-monogram'),motion:!!window.matchMedia('(prefers-reduced-motion: reduce)').matches};
        });
        if(result.overflow>1||result.bad||!result.heading||!result.disabled||!result.brand||result.motion!==(width===320))issues.push([width,host,path,result]);
        layouts++;
      }
    }
  }
  await page.locator('footer .fine a[href="https://kwelq.com/privacy"]').click();
  await page.waitForURL('https://kwelq.com/privacy');
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('a[href="#main"]').first().evaluate(el=>document.activeElement===el));
  console.log({layouts,issues});
  assert.equal(issues.length,0);
}finally{await browser.close()}

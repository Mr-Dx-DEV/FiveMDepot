/* global URL, document, innerWidth */
import playwright from '../../.wrangler/p3qa/node_modules/playwright-core/index.js';
import assert from 'node:assert/strict';
import console from 'node:console';
import {json,write,dump} from './common.mjs';
const base='http://127.0.0.1:8861';
const pages=Object.entries(json('.wrangler/km03-refresh/baseline/input/files.json')).filter(([n,m])=>m.mime==='text/html'&&!n.startsWith('admin/')&&!n.endsWith('/404.html')).map(([n])=>'/'+n);
assert.equal(pages.length,127);
const browser=await playwright.chromium.launch({channel:'chrome',args:['--disable-background-networking','--no-first-run']});
const checks=[],issues=[];
try{
 for(const width of [390,1440]){
  const p=await browser.newPage({viewport:{width,height:900},hasTouch:width===390,reducedMotion:width===390?'reduce':'no-preference'});
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin===base)return r.continue();
   issues.push([width,'outside',u.hostname]);return r.abort();
  });
  p.on('pageerror',()=>issues.push([width,'script',new URL(p.url()).pathname]));
  for(const route of pages){
   const res=await p.goto(base+route,{waitUntil:'load',timeout:20000});
   const overflow=await p.evaluate(async()=>{await document.fonts.ready;return document.documentElement.scrollWidth-innerWidth});
   const check={width,route,status:res.status(),overflow};
   if(res.status()!==200||overflow>1||!(await p.title())||new URL(p.url()).pathname!==route||!res.headers()['x-robots-tag']?.includes('noindex'))issues.push(check);
   checks.push(check);
  }
  await p.close();
  console.log(width,checks.length,issues.length);
 }
}finally{await browser.close();write('../delivery/managed.json',dump({checks,issues}))}
assert.equal(issues.length,0);

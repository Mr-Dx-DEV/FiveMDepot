/* global document, window, Request, Response, localStorage, innerWidth, getComputedStyle */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import {URL} from 'node:url';
import console from 'node:console';
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';
import {candidate} from '../apps/build.mjs';
import {local} from './local.mjs';

const browser=await playwright.chromium.launch({channel:'chrome',headless:true,
  args:['--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1']});
const server=await local(8868);
const errors=[];
const engine=readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8');
let checks=0,axeRuns=0;
try {
  for(const site of ['agency','store','docs','support']){
    const files=await candidate(site);
    const {origin}=JSON.parse(readFileSync('apps/'+site+'/app.json','utf8'));
    const app=(await import('data:text/javascript;base64,'+Buffer.from(files.get('index.js')).toString('base64'))).default;
    const ASSETS={fetch(req){
      const path=new URL(req.url).pathname;
      const type={css:'text/css',js:'text/javascript',webp:'image/webp',woff2:'font/woff2',jpg:'image/jpeg'}[path.split('.').pop()];
      return new Response(files.get('assets'+path),{headers:{'Content-Type':type}});
    }};
    for (const draft of [false,true]) {
      const prefix=draft?server.origin:'http://127.0.0.1:8869';
      const p=await browser.newPage({colorScheme:'dark',reducedMotion:'reduce',serviceWorkers:'block'});
      p.setDefaultTimeout(3500);
      p.on('pageerror',e=>errors.push([site,draft,e.message.slice(0,100)]));
      await p.route('**/*',async route=>{
        const url=new URL(route.request().url());
        if(url.origin!==prefix){errors.push('Blocked outside request');return route.abort()}
        if(draft)return route.continue();
        const r=await app.fetch(new Request(origin+url.pathname+url.search),{ASSETS});
        if(r.status!==200)errors.push([site,r.status,url.pathname]);
        return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:Buffer.from(await r.arrayBuffer())});
      });
      await p.goto(prefix+(draft?'/'+site+'/':'/'));
      const toggle=p.getByRole('switch',{name:'Dark mode'});
      const mode=async dark=>{
        await p.waitForFunction(dark=>document.documentElement.dataset.appearance===(dark?'dark':'light'),dark);
        assert.equal(await toggle.getAttribute('aria-checked'),String(dark));
      };
      await mode(true);
      await p.emulateMedia({colorScheme:'light'});
      await mode(false);
      assert.equal(await p.evaluate(()=>localStorage.length),0);
      await toggle.focus();
      await p.keyboard.press('Space');
      await mode(true);
      assert.ok(await toggle.evaluate(e=>e.matches(':focus-visible')&&parseFloat(getComputedStyle(e).outlineWidth)>=3));
      await p.reload();
      await mode(true);
      {
        assert.equal(await p.locator('header .kq-monogram').count(),1);
        assert.equal(await p.locator('.kq-banner').count(),Number(['agency','store'].includes(site)));
        assert.equal(await p.evaluate(()=>document.getAnimations().filter(a=>/^kq-/.test(a.animationName)).length),0);
      }
      for (const dark of [true,false]) {
        if(!dark) {
          await toggle.focus();
          await p.keyboard.press('Enter');
          await mode(false);
          await p.emulateMedia({colorScheme:'dark'});
          await p.reload();
          await mode(false);
        }
        await p.evaluate(()=>document.fonts.ready);
        for (const width of [320,360,375,390,480,481,600,768,940,941,1024,1161,1440]) {
          await p.setViewportSize({width,height:900});
          const problem=await p.evaluate(()=>{
            const rect=e=>e.getBoundingClientRect();
            const els=[...document.querySelectorAll('.bar .brand,.bar .tools,.bar .menu,.bar #navigation')].filter(e=>rect(e).width).sort((a,b)=>rect(a).x-rect(b).x);
            const bad=els.some((e,i)=>rect(e).right>innerWidth+1 || i&&rect(e).left<rect(els[i-1]).right-1 || e.scrollWidth>e.clientWidth+2);
            const b=rect(document.querySelector('.kq-theme'));
            return [bad,document.documentElement.scrollWidth>innerWidth,b.left<innerWidth*.32||b.width<32||b.top<0||b.bottom>100];
          });
          if(problem.some(Boolean))errors.push([site,draft,dark,width,problem]);
          checks++;
        }
        await p.evaluate(engine+'\n;void 0;');
        const issues=await p.evaluate(async()=>{
          const report=await window.axe.run(document,{runOnly:{type:'rule',values:['color-contrast']}});
          return report.violations.flatMap(v=>v.nodes.map(n=>[n.target.join(' '),n.any[0]?.data?.contrastRatio]));
        });
        axeRuns++;
        if(issues.length)errors.push([site,draft,dark,'contrast',issues.slice(0,8)]);
      }
      await p.close();
    }
  }
  console.log(JSON.stringify({checks,axeRuns,errors}));
  assert.equal(errors.length,0);
} finally {await browser.close();server.close()}

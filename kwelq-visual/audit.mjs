/* global document, window, performance, PerformanceObserver, axe */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {URL} from 'node:url';
import console from 'node:console';
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';
import {local} from './target.mjs';

const engine = readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8');
const browser = await playwright.chromium.launch({channel:'chrome',headless:true,
  args:['--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1']});
const server = await local(8867);
const errors = [];
try {
  for (const width of [390,1440]) {
    const page = await browser.newPage({viewport:{width,height:1000},serviceWorkers:'block',
      reducedMotion:width===390?'reduce':'no-preference'});
    await page.route('**/*',route=>{
      if (new URL(route.request().url()).origin===server.origin) return route.continue();
      errors.push('Outside request blocked');
      return route.abort();
    });
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.sample = {paintMs:0,shift:0};
      for (const type of ['largest-contentful-paint','layout-shift']) {
        new PerformanceObserver(list=>{
          for (const entry of list.getEntries()) {
            if (type==='largest-contentful-paint') window.sample.paintMs = entry.startTime;
            else if (!entry.hadRecentInput) window.sample.shift += entry.value;
          }
        }).observe({type,buffered:true});
      }
    });
    for (const path of ['agency/','store/','agency/services','agency/quote','agency/contact','store/free/fivem','store/free/redm','docs/','docs/troubleshooting','docs/search?q=crash','support/','support/faq','support/contact','support/products']) {
      const response = await page.goto(server.origin+'/'+path);
      assert.equal(response.status(),200);
      await page.evaluate(()=>document.fonts.ready);
      // Fixed observation window. These samples are local diagnostics, never field metrics.
      await page.waitForTimeout(path.endsWith('/') ? 1400 : 500);
      const metrics = await page.evaluate(()=>{
        const entries = [...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')];
        return {...window.sample,requests:entries.length,bytes:entries.reduce((n,e)=>n+e.encodedBodySize,0)};
      });
      await page.evaluate(engine+'\n;void 0;');
      const results = await page.evaluate(async()=>{
        const tags = ['wcag2a','wcag2aa','wcag21aa','wcag22aa'];
        const result = await axe.run(document,{runOnly:{type:'tag',values:tags}});
        return {violations:result.violations.map(v=>v.id),manual:result.incomplete.map(v=>v.id)};
      });
      if (results.violations.length) errors.push([width,path,results.violations]);
      console.log(width,path,JSON.stringify({...metrics,...results}));
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  await server.close();
}

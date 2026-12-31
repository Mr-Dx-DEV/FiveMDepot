/* global document,window,innerWidth */
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import console from 'node:console';
import assert from 'node:assert/strict';
import {chrome} from '../kwelq-admin/enquiry-local.mjs';

const root=pathToFileURL('kwelq-visual/gallery-12/').href;
const engine=readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8');
const browser=await chrome(),seen=new Set(),issues=[];
try{
  const page=await browser.newPage({serviceWorkers:'block',acceptDownloads:false});
  await page.context().route('**/*',r=>{
    if(r.request().url().startsWith(root))return r.continue();
    issues.push('Unexpected request');return r.abort();
  });
  page.on('pageerror',()=>issues.push('Gallery script error'));
  await page.goto(root+'index.html');
  await page.evaluate(engine+'\n;void 0;');
  async function choose(button){
    await button.focus();
    await page.keyboard.press('Enter');
    assert.equal(await button.getAttribute('aria-pressed'),'true');
  }
  for(const theme of ['light','dark']){
    await page.emulateMedia({colorScheme:theme,reducedMotion:'reduce'});
    await choose(page.locator('[data-theme='+theme+']'));
    for(const width of [1440,390]){
      await page.setViewportSize({width:width===390?320:1440,height:900});
      await choose(page.locator('[data-size="'+width+'"]'));
      for(const view of await page.locator('nav button').all()){
        const key=await view.getAttribute('data-view');
        await choose(view);
        const urls=await page.evaluate(async()=>{
          await Promise.all([...document.images].map(img=>img.decode()));
          return [...document.images].map(img=>[img.src,img.parentElement.href,img.naturalWidth,img.naturalHeight]);
        });
        assert.equal(urls.length,2);
        for(const [i,[src,link,w,h]] of urls.entries()){
          assert.equal(src,root+(i?'after/':'before/')+key+'-'+width+'-'+theme+'.jpg');
          assert.equal(src,link);assert.equal(w,width);assert.equal(h,width===390?844:940);
          seen.add(src);
        }
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      const result=await page.evaluate(async()=>(await window.axe.run(document,{runOnly:{
        type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']
      }})).violations.map(v=>v.id));
      issues.push(...result);
    }
  }
  assert.equal(seen.size,64);assert.deepEqual(issues,[]);
  console.log({images:seen.size,comparisons:seen.size/2,scans:4,issues:issues.length});
}finally{await browser.close()}

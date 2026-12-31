/* global fetch, URL, window, document, innerWidth, scrollTo */
(async()=>{
const {default:assert}=await import('node:assert/strict'),{default:fs}=await import('node:fs');
const {default:{chromium}}=await import('../../.wrangler/p3qa/node_modules/playwright-core/index.js');
 const desk='http://127.0.0.1:8851',web='http://127.0.0.1:8861',out='../delivery/';
 const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--no-first-run']});
 const result={};
 try{
  for(const width of [360,768,1366]){
   const page=await b.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
   await page.route('**/*',r=>new URL(r.request().url()).origin===desk?r.continue():r.abort());
   assert.equal((await page.goto(desk)).status(),200);
   await page.evaluate(fs.readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8'));
   assert.equal(await page.locator('summary').count(),20);
   const row=page.locator('summary').first();
   await row.focus();await page.keyboard.press('Enter');assert.equal(await page.locator('details[open]').count(),1);
   const issues=await page.evaluate(async()=> (await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>v.id));
   assert.deepEqual(issues,[]);
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   assert.equal(overflow,0);result[width]={overflow,issues};
   await page.keyboard.press('Enter');await page.evaluate(()=>scrollTo(0,0));
   await page.screenshot({path:out+'desk-'+width+'.png'});
   if(width===1366)for(const link of new Set(await page.locator('a').evaluateAll(a=>a.map(x=>x.href)))){
    assert.equal(new URL(link).hostname,'127.0.0.1');
    const r=await fetch(link,{redirect:'manual'});assert.equal(r.status,200,link);
    assert.match(r.headers.get('cache-control'),/no-store/);
    await r.arrayBuffer();
   }
   await page.close();
  }
  const moves={'/docs':'/docs/','/docs/product-details':'/docs/compatibility','/compatibility':'/support/','/contact':'/support/','/support':'/support/','/services':'/agency/services/games','/server-packs':'/store/c/server-packs'};
  for(const [from,to] of Object.entries(moves)){
   for(const method of ['GET','HEAD']){
    const r=await fetch(web+'/store'+from+'?ref=old',{redirect:'manual',method});
    assert.equal(r.status,301);assert.equal(r.headers.get('location'),to);
   }
   assert.equal((await fetch(web+to,{redirect:'manual'})).status,200,to);
  }
  assert.equal((await fetch(desk+'/owner.key')).status,404);
  assert.equal((await fetch('http://127.0.0.1:8860/api/view?site=docs')).status,401);
  result.aliases=14;result.links=true;result.denied=true;
  fs.writeFileSync(out+'dashboard.json',JSON.stringify(result,null,2));
 }finally{await b.close()}
})();

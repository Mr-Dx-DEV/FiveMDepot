/* global document, getComputedStyle, axe, window */
// Revisit Prompt 12's indeterminate axe results in the source-backed local preview.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import console from 'node:console';
import process from 'node:process';
import {URL} from 'node:url';
import sharp from 'sharp';
import {local} from '../apps/local.mjs';
import {chrome} from '../kwelq-admin/enquiry-local.mjs';

const samples=JSON.parse(readFileSync('kwelq-visual/gallery-12/audit.json','utf8')).samples;
const engine=readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8');
const errors=[],results=[];
const server=await local(0);
const browser=await chrome();
const linear=Array.from({length:256},(_,i)=>i/255<=.04045?i/3294.6:((i/255+.055)/1.055)**2.4);
const lum=(r,g,b)=>.2126*linear[r]+.7152*linear[g]+.0722*linear[b]+.05;

async function ranges(){
  const report=await axe.run(document,{elementRef:true,runOnly:{type:'rule',values:['color-contrast']}});
  const ctx=document.createElement('canvas').getContext('2d');
  window.targets=report.incomplete.flatMap(rule=>rule.nodes);
  const items=window.targets.map(node=>{
    const el=node.element;
    const style=getComputedStyle(el);
    const ranges=[];
    for(const child of el.childNodes){
      if(child.nodeType!==3||!child.textContent.trim())continue;
      const range=document.createRange();
      range.selectNodeContents(child);
      ranges.push(...range.getClientRects());
    }
    const rects=(ranges.length?ranges:[el.getBoundingClientRect()]).map(r=>[r.left,r.top,r.right,r.bottom]);
    ctx.clearRect(0,0,1,1);
    ctx.fillStyle=style.webkitTextFillColor;
    ctx.fillRect(0,0,1,1);
    const color=[...ctx.getImageData(0,0,1,1).data];
    let opacity=color[3]/255;
    for(let p=el;p;p=p.parentElement)opacity*=Number(getComputedStyle(p).opacity);
    const size=parseFloat(style.fontSize);
    return {target:node.target.join(' '),color,opacity,rects,
      required:size>=24||(size>=56/3&&Number(style.fontWeight)>=700)?3:4.5};
  });
  return {items,violations:report.violations.flatMap(r=>r.nodes.map(n=>n.target))};
}

async function measure(page,path,width,theme,motion,expected){
  const res=await page.goto(server.origin+'/'+path);
  assert.equal(res.status(),200);
  await page.evaluate(()=>document.fonts.ready);
  if(motion==='no-preference'){
    await page.waitForTimeout(path.endsWith('/')?1400:500);
    // Pause CSS and Web Animations for the pair of screenshots.
    await page.evaluate(()=>{
      for(const animation of document.getAnimations())animation.pause();
    });
  }
  await page.evaluate(engine+'\n;void 0;');
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.appearance),theme);
  const {items,violations}=await page.evaluate(ranges);
  if(expected&&!items.length)errors.push([path,width,theme,'Expected indeterminate text targets']);
  if(violations.length)errors.push({path,width,theme,violations});
  if(items.length){
    const capture=async fill=>{
      if(fill)await page.evaluate(value=>{
        for(const {element} of window.targets)element.style.setProperty('-webkit-text-fill-color',value,'important');
      },fill);
      return sharp(await page.screenshot({fullPage:true})).removeAlpha().raw().toBuffer({resolveWithObject:true});
    };
    // Compare two identical layouts. Only sample background pixels directly under painted glyphs.
    const {data:paint,info}=await capture();
    const {data:bg}=await capture('transparent');
    assert.equal(bg.length,paint.length);
    for(const item of items){
      const {color,opacity,rects}=item;
      let min=Infinity,count=0;
      for(const [left,top,right,bottom] of rects){
        for(let y=Math.max(0,Math.floor(top));y<Math.min(bottom,info.height);y++){
          for(let x=Math.max(0,Math.floor(left));x<Math.min(right,info.width);x++){
            const i=(y*info.width+x)*3;
            if(Math.max(...[0,1,2].map(c=>Math.abs(paint[i+c]-bg[i+c])))<12)continue;
            const a=lum(...[0,1,2].map(c=>Math.round(color[c]*opacity+bg[i+c]*(1-opacity))));
            const b=lum(bg[i],bg[i+1],bg[i+2]);
            min=Math.min(min,Math.max(a/b,b/a));
            count++;
          }
        }
      }
      item.pixels=count;
      item.minimum=count?Math.floor(min*100)/100:null;
      delete item.rects;
      if(!count||min<item.required)errors.push([path,width,theme,item.target,item.minimum]);
    }
  }
  results.push({path,width,theme,motion,items,violations});
}
try{
  assert.equal(samples.length,28);
  assert.equal(samples.filter(s=>s.manual.includes('color-contrast')).length,26);
  for(const [width,motion] of [[390,'reduce'],[1440,'no-preference'],[1440,'reduce']]){
    await Promise.all(['light','dark'].map(async theme=>{
      const page=await browser.newPage({viewport:{width,height:1000},colorScheme:theme,reducedMotion:motion,serviceWorkers:'block'});
      await page.route('**/*',route=>{
        if(new URL(route.request().url()).origin===server.origin)return route.continue();
        errors.push('Outside request blocked');
        return route.abort();
      });
      page.on('pageerror',()=>errors.push('Page error'));
      for(const sample of samples.filter(s=>s.width===width))
        await measure(page,sample.path,width,theme,motion,sample.manual.includes('color-contrast'));
      await page.close();
    }));
  }
  results.sort((a,b)=>a.width-b.width||a.theme.localeCompare(b.theme)||a.motion.localeCompare(b.motion)||a.path.localeCompare(b.path));
  if(process.argv[2]){
    const rows=results.map(result=>JSON.stringify(result)).join(',\n');
    writeFileSync(process.argv[2],'{"results":[\n'+rows+'\n],"errors":'+JSON.stringify(errors)+'}\n',{flag:'wx'});
  }
  console.log({pages:results.length,targets:results.flatMap(r=>r.items).length,exceptions:errors.length});
  if(errors.length){console.log(JSON.stringify(errors.slice(0,20)));process.exitCode=1}
}finally{
  await browser.close();
  await server.close();
}

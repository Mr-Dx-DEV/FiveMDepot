// Render the individual in-memory candidates, never the old draft or a remote site.
/* global Request,Response,document,window,PerformanceObserver,performance,innerWidth */
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {Buffer} from 'node:buffer';
import {URL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import assert from 'node:assert/strict';
import {candidate} from '../apps/build.mjs';
import {chrome} from '../kwelq-admin/enquiry-local.mjs';
import {lab,ownerPage} from '../kwelq-admin/recruitment-local.mjs';

const mode=process.argv[2];
assert.match(mode??'',/^(before|after|check)$/);
const root='kwelq-visual/gallery-12/';
const folder=root+mode+'/';
if(mode!=='check'){
  mkdirSync(root,{recursive:true});
  mkdirSync(folder);
}
const views=[
  ['agency','agency','/'],['brief','agency','/quote'],['store','store','/store'],
  ['n3x','store','/'],['code','store','/'],['docs','docs','/'],['support','support','/'],['owner']
];
const builds=new Map(),problems=[],metrics=[];
for(const site of ['agency','store','docs','support']){
  const files=await candidate(site);
  const {origin}=JSON.parse(readFileSync('apps/'+site+'/app.json','utf8'));
  const app=(await import('data:text/javascript;base64,'+Buffer.from(files.get('index.js')).toString('base64'))).default;
  const ASSETS={fetch(req){
    const path=new URL(req.url).pathname;
    const type={css:'text/css',js:'text/javascript',webp:'image/webp',woff2:'font/woff2',jpg:'image/jpeg'}[path.split('.').pop()];
    return new Response(files.get('assets'+path),{headers:{'Content-Type':type}});
  }};
  builds.set(site,async route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.method()!=='GET'||url.origin!=='https://candidate.invalid'){
      problems.push('Unexpected request blocked');return route.abort();
    }
    const r=await app.fetch(new Request(origin+url.pathname+url.search),{ASSETS});
    if(r.status!==200)problems.push([site,r.status,url.pathname]);
    return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:Buffer.from(await r.arrayBuffer())});
  });
}
const browser=await chrome(),state=lab({seed:false});
const axe=readFileSync('.wrangler/preview-review/perf/node_modules/axe-core/axe.min.js','utf8');
let checks=0,scans=0,menus=0;
// Observe the server-rendered guide before releasing its deferred script.
async function guideLayout(width,javaScriptEnabled){
  const page=await browser.newPage({viewport:{width,height:1000},javaScriptEnabled,
    reducedMotion:'reduce',serviceWorkers:'block'});
  const handle=builds.get('docs');
  let signal;
  const pending=new Promise(resolve=>{signal=resolve});
  await page.route('**/*',route=>javaScriptEnabled&&route.request().url().endsWith('/site.js')?signal(route):handle(route));
  const loaded=page.goto('https://candidate.invalid/troubleshooting');
  if(javaScriptEnabled){
    const deferred=await pending;
    await page.locator('.guide-content').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const position=()=>page.locator('h1').evaluate(h=>h.getBoundingClientRect().top);
    const before=await position();
    await handle(deferred);await loaded;
    assert.equal(await position(),before);
    assert.equal(await page.locator('.guide-toggle').evaluate(e=>e.open),width>850);
  }else{
    await loaded;
    await page.locator('.guide-toggle summary').press('Enter');
    await page.locator('.guide-toggle [aria-current=page]').waitFor();
  }
  await page.context().close();
}
async function keyboardMenu(page,trigger,links,width){
  const control=page.locator(trigger);
  await control.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  const state=await page.locator(links).evaluateAll(nodes=>({
    focus:document.activeElement===nodes[0],
    visible:nodes.length>0&&nodes.every(el=>{
      const {left,right,width}=el.getBoundingClientRect();
      return el.checkVisibility()&&width>0&&left>=-1&&right<=innerWidth+1;
    })
  }));
  await page.keyboard.press('Escape');
  const returned=await control.evaluate(el=>document.activeElement===el);
  if(!returned||!state.focus||!state.visible)problems.push([await page.title(),trigger,width,state,returned]);
  menus++;
}
async function render([id,site,path],theme,motion){
  const capture=mode!=='check';
  const opts={colorScheme:theme,reducedMotion:motion,viewport:{width:1440,height:940},serviceWorkers:'block',acceptDownloads:false};
  const page=site?await browser.newPage(opts):await ownerPage(browser,state,opts,'/overview');
  page.setDefaultTimeout(5000);
  page.on('pageerror',()=>problems.push([id,'script error']));
  if(site)await page.context().route('**/*',builds.get(site));
  await page.addInitScript(()=>{
    window.vitals={paint:null,shifts:0};
    for(const type of ['largest-contentful-paint','layout-shift']){
      new PerformanceObserver(list=>{
        for(const entry of list.getEntries()){
          if(type==='largest-contentful-paint')window.vitals.paint=entry.startTime;
          else if(!entry.hadRecentInput)window.vitals.shifts+=entry.value;
        }
      }).observe({type,buffered:true});
    }
  });
  for(const width of capture?[1440,390]:[320,360,390,480,600,768,940,1024,1280,1440,1600,1920]){
    const height=width<600?844:940;
    await page.setViewportSize({width,height});
    if(capture||width===320){
      await page.goto(site?'https://candidate.invalid'+path:'https://owner.invalid/overview');
      await page.evaluate(()=>document.fonts.ready);
      if(!site)await page.locator('.tile').first().waitFor();
      if(id==='code'){
        await page.locator('[data-view="code"]').focus();
        await page.keyboard.press('Enter');
        await page.locator('.game-stage pre').waitFor();
      }
    }
    await page.evaluate(()=>new Promise(resolve=>window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>resolve()))));
    const issues=await page.evaluate(reduced=>{
      const bad=[];
      if(document.documentElement.scrollWidth>innerWidth)bad.push('overflow');
      for(const element of document.querySelectorAll('button,input,summary,textarea,select,header a,.tile')){
        const rect=element.getBoundingClientRect();
        if(element.checkVisibility()&&rect.width>1&&(rect.left< -1||rect.right>innerWidth+1))bad.push(element.tagName+'.'+element.className);
      }
      if(reduced&&document.getAnimations().some(a=>a.playState==='running'&&a.effect.getTiming().iterations===Infinity))bad.push('loop');
      return bad;
    },motion==='reduce');
    if(issues.length)problems.push([id,width,theme,motion,issues.slice(0,3)]);
    checks++;
    if(!capture&&site&&id!=='code'&&[320,768,1920].includes(width)){
      await keyboardMenu(page,'.launcher summary','.launcher .platforms a',width);
      if(width<=940)await keyboardMenu(page,'.bar .menu','#navigation a',width);
    }
    if(capture){
      if(id==='code')await page.locator('.game-stage').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await page.waitForTimeout(350);
      const sample=await page.evaluate(()=>{
        const entries=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')];
        return {...window.vitals,requests:entries.length,bytes:entries.reduce((sum,r)=>sum+r.encodedBodySize,0)};
      });
      metrics.push({id,width,theme,...sample});
      const bytes=await page.screenshot({type:'jpeg',quality:89,animations:'disabled'});
      writeFileSync(folder+id+'-'+width+'-'+theme+'.jpg',bytes,{flag:'wx'});
    }else if([390,1440].includes(width)&&motion==='reduce'){
      if(!await page.evaluate(()=>!!window.axe))await page.evaluate(axe+'\n;void 0;');
      const violations=await page.evaluate(async()=>(await window.axe.run(document,{
        runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}
      })).violations.map(v=>[v.id,v.nodes.map(n=>n.target).slice(0,3)]));
      scans++;
      if(violations.length)problems.push([id,width,theme,violations]);
    }
  }
  await page.context().close();
}
try{
  if(mode==='check')for(const width of [390,1440]){
    await guideLayout(width,true);
    await guideLayout(width,false);
  }
  for(const theme of ['light','dark'])for(const motion of mode==='check'?['reduce','no-preference']:['reduce']){
    for(let i=0;i<views.length;i+=2)await Promise.all(views.slice(i,i+2).map(view=>render(view,theme,motion)));
  }
  if(mode!=='check')writeFileSync(folder+'samples.json',JSON.stringify(metrics,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({checks,scans,menus,captures:metrics.length,problems:problems.length,examples:problems.slice(0,14)}));
  if(mode!=='before')assert.equal(problems.length,0);
}finally{state.inbox.close();await browser.close()}

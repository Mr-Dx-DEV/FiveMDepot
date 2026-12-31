// Local first-launch and package recovery exercise. No Wrangler, cloud bindings or HTTP clients.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {mkdirSync,mkdtempSync,writeFileSync,realpathSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import process from 'node:process';
import console from 'node:console';
import {URL} from 'node:url';
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare';
import {verifyClosedConfig} from '../apps/build.mjs';
import {digest,exactTree,read,sites} from './verify-15b.mjs';

const frozen=resolve(process.env.KWELQ_FROZEN_15D);
const raw=read(join(frozen,'release-manifest.json'));
assert.equal(digest(raw),'9534c3a28b25280123d9de530607d7dd8e770e567ae06eba546a75fe02817cc2');
const {candidate,publicationAuthorized,bindingNames,environmentNames,secretNames}=JSON.parse(raw.toString('utf8'));
assert.equal(publicationAuthorized,false);
assert.deepEqual([bindingNames,environmentNames,secretNames],[['ASSETS'],[],[]]);
assert.equal(Object.keys(candidate).length,35);
const totals={agency:16,store:34,docs:7,support:9};
const ids=Object.keys(totals);
const source=join(frozen,'candidate');
exactTree(source,candidate);
assert.equal(realpathSync.native('.wrangler'),resolve('.wrangler'));
const temp=mkdtempSync(resolve('.wrangler','prompt15j-recovery-'));
const start=new Date().toISOString();
function save(path,data){
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,data,{flag:'wx'});
}
function copy(from,name,files,breakStore=false){
  exactTree(from,files);
  const dir=join(temp,name);
  for(const file of Object.keys(files)){
    const bytes=read(join(from,file));
    assert.equal(digest(bytes),files[file]);
    save(join(dir,file),breakStore&&file==='store.kwelq.com/dist/sha256.json'?'{}\n':bytes);
  }
  return dir;
}
// Independent directories within one local custody boundary. Fallback only for this simulation.
const reserve=copy(source,'reserve',candidate);
const trial=copy(source,'trial',candidate);
const damaged=copy(source,'bad-manifest',candidate,true);
const closedFiles={}, closed=join(temp,'closed');
for(const [id,host] of Object.entries(sites)){
  const code='export default {fetch(){return new Response(null,{status:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Retry-After":"300"}})}}';
  const cfg=JSON.parse(read(join(reserve,host,'wrangler.jsonc')).toString('utf8'));
  verifyClosedConfig(id,JSON.stringify(cfg));
  const files={'dist/index.js':code,'wrangler.jsonc':JSON.stringify({name:cfg.name,compatibility_date:cfg.compatibility_date,
    main:'dist/index.js',workers_dev:false,preview_urls:false})};
  for(const [file,data] of Object.entries(files)){
    const path=host+'/'+file;
    save(join(closed,path),data);
    closedFiles[path]=digest(data);
  }
}
const safetyCopy=copy(closed,'closed-reserve',closedFiles);
const active=new Map();
const switches=[];
function select(folder,isClosed,targets=ids){
  // Preflight the entire package set before changing even one pointer.
  exactTree(folder,isClosed?closedFiles:candidate);
  for(const id of targets)active.set(id,{folder,isClosed});
  switches.push({version:basename(folder),hosts:targets});
}
let outbound=0;
const cached=new Map();
const snapshots=[];
async function inspect(label,expectedOpen){
  const urls=new Map(),links=new Set(),assets=new Map();
  let checks=0,crossHost=0,closedChecks=0;
  for(const id of ids){
    const host=sites[id],origin='https://'+host;
    const {folder,isClosed}=active.get(id);
    assert.equal(isClosed,!expectedOpen.includes(id));
    const root=join(folder,host);
    const cfg=JSON.parse(read(join(root,'wrangler.jsonc')).toString('utf8'));
    const files=new Map();
    if(!isClosed){
      verifyClosedConfig(id,JSON.stringify(cfg));
      const manifest=JSON.parse(read(join(root,'dist/sha256.json')).toString('utf8'));
      for(const [name,hash] of Object.entries(manifest)){
        assert.match(name,/^(index\.js|assets\/[a-z0-9][a-z0-9.-]*)$/);
        const data=read(join(root,'dist',name));
        assert.equal(digest(data),hash);
        assert.equal(candidate[host+'/dist/'+name],hash);
        if(name.startsWith('assets/'))files.set(name.slice(6),data);
      }
    }else assert.deepEqual(cfg,{name:'kwelq-'+id,compatibility_date:'2026-12-08',main:'dist/index.js',workers_dev:false,preview_urls:false});
    const script=read(join(root,'dist/index.js'));
    assert.equal(digest(script),(isClosed?closedFiles:candidate)[host+'/dist/index.js']);
    const mf=new Miniflare(convertV4MiniflareOptions({
      host:'127.0.0.1',port:0,compatibilityDate:cfg.compatibility_date,
      modules:[{type:'ESModule',path:'index.js',contents:script.toString()}],
      outboundService(){outbound++;return new Response(null,{status:403})},
      serviceBindings:isClosed?{}:{ASSETS:req=>{
        const url=new URL(req.url);
        const data=url.origin===origin&&files.get(url.pathname);
        const mime={js:'text/javascript',css:'text/css',webp:'image/webp',woff2:'font/woff2',txt:'text/plain'};
        return new Response(data||null,{status:data?200:404,
          headers:{'content-type':mime[url.pathname.split('.').pop()]??'application/octet-stream'}});
      }}
    }));
    async function get(path,status,method='GET'){
      const r=await mf.dispatchFetch(new URL(path,origin).href,{method,redirect:'manual'});
      assert.equal(r.status,status,label+' '+id+' '+method+' '+path);
      assert.equal(r.headers.get('cache-control'),'no-store');
      assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
      assert.ok(!r.headers.has('set-cookie'));
      if(!isClosed){
        assert.equal(r.headers.get('x-frame-options'),'DENY');
        assert.equal(r.headers.get('x-content-type-options'),'nosniff');
        assert.match(r.headers.get('content-security-policy')??'',/frame-ancestors 'none'/);
      }else closedChecks++;
      const body=Buffer.from(await r.arrayBuffer());
      if(isClosed||method==='HEAD')assert.equal(body.length,0);
      checks++;
      return {body,headers:r.headers};
    }
    try{
      if(isClosed){
        for(const path of new Set(['/','/site.css','/admin','/checkout','/api/enquiries',...(cached.get(host)??[])])){
          await get(path,503);
        }
        await get('/',503,'HEAD');
        await get('/api/enquiries',503,'POST');
        continue;
      }
      if(cached.has(host)) assert.deepEqual([...files.keys()],cached.get(host));
      cached.set(host,[...files.keys()]);
      for(const [path,data] of files){
        const blob=(await get(path,200)).body;
        assert.equal(digest(blob),digest(data));
        assets.set(origin+path,digest(blob));
      }
      const map=(await get('/sitemap.xml',200)).body.toString();
      const routes=Array.from(map.matchAll(/<loc>(.*?)<\/loc>/g),m=>m[1]);
      assert.equal(routes.length,totals[id]);
      for(const url of routes){
        assert.ok(url.startsWith(origin+'/')&&!urls.has(url));
        const html=(await get(url,200)).body.toString();
        assert.ok(html.includes('rel="canonical" href="'+url+'"'));
        assert.ok(!/href="[^"]*(checkout|\/api\/|n3x\.tebex|\/account|\/download|\/cart|\/admin|mailto:)|synthetic-demo|private_cv/i.test(html));
        urls.set(url,html);
        for(const [,href] of html.matchAll(/<a [^>]*?href="([^"]+)"/g)){
          const dest=new URL(href,url);
          if(['github.com','www.tebex.io'].includes(dest.host))continue;
          assert.ok(Object.values(sites).includes(dest.host)&&dest.protocol==='https:');
          if(dest.origin!==origin)crossHost++;
          if(href!=='#main')links.add(dest.href);
          else assert.ok(html.includes('id="main"'));
        }
        await get(url,200,'HEAD');
        await get(url,405,'POST');
      }
      for(const p of ['/admin','/account','/auth','/checkout','/api/v2/orders','/api/enquiries','/cv/1',
        '/.env','/wrangler.jsonc','/sha256.json','/index.js','/inventory.json','/assistant','/n3x.webp'])await get(p,404);
      for(const p of ['/enquiries','/api/applications','/api/reviews','/api/tickets','/api/meetings','/checkout'])await get(p,405,'POST');
      for(const alt of ['admin.kwelq.com','alternate.invalid','preview.kwelq.com','fivemdepot.com',...Object.values(sites)]){
        if(alt===host)continue;
        await get('https://'+alt+'/',404);
        await get('https://'+alt+'/site.css',404);
      }
      if(id==='agency')assert.equal((await get('https://www.kwelq.com/quote',301)).headers.get('location'),origin+'/quote');
    }finally{await mf.dispose()}
  }
  const unresolved=[];
  for(const href of links){
    const [url,fragment]=href.split('#');
    if(!urls.has(url)){unresolved.push(url);continue}
    if(fragment)assert.ok(urls.get(url).includes('id="'+fragment+'"'));
  }
  if(expectedOpen.length===4){
    assert.equal(urls.size,66);
    assert.equal(assets.size,23);
    assert.ok(crossHost>0);
    assert.equal(unresolved.length,0);
  }else if(expectedOpen.length){
    assert.ok(unresolved.length>0);
    assert.ok(unresolved.every(url=>['docs.kwelq.com','support.kwelq.com'].includes(new URL(url).host)));
  }
  assert.equal(outbound,0);
  snapshots.push({label,pages:urls.size,assets:assets.size,links:links.size,crossHost,unresolved:unresolved.length,checks,closedChecks});
  return {assets,urls:[...urls.keys()],links:[...links]};
}
select(closed,true);
await inspect('initial',[]);
assert.throws(()=>select(damaged,false),/Release digest mismatch/);
assert.equal(switches.length,1);
await inspect('rejected',[]);
const pair=['agency','store'];
select(trial,false,pair);
await inspect('partial',pair);
const partial=performance.now();
select(closed,true,pair);
await inspect('partial rollback',[]);
const partialMs=Math.round(performance.now()-partial);
select(trial,false);
const healthy=await inspect('all',ids);
// Simulate version history unavailable. Reconstruct both sets from the reserved copies.
const full=performance.now();
select(copy(safetyCopy,'closed-restored',closedFiles),true);
await inspect('closed from reserve',[]);
const closedMs=Math.round(performance.now()-full);
const recover=performance.now();
const restored=copy(reserve,'restored',candidate);
select(restored,false);
assert.deepEqual(await inspect('recovered',ids),healthy);
const recoverMs=Math.round(performance.now()-recover);
exactTree(restored,candidate);
select(closed,true);
await inspect('final closed',[]);
const report={start,end:new Date().toISOString(),folder:basename(temp),outbound,partialMs,closedMs,recoverMs,
  switches,snapshots,candidate,closedFiles};
save(join(temp,'results.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,switches:undefined,candidate:undefined,closedFiles:undefined}));

// Run from the clean export root after all five builds. No private inventory.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {URL} from 'node:url';
import console from 'node:console';
import {readFileSync} from 'node:fs';
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare';
import {createHash} from 'node:crypto';
import {screen} from './asset-policy.mjs';
import {checkPreview} from './check-preview.mjs';
import {check as verifyPackage} from './build.mjs';
for(const sample of ['ADMIN_'+'PASSWORD','DEFAULT_'+'ADMIN','NEXTAUTH_'+'SECRET',
  'RESEND_'+'API_KEY','DATABASE_'+'URL','DB_'+'USER']){
 assert.throws(()=>screen(sample+'=fixture','fixture'),/Private or unsupported content: fixture/);
}
for(const sample of ['INSERT INTO '+String.fromCharCode(96)+'users','mysql:'+'//example:test@invalid/',
  're_'+'x'.repeat(22),'sk_'+'test_'+'y'.repeat(18)]){
 assert.throws(()=>screen(sample,'fixture'),/Private or unsupported content: fixture/);
}
const urls=new Map(),links=new Set(),results={};
const digest=data=>createHash('sha256').update(data).digest('hex');
let outbound=0;
for(const [id,total] of Object.entries({agency:16,store:34,docs:7,support:9,preview:0})){
 // A self-consistent manifest alone cannot establish current source or configuration.
 await verifyPackage(id);
 const closed=id==='preview';
 const prefix=closed?'apps/':'apps/'+id+'/';
 const cfg=JSON.parse(readFileSync(prefix+(closed?'preview.jsonc':'wrangler.jsonc')));
 assert.equal(cfg.name,'kwelq-'+id);
 assert.equal(cfg.workers_dev,false);
 assert.equal(cfg.preview_urls,false);
 assert.equal(cfg.assets.run_worker_first,true);
 assert.equal(cfg.assets.directory,'dist/assets');
 assert.equal(cfg.main,'dist/index.js');
 assert.equal(cfg.build.command,'node apps/build.mjs verify '+id);
 assert.deepEqual(Object.keys(cfg).sort(),['assets','build','compatibility_date','main','name','preview_urls','workers_dev']);
 const dir=prefix+'dist/';
 const manifest=JSON.parse(readFileSync(dir+'sha256.json'));
 const files=new Map();
 for(const [name,hash] of Object.entries(manifest)){
  assert.match(name,/^(index\.js|assets\/[a-z0-9][a-z0-9.-]*)$/);
  const bytes=readFileSync(dir+name);
  assert.equal(digest(bytes),hash);
  files.set(name,bytes);
 }
 // Serve only files read from this package. No source or fallback directory.
 const createRuntime=(bindings={})=>new Miniflare(convertV4MiniflareOptions({
  bindings,
  host:'127.0.0.1',port:0,compatibilityDate:cfg.compatibility_date,
  modules:[{type:'ESModule',path:'index.js',contents:files.get('index.js').toString()}],
  outboundService(){outbound++;return new Response(null,{status:403})},
  serviceBindings:{ASSETS:req=>{
   const data=files.get('assets'+new URL(req.url).pathname);
   return new Response(data,{status:data?200:404,headers:{'Content-Type':'application/octet-stream'}});
  }}
 }));
 const mf=createRuntime();
 const base='https://'+(id==='agency'?'':id+'.')+'kwelq.com';
 let checked=0;
 async function check(path,expected,method='GET'){
  const r=await mf.dispatchFetch(new URL(path,base).href,{method,redirect:'manual'});
  assert.equal(r.status,expected,id+' '+path);
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.equal(r.headers.get('x-robots-tag'),'noindex, nofollow');
  assert(!r.headers.has('set-cookie'));
  checked++;
  return Buffer.from(await r.arrayBuffer());
 }
 try{
  for(const [f,data] of files)if(f.startsWith('assets/')){
   const body=await check(f.slice(6),closed?403:200);
   if(!closed)assert.equal(digest(body),digest(data));
  }
  if(closed){
   await checkPreview(createRuntime);
   for(const path of ['/','/agency/','/store/','/support/','/docs/','/store/resources/employment-lb-phone','/docs/site.js','/agency/site.css','/store/n3x.webp','/support/dm.woff2']){
    for(const method of ['GET','HEAD','POST'])assert.equal((await check(path,403,method)).length,0);
   }
  }else{
   const map=(await check('/sitemap.xml',200)).toString();
   const pages=Array.from(map.matchAll(/<loc>(.*?)<\/loc>/g),m=>m[1]);
   assert.equal(pages.length,total);
   for(const url of pages){
    assert(url.startsWith(base+'/')&&!urls.has(url));
    const page=(await check(url,200)).toString();
    urls.set(url,page);
    assert(page.includes('rel="canonical" href="'+url+'"'));
    assert.doesNotMatch(page,/href="[^"]*(?:checkout|\/api\/|n3x\.tebex|\/account|\/download|\/cart|\/admin|mailto:)|synthetic-demo/i);
    for(const [,h] of page.matchAll(/<a [^>]*?href="([^"]+)"/g)){
     const dest=new URL(h,url);
     if(h!=='#main'&&!['github.com','www.tebex.io'].includes(dest.host))links.add(dest.href);
    }
    await check(url,405,'POST');
   }
   const blocked=['/admin','/auth','/account','/checkout','/inventory.json','/api/v2/orders',
    '/images/products/cayo-perico-bridge-1.webp','/images/articles/account-and-security.webp',
    '/review-demo.html','/index.js','/sha256.json','/.dev.vars'];
   for(const p of blocked)await check(p,404);
  }
  results[id]={pages:total,checked};
 }finally{await mf.dispose()}
}
for(const link of links){
 const [url,fragment]=link.split('#');
 assert(urls.has(url),link);
 if(fragment)assert(urls.get(url).includes('id="'+fragment+'"'),link);
}
assert.equal(outbound,0);assert.equal(urls.size,66);
console.log(JSON.stringify({results,outbound,links:links.size}));

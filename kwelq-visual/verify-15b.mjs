// Read only a four-host candidate matching the pinned local checkpoint.
// Never run an unverified Worker or derive filesystem paths from its manifest.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,readdirSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {URL,pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {Miniflare,Response,convertV4MiniflareOptions} from 'miniflare';
import {screen} from '../apps/asset-policy.mjs';
import {verifyClosedConfig} from '../apps/build.mjs';

export const digest=data=>createHash('sha256').update(data).digest('hex');
export const sites={agency:'kwelq.com',store:'store.kwelq.com',docs:'docs.kwelq.com',support:'support.kwelq.com'};
const pages={agency:16,store:34,docs:7,support:9};
export function read(path){
  const st=lstatSync(path);
  if(!st.isFile()||st.nlink!==1||realpathSync.native(path)!==resolve(path))throw Error('Expected a regular, unlinked file');
  return readFileSync(path);
}
const raw=read('kwelq-visual/exports-15A.json');
export const checkpoint=digest(raw);
assert.equal(checkpoint,'518903c8ff2e90c8e9a9bbc4ef413da75b220dca5e2836f665037b7fc2651668');
export const prior=JSON.parse(raw.toString('utf8'));

// Compare exact names before opening any children. Unknown entries stay unread.
export function exactTree(base,files){
  const expected=new Map([['',new Set()]]);
  for(const name of Object.keys(files)){
    const parts=name.split('/');
    let prefix='';
    for(const [i,part] of parts.entries()){
      assert.ok(/^[a-zA-Z0-9_.-]+$/.test(part)&&part!=='.'&&part!=='..');
      expected.get(prefix).add(part);
      prefix=prefix?prefix+'/'+part:part;
      if(i<parts.length-1&&!expected.has(prefix))expected.set(prefix,new Set());
    }
  }
  for(const [dir,children] of expected){
    const folder=join(base,dir);
    assert.ok(lstatSync(folder).isDirectory()&&realpathSync.native(folder)===resolve(folder));
    const names=readdirSync(folder);
    if(names.length!==children.size||names.some(n=>!children.has(n)))throw Error('Unexpected or missing release entry');
  }
  for(const [path,hash] of Object.entries(files)){
    if(digest(read(join(base,path)))!==hash)throw Error('Release digest mismatch');
  }
}
export function expectedFiles(){
  const files={};
  for(const [id,host] of Object.entries(sites)){
    files[host+'/wrangler.jsonc']=prior.inputs['apps/'+id+'/wrangler.jsonc'];
    for(const [path,hash] of Object.entries(prior.verified[id].files))files[host+'/dist/'+path]=hash;
  }
  return files;
}
export async function verify(base){
  exactTree(base,expectedFiles());
  const urls=new Map(),links=new Set(),results={};
  let outbound=0;
  for(const [id,host] of Object.entries(sites)){
    const folder=join(base,host);
    const config=read(join(folder,'wrangler.jsonc')).toString();
    verifyClosedConfig(id,config);
    const files=new Map();
    for(const [path,hash] of Object.entries(prior.verified[id].files)){
      const bytes=read(join(folder,'dist',path));
      assert.equal(digest(bytes),hash);
      screen(bytes,path);
      files.set(path,bytes);
    }
    const {'sha256.json':manifestHash,...listed}=prior.verified[id].files;
    assert.equal(digest(files.get('sha256.json')),manifestHash);
    assert.deepEqual(JSON.parse(files.get('sha256.json')),listed);
    const origin='https://'+host;
    const mf=new Miniflare(convertV4MiniflareOptions({
      host:'127.0.0.1',port:0,compatibilityDate:JSON.parse(config).compatibility_date,
      modules:[{type:'ESModule',path:'index.js',contents:files.get('index.js').toString()}],
      outboundService(){outbound++;return new Response(null,{status:403})},
      serviceBindings:{ASSETS:req=>{
        const url=new URL(req.url);
        const data=url.origin===origin&&files.get('assets'+url.pathname);
        const mime={js:'text/javascript',css:'text/css',webp:'image/webp',woff2:'font/woff2',txt:'text/plain'};
        return new Response(data||null,{status:data?200:404,headers:{'content-type':mime[url.pathname.split('.').pop()]||'application/octet-stream'}});
      }}
    }));
    let checks=0;
    const check=async(path,status,method='GET')=>{
      const response=await mf.dispatchFetch(new URL(path,origin).href,{method,redirect:'manual'});
      assert.equal(response.status,status,host+' '+method+' '+path);
      assert.equal(response.headers.get('cache-control'),'no-store');
      assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow');
      assert.equal(response.headers.get('x-content-type-options'),'nosniff');
      assert.equal(response.headers.get('x-frame-options'),'DENY');
      assert.equal(response.headers.get('referrer-policy'),'no-referrer');
      assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/);
      assert.ok(!response.headers.has('set-cookie'));
      const bytes=Buffer.from(await response.arrayBuffer());
      if(method==='HEAD')assert.equal(bytes.length,0);
      checks++;
      return {bytes,headers:response.headers};
    };
    try{
      for(const [file,bytes] of files)if(file.startsWith('assets/')){
        assert.equal(digest((await check(file.slice(6),200)).bytes),digest(bytes));
      }
      const sitemap=(await check('/sitemap.xml',200)).bytes.toString();
      const routes=Array.from(sitemap.matchAll(/<loc>(.*?)<\/loc>/g),m=>m[1]);
      assert.equal(routes.length,pages[id]);
      for(const url of routes){
        assert.ok(url.startsWith(origin+'/')&&!urls.has(url));
        const html=(await check(url,200)).bytes.toString();
        assert.ok(html.includes('rel="canonical" href="'+url+'"'));
        assert.doesNotMatch(html,/href="[^"]*(?:checkout|\/api\/|n3x\.tebex|\/account|\/download|\/cart|\/admin|mailto:)|synthetic-demo|private_cv|TEST DATA/i);
        urls.set(url,html);
        for(const [,href] of html.matchAll(/<a [^>]*?href="([^"]+)"/g)){
          const dest=new URL(href,url);
          if(href!=='#main'&&!['github.com','www.tebex.io'].includes(dest.host))links.add(dest.href);
        }
        await check(url,200,'HEAD');
        await check(url,405,'POST');
      }
      for(const path of ['/admin','/auth','/account','/checkout','/inventory.json','/api/v2/orders',
        '/images/products/cayo-perico-bridge-1.webp','/images/articles/account-and-security.webp',
        '/review-demo.html','/index.js','/sha256.json','/.dev.vars','/.env','/wrangler.jsonc','/owner.js',
        '/cv/1','/api/enquiries','/assistant','/employment.webp','/n3x.webp','/hero-city.jpg','/backitems.webp'])
        await check(path,404);
      for(const other of ['admin.kwelq.com','preview.kwelq.com','fivemdepot.com','alternate.invalid']){
        await check('https://'+other+'/',404);
        await check('https://'+other+'/site.css',404);
      }
      for(const path of ['/enquiries','/api/reviews','/api/applications','/api/tickets','/api/meetings','/checkout'])
        await check(path,405,'POST');
      if(id==='agency')assert.equal((await check('https://www.kwelq.com/quote',301)).headers.get('location'),origin+'/quote');
      if(id==='docs'||id==='support'){
        await check('/search?q=project',200);
        await check('/search?q=a&q=b',400);
      }
      results[host]={checks,routes:routes.map(url=>new URL(url).pathname)};
    }finally{await mf.dispose()}
  }
  for(const link of links){
    const [url,fragment]=link.split('#');
    assert.ok(urls.has(url)&&(!fragment||urls.get(url).includes('id="'+fragment+'"')),'Unresolved link');
  }
  assert.equal(links.size,prior.counts.links);
  assert.equal(outbound,0);
  return {pages:urls.size,links:links.size,outbound,results,checks:Object.values(results).reduce((n,x)=>n+x.checks,0)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify(await verify(resolve(process.argv[2]))));
}

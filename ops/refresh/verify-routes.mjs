/* global Request,Response,URL */
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {Buffer} from 'node:buffer';
import console from 'node:console';
import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {Miniflare,convertV4MiniflareOptions,Response as MFResponse} from 'miniflare';
import {json,read,hosts,write,dump,sha} from './common.mjs';
const [dir,input,result]=process.argv.slice(2);
const list=json(input+'/files.json'),sites=Object.keys(hosts);
const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const now=Math.floor(Date.now()/1000),issuer='https://offline.cloudflareaccess.com';
function fixture(site,overrides={}){
 const trust={issuer,audience:site,reviewedAt:now-1,validUntil:now+900,keys:[{...publicKey.export({format:'jwk'}),kid:'offline',alg:'RS256'}]};
 const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const msg=encode({kid:'offline',alg:'RS256'})+'.'+encode({iss:issuer,aud:[site],exp:now+900,iat:now-1,type:'app',sub:'review',...overrides});
 return {trust,headers:{'Cf-Access-Jwt-Assertion':msg+'.'+sign('sha256',Buffer.from(msg),privateKey).toString('base64url')}};
}
const results={};let links=0;
for(const site of sites){
 const root=path.resolve(dir,site)+'/';
 const manifest=json(root+'manifest.json');
 await import(pathToFileURL(root+'verify.mjs').href);
 const worker=(await import(pathToFileURL(root+'worker.mjs').href)).default;
 const gated=['admin','preview'].includes(site),origin='https://'+hosts[site];
 const {trust,headers}=fixture(site);
 const assets=(req,Type=Response)=>{
  const key='assets'+new URL(req.url).pathname;
  assert(/^assets\/objects\/[a-f0-9]{64}\.bin$/.test(key));
  const bytes=fs.readFileSync(root+key);assert.equal(sha(bytes),manifest.files[key]);
  return new Type(bytes);
 };
 const env={ASSETS:{fetch:req=>assets(req)},ACCESS_TRUST:trust};
 const url=p=>origin+p;
 const get=(p,opts={},e=env)=>worker.fetch(new Request(url(p),{headers,...opts}),e);
 assert.equal((await worker.fetch(new Request('https://other.invalid/'),env)).status,403);
 if(gated){
  for(const h of [{},{'Cf-Access-Jwt-Assertion':'broken'},fixture(site,{exp:now-2}).headers,fixture(site,{aud:['wrong']}).headers,fixture(site,{iss:'wrong'}).headers,fixture(site,{type:'org'}).headers,fixture(site,{nbf:now+100}).headers]){
   assert.equal((await get('/',{headers:h})).status,403);
  }
  for(const t of [undefined,{...trust,validUntil:now},{...trust,keys:[]},{...trust,keys:trust.keys.concat(trust.keys)},{...trust,unknown:true}])assert.equal((await get('/',{},{...env,ACCESS_TRUST:t})).status,403);
 }
 if(site==='admin'){
  assert.equal((await get('/')).status,403);
  const allow={'X-Session-Active':'1','X-MFA':'1'};
  env.ADMIN_SERVICE={fetch:r=>{assert.equal(r.headers.get('X-Verified-Subject'),'review');return Response.json({ok:true})}};
  for(const v of [{},{...allow,'X-MFA':'0'},{...allow,'X-Session-Active':'0'},allow]){
   env.IDENTITY={fetch:()=>new Response(null,{status:204,headers:v})};
   assert.equal((await get('/api/view')).status,v===allow?200:403);
  }
  const post={method:'POST',headers:{...headers,Origin:origin,'Sec-Fetch-Site':'same-origin','Content-Length':'2'},body:'{}'};
  assert.equal((await get('/api/command',post)).status,403);
  post.headers['X-CSRF']='local';
  assert.equal((await get('/api/command',post)).status,200);
  assert.equal((await get('/api/account',post)).status,403);
  post.headers.Origin='https://other.invalid';assert.equal((await get('/api/command',post)).status,403);
  assert.equal((await get('/login')).status,404);
 }else{
  const prefix=site==='preview'?'/store':'';
  assert.equal((await get(prefix+'/__guide',{headers:{...headers,'X-Guide':'local','Sec-Fetch-Site':'same-origin'}})).status,204);
  assert.equal((await get(prefix+'/__guide')).status,403);
  const bound={...env,GUIDE:{fetch:()=>Response.json({data:{enabled:false}})}};
  assert.equal((await get(prefix+'/__guide',{headers:{...headers,'X-Guide':'local'}},bound)).status,403);
  assert.equal((await get(prefix+'/__guide',{headers:{...headers,'X-Guide':'local','Sec-Fetch-Site':'same-origin'}},bound)).status,200);
  assert.equal((await get(prefix+'/api/command')).status,404);
  assert.equal((await get(prefix+'/search?q=no-match-xyz')).status,200);
  assert((await (await get(prefix+'/search?q=no-match-xyz')).text()).includes('No matches'));
  assert.equal((await get(prefix+'/?stage=1')).status,404);
  assert.equal((await get(prefix+'/',{method:'POST'})).status,405);
  const home=await get(prefix+'/index.html');assert.equal(home.status,301);assert.equal(home.headers.get('location'),prefix+'/');
  if(site==='store'||site==='preview'){
   const old=await get(prefix+'/shop.html?c=script&search=demo');
   assert.equal(old.headers.get('location'),prefix+'/c/scripts?q=demo');
   assert.equal((await get(prefix+'/category?c=https://invalid.test')).status,404);
   assert.equal((await get(prefix+'/product?slug=held')).status,404);
   assert.equal((await get(prefix+'/free-resources')).headers.get('location'),prefix+'/c/free-assets');
  }
  if(site==='agency'){
   const redirect=await worker.fetch(new Request('https://www.kwelq.com/services?q=t'),env);
   assert.equal(redirect.status,301);assert.equal(redirect.headers.get('location'),origin+'/services?q=t');
  }
 }
 for(const p of ['/owner.key','/.env','/inventory.json','/admin/','/manifest.json','/hosting','/objects/'+Object.values(list)[0].hash+'.bin'])assert.equal((await get(p)).status,404,p);
 const keys=Object.keys(list).filter(k=>site==='preview'?!k.startsWith('admin/'):k.startsWith(site+'/'));
 let count=0;
 for(const key of keys){
  const p=site==='preview'?'/'+key:key.slice(site.length);
  const r=await get(p);assert.equal(r.status,key.endsWith('/404.html')?404:200,key);
  assert.equal(r.headers.get('cache-control'),'no-store');assert(r.headers.get('x-robots-tag').includes('noindex'));
  assert(r.headers.get('content-security-policy').includes("object-src 'none'"));
  if(gated)assert.equal((await get(p,{headers:{}})).status,403);
  if(list[key].mime!=='text/html'||key.endsWith('404.html'))continue;
  count++;const html=await r.text();
  for(const [,href] of html.matchAll(/\s(?:href|src|action)="([^"]+)"/g)){
   const to=new URL(href,url(p));
   if(!Object.values(hosts).includes(to.hostname))continue;
   const id=sites.find(s=>hosts[s]===to.hostname);
   const dest=id==='preview'?to.pathname.slice(1):id+to.pathname;
   assert(Object.hasOwn(list,dest),key+' -> '+dest);links++;
  }
 }
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,host:'127.0.0.1',port:0,compatibilityDate:'2026-12-08',script:read(root+'worker.mjs'),bindings:{ACCESS_TRUST:trust},serviceBindings:{ASSETS:req=>assets(req,MFResponse)},outboundService:()=>new MFResponse(null,{status:403})}));
 try{
  const p=site==='preview'?'/agency/':'/';
  const r=await mf.dispatchFetch(url(p),{headers,redirect:'manual'});
  assert.equal(r.status,site==='admin'?403:200,site);
  if(gated)assert.equal((await mf.dispatchFetch(url(p),{redirect:'manual'})).status,403);
 }finally{await mf.dispose()}
 results[site]={entries:keys.length,html:count,workerd:true};console.log(site,count);
}
assert.equal(results.preview.html,127);
write(result,dump({results,links}));console.log('Internal links',links);

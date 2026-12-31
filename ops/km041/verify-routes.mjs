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
import {authority} from './authority.mjs';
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
const results={};let links=0,aliasChecks=0;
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
  // Valid header and claims with a different signing key.
  const claim=headers['Cf-Access-Jwt-Assertion'].split('.').slice(0,2).join('.');
  const other=generateKeyPairSync('rsa',{modulusLength:2048});
  const wrong=claim+'.'+sign('sha256',Buffer.from(claim),other.privateKey).toString('base64url');
  assert.equal((await get('/',{headers:{'Cf-Access-Jwt-Assertion':wrong}})).status,403);
  assert.equal((await get('/',{headers:fixture(site==='admin'?'preview':'admin').headers})).status,403);
  for(const h of [{},{'Cf-Access-Jwt-Assertion':'broken'},fixture(site,{exp:now-2}).headers,fixture(site,{aud:['wrong']}).headers,fixture(site,{iss:'wrong'}).headers,fixture(site,{type:'org'}).headers,fixture(site,{nbf:now+100}).headers]){
   assert.equal((await get('/',{headers:h})).status,403);
  }
  for(const t of [undefined,{...trust,validUntil:now},{...trust,keys:[]},{...trust,keys:trust.keys.concat(trust.keys)},{...trust,unknown:true}])assert.equal((await get('/',{},{...env,ACCESS_TRUST:t})).status,403);
 }
 if(site==='admin'){
  assert.equal((await get('/')).status,403);
  const events=[];let clock=1000000;
  const sys=authority({clock:()=>clock,audit:x=>events.push(x)});
  const login=(role='Owner',workspaces=['agency'])=>sys.issue({role,subject:'review',mfaAt:clock,workspaces});
  await assert.rejects(login());
  sys.enable();env.IDENTITY=sys.binding;
  await assert.rejects(sys.issue({role:'Owner',subject:'review',workspaces:['agency'],mfaAt:0}));
  await assert.rejects(login('Store Manager',['docs']));
  const session=await login();const use=s=>({Cookie:s.cookie.split(';')[0]+'; other=excluded'});
  Object.assign(headers,use(session));
  let count=0;
  env.ADMIN_SERVICE=sys.service((s,d)=>{
   assert(s.sites.includes(d.site)||d.site==='admin');count++;return Response.json({ok:true});
  });
  const viewer='/api/view?site=agency';
  assert.equal((await get(viewer)).status,200);
  assert.equal((await get('/api/view?site=docs')).status,403);
  assert.equal((await get('/api/view?site=docs&site=agency')).status,403);
  for(const missing of ['X-Session-Active','X-MFA','X-Decision']){
   const id={fetch:async(...args)=>{const res=await sys.binding.fetch(...args);res.headers.delete(missing);return res}};
   assert.equal((await get(viewer,{},{...env,IDENTITY:id})).status,403);
  }
  const change=(s,csrf,body={},originValue=origin)=>{
   const text=JSON.stringify({op:'save',kind:'Page',site:'agency',...body});
   return {method:'POST',headers:{...headers,...use(s),Origin:originValue,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin','Content-Length':String(Buffer.byteLength(text)),...(csrf?{'X-CSRF':csrf}:{})},body:text};
  };
  const cmd='/api/command';
  for(const opt of [change(session),change(session,'a'.repeat(64)),change(session,session.csrf,{site:'docs'}),change(session,session.csrf,{},'https://other.invalid')]){
   assert.equal((await get(cmd,opt)).status,403);
  }
  assert.equal(count,1);
  const post=change(session,session.csrf);
  assert.equal((await get(cmd,post)).status,200);
  assert.equal((await get('/api/account',post)).status,403);
  assert.equal((await get('/login')).status,404);
  assert.equal((await get('/',{headers:{...use(session),...fixture('admin',{sub:'other'}).headers}})).status,403);
  let captured;
  const sink={fetch:async r=>{assert(!r.headers.has('Cookie')&&!r.headers.has('X-CSRF'));assert.equal(r.headers.get('X-Verified-Subject'),'review');captured=r.clone();return env.ADMIN_SERVICE.fetch(r)}};
  post.headers['X-Verified-Subject']='untrusted';post.headers['X-Site']='docs';
  assert.equal((await get(cmd,post,{...env,ADMIN_SERVICE:sink})).status,200);
  assert.equal((await env.ADMIN_SERVICE.fetch(captured)).status,403);
  const editor=await login('Content Editor');
  assert.equal((await get(cmd,change(editor,editor.csrf))).status,200);
  assert.equal((await get(cmd,change(editor,editor.csrf,{kind:'Assistant'}))).status,403);
  assert(sys.revoke(editor.id));assert.equal((await get(cmd,change(editor,editor.csrf))).status,403);
  const viewerOnly=await login('Read-only Auditor');
  assert.equal((await get(cmd,change(viewerOnly,viewerOnly.csrf))).status,403);
  for(const [role,site,kind] of [['Administrator','agency','Page'],['Store Manager','store','Product'],['Documentation Editor','docs','Article'],['Support Agent','support','Ticket'],['Reviewer','agency','Review']]){
   const user=await login(role,[site]);
   const attempt=patch=>get(cmd,change(user,user.csrf,{site,kind,...patch}));
   assert.equal((await attempt({})).status,200);
   assert.equal((await attempt({site:site==='agency'?'support':'agency'})).status,403);
   assert.equal((await attempt({op:'backup'})).status,403);
   if(role!=='Administrator')assert.equal((await attempt({kind:'Assistant'})).status,403);
  }
  const burst=await login();const req={headers:{...headers,...use(burst)}};
  for(let i=0;i<120;i++)assert.equal((await get('/',req)).status,200);
  assert.equal((await get('/',req)).status,429);
  clock+=1800001;assert.equal((await get('/')).status,403);
  const keep=await login();
  for(let i=1;i<=15;i++){
   clock+=900000;
   assert.equal((await get('/',{headers:{...headers,...use(keep)}})).status,200);
  }
  clock+=900000;assert.equal((await get('/',{headers:{...headers,...use(keep)}})).status,403);
  const last=await login();sys.shutdown();
  assert.equal((await get('/',{headers:{...headers,...use(last)}})).status,403);
  assert(events.some(x=>x.action==='execute')&&events.some(x=>x.action==='revoke'));
  assert(!JSON.stringify(events).includes(session.csrf)&&!JSON.stringify(events).includes('review'));
  sys.enable();Object.assign(headers,use(await login()));
 }else{
  const prefix=site==='preview'?'/store':'';
  assert.equal((await get(prefix+'/__guide',{headers:{...headers,'X-Guide':'local','Sec-Fetch-Site':'same-origin'}})).status,204);
  assert.equal((await get(prefix+'/__guide')).status,403);
  const seen=new Set(),principals=new Set();
  const tab='10000000-0000-4000-8000-000000000000';
  const bound={...env,GUIDE:{fetch:req=>{
   const expected=site==='preview'?new URL(req.url).pathname.split('/')[1]:site;
   assert.equal(req.headers.get('X-Site'),expected);
   assert.equal(req.headers.get('cookie'),'__Host-kq_'+expected+'_'+sha(tab).slice(0,12)+'='+'a'.repeat(48));
   assert(!req.headers.has('Cf-Access-Jwt-Assertion'));
   const snap=req.headers.get('X-Snapshot');assert.match(snap,/^[0-9a-f]{64}$/);seen.add(snap);
   if(site==='preview')principals.add(req.headers.get('X-Guide-Principal'));
   return Response.json({data:{enabled:false}},{headers:{'Set-Cookie':'__Host-invalid=x; Secure; HttpOnly; Path=/; SameSite=Strict'}});
  }}};
  assert.equal((await get(prefix+'/__guide',{headers:{...headers,'X-Guide':'local'}},bound)).status,403);
  for(const id of site==='preview'?sites.slice(0,4):[site]){
   const url=(site==='preview'?'/'+id:'')+'/__guide';
   const h={...headers,'X-Guide':'local','X-Guide-Tab':tab,'Sec-Fetch-Site':'same-origin','X-Site':'admin',Cookie:'private=excluded; __Host-kq_'+id+'_'+sha(tab).slice(0,12)+'='+'a'.repeat(48)};
   const res=await get(url,{headers:h},bound);assert.equal(res.status,200);assert(!res.headers.get('Set-Cookie'));
   assert.equal((await get(url,{headers:h},{...bound,GUIDE_DISABLED:true})).status,204);
   assert.equal((await get(url,{headers:h},{...bound,GUIDE:{fetch:()=>new Response('html')}})).status,503);
  }
  assert.equal(seen.size,site==='preview'?4:1);if(site==='preview')assert.equal(principals.size,4);
  assert.equal((await get(prefix+'/api/command')).status,404);
  assert.equal((await get(prefix+'/search?q=no-match-xyz')).status,200);
  assert((await (await get(prefix+'/search?q=no-match-xyz')).text()).includes('No matches'));
  assert.equal((await get(prefix+'/?stage=1')).status,404);
  assert.equal((await get(prefix+'/',{method:'POST'})).status,405);
  const home=await get(prefix+'/index.html');assert.equal(home.status,301);assert.equal(home.headers.get('location'),prefix+'/');
  if(site==='store'||site==='preview'){
   const expected=[['/docs','docs','/'],['/docs/product-details','docs','/compatibility'],
    ['/compatibility','support','/'],['/contact','support','/'],['/support','support','/'],
    ['/services','agency','/services/games'],['/server-packs','store','/c/server-packs']];
   for(const [from,to,page] of expected){
    const dest=site==='preview'?'/'+to+page:to==='store'?page:'https://'+hosts[to]+page;
    assert(list[to+page]&&list[to+page].mime==='text/html');
    for(const method of ['GET','HEAD']){
     for(const suffix of ['','?next=https%3A%2F%2Fother.invalid&q=abc&q=2','/?ref=old']){
      const legacy=prefix+from+suffix;
      const redirect=await get(legacy,{method});
      assert.equal(redirect.status,301,legacy);assert.equal(redirect.headers.get('location'),dest);
      assert.equal((await redirect.text()).length,0);
      assert(!dest.includes('admin.')&&!dest.startsWith('//'));
      if(site==='preview')assert.equal((await get(legacy,{headers:{},method})).status,403);
      const hit=new URL(dest,origin);
      const end=site==='preview'||to==='store'?await get(dest,{method}):
       await (await import(pathToFileURL(path.resolve(dir,to,'worker.mjs')).href)).default.fetch(new Request(hit,{method}),{ASSETS:{fetch:r=>new Response(fs.readFileSync(path.resolve(dir,to,'assets'+new URL(r.url).pathname)))}});
      assert.equal(end.status,200,dest);assert.equal(end.headers.get('location'),null);aliasChecks++;
     }
    }
    assert.equal((await get(prefix+from,{method:'POST'})).status,405);
   }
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
assert.equal(aliasChecks,84);write(result,dump({results,links,aliasChecks}));console.log('Internal links',links);

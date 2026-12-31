/* global fetch */
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {Buffer} from 'node:buffer';
import {URL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import process from 'node:process';
import console from 'node:console';
import {build} from 'esbuild';
import {z} from 'zod';
import {runtime,local} from '../apps/local.mjs';
import {reviewItems} from '../apps/catalogue-review.mjs';
import {Hold} from '../kwelq-final/imports.mjs';
import {root,read,database,current,audit,seed,now} from './db.mjs';
import {github,recoverFeed,preserveFeed} from './sources.mjs';
import {bridge} from './bridge.mjs';
import {sessions} from './auth.mjs';
import {localMedia} from './media.mjs';
import {view,operate,check,see,validate} from './engine.mjs';
import {sites,can,active,pages} from './schema.mjs';
import {originals,themeOf,render,sheet,exposed,esc} from './render.mjs';

const test=process.argv.includes('--qa'),offset=test?10000:0,dir=root+(test?'qa/':'');
const host='127.0.0.1',origin=port=>'http://'+host+':'+(port+offset);
const {mf,db}=await database(resolve(dir+'d1')),desk=await bridge(db);
const base=await local(0,false,desk.closed),privateGate=randomUUID();
const worker=await build({stdin:{contents:`import {route} from './apps/route';export default {fetch(r,e){if(r.headers.get('x-local')!=='${privateGate}')return new Response(null,{status:403});return route(r,e)}}`,resolveDir:process.cwd()},bundle:true,define:{__N3X_DRAFTS__:JSON.stringify(reviewItems())},write:false,platform:'browser',format:'esm'});
const privateSite=await runtime('preview',worker.outputFiles[0].text,{},0,desk.review);
const defaults=await originals(base.origin);
await seed(db,defaults.rows);
const auth=sessions(db,dir),media=localMedia(dir);
const ctx={db,...defaults,inventory:desk.inventory,sessions:auth.list,media:media.data};
const assets=await build({entryPoints:['kwelq-admin/client.js'],bundle:true,platform:'browser',minify:true,write:false,define:{__PORT__:String(8841+offset)}});
const appJS=assets.outputFiles[0].contents,appCSS=read('kwelq-admin/admin.css'),appHTML=read('kwelq-admin/index.html');
const adminCSP="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; img-src 'self' blob:; font-src 'self'; media-src 'self' blob:; frame-src 'self' https://www.youtube-nocookie.com "+origin(8841)+"; form-action 'none'; frame-ancestors 'none'; object-src 'none'";
const previewCSP="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; media-src 'self'; frame-ancestors "+origin(8840)+"; base-uri 'none'; form-action 'self'";
let busy=false;
const staging=new Map();
async function body(req,upload=false){
 const parts=[];let size=0;
 for await(const chunk of req){size+=chunk.length;check(size<=(upload?24000000:2000000),'Request too large.');parts.push(chunk)}
 const bytes=Buffer.concat(parts);if(upload)return bytes;
 check(req.headers['content-type']==='application/json');
 return JSON.parse(bytes.toString('utf8'));
}
function respond(res,status,data='',mime='text/plain; charset=utf-8',headers={}){
 res.writeHead(status,{'Content-Type':mime,'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff','Permissions-Policy':'camera=(),microphone=(),geolocation=()','Content-Security-Policy':adminCSP,...headers});
 res.end(data);
}
async function managed(req,res,path,u,s){
 const match=path.match(/^\/(agency|store|docs|support)(\/.*)$/);
 if(!match)return respond(res,404);
 const [,site,sub]=match;
 const send=(data,mime='text/html; charset=utf-8')=>respond(res,200,data,mime,{'Content-Security-Policy':previewCSP});
 const snap=staging.get(u.searchParams.get('stage'));
 const rows=await current(db,site);
 if(snap&&snap.until>Date.now()&&s?.id===snap.session&&site===snap.record.site){
  const pos=rows.findIndex(x=>x.id===snap.record.id);
  if(pos>=0)rows[pos]=snap.record;else rows.push(snap.record);
 }
 const hidden=new Set();
 for(const target of Object.keys(sites)){
  const list=target===site?rows:await current(db,target);
  const offline=list.some(r=>r.kind==='Settings'&&active(r)&&!r.data.online);
  for(const r of list)if(pages.includes(r.kind)&&(offline||!active(r)))hidden.add('/'+target+r.data.path);
 }
 const productRows=await desk.inventory('docs',{role:'Owner'});
 for(const item of productRows.filter(x=>x.hidden&&x.approved)){
  const slug=item.id==='g-1495715048'?'employment-lb-phone':'devyn-backitems';
  hidden.add('/store/resources/'+slug);hidden.add('/docs/products/'+slug);if(slug==='employment-lb-phone')hidden.add('/agency/portfolio/employment');
 }
 if(rows.some(r=>r.kind==='Settings'&&active(r)&&!r.data.online))return respond(res,404);
 if(sub==='/backitems.webp'&&hidden.has('/store/resources/devyn-backitems')||sub==='/employment.webp'&&hidden.has('/store/resources/employment-lb-phone'))return respond(res,404);
 const theme=themeOf(rows);
 if(sub==='/robots.txt')return send('User-agent: *\nDisallow: /\n','text/plain');
 if(sub==='/sitemap.xml'){
  return send('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+exposed(rows).filter(r=>pages.includes(r.kind)&&!hidden.has('/'+site+r.data.path)).map(r=>'<url><loc>'+esc(origin(8841)+'/'+site+r.data.path)+'</loc></url>').join('')+'</urlset>','application/xml');
 }
 if(sub==='/__theme.css'){
  const id=theme?.backdrop;
  return send(sheet(theme)+(id&&rows.some(r=>r.id===id&&active(r))?'body{background-image:url("/'+site+'/__media/'+id+'");background-size:cover}':''),'text/css');
 }
 if(sub.startsWith('/__media/')){
  const r=rows.find(x=>x.kind==='Media'&&x.id===sub.slice(9)&&active(x)&&x.data.proof);
  if(!r)return respond(res,404);
  return send(...media.get(r.data.file,site));
 }
 if(sub==='/__controls.js')return send(read('kwelq-admin/controls.js'),'text/javascript');
 if(sub==='/site.js'){
  if(hidden.size||rows.some(x=>x.id.startsWith('block-')&&(!active(x)||x.data.replace)))return send('','text/javascript');
  const js=String(desk.closed.get('assets/site.js'));
  return send(theme?js.replace(/1150:3400/g,Math.round(+theme.density*11.5)+':'+Math.round(+theme.density*34)):js,'text/javascript');
 }
 if(/\.(?:woff2|jpg|webp|svg|css|png)$/.test(sub)){
  const result=await fetch(base.origin+path,{redirect:'manual'});
  if(!result.ok)return respond(res,404);
  return send(Buffer.from(await result.arrayBuffer()),result.headers.get('content-type'));
 }
 const result=render({...ctx,hidden},site,sub,rows,(u.searchParams.get('q')||'').slice(0,80));
 if(!result)return respond(res,404,'Page unavailable');
 if(result.redirect)return respond(res,302,'','text/plain',{Location:result.redirect});
 if(rows.some(r=>r.kind==='Settings'&&active(r)&&r.data.analytics==='Local counters only'))await db.prepare("INSERT INTO counter VALUES(?,?,'views',1) ON CONFLICT(site,day,metric) DO UPDATE SET n=n+1").bind(site,now().slice(0,10)).run();
 if(snap&&snap.until>Date.now()&&s?.id===snap.session){
  const key=u.searchParams.get('stage');
  result.html=result.html.replace('/__theme.css"', '/__theme.css?stage='+key+'"').replace('/site.js"', '/site.js?stage='+key+'"');
 }
 return send(result.html);
}
async function router(port,req,res){
 const h=req.headers,originURL=origin(port),send=(...args)=>respond(res,...args);
 const json=(data,status=200,headers={})=>send(status,JSON.stringify(status===200?{data}:{error:{message:data}}),'application/json',headers);
 if(h.host!==host+':'+(port+offset)||req.socket.remoteAddress!==host||!req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\'))return send(403);
 const u=new URL(req.url,originURL),path=u.pathname,post=req.method==='POST',s=auth.get(h);
 if(h['sec-fetch-site']==='cross-site'&&port===8840&&path!=='/')return send(403);
 if(!post&&req.method!=='GET')return send(405);
 if(post&&(h.origin!==originURL||h['sec-fetch-site']!=='same-origin'))return json('Origin denied',403);
 if(port===8841||port===8832)return post?send(405):managed(req,res,path,u,s);
 if(port===8834)return send(302,'','text/plain',{Location:origin(8840)+'/studio'});
 if(port===8833){
  if(!s||s.role!=='Owner'||post)return send(403);
  const result=await privateSite.dispatchFetch(originURL+req.url,{headers:{'x-local':privateGate},redirect:'manual'});
  return send(result.status,Buffer.from(await result.arrayBuffer()),result.headers.get('content-type')||'text/plain',{'Content-Security-Policy':previewCSP});
 }
 if(!post){
  if(path==='/')return send(200,appHTML,'text/html; charset=utf-8');
  if(path==='/panel.js')return send(200,appJS,'text/javascript');
  if(path==='/panel.css')return send(200,appCSS,'text/css');
  if(path==='/dm.woff2'||path==='/drive.woff2')return send(200,...desk.files.get(path));
  if(path==='/favicon.ico')return send(204);
  if(path==='/session')return json(s?{id:s.id,csrf:s.csrf,role:s.role,sites:s.sites}:null);
 }
 if(post&&path==='/login'){
  if(!auth.allow('login',20))return json('Try again in a minute.',429);
  const cookie=await auth.login(await body(req));return json({ok:true},200,{'Set-Cookie':cookie});
 }
 if(!s)return path==='/studio'?send(302,'','text/plain',{Location:'/#studio'}):json('Sign in required.',401);
 if(!auth.allow(s.id,600))return json('Rate limit reached.',429);
 if(path.startsWith('/api/')&&h['x-csrf']!==s.csrf)return json('Session check failed.',403);
 if(!post){
  if(path==='/api/view')return json(await view(ctx,s,u.searchParams.get('site')));
  if(path.startsWith('/file/')){
   const [, ,site,id]=path.split('/');
   check(see(s,site)&&can(s.role,site,'Media'));
   return send(200,...media.get(id,site));
  }
  if(s.role!=='Owner')return send(403);
  if(/^\/evidence\/(?:(?:product|theme|visibility|mobile)\.mp4|(?:product-overview|product-detail|theme-editor|history|mobile-library|mobile-dark)\.png)$/.test(path)){
   const bytes=readFileSync(root+path.slice(10));
   const mime=path.endsWith('.mp4')?'video/mp4':'image/png';
   const range=/^bytes=(\d+)-(\d*)$/.exec(h.range||'');
   const total=bytes.length;
   if(range){
    const start=Number(range[1]),end=Math.min(Number(range[2]||total-1),total-1);
    if(start>end)return send(416,'','text/plain',{'Content-Range':'bytes */'+total});
    return send(206,bytes.subarray(start,end+1),mime,{'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+total,'Content-Length':end-start+1});
   }
   return send(200,bytes,mime,{'Accept-Ranges':'bytes','Content-Length':total});
  }
  if(path==='/state'&&h['x-desk']===desk.nonce&&h['sec-fetch-site']==='same-origin')return json(await desk.state());
  if(desk.files.has(path))return send(200,...desk.files.get(path),{'Content-Security-Policy':adminCSP.replace("frame-ancestors 'none'","frame-ancestors 'self'")});
  return send(404);
 }
 if(busy)return json('A local write is running. Try again.',409);
 busy=true;
 try{
  if(path==='/action'){
   check(s.role==='Owner'&&h['x-desk']===desk.nonce);const bodyData=await body(req);
   if(bodyData.op==='import'&&bodyData.confirm)await preserveFeed(db,'creator');
   if(bodyData.op==='sync'&&!bodyData.dry)await preserveFeed(db,bodyData.scope);
   return json(await desk.action(bodyData));
  }
  check(path.startsWith('/api/'));
  if(path==='/api/upload'){
   const site=u.searchParams.get('site');check(see(s,site)&&can(s.role,site,'Media',true)&&auth.allow('up'+s.id,24));
   const result=await media.put(site,await body(req,true),h['content-type']);
   await audit(db,site,s.role,'Upload',result.id).run();return json(result);
  }
  const q=await body(req);
  if(path==='/api/github'){
   check(s.role==='Owner'&&auth.allow('github',4));return json(await github(db));
  }
  if(path==='/api/observations'){
   check(s.role==='Owner');
   const {key,dry}=z.strictObject({key:z.string().regex(/^(creator|headless)-[0-9]+$/),dry:z.boolean()}).parse(q);
   return json(await recoverFeed(db,key,dry));
  }
  if(path==='/api/account')return json(await auth.account(s,q));
  if(path==='/api/command')return json(await operate(ctx,s,q));
  if(path==='/api/preview'){
   const {site,kind,id,data}=z.strictObject({site:z.enum(Object.keys(sites)),kind:z.string(),id:z.string().regex(/^[a-zA-Z0-9_-]+$/),data:z.record(z.string(),z.unknown())}).parse(q);
   check(see(s,site)&&can(s.role,site,kind,true));
   const reference=(await current(db,site)).find(x=>x.id===id);
   check(!reference||reference.kind===kind);
   const record={site,kind,id,data:validate(kind,data),status:'Published',at:now()};
   const key=randomUUID();for(const [k,v] of staging)if(v.until<Date.now()||v.session===s.id)staging.delete(k);
   staging.set(key,{record,until:Date.now()+120000,session:s.id});
   return json({path:origin(8841)+'/'+site+(record.data.path||'/')+'?stage='+key});
  }
  if(path==='/api/restore-product'){
   const {site,id,stamp,revision}=z.strictObject({site:z.enum(['agency','store']),id:z.string().max(95),stamp:z.string().length(64),revision:z.int().nonnegative()}).parse(q);
   check(see(s,site)&&can(s.role,site,'Product',true));
   const r=(await desk.inventory(site,s)).find(x=>x.id===id&&x.stamp===stamp);
   check(r);
   const historical=revision?await db.prepare('SELECT patch FROM editorial WHERE id=? AND revision=?').bind(id,revision).first():null;
   const fields=revision?JSON.parse(historical.patch).fields:(await desk.state()).work.records.find(x=>x.id===id).initial;
   check(fields.title);if(revision===0&&id.startsWith('g-'))fields.hidden=false;
   const result=await desk.action({op:'edit',item:{id,stamp},fields});
   await audit(db,site,s.role,'Product rollback',id).run();return json(result);
  }
  if(path==='/api/catalogue'){
   check(see(s,q.site)&&can(s.role,q.site,'Product',true));
   const allowed=await desk.inventory(q.site,s);
   const items=q.job?.op==='bulk'?q.job.items:[q.job?.item];
   check(['bulk','edit'].includes(q.job?.op)&&items.length&&items.every(x=>allowed.some(r=>r.id===x?.id&&r.stamp===x.stamp)));
   const result=await desk.action(q.job);
   await audit(db,q.site,s.role,'Catalogue revision',items[0].id).run();
   return json(result);
  }
  return send(404);
 }finally{busy=false}
}
const servers=[8840,8841,8834,8833,8832].map(port=>createServer((req,res)=>router(port,req,res).catch(e=>{
 if(!res.headersSent)respond(res,400,JSON.stringify({error:{message:e instanceof Hold?e.message:'Request held. Check values and permissions.'}}),'application/json');
 else res.end();
})).listen(port+offset,host));

console.log('KM02F ready on loopback');
process.once('SIGINT',async()=>{servers.forEach(s=>s.close());await Promise.all([base.close(),privateSite.dispose(),mf.dispose()]);process.exit(0)});

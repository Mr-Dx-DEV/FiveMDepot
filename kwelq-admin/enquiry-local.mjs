// Isolated local capture harness. No operator bootstrap, network provider or
// private HTTP listener. Only marked test records belong in this database.
/* global Request,Response,Headers,URL,console */
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:http';
import {existsSync,mkdirSync,readFileSync,realpathSync,lstatSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import {build} from 'esbuild';
import {candidate} from '../apps/build.mjs';

export const migration=readFileSync('worker/migrations/0032_agency_enquiries.sql','utf8');
const directory=resolve('.wrangler/agency-enquiry-local-v1');
const ownerOrigin='https://owner.invalid';
const testSession={role:'Owner',sites:['agency'],id:'test-owner',csrf:'synthetic-only',synthetic:true};
// Synthetic server state only. Never take assurance fields from the page.
export function ownerFixture(at=Date.now()){
  return {...testSession,issuedAt:at,mfaAt:at,lastSeenAt:at,expiresAt:at+14400000,revoked:false};
}
const read=p=>readFileSync(p,'utf8');

// Keep the D1 SQL identical in the local restart harness. The integration
// suite also runs the migration and handlers on a real Miniflare D1 binding.
export function localDatabase(folder=directory){
  if(!existsSync(folder))mkdirSync(folder,{recursive:true});
  if(realpathSync.native(folder)!==resolve(folder))throw Error('Unexpected preview path');
  const file=join(folder,'samples.sqlite');
  if(existsSync(file)&&(realpathSync.native(file)!==file||lstatSync(file).nlink!==1))throw Error('Unexpected file');
  return enquiryStorage(new DatabaseSync(file));
}
export function enquiryStorage(db){
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000');
  if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='agency_enquiries'").get()){
    db.exec('BEGIN IMMEDIATE;'+migration+';COMMIT');
  }
  const prepare=query=>({bind(...args){
    const statement=db.prepare(query);
    return {
      first:()=>statement.get(...args)??null,
      all:()=>({results:statement.all(...args)}),
      run:()=>({meta:statement.run(...args)})
    };
  }});
  return {prepare,close:()=>db.close(),batch(statements){
    db.exec('BEGIN IMMEDIATE');
    try{const result=statements.map(s=>s.run());db.exec('COMMIT');return result}
    catch(e){db.exec('ROLLBACK');throw e}
  }};
}
export async function moduleFor(entry){
  const result=await build({entryPoints:[entry],write:false,bundle:true,platform:'browser',format:'esm',target:'es2022'});
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
}
export function capture(outcomes=[]){
  const messages=[];
  return {mode:'capture',messages,async send(m){
    const state=outcomes.shift()??'captured';
    if(state==='captured')messages.push(m);
    return {state};
  }};
}
export function limit(max){
  let since=Date.now(),count=0;
  return async()=>{
    if(Date.now()-since>=60000){since=Date.now();count=0}
    return ++count<=max;
  };
}
export async function service(db,options={}){
  const {enquiries}=await moduleFor('worker/src/routes/agency-enquiries.ts');
  const settings={db,transport:capture(),retentionDays:7,roster:async()=>['sample-agency-developer'],...options};
  const router=(side,origin,overrides={})=>enquiries(settings,{origin,synthetic:true,ready:()=>true,
    allow:limit(side==='agency'?30:180),...overrides},side);
  return {router,settings};
}
export async function clientPreview(db,port=0,options={}){
  const {router,settings}=await service(db,options);
  const files=await candidate('agency');
  const app=(await import('data:text/javascript;base64,'+Buffer.from(files.get('index.js')).toString('base64'))).default;
  const ASSETS={fetch(req){
    const path=new URL(req.url).pathname;
    const type=path.endsWith('.css')?'text/css':path.endsWith('.js')?'text/javascript':path.endsWith('.woff2')?'font/woff2':'image/webp';
    return new Response(files.get('assets'+path),{headers:{'content-type':type}});
  }};
  let origin,api;
  const server=createServer(async(req,res)=>{
    const end=status=>{res.writeHead(status,{'Cache-Control':'no-store'});res.end()};
    try{
      if(!origin||'http://'+req.headers.host!==origin||!req.url.startsWith('/')||req.url.startsWith('//'))return end(403);
      const url=new URL(req.url,origin);
      if(url.origin!==origin)return end(403);
      let response;
      if(req.method==='POST'&&req.url==='/enquiries'){
        const parts=[];let size=0;
        for await(const chunk of req){size+=chunk.length;if(size>24576)return end(413);parts.push(chunk)}
        response=await api.fetch(new Request(url,{method:'POST',headers:req.headers,body:Buffer.concat(parts)}));
      }else if(['GET','HEAD'].includes(req.method)){
        response=await app.fetch(new Request('https://kwelq.com'+url.pathname+url.search,{method:req.method}),{ASSETS});
      }else return end(405);
      const headers=new Headers(response.headers);
      if(headers.get('content-type')?.includes('text/html')){
        const html=(await response.text()).replace('data-intake="closed"','data-intake="capture"')
          .replace(/<p data-availability>[^<]*<\/p>/,
            '<p data-availability>Local test only · Use Test Client, client@example.invalid and a description starting with Sample. Use fictional details only. These records expire after '+settings.retentionDays+' days. Email is captured locally. No live delivery.</p>')
          .replaceAll('href="https://kwelq.com/','href="/');
        headers.set('content-security-policy',headers.get('content-security-policy')+"; connect-src 'self'");
        res.writeHead(response.status,Object.fromEntries(headers));res.end(html);return;
      }
      res.writeHead(response.status,Object.fromEntries(headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    }catch{end(503)}
  });
  server.requestTimeout=10000;
  await new Promise((ok,fail)=>server.once('error',fail).listen(port,'127.0.0.1',ok));
  origin='http://127.0.0.1:'+server.address().port;
  api=router('agency',origin);
  return {origin,settings,close:()=>new Promise(ok=>server.close(ok))};
}

export function ownerApi(router,session=ownerFixture()){
  const api=router('owner',ownerOrigin,{session:async()=>session});
  return {async fetch(request){
    const at=Date.now();
    const response=await api.fetch(request);
    if(response.ok)session.lastSeenAt=Math.max(session.lastSeenAt,at);
    return response;
  }};
}
export async function ownerPage(browser,db,options={},colorScheme='light',width=1280){
  const {router}=await service(db,options);
  const api=ownerApi(router);
  const bundle=await build({stdin:{contents:`import {mountInbox} from './kwelq-admin/enquiries.js';
    mountInbox(document.querySelector('main'),${JSON.stringify(testSession)});`,resolveDir:process.cwd()},
    define:{__PORT__:'0'},write:false,bundle:true,platform:'browser',target:'es2022'});
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block',colorScheme});
  const assets=new Map([
    ['/', ['text/html; charset=utf-8','<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Local agency inbox</title><link rel="stylesheet" href="/panel.css"><main></main><div id="toast" role="status"></div><script src="/panel.js"></script></html>']],
    ['/panel.js',['text/javascript',bundle.outputFiles[0].text]],
    ['/dm.woff2',['font/woff2',readFileSync('apps/media/dm.woff2')]],
    ['/panel.css',['text/css',read('kwelq-admin/admin.css')+`
      main{max-width:1240px}.inbox-layout{display:grid;grid-template-columns:minmax(245px,30%) minmax(0,1fr);gap:24px}
      .inbox-record{display:grid;justify-content:stretch;text-align:left;overflow-wrap:anywhere}
      .inbox-record[aria-current=true]{border-color:var(--blue);background:var(--tint)}
      body.dark .inbox-layout .inbox-record[aria-current=true]{background:#243453;color:#f3f6fa}
      body.dark .inbox-layout .inbox-record small{color:#cbd8ed}
      .inbox-layout p{white-space:pre-wrap;overflow-wrap:anywhere}.inbox-layout textarea{min-height:110px}
      .inbox-layout .panel{min-width:0}.inbox-layout small{overflow-wrap:anywhere}
      :focus-visible{outline:3px solid var(--blue);outline-offset:3px}
      @media(max-width:760px){.inbox-layout{grid-template-columns:minmax(0,1fr)}}
    `]]
  ]);
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==ownerOrigin||u.search)return route.abort();
    if(u.pathname==='/api/enquiries'&&req.method()==='POST'){
      const headers=await req.allHeaders();
      // Playwright intercepts before Chromium adds Fetch Metadata. Only for
      // this isolated fake origin, derive it from the verified top-level frame.
      if(req.frame()!==page.mainFrame()||req.frame().url()!==ownerOrigin+'/'||headers.origin!==ownerOrigin)
        return route.abort();
      headers['sec-fetch-site']??='same-origin';
      const response=await api.fetch(new Request(req.url(),{method:'POST',headers,body:req.postData()}));
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
    }
    const asset=assets.get(u.pathname);
    if(!asset||req.method()!=='GET')return route.abort();
    return route.fulfill({contentType:asset[0],body:asset[1],headers:{'cache-control':'no-store',
      'content-security-policy':"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}});
  });
  await page.goto(ownerOrigin+'/');
  return page;
}
export async function chrome(headless=true){
  const {default:playwright}=await import('../.wrangler/p3qa/node_modules/playwright-core/index.js');
  return playwright.chromium.launch({channel:'chrome',headless,args:['--disable-background-networking','--no-first-run',
    '--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1']});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const db=localDatabase();
  if(process.argv.includes('--owner')){
    const browser=await chrome(false);
    const page=await ownerPage(browser,db);
    await page.waitForEvent('close',{timeout:0});
    await browser.close();
    db.close();
  }else{
    const server=await clientPreview(db,8882);
    console.log('Local sample intake only',server.origin+'/quote');
    process.once('SIGINT',async()=>{await server.close();db.close()});
  }
}

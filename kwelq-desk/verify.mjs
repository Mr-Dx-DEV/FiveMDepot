import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import process from 'node:process';
import console from 'node:console';
import {resolve,join} from 'node:path';
/* global Response,Headers */
import {database,run,all,root,scenario,repositories,routes} from './db.mjs';
import worker,{sync,pull,normalize,snapshot} from './sync.ts';
import {stageHistory,publicFeedback} from './import.ts';
import {buildSite} from './build.mjs';
import {targets,sha,screen} from '../apps/asset-policy.mjs';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions,Response as LocalResponse} from 'miniflare';
const results=[];
const check=async(name,fn)=>{await fn();results.push({name,status:'Passed'});console.log(name)};
const data=rows=>({data:rows});
const sample={id:51,name:'Local sample',currency:'USD',total_price:14.99,base_price:14.99,category:{id:3},media:[{type:'image',url:'https://example.test/a.jpg'}]};
const nested=data([{id:1,name:'Parent',children:[{id:3,name:'Child',packages:[{id:51}]}]}]);
const capture=()=>normalize(nested,data([sample]));
const token='invalid-local-only';
const output=body=>new Response(JSON.stringify(body),{status:200,headers:new Headers({'Content-Type':'application/json'})});
const {db,mf}=await database();
const repos=repositories();
const lab=(scenario,dry=false)=>run(db,{op:'sync',scope:'lab',scenario,dry},repos);
try{
await check('Inventory · 29 exact assignments and held routes',()=>{
 assert.equal(routes.length,29);assert.equal(all.length,29);assert(routes.every((r,i)=>r.provider==='tebex'&&r.cents===all[i].priceCents&&!r.href&&r.availability==='unavailable'));
});
await check('D1 · initial sync, no-op and stable keys',async()=>{
 assert.equal((await lab('initial')).changes.length,3);
 assert.equal((await lab('initial')).changes.length,0);
 assert((await snapshot(db,'lab')).state.last_ok);
});
await check('Local category and media proposals stay isolated',async()=>{
 const x=repos.rows.find(r=>!r.approved),mark={op:'decide',scope:'github',id:x.name,kind:'repository',field:'selection',value:'shortlist',fingerprint:x.fingerprint};
 assert((await run(db,mark,repos)).ok);
 await assert.rejects(run(db,{...mark,field:'cover',value:'Reference 1'},repos));
});
await check('Dry run · price and discovery without writes to inventory',async()=>{
 const initial=await snapshot(db,'lab');
 const r=await lab('change',true);
 assert.deepEqual(r.changes.map(c=>c.event).sort(),['discovered','missing-review','price']);
 assert.deepEqual(initial,await snapshot(db,'lab'));
});
let record;
await check('Versioned local evidence · no premature release',async()=>{
 record=(await snapshot(db,'lab')).rows.find(r=>r.id==='1'&&r.kind==='package');
 const mark=(field,value)=>run(db,{op:'decide',field,value,scope:'lab',kind:record.kind,id:record.id,fingerprint:record.fingerprint},repos);
 await assert.rejects(mark('publication','reviewed'));await assert.rejects(mark('price','publish'));
 for(const field of ['licence','media','category','metadata','delivery','price','security'])await mark(field,'verified');
 assert((await mark('publication','reviewed')).ok);
 await mark('price','missing');
 assert.equal((await db.prepare("SELECT value FROM decisions WHERE field='publication'").first()).value,'pending');
});
await check('Missing packages retained · new currency and stale approvals',async()=>{
 const result=await lab('change');assert(result.ok);
 const {rows}=await snapshot(db,'lab');
 assert.equal(rows.find(r=>r.id==='2').status,'missing-review');
 assert.equal(JSON.parse(rows.find(r=>r.id==='3').payload).currency,'EUR');
 assert.notEqual(rows.find(r=>r.id==='1'&&r.kind==='package').fingerprint,record.fingerprint);
 await assert.rejects(run(db,{op:'decide',field:'media',value:'verified',scope:'lab',kind:'package',id:'1',fingerprint:record.fingerprint},repos));
 assert.equal((await lab('change')).changes.length,0);
});
await check('Headless · nested categories, exact amounts, duplicates and metadata',async()=>{
 assert.equal(normalize(nested,data([sample,sample])).length,3);
 assert.throws(()=>normalize(nested,data([sample,{...sample,name:'conflict'}])));
 assert.throws(()=>normalize(nested,data([])));assert.throws(()=>normalize(nested,data([{...sample,base_price:-1}])));
 assert.throws(()=>normalize(nested,{data:[sample],links:{next:'more'}}));
 assert.throws(()=>normalize(data([{id:3,name:'Loop',parent:{id:3}}]),data([sample])));
 assert.throws(()=>normalize(nested,data([{...sample,id:99}])));
 const saved=await sync(db,'headless','manual',capture,false);assert(saved.ok);
 const next=await sync(db,'headless','manual',()=>normalize(nested,data([{...sample,description:'new'}])),false);
 assert.deepEqual(next.changes.map(c=>c.event),['metadata']);
 const hidden=await sync(db,'headless','manual',()=>normalize(nested,data([{...sample,hidden:true}])),false);
 assert.equal(hidden.changes[0].event,'availability');
});
await check('GET-only transport · bounded retries and rate limiting',async()=>{
 let n=0;
 const result=await pull(token,async(url,init)=>{
  assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert(!init.body);
  if(++n===1)return new Response('',{status:429,headers:{'Retry-After':'1'}});
  if(n===2)return new Response('',{status:502});
  return output(url.endsWith('/packages')?data([sample]):nested);
 },async ms=>assert(ms>=500));
 assert.equal(result.length,3);assert.equal(n,4);
 let count=0;
 await assert.rejects(pull(token,async()=>{count++;return new Response('',{status:403})}));assert.equal(count,1);
 await assert.rejects(pull(token,async()=>output(null)));
 await assert.rejects(pull(token,async()=>new Response('',{status:302,headers:{Location:'https://example.invalid/'}})),/provider-302/);
});
await check('Outage and cooldown · previous good catalogue stays readable',async()=>{
 const prior=await snapshot(db,'headless');
 const result=await sync(db,'headless','manual',()=>pull(token,async()=>new Response('',{status:429,headers:{'Retry-After':'120'}})),false);
 assert.equal(result.code,'deferred-429');
 const blocked=await sync(db,'headless','manual',capture,false);assert.equal(blocked.code,'cooldown');
 const after=await snapshot(db,'headless');assert.deepEqual(prior.rows,after.rows);assert.equal(after.state.last_ok,prior.state.last_ok);
 assert.equal((await snapshot(db,'baseline')).rows.length,0);
});
await check('Concurrent snapshots · one atomic winner, no partial overwrite',async()=>{
 let waiting=0,open;const gate=new Promise(r=>open=r);
 const refresh=()=>sync(db,'creator','manual',async()=>{if(++waiting===2)open();await gate;return scenario('initial')},false);
 const both=await Promise.all([refresh(),refresh()]);assert.equal(both.filter(r=>r.ok).length,1);
 assert.equal((await snapshot(db,'creator')).state.version,1);
 assert((await db.prepare('SELECT * FROM feed_audit').all()).results.length>=10);
});
await check('Scheduled handler · off without explicit bindings',async()=>{
 const before=await snapshot(db,'headless');
 await worker.scheduled({cron:'0 * * * *'},{DB:db});
 assert.deepEqual(await snapshot(db,'headless'),before);
 const result=await build({entryPoints:['kwelq-desk/sync.ts'],platform:'browser',target:'es2022',bundle:true,format:'esm',write:false});
 assert(result.outputFiles[0].contents.length>200);
});
await check('Workerd integration · scheduled job, D1 and simulated Headless endpoints',async()=>{
 const harness=await build({stdin:{resolveDir:process.cwd(),contents:"import task,{snapshot} from './kwelq-desk/sync.ts'; export default { async fetch(req,env){await task.scheduled({cron:'0 * * * *'},env);return Response.json(await snapshot(env.DB,'headless'))} }"},platform:'browser',bundle:true,write:false,format:'esm',target:'es2022'});
 let calls=0;
 const sim=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,compatibilityDate:'2026-12-08',modules:true,script:harness.outputFiles[0].text,
 d1Databases:['DB'],bindings:{REFRESH_CRON:'0 * * * *',SYNC_MODE:'local-apply',TEBEX_PUBLIC_TOKEN:token},
 outboundService:req=>{
  assert.equal(req.method,'GET');
  assert(req.url.startsWith('https://headless.tebex.io/api/accounts/'+token+'/'));
  calls++;return new LocalResponse(JSON.stringify(req.url.endsWith('/packages')?data([sample]):nested));
 }}));
 try{
 const d1=await sim.getD1Database('DB');
 await d1.exec(readFileSync('kwelq-desk/migrations/0001_local.sql','utf8').split('\n').filter(s=>s.startsWith('CREATE')).join('\n'));
 const res=await sim.dispatchFetch('http://127.0.0.1/');
 if(res.status!==200)console.log('Harness failure',calls,(await res.clone().text()).slice(0,380));
 assert.equal(res.status,200);
 const out=await res.json();assert.equal(out.state.version,1);assert.equal(out.rows.length,3);assert.equal(calls,2);
 }finally{await sim.dispose()}
});
await check('Historical import · consent, provenance and full approval match',()=>{
 const record={subject:'agency',id:'test-123',author:'role-123',consent:true,consentRef:'permit-123',authorityRef:'owner-123',origin:'owner-authorized',submitted:'2026-01-01T00:00:00Z',source:'source-123',score:4,text:'Private validation record for the offline unit suite.'};
 for(const patch of [{consent:false},{origin:'synthetic'},{score:7},{text:'Synthetic feedback may never enter this import.'},{email:'blocked'}])assert.throws(()=>stageHistory([{...record,...patch}]));
 const staged=stageHistory([record]),r=staged[0];
 const ids=new Set([JSON.stringify([r.id,r.subject,r.source,r.author,r.consentRef,r.authorityRef,r.submitted,r.score,r.text])]);
 const read=rows=>publicFeedback(rows,ids,{subject:'agency'});
 assert.equal(read(staged).total,1);assert.equal(read([{...r,score:1}]).total,0);assert.equal(read([{...r,origin:'synthetic'}]).total,0);
 assert.equal(publicFeedback(staged,new Set(),{subject:'agency'}).total,0);
});
}finally{await mf.dispose()}
const temp=mkdtempSync(root+'checked-'),hashes={};
const leaks=/synthetic-(agency|docs|store|support)|demo fixture|review lab|test operator|synthetic demonstration|\.wrangler\/km02e1|127\.0\.0\.1:8834|test juniper|repo-title|feed_audit|simulated receipt|demo queue/i;
function assertClosed(value){
 assert(!leaks.test(value),'Private fixture present');
 for(const a of all)assert(!value.includes('n3x-'+a.packageId)&&!value.includes(a.title),'Paid data');
 for(const r of repos.rows.filter(x=>x.private))assert(!value.includes(r.url),'Private repository reference');
}
await check('Build boundary · reject synthetic fixtures and private source URLs',()=>{
 assert.throws(()=>assertClosed('synthetic-agency-25'));assert.throws(()=>assertClosed('Demo fixture'));
 assert.throws(()=>assertClosed(repos.rows.find(r=>r.private).url));
 assert.throws(()=>screen('Demo fixture','check'));assert.throws(()=>assertClosed('n3x-'+all[0].packageId));
});
for(const id of targets)await check('Clean build and private exclusion · '+id,async()=>{
 const files=await buildSite(id),dir=id==='preview'?'apps':'apps/'+id;
 mkdirSync(join(temp,dir,'dist/assets'),{recursive:true});
 const cfg=dir+(id==='preview'?'/preview.jsonc':'/wrangler.jsonc');
 writeFileSync(join(temp,cfg),readFileSync(cfg));
 for(const [file,b] of files){
  if(/\.(?:js|css|html|json|svg)$/.test(file))assertClosed(b.toString());
  const out=join(temp,dir,'dist',file);
  writeFileSync(out,b);assert.equal(sha(readFileSync(out)),sha(b));
 }
 hashes[id]=sha(files.get('sha256.json'));
});
await check('61 routes · local links and protected preview denial',()=>{
 execFileSync(process.execPath,[resolve('apps/verify-closed.mjs')],{cwd:temp,stdio:'inherit'});
});
writeFileSync(root+'results.json',JSON.stringify(results,null,2));
writeFileSync(root+'outputs.json',JSON.stringify({temp,hashes},null,2));
console.log(results.length,'checks passed');

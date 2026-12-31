/* global Request,Response,crypto */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Miniflare,convertV4MiniflareOptions,Response as MFResponse} from 'miniflare';
import {service,capture,migration,moduleFor,localDatabase,ownerFixture,ownerApi} from './enquiry-local.mjs';

const origin='http://127.0.0.1:8882',privateOrigin='https://owner.invalid';
const owner=ownerFixture();
const sample=(extras={})=>({requestId:crypto.randomUUID(),name:'Test Client',email:'sample@example.invalid',
  description:'Sample open-ended problem outside the service catalogue.',privacy:true,...extras});
const folder=()=>mkdtempSync(join(tmpdir(),'kwelq-sample-'));
function open(t,dir=folder()){
  const db=localDatabase(dir);t.after(()=>db.close());return db;
}
async function setup(db,options={},guard={}){
  const {router,settings}=await service(db,options);
  const client=router('agency',origin,guard);
  const admin=router('owner',privateOrigin,{session:async()=>owner,...guard});
  async function call(app,base,path,body,status,headers={}){
    const req=new Request(base+path,{method:'POST',headers:{origin:base,'sec-fetch-site':'same-origin',
      'content-type':'application/json',...(app===client?{'x-kwelq-form':'agency-v1'}:{'x-csrf':owner.csrf}),...headers},
      body:typeof body==='string'?body:JSON.stringify(body)});
    const res=await app.fetch(req);
    const result=await res.json();
    assert.equal(res.status,status,result.error?.code);
    assert.ok(res.headers.get('cache-control').includes('no-store'));
    if(status>=400)assert.deepEqual(Object.keys(result),['error']);
    return result.data;
  }
  const post=(body=sample(),status=201,h)=>call(client,origin,'/enquiries',body,status,h);
  const manage=(body,status=200,h)=>call(admin,privateOrigin,'/api/enquiries',body,status,h);
  const detail=reference=>manage({action:'detail',reference});
  const change=(item,action,fields={},status=200)=>manage({action,reference:item.reference,version:item.version,...fields},status);
  return {client,admin,post,manage,detail,change,mail:settings.transport?.messages};
}
test('Miniflare D1 applies the isolated migration and runs the same enquiry, outbox and owner reply SQL',async t=>{
  const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,compatibilityDate:'2026-12-08',
    modules:true,script:'export default {fetch(){return new Response(null,{status:404})}}',
    d1Databases:['DB'],outboundService:()=>new MFResponse(null,{status:403})}));
  t.after(()=>mf.dispose());
  const db=await mf.getD1Database('DB');
  await db.exec(migration.replace(/^--.*$/gm,'').trim().replace(/\s+/g,' ').replaceAll('; ',';\n'));
  const {post,detail,change,mail}=await setup(db);
  const {reference}=await post();
  const item=await detail(reference);
  const reply=await change(item,'reply',{confirm:true,text:'Sample response for D1.'});
  assert.equal(reply.mail.at(-1).state,'captured');
  assert.equal(mail.length,2);
});
test('custom request, minimized response, owner search and persisted conversation after reopening',async()=>{
  const dir=folder(),first=localDatabase(dir);
  let ref;
  try{
    const {post,detail,change,manage,mail}=await setup(first);
    const receipt=await post(sample({company:'Sample studio',links:['https://example.invalid/project'],budget:'USD 500',timeline:'May'}));
    assert.deepEqual(Object.keys(receipt),['reference','replayed']);
    ref=receipt.reference;
    assert.equal(mail.length,1);
    assert.equal(mail[0].kind,'notice');
    assert.doesNotMatch(JSON.stringify(mail),/Sample studio|sample@example|open-ended/);
    const item=await detail(ref);
    assert.equal(item.status,'New');assert.equal(item.brief.category,'');
    assert.equal(item.brief.company,'Sample studio');
    assert.equal(item.created,item.updated);
    assert.equal((await manage({action:'list',q:'STUDIO',status:'New'})).items.length,1);
    assert.equal((await manage({action:'list',status:'Declined'})).items.length,0);
    const note=await change(item,'note',{text:'Private margin note'});
    const plan=await change(note,'scope',{scope:'Sample internal plan',minor:25000,currency:'USD',timeline:'June',delivery:'Staging only'});
    const a=await change(plan,'reply',{text:'First sample response',confirm:true});
    await change(a,'reply',{text:'Second sample response',confirm:true});
    assert.equal(mail[1].email,'sample@example.invalid');
    assert.doesNotMatch(JSON.stringify(mail),/margin|25000|internal plan|Staging/);
  }finally{first.close()}
  const reopened=localDatabase(dir);
  try{
    const {detail}=await setup(reopened);
    const result=await detail(ref);
    assert.equal(result.mail.length,3);
    assert.equal(result.mail.at(-1).body,'Second sample response');
    assert.equal(result.history[0].detail,'Private margin note');
    assert.equal(result.minor,25000);
  }finally{reopened.close()}
});
test('reject incomplete data, extra fields, private URLs, bad JSON, oversize and hidden field abuse',async t=>{
  const {post,manage,mail}=await setup(open(t));
  for(const bad of [{name:''},{email:'invalid'},{email:'other@example.com'},{description:'short'},{privacy:false},
    {description:'Sample '+'x'.repeat(4000)},{website:'spam'},{links:['http://example.invalid']},
    {links:['https://example.invalid/test?private=yes']},{links:Array(4).fill('https://example.invalid')},
    {role:'Owner'},{price:1},{requestId:'test'},{name:'Test bad\nheader'}])await post(sample(bad),400);
  await post('{',400);await post('x'.repeat(24577),400);
  await post(sample(),400,{'content-type':'text/plain'});
  assert.equal((await manage({action:'list'})).items.length,0);
  assert.equal(mail.length,0);
});
test('same-key retries, duplicate content, rate limits and changed payload conflicts',async t=>{
  const {post,mail}=await setup(open(t));
  const body=sample();
  const result=await post(body);
  assert.deepEqual(await post(body,200),{reference:result.reference,replayed:true});
  await post({...body,name:'Test Different'},409);
  await post(sample(),429);
  for(let i=0;i<4;i++)await post(sample({company:'Sample '+i}));
  await post(sample({company:'Over quota'}),429);
  assert.equal(mail.length,5);
  await (await setup(open(t),{},{allow:async()=>false})).post(sample(),429);
});
test('transaction failure rolls back and no successful receipt or notification escapes',async t=>{
  const db=open(t);
  const fail={...db,batch:stmts=>db.batch([...stmts,{run(){throw Error('simulated private fault')}}])};
  const {post,mail}=await setup(fail);
  await post(sample(),503);
  assert.equal(mail.length,0);
  assert.equal((await (await setup(db)).manage({action:'list'})).items.length,0);
});
test('private route, origin, session, CSRF and site denials including non-owner administrators',async t=>{
  const db=open(t),{post,client,manage}=await setup(db);
  const {reference}=await post();
  for(const path of ['/api/enquiries','/enquiries','/enquiries/'+reference,'/admin'])
    assert.equal((await client.fetch(new Request(origin+path))).status,404);
  assert.equal((await client.fetch(new Request(origin+'/api/enquiries',{method:'POST'}))).status,404);
  for(const session of [null,{...owner,role:'Administrator'},{...owner,role:'Developer'},{...owner,sites:['store']},{...owner,csrf:''}]){
    const blocked=await setup(db,{},{session:async()=>session});
    await blocked.manage({action:'detail',reference},403);
    await blocked.manage({action:'status',reference,version:1,status:'Accepted'},403);
  }
  for(const h of [{'x-csrf':'wrong'},{origin:'https://other.invalid'},{'sec-fetch-site':'cross-site'}])
    await manage({action:'list'},403,h);
  for(const h of [{'x-kwelq-form':''},{origin:'https://other.invalid'},{'sec-fetch-site':'cross-site'}])
    await post(sample(),403,h);
});
test('only successful local owner operations refresh idle time, never the absolute limit',async t=>{
  const {router}=await service(open(t));
  const session=ownerFixture(Date.now()-60000),api=ownerApi(router,session);
  const {lastSeenAt,expiresAt}=session;
  const invoke=csrf=>api.fetch(new Request(privateOrigin+'/api/enquiries',{
    method:'POST',headers:{origin:privateOrigin,'sec-fetch-site':'same-origin','content-type':'application/json',
      'x-csrf':csrf},body:JSON.stringify({action:'list'})
  }));
  assert.equal((await invoke('wrong')).status,403);
  assert.equal(session.lastSeenAt,lastSeenAt);
  assert.equal((await invoke(session.csrf)).status,200);
  assert.ok(session.lastSeenAt>lastSeenAt);
  assert.equal(session.expiresAt,expiresAt);
});
test('owner assurance, idle and absolute limits are enforced before private reads and writes',async t=>{
  const db=open(t),{post,detail}=await setup(db);
  const {reference}=await post();
  const now=Date.now();
  for(const session of [
    {...owner,mfaAt:undefined},{...owner,revoked:true},{...owner,revoked:undefined},
    {...owner,mfaAt:owner.issuedAt-300001},{...owner,mfaAt:owner.issuedAt+1},
    ownerFixture(now+60000),ownerFixture(now-1800000),{...owner,expiresAt:now},
    {...owner,expiresAt:owner.issuedAt+14400001},{...owner,sites:'agency'}
  ]){
    const denied=await setup(db,{},{session:async()=>session});
    await denied.manage({action:'detail',reference},403);
    await denied.manage({action:'status',reference,version:1,status:'Accepted'},403);
  }
  assert.equal((await detail(reference)).version,1);
});
test('owner-only acceptance, explicit scope, pricing, delivery, assignment and terminal lifecycle',async t=>{
  const {post,detail,change,mail}=await setup(open(t));
  let item=await detail((await post()).reference);
  const developer='sample-agency-developer',plan={scope:'Sample plan',minor:10099,currency:'GBP',timeline:'April',delivery:'Review build'};
  await change(item,'assign',{developer},409);
  await change(item,'status',{status:'Completed'},409);
  for(const status of ['Under Review','Awaiting Information','Accepted'])item=await change(item,'status',{status});
  await change(item,'assign',{developer},409);
  for(const minor of [-10,1.5,0])await change(item,'scope',{...plan,minor},400);
  await change(item,'scope',{...plan,currency:'BAD'},400);
  item=await change(item,'scope',plan);
  await change(item,'assign',{developer:'other-site'},409);
  item=await change(item,'assign',{developer});
  assert.equal(item.developer,developer);assert.equal(item.minor,10099);
  for(const status of ['In Progress','Completed','Archived'])item=await change(item,'status',{status});
  await change(item,'assign',{developer},409);
  const other=await detail((await post(sample({company:'Sample B'}))).reference);
  const declined=await change(other,'status',{status:'Declined'});
  await change(declined,'status',{status:'Accepted'},409);
  assert.equal(mail.length,2);
});
test('captured mail, explicit retries, stale write protection and ambiguous delivery hold',async t=>{
  const {post,detail,change,mail}=await setup(open(t),{transport:capture(['failed','captured','failed','captured','unknown'])});
  let item=await detail((await post()).reference);
  assert.equal(item.mail[0].state,'failed');
  const retry={message:item.mail[0].id,confirm:true};
  const fresh=await change(item,'retry',retry);
  await change(item,'retry',retry,409);
  await change(fresh,'retry',retry,409);
  await change(fresh,'reply',{text:'Sample message'},400);
  item=await change(fresh,'reply',{text:'Sample message',confirm:true});
  const id=item.mail.at(-1).id;
  item=await change(item,'retry',{message:id,confirm:true});
  assert.equal(item.mail.at(-1).attempts,2);
  assert.equal(mail.length,2);
  item=await change(item,'reply',{text:'Sample ambiguous',confirm:true});
  await change(item,'retry',{message:item.mail.at(-1).id,confirm:true},409);
});
test('opt-in acknowledgement and retention expiry hide private records',async t=>{
  let now=Date.now();
  const {post,manage,mail}=await setup(open(t),{retentionDays:1,now:()=>now,acknowledge:true});
  const {reference}=await post();assert.equal(mail.at(-1).kind,'ack');
  now+=86400001;
  await manage({action:'detail',reference},409);
  assert.deepEqual((await manage({action:'list'})).items,[]);
});
test('disabled live configuration, invalid retention and missing binding fail closed',async t=>{
  for(const config of [{retentionDays:0},{transport:null},{db:null}])
    await (await setup(open(t),config)).post(sample(),503);
  await (await setup(open(t),{},{ready:()=>false})).post(sample(),503);
  await (await setup(open(t),{},{synthetic:false})).post(sample(),503);
  let calls=0;
  const transport={mode:'brevo',send:async()=>{calls++;return {state:'failed'}}};
  await (await setup(open(t),{transport})).post(sample(),503);
  const isolated=await service(open(t));
  const other='https://other.invalid';
  const alternate=await isolated.router('agency',other).fetch(new Request(other+'/enquiries',{
    method:'POST',headers:{origin:other,'sec-fetch-site':'same-origin','content-type':'application/json',
      'x-kwelq-form':'agency-v1'},body:JSON.stringify(sample())
  }));
  assert.equal(alternate.status,503);
  assert.equal(isolated.settings.transport.messages.length,0);
  const {router}=await service(open(t),{transport});
  const site='https://agency.invalid';
  const res=await router('agency',site,{synthetic:false,ready:()=>true}).fetch(new Request(site+'/enquiries',{
    method:'POST',headers:{origin:site,'sec-fetch-site':'same-origin','content-type':'application/json',
      'x-kwelq-form':'agency-v1'},body:JSON.stringify(sample())
  }));
  assert.equal(res.status,503);
  assert.equal(calls,0);
});
test('Brevo request contract is mocked only, distinguishes acceptance from delivery',async()=>{
  const {brevo}=await moduleFor('worker/src/lib/agency-mail.ts');
  const cfg={AGENCY_DELIVERY:'brevo',AGENCY_FROM:'support@example.invalid',AGENCY_NOTIFY_TO:'private@example.invalid',BREVO_API_KEY:'mock-only'};
  assert.equal(brevo({}),null);assert.equal(brevo(cfg),null);
  const message={kind:'reply',reference:'KQ-test',email:'client@example.invalid',body:'Sample reply'};
  const sent=[];
  const fake=brevo(cfg,async(url,init)=>{
    assert.equal(url,'https://api.brevo.com/v3/smtp/email');
    sent.push(JSON.parse(init.body));
    return Response.json({messageId:'sample-id'},{status:201});
  });
  assert.equal((await fake.send(message)).state,'accepted');
  assert.doesNotMatch(JSON.stringify(sent[0]),/private@example/);
  await fake.send({...message,kind:'notice'});
  assert.equal(sent[1].to[0].email,cfg.AGENCY_NOTIFY_TO);
  assert.equal((await brevo(cfg,async()=>new Response(null,{status:429})).send(message)).state,'failed');
  assert.equal((await brevo(cfg,async()=>{throw Error('timeout')}).send(message)).state,'unknown');
});

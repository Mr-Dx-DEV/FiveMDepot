import {scenario} from '../kwelq-desk/db.mjs';
import {snapshot,sync} from '../kwelq-desk/sync.ts';
import {preserveFeed,recoverFeed} from './sources.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {database,backup,simulate,current,root,seed} from './db.mjs';
import {sessions,cookie} from './auth.mjs';
import {validate,view,operate} from './engine.mjs';
import {roles,defaults,can,active,roleNames} from './schema.mjs';
import {localMedia} from './media.mjs';
import {markdown} from './render.mjs';
import sharp from 'sharp';
import {Buffer} from 'node:buffer';

const owner={role:'Owner',id:'test',sites:['agency','store','docs','support']};
function context(db){return {db,inventory:async()=>[],sessions:()=>[],builtins:new Map(),media:new Map()}}
const entry=(kind,site,data,status='Published')=>({op:'save',kind,site,status,data:{...defaults(kind),...data},confirm:true});
const record=r=>({kind:r.kind,site:r.site,id:r.id,v:r.v,data:r.data,confirm:true});
const local=async run=>{const {mf,db}=await database();try{await seed(db,[]);await run(context(db))}finally{await mf.dispose()}};
test('deny by default, server-side role and workspace gates for all eight roles',()=>local(async ctx=>{
 assert.equal(roleNames.length,8);
 assert(!can('unknown','store','Product',true));
 for(const role of roleNames.slice(1)){
  const s={id:'role',role,sites:['store']};
  await assert.rejects(view(ctx,s,'agency'));
  await assert.rejects(operate(ctx,s,entry('Page','agency',{title:'Cross workspace',path:'/bad'})));
  await assert.rejects(operate(ctx,s,{op:'backup',site:'store',confirm:true}));
  if(role==='Read-only Auditor')await assert.rejects(operate(ctx,s,entry('Product','store',{title:'Bad'})));
  if(role!=='Administrator'&&role!=='Store Manager')assert(!can(role,'store','Product',true));
 }
 assert.equal(Object.keys(roles).length,6);
 assert(can('Documentation Editor','docs','Article',true));
 assert(can('Reviewer','agency','Review',true));
 assert(can('Support Agent','support','Ticket',true));
 assert(!can('Content Editor','store','Settings',true));
}));
test('one-time keys, rate limiting, idle expiry and server-side revocation',()=>local(async ctx=>{
 const folder=mkdtempSync(root+'auth-test-')+'/';let time=Date.now();
 const a=sessions(ctx.db,folder,()=>time),key=readFileSync(folder+'owner.key','utf8');
 const ticket=await a.login({key});assert(ticket.startsWith(cookie));assert.match(ticket,/HttpOnly; Secure; SameSite=Strict/);
 await assert.rejects(a.login({key}));
 const login=a.get({cookie:ticket});assert.equal(login.role,'Owner');
 const pass=await a.account(login,{op:'grant',confirm:true,site:'docs',role:'Documentation Editor'});
 const session=await a.login({key:pass.grant}),agent=a.get({cookie:session});
 await assert.rejects(a.account(agent,{op:'grant',confirm:true,site:'docs',role:'Owner'}));
 await a.account(login,{op:'revoke',id:agent.id,confirm:true});assert.equal(a.get({cookie:session}),undefined);
 assert(a.allow('probe',1));assert(!a.allow('probe',1));time+=1801000;assert(!a.get({cookie:ticket}));
}));
test('plain Markdown, sensitive data, unsafe links, contrast and performance checks',()=>{
 for(const patch of [{body:'<script>test</script>'},{url:'javascript:alert(1)'},{url:'//bad.site'},{title:'password=example'},{url:'https://admin.kwelq.com'},{another:'field'}])
  assert.throws(()=>validate('Page',{title:'Title',...patch}));
 assert.doesNotMatch(markdown('<img src=x>'),/<img/);
 assert.match(markdown('```js\nconst example = 1;\n```'),/<b>const/);
 for(const patch of [{brand:'#ffffff'},{radius:'99'},{density:'101'},{ink:'#eeeeee'}])assert.throws(()=>validate('Theme',{title:'Theme',...patch}));
 assert.throws(()=>validate('Review',{title:'Review',moderation:'Approved'}));
 assert(!active({status:'Scheduled',data:{when:'2100-01-01T00:00Z'}}));
});
test('record lifecycle, visibility, schedule, stale and atomic operations',()=>local(async ctx=>{
 for(const [site,kind] of [['agency','Page'],['agency','Service'],['agency','Portfolio'],['agency','Navigation'],['agency','Hero'],['docs','Article'],['support','Knowledge base'],['support','Ticket'],['store','Category'],['store','Review'],['store','Product']]){
  const first=await operate(ctx,owner,entry(kind,site,{title:'Test '+kind,path:'/test-'+kind.toLowerCase().replace(' ','-')}));
  const read=async()=> (await current(ctx.db,site)).find(x=>x.id===first.id);
  const r=await read();
  await operate(ctx,owner,{op:'save',...record(r),status:'Hidden'});
  assert(!active(await read()));
  await assert.rejects(operate(ctx,owner,{op:'save',...record(r),status:'Published'}));
  await operate(ctx,owner,{op:'rollback',...record(await read()),prior:1});
  assert(active(await read()));
  await assert.rejects(operate(ctx,owner,{op:'batch',site,items:[{id:r.id,v:3},{id:'bad',v:1}],confirm:true,status:'Archived'}));
  assert.equal((await read()).v,3);
 }
}));
test('media signatures, optimization, duplicate detection, cross-site access and reference protection',()=>local(async ctx=>{
 const store=localMedia(mkdtempSync(root+'media-test-')+'/');
 await assert.rejects(store.put('agency',Buffer.from('bad'),'image/jpeg'));
 await assert.rejects(store.put('agency',Buffer.from('bad'),'image/svg+xml'));
 const bytes=await sharp({create:{width:2460,height:400,channels:3,background:'#124af6'}}).png().toBuffer();
 const {id,mime}=await store.put('agency',bytes,'image/png');assert.equal(mime,'image/webp');
 assert((await store.put('agency',bytes,'image/png')).duplicate);
 assert.throws(()=>store.get(id,'support'));
 assert.equal((await sharp(store.get(id,'agency')[0]).metadata()).width,2200);
 ctx.media=store.data;
 const data={title:'Editorial',file:id,owner:'Demo',license:'Review',proof:'REF',alt:'Demo illustration'};
 await assert.rejects(operate(ctx,owner,entry('Media','support',data)));
 const asset=await operate(ctx,owner,entry('Media','agency',data));
 await operate(ctx,owner,entry('Section','agency',{title:'Test',image:asset.id,alt:'Demo'}));
 await assert.rejects(operate(ctx,owner,{...entry('Media','agency',data,'Archived'),id:asset.id,v:1}));
}));
test('database close, restart, configuration import, simulation and reversible migrations',async()=>{
 const dir=mkdtempSync(root+'restart-');let env=await database(dir);
 try{
  await seed(env.db,[]);
  await operate(context(env.db),owner,entry('Article','docs',{title:'Persisted',path:'/check'}));
 }finally{await env.mf.dispose()}
 env=await database(dir);
 try{
  const ctx=context(env.db);assert((await current(env.db,'docs')).some(r=>r.data.title==='Persisted'));
  const q={site:'docs',confirm:true};const data=await operate(ctx,owner,{...q,op:'export'});
  await assert.rejects(operate(ctx,owner,{...q,op:'import',data,site:'store'}));
  await operate(ctx,owner,{...q,op:'import',data});
  const b=await backup(env.db);const result=await simulate(env.db,b.id);assert.equal(result.hash,b.hash);
 }finally{await env.mf.dispose()}
});
test('a provider observation can be simulated and replayed without changing verified prices',()=>local(async ({db})=>{
 const baseline=(await snapshot(db,'baseline')).rows;
 const source=async step=>sync(db,'creator','import',async()=>scenario(step),false);
 assert((await source('initial')).ok);
 const initial=await snapshot(db,'creator');
 await preserveFeed(db,'creator');
 assert((await source('change')).ok);
 const key='creator-'+initial.state.version;
 assert((await recoverFeed(db,key,true)).changes>0);
 const changed=await snapshot(db,'creator');
 assert.equal(changed.state.version,initial.state.version+1);
 await recoverFeed(db,key,false);
 const restored=await snapshot(db,'creator');
 for(const r of initial.rows)assert.deepEqual(restored.rows.find(x=>x.kind===r.kind&&x.id===r.id).payload,r.payload);
 assert(restored.rows.some(r=>r.status==='missing-review'));
 assert.deepEqual((await snapshot(db,'baseline')).rows,baseline);
}));
test('mock assistant emergency switch and per-minute limits',()=>local(async ctx=>{
 const cmd={op:'mock',site:'support'};
 await assert.rejects(operate(ctx,owner,cmd));
 const assistant=(await current(ctx.db,'support')).find(r=>r.kind==='Assistant');
 await operate(ctx,owner,{...record(assistant),op:'save',status:'Published',data:{...assistant.data,enabled:true,kill:false,rate:'1'}});
 assert((await operate(ctx,owner,cmd)).reply.startsWith('Local simulation'));
 await assert.rejects(operate(ctx,owner,cmd));
}));

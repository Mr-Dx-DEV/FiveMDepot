import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {all} from '../kwelq-desk/db.mjs';
import {clean,Hold} from './imports.mjs';
import {digest} from '../kwelq-selection/owner.mjs';

export const initialize=db=>db.exec(readFileSync('kwelq-final/migrations/0002_local.sql','utf8').split(/\r?\n/).filter(s=>s.startsWith('CREATE')).join('\n'));
const check=(condition,message)=>{if(!condition)throw new Hold(message)};
const text=n=>z.string().trim().max(n).refine(clean);
const name=z.string().trim().min(1).max(90).refine(clean);
const flags={hidden:z.boolean(),featured:z.boolean(),state:z.enum(['Draft','In review','Archived']),category:name};
const fields=z.strictObject({...flags,title:z.string().trim().min(1).max(400).refine(clean),description:text(90000),compatibility:text(3000),
 dependencies:text(3000),guide:text(12000),docs:text(500),github:text(150),version:text(180),notes:text(3000),
 images:z.array(text(150)).max(15),video:text(150)});
const item=z.strictObject({id:z.string().max(80),stamp:z.string().length(64)});
const job=z.discriminatedUnion('op',[
 z.strictObject({op:z.literal('create'),site:z.enum(['Agency','N3X']),fields}),
 z.strictObject({op:z.literal('edit'),item,fields}),
 z.strictObject({op:z.literal('bulk'),items:z.array(item).min(1).max(150),patch:z.strictObject(flags).partial().refine(p=>Object.keys(p).length>0)}),
 z.strictObject({op:z.literal('category'),name,remove:z.boolean()})
]);
const blank={hidden:false,featured:false,state:'Draft',description:'',compatibility:'',dependencies:'',guide:'',docs:'',github:'',version:'',notes:'',images:[],video:''};
const baseCategories=['Scripts','Maps','Vehicles','Props','Developer tools','Services','Unclassified'];
export async function workspace(db,data,library){
 const map=new Map();
 function add(id,source,site,route,guard,initial,extra={}){
  map.set(id,{id,source,site,route,guard,initial:{...blank,...initial},revision:0,history:[],...extra});
 }
 for(const r of data.repos.rows){
  const pin=data.free.find(f=>r.approved===f.slug);
  const hidden=data.decisions.some(d=>d.scope==='selection'&&d.id===r.id&&d.fingerprint===r.fingerprint&&d.field==='visibility'&&d.value==='Hidden from preview');
  add('g-'+r.id,'GitHub',r.site,'Free · no checkout',r.hold,{title:r.title,category:r.group,description:r.description,guide:r.setup,github:r.source,hidden,
   version:pin?.release||r.a.head?.slice(0,12)||'',compatibility:pin?.compatibility||'',dependencies:pin?.requirements||'',docs:pin?'/docs/products/'+pin.slug:''},
   {locked:r.pending,hero:r.hero,proof:'#resource/'+r.id,identity:r.fingerprint});
 }
 for(const p of all)add('t-'+p.packageId,'Tebex','N3X','Tebex · held','Baseline locked',{title:p.title,description:p.description,category:p.category,compatibility:p.compatibility||''},
  {price:p.currency+' '+(p.priceCents/100).toFixed(2),proof:'#product/'+p.packageId,hero:'/scripts-640.jpg'});
 for(const scope of ['headless','creator']){
  const records=data.feeds[scope].rows;
  for(const r of records.filter(r=>r.kind==='package')){
   const id='t-'+r.id,p=r.payload,ev=p.evidence||{},category=records.find(c=>c.kind==='category'&&p.categories?.includes(c.id));
   if(!map.has(id))add(id,'Tebex','N3X','Tebex · held','New discovery',{title:p.name,description:p.description||'',category:category?.payload.name||'Unclassified',
    guide:ev.installation||'',compatibility:ev.framework||'',dependencies:(ev.dependencies||[]).join(', ')},
    {price:p.currency+' '+p.total_price,proof:'#reconcile',hero:'/scripts-640.jpg'});
   const record=map.get(id);
   record.observed={...record.observed,[scope]:{version:r.fingerprint,status:r.status,amount:p.currency+' '+p.total_price}};
  }
 }
 const edits=(await db.prepare('SELECT * FROM editorial ORDER BY revision').all()).results;
 for(const e of edits){
  const patch=JSON.parse(e.patch);
  if(e.id.startsWith('d-')&&!map.has(e.id))add(e.id,'Local',patch.site,patch.site==='Agency'?'Stripe · eligibility pending':'Unassigned · gaming review required','Unapproved',{},{hero:patch.site==='Agency'?'/agency.webp':'/hero-city.jpg'});
  const r=map.get(e.id);if(!r)continue;
  r.revision=e.revision;r.patch=patch.fields;
  r.history.unshift({at:e.updated,revision:e.revision,version:patch.fields.version,notes:patch.fields.notes});
 }
 const custom=(await db.prepare('SELECT name FROM shelves ORDER BY name').all()).results.map(r=>r.name);
 const categories=new Set([...baseCategories,...custom]);
 for(const r of map.values()){
  if(r.initial.category)categories.add(r.initial.category);
  r.fields={...r.initial,...r.patch};
  if(r.source==='GitHub')r.fields.hidden=r.initial.hidden;
  if(r.fields.state==='Archived'||r.fields.hidden)r.fields.featured=false;
  delete r.patch;
  r.stamp=digest(JSON.stringify([data.repos.hash,r.id,r.identity,r.revision,r.fields.hidden,r.observed]));
 }
 return {records:[...map.values()],categories:[...categories].sort(),custom,library};
}

export async function write(db,data,raw){
 const res=job.safeParse(raw);
 if(!res.success)throw new Hold('Check the required fields, lengths and sensitive data. No changes saved.');
 const op=res.data,w=data.work,now=new Date().toISOString(),batch=[];
 const audit=detail=>db.prepare('INSERT INTO feed_audit(scope,at,actor,result,detail) VALUES(?,?,?,?,?)').bind('editor',now,'owner-local',op.op,JSON.stringify(detail));
 if(op.op==='category'){
  if(op.remove)check(w.custom.includes(op.name)&&!w.records.some(x=>[x.fields.category,x.initial.category].includes(op.name)),'Move the assigned products first. Source categories are locked.');
  else check(!w.categories.some(c=>c.toLowerCase()===op.name.toLowerCase()),'That category already exists.');
  await db.batch([db.prepare(op.remove?'DELETE FROM shelves WHERE name=?':'INSERT INTO shelves VALUES(?)').bind(op.name),audit({name:op.name,remove:op.remove})]);
  return {ok:true};
 }
 const fresh=op.op==='create';
 const targets=fresh?[{id:'d-'+randomUUID()}]:op.op==='bulk'?op.items:[op.item];
 check(new Set(targets.map(t=>t.id)).size===targets.length,'Repeated selection.');
 for(const t of targets){
  const r=fresh?{id:t.id,site:op.site,revision:0,source:'Local'}:w.records.find(p=>p.id===t.id);
  check(r&&!r.locked&&(fresh||r.stamp===t.stamp),'Locked or stale selection. Reload and try again.');
  const f=op.op==='bulk'?{...r.fields,...op.patch}:op.fields;
  check(w.categories.includes(f.category),'Choose an existing category.');
  check(!f.github||data.repos.rows.some(x=>!x.pending&&x.source===f.github&&x.site===r.site),'Choose a retained source at this destination.');
  if(r.source==='GitHub')check(f.github===r.initial.github,'Owner source is locked.');
  check(!f.docs||w.library.docs.includes(f.docs),'Use a verified local documentation route.');
  check(new Set(f.images).size===f.images.length&&f.images.every(k=>w.library.images.includes(k))&&(!f.video||w.library.videos.includes(f.video)),'Select available, rights-cleared local media.');
  if(op.op==='bulk'&&op.patch.hidden===false&&f.state==='Archived')throw new Hold('Restore archived products before unhiding.');
  if(op.op==='bulk'&&op.patch.featured===true&&(f.state==='Archived'||f.hidden))throw new Hold('Unhide the products before featuring.');
  if(f.state==='Archived'){f.hidden=true;f.featured=false}
  if(f.hidden)f.featured=false;
  if(r.source==='GitHub'&&f.hidden!==r.fields.hidden){
   const id=t.id.slice(2),value=f.hidden?'Hidden from preview':'Review gallery';
   batch.push(db.prepare('INSERT INTO decisions VALUES(?,?,?,?,?,?,?) ON CONFLICT(scope,kind,id,fingerprint,field) DO UPDATE SET value=excluded.value,at=excluded.at').bind('selection','repository',id,r.identity,'visibility',value,now));
  }
  batch.push(db.prepare('INSERT INTO editorial VALUES(?,?,?,?)').bind(t.id,r.revision+1,now,JSON.stringify({site:r.site,fields:f})));
 }
 await db.batch([...batch,audit({ids:targets.map(t=>t.id),fields:Object.keys(op.patch||op.fields)})]);
 return {ok:true,id:targets[0].id};
}

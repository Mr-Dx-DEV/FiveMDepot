import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {sites,roleNames,can,fields,defaults,pages,ratio,reviews,active} from './schema.mjs';
import {append,audit,current,unpack,now,backup,simulate} from './db.mjs';
import {clean,Hold} from '../kwelq-final/imports.mjs';
import {digest} from '../kwelq-selection/owner.mjs';

const id=z.string().regex(/^[a-zA-Z0-9_-]{1,95}$/);
const action=z.strictObject({op:z.enum(['save','rollback','scratch','batch','mock','export','import','backup','simulate','history','clear']),
 site:z.enum(Object.keys(sites)),id:id.optional(),v:z.number().int().nonnegative().optional(),kind:z.string().max(40).optional(),
 status:z.enum(['Draft','Published','Scheduled','Hidden','Archived']).optional(),data:z.record(z.string(),z.unknown()).optional(),
 confirm:z.boolean().optional(),items:z.array(z.strictObject({id,v:z.int(),order:z.int().min(0).max(99999).optional()})).max(300).optional(),prior:z.int().optional()});
export function check(ok,msg='This operation is restricted.'){if(!ok)throw new Hold(msg)}
export const see=(s,site)=>Object.hasOwn(sites,site)&&(s.sites.includes(site)||s.role==='Owner');
export function validate(kind,data){
 const schema=fields(kind),out=defaults(kind);
 for(const [k,v] of Object.entries(data)){
  check(Object.hasOwn(schema,k),'Unexpected field.');
  const [,type]=schema[k];
  if(type==='check'){check(typeof v==='boolean');out[k]=v;continue}
  check(typeof v==='string'&&v.length<=(type==='area'||type==='thread'?12000:2000)&&clean(v)&&!/<\/?[A-Za-z!]|javascript\s*:|data\s*:text\/html|onerror\s*=/i.test(v),'Use plain text without private details or executable markup.');
  if(Array.isArray(type))check(type.includes(v));
  if(type==='color')check(/^#[a-fA-F0-9]{6}$/.test(v));
  if(type==='number')check(/^\d{1,6}$/.test(v));
  if(['image','video','media','audio','upload','parent'].includes(type)&&v)check(id.safeParse(v).success);
  if(['gallery','catalogueList'].includes(type)&&v)check(v.split(',').length<=24&&v.split(',').every(x=>id.safeParse(x).success));
  out[k]=v.trim();
 }
 check(out.title&&out.title.length<=160,'Enter a title of up to 160 characters.');
 for(const k of ['url','canonical','destination','docs','support','escalation']){
  if(out[k])check(/^\/(?!\/)[a-z0-9_/#.-]*$/i.test(out[k])||/^https:\/\/(?:(?:store|docs|support)\.)?kwelq\.com(?:\/[\w./-]*)?$/i.test(out[k]),'Use a root-relative path or a public Kwelq URL.');
 }
 if(out.when)check(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(out.when)&&Number.isFinite(Date.parse(out.when+'Z'))&&new Date(out.when+'Z').toISOString().slice(0,16)===out.when,'Use a valid UTC date and time.');
 if(out.path)check(/^\/(?:[a-z0-9_-]+(?:\/[a-z0-9_-]+)*)?$/.test(out.path)&&!/^\/(?:admin|api|assets|search|__|studio|media)(?:\/|$)/.test(out.path),'Use a local lowercase path with no query, script or extension.');
 if(out.youtube)check(/^[\w-]{11}$/.test(out.youtube),'Use an 11-character video ID only.');
 if(out.image)check(out.alt,'Add a text alternative for the image.');
 if(kind==='Theme'){
  check(ratio(out.ink,out.paper)>=4.5&&ratio(out.brand,'#ffffff')>=4.5&&ratio(out.accent,out.paper)>=4.5,'Increase contrast. Use 4.5:1 for text on background, accent on background and white on brand.');
  check(+out.spacing>=8&&+out.spacing<=96&&+out.radius<=50&&+out.density<=100,'Use spacing 8–96, radius 0–50 and particle density 0–100.');
 }
 if(kind==='Feedback settings')check(+out.speed>=15&&+out.speed<=180&&+out.rows>=1&&+out.rows<=4&&+out.minimum>=1&&+out.minimum<=5,'Use 15–180 seconds, 1–4 rows and 1–5 stars.');
 if(reviews.includes(kind)){
  check(+out.rating>=1&&+out.rating<=5,'Choose a rating between 1 and 5.');
  check(out.moderation!=='Approved'||out.consent,'Demo consent is required before approval.');
 }
 return out;
}
export function usages(records,id){
 return records.filter(r=>Object.entries(fields(r.kind)).some(([key,[,t]])=>['image','video','audio','media','parent','gallery'].includes(t)&&r.data[key]?.split(',').includes(id)));
}
function verifyRecord(r,list,catalogue,media){
 const d=r.data;
 if(r.status==='Scheduled')check(d.when&&Number.isFinite(Date.parse(d.when)),'Choose a valid publication time.');
 if(pages.includes(r.kind)||r.kind==='Redirect'){
  check(d.path,'Choose a page path.');
  check(!list.some(x=>x.id!==r.id&&(pages.includes(x.kind)||x.kind==='Redirect')&&x.data.path===d.path),'Path already in use.');
 }
 if(r.kind==='Redirect')check(d.destination&&d.destination!==d.path&&list.some(x=>pages.includes(x.kind)&&x.data.path===d.destination),'Choose an existing local target.');
 if(d.mapping)check(catalogue.some(x=>x.id===d.mapping),'Unrecognized product.');
 if(d.source==='Tebex')check(d.mapping.startsWith('t-'),'Map a recorded Tebex product.');
 if(d.source==='Approved GitHub')check(catalogue.some(x=>x.id===d.mapping&&x.approved),'Only approved GitHub revisions can be mapped here.');
 if(d.members)check(d.members.split(',').every(key=>catalogue.some(x=>x.id===key)),'Choose local products only.');
 if(r.kind==='Media'){
  check(media.get(d.file)?.site===r.site,'Upload media first.');
  if(active(r)||r.status==='Scheduled')check(d.license&&d.owner&&d.proof&&d.alt,'Add the rights holder, licence, evidence reference and text alternative.');
  if(r.status==='Archived')check(!usages(list,r.id).length,'This file is still referenced. Remove those references before archiving.');
 }
 for(const [k,[,type]] of Object.entries(fields(r.kind))){
  if(!d[k]||!['image','video','audio','media','gallery'].includes(type))continue;
  for(const asset of d[k].split(',')){
   const ref=list.find(x=>x.id===asset&&x.kind==='Media');
   check(ref&&media.has(ref.data.file)&&(type==='media'||media.get(ref.data.file).mime.startsWith((type==='gallery'?'image':type)+'/')),'Unknown or incompatible media reference.');
  }
 }
 const visited=new Set([r.id]);let parent=d.parent;
 while(parent){const p=list.find(x=>x.id===parent&&['Category','Game'].includes(x.kind));check(p&&!visited.has(parent),'Category cycle or missing parent.');visited.add(parent);parent=p.data.parent}
 if(reviews.includes(r.kind))check(!list.some(x=>x.id!==r.id&&reviews.includes(x.kind)&&d.body&&x.data.body.toLowerCase()===d.body.toLowerCase()),'Duplicate feedback held.');
}
export async function view(ctx,s,site){
 check(see(s,site));
 const {db}=ctx,owner=s.role==='Owner';
 const records=(await current(db,site)).filter(r=>can(s.role,site,r.kind));
 const trail=(await db.prepare('SELECT * FROM trail WHERE site=? OR (site=? AND ?=1) ORDER BY seq DESC LIMIT 150').bind(site,'global',owner?1:0).all()).results;
 const scratch=(await db.prepare('SELECT id,payload FROM scratch WHERE sid=? AND site=?').bind(s.id,site).all()).results;
 const counters=(await db.prepare('SELECT * FROM counter WHERE site=? AND day=?').bind(site,now().slice(0,10)).all()).results;
 const products=await ctx.inventory(site,s);
 const library=Object.fromEntries(records.filter(r=>r.kind==='Media'&&ctx.media.has(r.data.file)).map(r=>[r.data.file,ctx.media.get(r.data.file)]));
 const backups=owner?(await db.prepare("SELECT substr(id,1,36) id, min(at) at FROM vault GROUP BY substr(id,1,36) ORDER BY at DESC").all()).results:[];
 const observations=owner?(await db.prepare('SELECT key,min(at) at FROM observation GROUP BY key ORDER BY at DESC').all()).results:[];
 return {observations,site,role:s.role,sites:s.sites,records,trail:trail.filter(t=>owner||s.role==='Read-only Auditor'||records.some(r=>r.id===t.target)),products,library,backups,counters,
 scratch:Object.fromEntries(scratch.map(r=>[r.id,JSON.parse(r.payload)])),sessions:owner?ctx.sessions():[],roleNames};
}
export async function operate(ctx,s,input){
 const q=action.parse(input),{site,op}=q,{db}=ctx;
 check(see(s,site));const owner=s.role==='Owner',records=await current(db,site);
 const log=(type,target)=>audit(db,site,s.role+' '+s.id.slice(0,6),type,target);
 if(['backup','simulate','export','import'].includes(op)){
  check(owner&&q.confirm);
  if(op==='backup')return backup(db);
  if(op==='simulate')return simulate(db,z.uuid().parse(q.id));
  const allowed=['Theme','Settings','Assistant','Feedback settings'];
  if(op==='export'){
   await log('Configuration export',site).run();
   return {site,version:1,records:records.filter(r=>allowed.includes(r.kind)&&r.id!=='default')};
  }
  const config=z.strictObject({site:z.literal(site),version:z.literal(1),records:z.array(z.object({kind:z.enum(allowed),data:z.record(z.string(),z.unknown()),id})).min(1).max(50)}).parse(q.data);
  const jobs=config.records.map(r=>{
   const old=records.find(x=>x.id===r.id);
   check(r.id!=='default'&&(old?old.kind===r.kind:r.kind==='Theme'));
   const incoming={id:r.id,site,kind:r.kind,status:'Draft',v:old?.v||0,data:validate(r.kind,r.data)};
   verifyRecord(incoming,records,[],ctx.media);return append(db,incoming);
  });
  await db.batch([...jobs,log('Configuration restored as drafts',site)]);return {count:jobs.length};
 }
 if(op==='mock'){
  const saved=records.find(r=>r.id==='assistant');check(active(saved),'Publish your local settings before testing.');const a=saved.data;
  check(can(s.role,site,'Assistant')&&a.enabled&&!a.kill&&+a.rate>0&&+a.limit>0,'Local assistant disabled.');
  const day=now().slice(0,10),minute=now().slice(0,16);
  for(const [metric,n] of [['mock',a.limit],[minute,a.rate]]){
   const count=await db.prepare('SELECT n FROM counter WHERE site=? AND day=? AND metric=?').bind(site,day,metric).first();
   check(!count||count.n<Number(n),'Mock limit reached.');
  }
  await db.batch(['mock',minute].map(metric=>db.prepare('INSERT INTO counter VALUES(?,?,?,1) ON CONFLICT(site,day,metric) DO UPDATE SET n=n+1').bind(site,day,metric)).concat(log('Mock response','assistant')));
  return {reply:'Local simulation · '+(a.greeting||a.title)+' · '+(a.escalation||'No live agent connected.')};
 }
 if(op==='batch'){
  check(q.confirm&&q.items?.length&&new Set(q.items.map(x=>x.id)).size===q.items.length);
  const jobs=[];
  for(const t of q.items){
   const r=records.find(x=>x.id===t.id);
   check(r&&can(s.role,site,r.kind,true)&&r.v===t.v&&r.id!=='default'&&!['Settings','Assistant','Feedback settings'].includes(r.kind));
   check(s.role!=='Content Editor'||!active(r)&&r.status!=='Scheduled');
   if(t.order!==undefined)r.data.order=String(t.order);
   if(q.status){check(['Hidden','Archived','Draft'].includes(q.status));r.status=q.status}
   if(r.kind==='Media'&&r.status==='Archived')check(!usages(records,r.id).length,'Media still in use.');
   jobs.push(append(db,r),log(q.status||'Reordered',r.id));
  }
  await db.batch(jobs);return {ok:true};
 }
 const old=records.find(x=>x.id===q.id),kind=old?.kind||q.kind;
 check(kind&&can(s.role,site,kind,op!=='history'));
 if(op==='history'||op==='rollback'){
  check(old);
  const history=(await db.prepare('SELECT * FROM revisions WHERE site=? AND id=? ORDER BY v DESC').bind(site,old.id).all()).results.map(unpack);
  if(op==='history')return {history};
  const prior=history.find(x=>x.v===q.prior);check(prior&&q.confirm);q.data=prior.data;q.status=prior.status;
 }
 check(q.id!=='default'&&(!old||old.v===q.v)&&(!q.kind||kind===q.kind),'Revision changed or locked. Reload before saving.');
 if(op==='scratch'||op==='clear'){
  check(q.id);
  const job=op==='clear'?db.prepare('DELETE FROM scratch WHERE sid=? AND site=? AND id=?').bind(s.id,site,q.id):
   db.prepare('INSERT INTO scratch VALUES(?,?,?,?) ON CONFLICT(sid,site,id) DO UPDATE SET payload=excluded.payload').bind(s.id,site,q.id,JSON.stringify({kind,v:q.v,data:validate(kind,q.data)}));
  await db.batch([job,log(op,q.id)]);return {ok:true};
 }
 check(['save','rollback'].includes(op)&&q.status&&q.data);
 if(old&&(active(old)||old.status==='Scheduled')&&s.role==='Content Editor')check(false,'Only a publisher can replace a live record. Duplicate as a draft.');
 if(!old)check(!['Settings','Assistant','Feedback settings'].includes(kind)&&records.length<3000,'Use the existing workspace settings.');
 if(q.status!=='Draft'||old&&active(old))check(q.confirm,'Confirm the visibility change.');
 if(['Published','Scheduled'].includes(q.status))check(['Owner','Administrator','Store Manager','Documentation Editor','Support Agent','Reviewer'].includes(s.role),'Ask a publisher to approve your draft.');
 const doc=validate(kind,q.data);
 if(old&&ctx.builtins.has(site+'/'+old.id)&&pages.includes(kind))check(doc.path===old.data.path,'Existing URLs are fixed. Use a redirect for a new route.');
 const r={site,id:old?.id||randomUUID(),kind,status:q.status,data:doc,v:old?.v||0};
 verifyRecord(r,records,await ctx.inventory(site,s),ctx.media);
 const batch=[append(db,r),log(op==='rollback'?'Rollback':r.status,r.id)];
 if(kind==='Theme'&&active(r))for(const prev of records.filter(x=>x.kind==='Theme'&&x.id!==r.id&&active(x)&&x.id!=='default'))batch.push(append(db,{...prev,status:'Hidden'}));
 batch.push(db.prepare('DELETE FROM scratch WHERE sid=? AND site=? AND id=?').bind(s.id,site,q.id||'new-'+kind.replaceAll(' ','_')));
 await db.batch(batch);
 return {id:r.id,version:r.v+1,hash:digest(JSON.stringify(doc))};
}

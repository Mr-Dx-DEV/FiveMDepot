import {randomBytes,createHash} from 'node:crypto';
import {setInterval} from 'node:timers';
import process from 'node:process';
import {z} from 'zod';
import {active,sites,pages,restricted} from './schema.mjs';
import {unpack,current} from './db.mjs';
import {visibility} from './layout.mjs';
import {languages,split,valid} from './settings.mjs';
import {answer,localProvider,unsafe,slotsFor} from './knowledge.mjs';
const digest=value=>createHash('sha256').update(value).digest('hex');
const token=()=>randomBytes(24).toString('hex');
const minute=60000;
const request=z.discriminatedUnion('op',[
 z.strictObject({op:z.literal('ask'),text:z.string().trim().min(1).max(480),language:z.enum(['en','bn','mix']),mode:z.enum(['answer','draft']),consent:z.boolean(),remember:z.boolean()}),
 ...['clear','forget','history','stop'].map(op=>z.strictObject({op:z.literal(op)}))
]);
export function configured(rows){
 const record=rows.find(r=>r.kind==='Assistant'&&r.id==='assistant');
 if(rows.some(x=>x.kind==='Settings'&&active(x)&&!x.data.online)||!active(record)||record.data.kill||!valid(record.data))return;
 return record.data;
}
export function publicInfo(d,site,rows,media){
 const img=rows.find(x=>x.id===d.avatar&&x.kind==='Media'&&active(x)&&x.data.proof&&media.get(x.data.file)?.mime.startsWith('image/'));
 return {name:d.title,greeting:d.greeting,launcher:d.launcher,welcome:d.welcome,theme:d.theme,
  languages:split(d.languages).map(x=>languages[x]),avatar:img?'/'+site+'/__media/'+img.id:'',
  voice:d.voice==='Silent simulation',history:+d.retention>0,suggestions:d.suggestions.split('\n').map(x=>x.trim()).filter(Boolean)};
}
const editorial=new Set([...pages,'Navigation','Hero','Section','Banner','Settings','FAQ','Media','Theme','Game','Category','Footer','Button','Announcement','Technology','Contact']);
async function projection({db,inventory,directory,test},site){
 const hidden=new Set(),available=[],paths=[];
 const all=Object.keys(sites);
 // No drafts, customer records, review tables, catalogue candidates or admin documents in the retrieval set.
 const {results}=await db.prepare("SELECT * FROM revisions r WHERE site IN ('store','agency','support','docs') AND kind NOT IN ('Ticket','Ticket category','Saved reply','Enquiry','Quote request','Contact form','Conflict','Review','Feedback','Testimonial','Product','Resource','Bundle','Recommendation','Comparison','Hosting plan') AND v=(SELECT MAX(v) FROM revisions x WHERE x.site=r.site AND x.id=r.id)").all();
 const records=results.map(unpack),source=records.filter(r=>r.site===site);
 const d=configured(source);if(!d)return;
 const layers=await current(db,'layout-'+site);
 for(const target of all){
  const rows=records.filter(x=>x.site===target&&editorial.has(x.kind));
  const offline=rows.some(x=>x.kind==='Settings'&&active(x)&&!x.data.online);
  for(const x of rows.filter(x=>pages.includes(x.kind))){
   const full='/'+target+x.data.path;
   if(offline||!active(x))hidden.add(full);else available.push(full);
  }
  visibility(target,target===site?layers:await current(db,'layout-'+target),hidden,'',rows);
 }
 for(const item of await inventory())if(item.hidden&&item.approved){
  const slug=item.id==='g-1495715048'?'employment-lb-phone':'devyn-backitems';
  hidden.add('/store/resources/'+slug);hidden.add('/docs/products/'+slug);
  if(slug==='employment-lb-phone')hidden.add('/agency/portfolio/employment');
 }
 const rows=source.filter(r=>editorial.has(r.kind)&&!restricted.includes(r.kind)&&active(r)&&(!pages.includes(r.kind)||!hidden.has('/'+site+r.data.path)));
 const allowed=site==='store'?/^\/(?:resources\/(?:employment-lb-phone|devyn-backitems)|tutorials(?:\/|$))/:/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/;
 for(const x of rows)if(pages.includes(x.kind)&&allowed.test(x.data.path))paths.push(x.data.path);
 const dir=site==='store'?directory(test,source,hidden):{profiles:[],rows:[]};
 if(site==='store'&&!hidden.has('/store/free')&&!hidden.has('/store/c/free-assets'))paths.push('/free');
 const now=Date.now();
 const timed=layers.flatMap(x=>Object.values(x.data.changes).map(v=>[v.start&&Date.parse(v.start+'Z')<=now,v.end&&Date.parse(v.end+'Z')<=now]));
 const revision=digest(JSON.stringify([site,source.find(x=>x.id==='assistant')?.v,rows.map(x=>[x.id,x.v]),layers.map(x=>[x.id,x.v]),timed,[...hidden],dir.rows,dir.profiles.map(x=>[x.game,x.name])]));
 return {d,revision,scope:{rows,hidden,available,layers,paths,directory:{names:dir.names,rows:dir.rows}}};
}
export async function reserve(db,site,d,session,clock=Date.now()){
 const stamp=new Date(clock).toISOString(),day=stamp.slice(0,10),slot=stamp.slice(0,16);
 if(session.slot!==slot){session.slot=slot;session.used=0}
 if(session.used>=+d.perSession||!+d.limit||!+d.rate||!+d.perSession)return false;
 const get=metric=>db.prepare('SELECT n FROM counter WHERE site=? AND day=? AND metric=?').bind(site,day,metric).first();
 const [daily,rate]=await Promise.all([get('mock'),get(slot)]);
 if(daily?.n>=+d.limit||rate?.n>=+d.rate)return false;
 await db.batch(['mock',slot].map(metric=>db.prepare('INSERT INTO counter VALUES(?,?,?,1) ON CONFLICT(site,day,metric) DO UPDATE SET n=n+1').bind(site,day,metric)));
 session.used++;return true;
}
export function assistant(context){
 const {db,media,test,render}=context;
 const sessions=new Map(),working=new Set(),gates=new Map();
 const prune=()=>{for(const [id,s] of sessions)if(s.expiry<=Date.now())sessions.delete(id)};
 setInterval(prune,minute).unref();
 const clear=s=>{s.turns=[];s.slots={};s.seq++};
 return async({site,post,h,send,body,origin})=>{
  const tab=h['x-guide-tab'];
  if(!/^[a-f0-9-]{36}$/.test(tab||''))return send('Missing tab context',403);
  const cookie='__Host-kq_'+site+'_'+digest(tab).slice(0,12),raw=h.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1);
  const id=raw?digest(raw):'',tick=Math.floor(Date.now()/minute);
  let s=sessions.get(id);
  if(!gates.has(site)||gates.get(site).tick!==tick)gates.set(site,{tick,n:0});
  if(++gates.get(site).n>300)return send('Busy',429);
  if(s&&(s.expiry<=Date.now()||s.site!==site||s.origin!==origin))s=null;
  if(post&&(!s||h['x-guide-key']!==s.csrf))return send('Session expired',403);
  const q=post&&Number(h['content-length'])<=4096?request.safeParse(await body()):null;
  if(post&&!q?.success)return send('Invalid request',400);
  const input=q?.data;
  if(input?.op==='stop'){s.seq++;return send({ok:true})}
  if(input?.op==='clear'||input?.op==='forget'){
   clear(s);
   if(input.op==='forget')sessions.delete(id);
   return send({ok:true},200,input.op==='forget'?{'Set-Cookie':cookie+'=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'}:{});
  }
  if(input?.op==='ask'&&unsafe(input.text))return send('Public topics only.',422);
  const state=await projection(context,site);
  if(!state){for(const [k,v] of sessions)if(v.site===site){clear(v);sessions.delete(k)}return send('Unavailable',404)}
  const {d,scope,revision}=state;
  if(s&&s.revision!==revision){clear(s);s.revision=revision;if(post)return send('Sources changed',409)}
  if(!post){
   const headers={};
   if(!s){
    prune();if(sessions.size>=600)return send('Busy',429);
    const key=token();s={site,origin,revision,csrf:token(),turns:[],slots:{},seq:0,expiry:Date.now()+30*minute};
    sessions.set(digest(key),s);
    headers['Set-Cookie']=cookie+'='+key+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=1800';
   }
   return send({...publicInfo(d,site,scope.rows,media),revision,csrf:s.csrf},200,headers);
  }
  if(input.op==='history')return send({turns:+d.retention?s.turns:[]});
  if(!split(d.languages).map(x=>languages[x]).includes(input.language))return send('Language disabled',403);
  if(input.mode==='draft'&&(!['agency','support'].includes(site)||!input.consent))return send('Consent required',403);

  if(working.has(site))return send('Please wait',429);
  working.add(site);
  const seq=++s.seq;
  try{
   const adapter=localProvider;
   if(!adapter||adapter.cost!==0||adapter.cost>+d.budget)return send('Offline',503);
   if(!await reserve(db,site,d,s))return send('Limit reached',429);
   if(test&&process.argv.includes('--simulate-failure')&&input.text==='QA offline')throw Error('Local adapter unavailable');
   const slots=site==='store'?slotsFor(input.text,s.slots,Object.keys(scope.directory.names||{})):{};
   const grounded=await answer({site,scope,d,lang:input.language,text:input.text,mode:input.mode,slots},render);
   const result=input.mode==='draft'?grounded:await adapter.generate(grounded);
   if(seq!==s.seq||s.expiry<=Date.now()||sessions.get(id)!==s||(await projection(context,site))?.revision!==revision)return send('Sources changed',409);
   s.slots=slots;
   if(+d.retention>0&&input.remember&&input.mode!=='draft')s.turns=[...s.turns.slice(-7),{q:input.text,result}];
   else if(!input.remember)s.turns=[];
   return send(result);
  }catch{
   await db.prepare("INSERT INTO counter VALUES(?,?,'local_failures',1) ON CONFLICT(site,day,metric) DO UPDATE SET n=n+1").bind(site,new Date().toISOString().slice(0,10)).run();
   return send('Local search unavailable',503);
  }finally{working.delete(site)}
 };
}

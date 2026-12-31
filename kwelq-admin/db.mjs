import {Miniflare,convertV4MiniflareOptions,Response} from 'miniflare';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {initialize} from '../kwelq-final/editor.mjs';
import {snapshot,sync} from '../kwelq-desk/sync.ts';
import {baseline} from '../kwelq-desk/db.mjs';
import {sites,services,categories,defaults} from './schema.mjs';
import {digest} from '../kwelq-selection/owner.mjs';
export const root='.wrangler/km02f/',now=()=>new Date().toISOString();
export const read=f=>readFileSync(f,'utf8');
export const migrate=(db,direction='up')=>db.exec(read('kwelq-admin/migrations/0003_'+direction+'.sql').trim());
export async function database(path=false){
 const mf=new Miniflare({...convertV4MiniflareOptions({host:'127.0.0.1',port:0,compatibilityDate:'2026-12-08',modules:true,script:'export default {fetch(){return new Response(null,{status:404})}}',d1Databases:['DB'],outboundService:()=>new Response(null,{status:403})}),...(path?{resourcePersistencePath:path}:{})});
 try{
  const db=await mf.getD1Database('DB');
  await db.exec(read('kwelq-desk/migrations/0001_local.sql').split('\n').filter(l=>l.startsWith('CREATE')).join('\n'));
  await initialize(db);await migrate(db);
  return {mf,db};
 }catch(e){await mf.dispose();throw e}
}
export const audit=(db,site,actor,op,target='')=>db.prepare('INSERT INTO trail(site,who,action,target,at) VALUES(?,?,?,?,?)').bind(site,actor,op,target,now());
export const append=(db,r)=>db.prepare('INSERT INTO revisions VALUES(?,?,?,?,?,?,?)').bind(r.site,r.id,r.v+1,r.kind,r.status,JSON.stringify(r.data),now());
export function unpack({payload,...r}){return {...r,data:JSON.parse(payload)}}
export async function current(db,site){
 return (await db.prepare('SELECT * FROM revisions r WHERE site=? AND v=(SELECT max(v) FROM revisions x WHERE x.site=r.site AND x.id=r.id)').bind(site).all()).results.map(unpack).sort((a,b)=>Number(a.data.order)-Number(b.data.order));
}
export async function seed(db,originals){
 if(!(await snapshot(db,'baseline')).state.version){
  const result=await sync(db,'baseline','import',async()=>baseline,false);if(!result.ok)throw Error('Baseline unavailable');
 }
 for(const site of Object.keys(sites)){
  if((await current(db,site)).length)continue;
  const rows=[];
  function add(kind,id,data,status='Draft'){
   rows.push(append(db,{site,id,kind,status,v:0,data:{...defaults(kind),order:String(rows.length+1),...data}}));
  }
  for(const p of originals.filter(x=>x.site===site))add(p.kind,p.id,p.data,'Published');
  for(const [i,title] of (site==='agency'?services:site==='store'?categories:[]).entries())add(site==='agency'?'Service category':'Category','option-'+i,{title,enabled:false});
  add('Settings','settings',{title:sites[site]},'Published');
  add('Assistant','assistant',{title:'Local assistant'});
  add('Feedback settings','wall',{title:'Feedback preferences',wall:true},'Published');
  add('Theme','default',{title:'KM02E · Original design'},'Published');
  await db.batch([...rows,audit(db,site,'System','Initialize',String(rows.length))]);
 }
}
// Explicit table boundaries. No session, scratch draft or backup recursion.
const tables=['feed_state','feed_item','feed_audit','decisions','editorial','shelves','revisions','trail','counter','observation'];
export async function dump(db){
 const result=await db.batch(tables.map(t=>db.prepare('SELECT * FROM '+t+' ORDER BY rowid')));
 return Object.fromEntries(tables.map((t,i)=>[t,result[i].results]));
}
export async function backup(db){
 const body=JSON.stringify(await dump(db)),id=randomUUID();
 const parts=body.match(/[\s\S]{1,90000}/gu)||[];
 await db.batch([...parts.map((part,i)=>db.prepare('INSERT INTO vault VALUES(?,?,?)').bind(id+'-'+String(i).padStart(6,'0'),part,now())),audit(db,'global','Owner','Backup',id)]);
 return {id,hash:digest(body),parts:parts.length};
}
export async function simulate(db,id){
 const rows=(await db.prepare('SELECT body FROM vault WHERE id LIKE ? ORDER BY id').bind(id+'-%').all()).results;
 if(!rows.length)throw Error('Missing backup');
 const raw=rows.map(r=>r.body).join(''),saved=JSON.parse(raw);
 const temp=await database();
 try{
  for(const t of tables){
   const cols=(await temp.db.prepare('PRAGMA table_info('+t+')').all()).results.map(x=>x.name);
   const stmt=temp.db.prepare('INSERT INTO '+t+' VALUES('+cols.map(()=>'?').join(',')+')');
   const input=saved[t];
   for(let i=0;i<input.length;i+=50)await temp.db.batch(input.slice(i,i+50).map(r=>stmt.bind(...cols.map(c=>r[c]))));
  }
  const hash=digest(JSON.stringify(await dump(temp.db)));
  if(hash!==digest(raw))throw Error('Restore differs');
  await migrate(temp.db,'down');await migrate(temp.db);
  if((await current(temp.db,'agency')).length)throw Error('Down failed');
  await audit(db,'global','Owner','Restore simulation',id).run();
  return {hash,rows:tables.reduce((n,t)=>n+saved[t].length,0)};
 }finally{await temp.mf.dispose()}
}

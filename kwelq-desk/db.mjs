import {Miniflare,convertV4MiniflareOptions,Response} from 'miniflare';
import {readFileSync,existsSync} from 'node:fs';
import {z} from 'zod';
import {sync,snapshot,pull,normalize} from './sync.ts';
import {packageRoutes} from '../apps/catalogue-review.mjs';
import inventory from '../storefront-local/inventory.json' with {type:'json'};
import {freeResources} from '../storefront-local/free.ts';
import {sha} from '../apps/asset-policy.mjs';
export const root='.wrangler/km02e1/';
export const routes=packageRoutes();
export const all=inventory.categories.flatMap(c=>c.products.map(p=>({...p,category:c.name})));
export const baseline=[
 ...inventory.categories.map(c=>({id:c.key,kind:'category',payload:JSON.stringify({name:c.name,source:c.source}),status:'recorded'})),
 ...all.map(p=>({id:p.packageId,kind:'package',payload:JSON.stringify({name:p.title,description:p.description,currency:p.currency,base_price:String(p.priceCents/100),total_price:String(p.priceCents/100),categories:[p.category],images:p.images,compatibility:p.compatibility}),status:'recorded'}))
];
export async function database(disk=false){
 const mf=new Miniflare(convertV4MiniflareOptions({host:'127.0.0.1',port:0,compatibilityDate:'2026-12-08',
  modules:true,script:'export default {fetch(){return new Response(null,{status:404})}}',
  d1Databases:['DB'],d1Persist:disk?root+'local-d1':false,outboundService:()=>new Response(null,{status:403})}));
 try{
 const db=await mf.getD1Database('DB');
 await db.exec(readFileSync('kwelq-desk/migrations/0001_local.sql','utf8').split('\n').filter(s=>s&&!s.startsWith('--')).join('\n'));
 return {mf,db};
 }catch(e){await mf.dispose();throw e}
}
export function scenario(step){
 const entry=(id,base,currency='USD')=>({id,name:'Lab sample '+id,base_price:base,total_price:base,currency,description:'Synthetic synchronization case',category:{id:1}});
 const a=step==='change'?[entry(1,12),entry(3,7,'EUR')]:[entry(1,10),entry(2,9)];
 return normalize({data:[{id:1,name:'Lab category',packages:a}]},{data:a});
}
export function creator(){
 const raw=JSON.parse(readFileSync(root+'creator.json','utf8'));
 const source=z.strictObject({store:z.literal('n3x.tebex.io'),captured:z.string().datetime(),categories:z.array(z.unknown()),packages:z.array(z.unknown())}).parse(raw);
 const entries=normalize({data:source.categories},{data:source.packages});
 for(const r of entries){
  const record=JSON.parse(r.payload);
  if(r.kind==='package'&&!record.evidence)throw Error('Creator evidence required');
  r.payload=JSON.stringify({...record,observed:source.captured});
 }
 return entries;
}
const selections=['shortlist','exclude','pending'];
const art=Array.from({length:Math.max(...all.map(a=>a.images.length))},(_,i)=>'Reference '+(i+1));
const common=['pending','verified','missing'];
export const fields={placement:['pending',...inventory.categories.map(c=>c.name)],cover:['pending',...art],licence:common,media:common,category:common,metadata:common,delivery:common,price:common,security:common,publication:['pending','reviewed','rejected'],selection:selections};
const scope=z.enum(['headless','creator','lab','baseline']);
export const job=z.discriminatedUnion('op',[
 z.strictObject({op:z.literal('sync'),scope,scenario:z.enum(['initial','change']).optional(),dry:z.boolean()}),
 z.strictObject({op:z.literal('decide'),scope:z.enum(['github','baseline','headless','creator','lab']),id:z.string().min(1).max(150),kind:z.enum(['repository','package','category']),fingerprint:z.string().regex(/^[a-f0-9]{64}$/),field:z.enum(Object.keys(fields)),value:z.string().max(32)})
]);
function classify(r){
 const evidence=new Set(r.mentions||[]),name=r.name.toLowerCase(),s=[name,r.description,...r.topics].join(' ').toLowerCase();
 if(name==='kwelq'||name==='mr-dx-dev')return 'Other';
 if(/redm\b/.test(s)||evidence.has('redm'))return 'RedM';
 if(/fivem|qbcore|qb-|roleplay|vliferp|-rp$|txadmin|_rp|_server|_vehicle|^gcrp|^origen|food_props|^nchub|_hud|mbt_meta|backitems|neon_employment/.test(s)||evidence.has('fivem')||r.manifest?.some(m=>m.endsWith('.lua')))return 'FiveM';
 if(/discord.*bot|bot.*discord|dxdiscord/.test(s)||evidence.has('discord.js'))return 'Discord bots';
 if(/automation|whatsapp|workflow|paperclip|superpowers|^open_ai/.test(s))return 'Automation';
 if(/github.io|web development|web app|website|dashboard|frontend|portfolio|landing page|react|nextjs/.test(s)||evidence.has('react'))return 'Web development';
 if(/vs.?code|compiler|sdk|developer tools|windows-rs|go-crypto|cli\b/.test(s))return 'Developer tools';
 if(/\bgame\b|gta|minecraft|gaming|roleplay/.test(s))return 'Other games';
 if(r.license&&r.license!=='NOASSERTION'&&/tool|utilit|library|platform/.test(s))return 'Open-source utilities';
 return 'Other';
}
export function repositories(){
 const source=JSON.parse(readFileSync(root+'repos.json','utf8'));
 const gallery=existsSync(root+'media.json')?JSON.parse(readFileSync(root+'media.json','utf8')):{};
 for(const r of source.rows){
  r.approved=freeResources.find(p=>p.repository===r.name);
  r.group=classify(r);r.kind='repository';r.id=r.name;r.scope='github';
  r.media=gallery[r.name]??r.media;
  r.fingerprint=sha(JSON.stringify(r));
 }
 return source;
}
export async function run(db,request,repos,token){
 const input=job.parse(request);
 if(input.op==='sync'){
  const load={baseline:()=>baseline,lab:()=>scenario(input.scenario),creator,headless:()=>pull(token||'')};
  return sync(db,input.scope,'manual',load[input.scope],input.dry);
 }
 const {scope,kind,id,fingerprint,field,value}=input;
 if(!fields[field].includes(value)||(scope==='github')!==(kind==='repository')||(field==='selection'&&scope!=='github'))throw Error('Invalid choice');
 const selected=scope==='github'?repos.rows.find(r=>r.name===id):(await snapshot(db,scope)).rows.find(r=>r.kind===kind&&r.id===id);
 if(!selected||selected.fingerprint!==fingerprint)throw Error('Stale selection');
 if(['placement','cover'].includes(field)){
   if(kind!=='package'||scope!=='baseline')throw Error('Recorded packages only');
   const index=art.indexOf(value);
   if(field==='cover'&&value!=='pending'&&(index<0||index>=JSON.parse(selected.payload).images.length))throw Error('Unknown reference');
 }
 if(field==='publication'&&value==='reviewed'){
   if(scope==='github'||['missing-review','hidden','disabled','unknown'].includes(selected.status))throw Error('Unavailable');
   const checks=await db.prepare('SELECT field FROM decisions WHERE scope=? AND kind=? AND id=? AND fingerprint=? AND value=?').bind(scope,kind,id,fingerprint,'verified').all();
   if(!['licence','media','category','metadata','delivery','price','security'].every(n=>checks.results.some(r=>r.field===n)))throw Error('Incomplete checks');
 }
 const now=new Date().toISOString();
 const batch=[db.prepare('INSERT INTO decisions VALUES(?,?,?,?,?,?,?) ON CONFLICT(scope,kind,id,fingerprint,field) DO UPDATE SET value=excluded.value,at=excluded.at').bind(scope,kind,id,fingerprint,field,value,now),
 db.prepare('INSERT INTO feed_audit(scope,at,actor,result,detail) VALUES(?,?,?,?,?)').bind(scope,now,'local-review','decision',JSON.stringify({kind,id,field,value,fingerprint}))];
 if(field!=='publication'&&value!=='verified')batch.push(db.prepare("UPDATE decisions SET value='pending',at=? WHERE scope=? AND kind=? AND id=? AND fingerprint=? AND field='publication' AND value='reviewed'").bind(now,scope,kind,id,fingerprint));
 await db.batch(batch);return {ok:true};
}
export async function readDesk(db,repos,token){
 const feeds={};
 for(const s of ['baseline','lab','headless','creator']){
  const {state,rows}=await snapshot(db,s);
  feeds[s]={state,rows:rows.map(r=>({...r,scope:s,payload:JSON.parse(r.payload)}))};
 }
 return {feeds,all,free:freeResources,fields,repos,configured:!!token,creator:existsSync(root+'creator.json'),
   decisions:(await db.prepare('SELECT * FROM decisions').all()).results,
   history:(await db.prepare('SELECT * FROM feed_audit ORDER BY serial DESC LIMIT 150').all()).results};
}

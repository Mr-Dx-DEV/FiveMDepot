import {z} from 'zod';
const key=z.union([z.number().int().positive().safe(),z.string().regex(/^[1-9]\d{0,17}$/)]).transform(String);
const title=z.string().trim().min(1).max(400);
const amount=z.union([z.string(),z.number().finite()]).transform(String)
  .pipe(z.string().regex(/^\d{1,12}(?:\.\d{1,6})?$/)).transform(s=>s.replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,''));
const categoryRef=z.object({id:key,name:title.optional()});
const ref=z.string().max(1800).refine(v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash}catch{return false}});
const evidence=z.strictObject({
 framework:title.nullish(),cfx_asset:z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/).nullish(),
 availability:z.enum(['active','hidden','disabled','unknown']),delivery:z.enum(['eligible','ineligible','unknown']),
 subscription:title.nullish(),discount:title.nullish(),dependencies:z.array(title).max(80),
 video:ref.nullish(),installation:z.string().max(6000).nullish(),licence_reference:title.nullish()
});
const media=z.object({type:z.string().optional(),url:ref.optional(),src:ref.optional(),name:title.optional()});
const pkg=z.object({
 id:key,name:title,description:z.string().max(90000).nullish(),type:title.nullish(),currency:z.string().regex(/^[A-Z]{3}$/),
 base_price:amount,total_price:amount,sales_tax:amount.nullish(),discount:amount.nullish(),
 image:ref.nullish(),media:z.array(media).max(60).nullish(),category:categoryRef.nullish(),
 recurring:z.boolean().nullish(),period:title.nullish(),period_frequency:z.union([z.string(),z.number()]).nullish(),
 dependencies:z.array(z.union([key,categoryRef])).max(150).nullish(),disabled:z.boolean().nullish(),hidden:z.boolean().nullish(),
 evidence:evidence.optional(),slug:z.string().max(200).nullish(),order:z.number().int().nullish()
});
const category=z.object({id:key,name:title,slug:z.string().nullish(),parent:categoryRef.nullish(),tiered:z.boolean().nullish(),
 description:z.string().max(90000).nullish(),packages:z.array(z.object({id:key})).nullish(),subcategories:z.array(z.unknown()).optional(),children:z.array(z.unknown()).optional()});
const response=z.object({data:z.array(z.unknown()).max(10000),links:z.object({next:z.nullish(z.never())}).partial().nullish(),
 meta:z.object({last_page:z.number().max(1).optional(),pagination:z.object({total_pages:z.number().max(1)}).optional()}).nullish()});
type Mode='baseline'|'lab'|'headless'|'creator';
type Reason='manual'|'scheduled'|'import';
type Requester=(url:string,init:RequestInit)=>Promise<Response>;
export type Item={kind:'package'|'category';id:string;payload:string;status:string};
type Cached=Item&{fingerprint:string;changed:string};
type DbState={version:number;last_ok:string|null;next_try:number|null};
type Change={id:string;kind:string;event:string;before?:string;after?:string;fields?:string[]};
class Failure extends Error{
  retryAt:number|null;
  constructor(code:string,retryAt:number|null=null){super(code);this.retryAt=retryAt}
}
function check(value:unknown,code:string):asserts value{if(!value)throw new Failure(code)}
export function normalize(categories:unknown,packages:unknown):Item[]{
 const seen=new Map<string,Item>(),groups=new Map<string,Set<string>>(),parents=new Map<string,string>();
 const push=(entry:Item)=>{
   const k=entry.kind+entry.id,prior=seen.get(k);
   check(!prior||prior.payload===entry.payload,'conflicting-duplicate');
   seen.set(k,entry);
 };
 function visit(raw:unknown,within?:string,depth=0){
   check(depth<=12,'category-depth');
   const {packages,children,subcategories,...c}=category.parse(raw);
   const parent=c.parent?.id??within;
   if(parent)parents.set(c.id,parent);
   push({kind:'category',id:c.id,payload:JSON.stringify({...c,parent:parent??null}),status:'listed'});
   for(const p of packages??[]){
    if(!groups.has(p.id))groups.set(p.id,new Set());
    groups.get(p.id)!.add(c.id);
   }
   for(const sub of [...children??[],...subcategories??[]])visit(sub,c.id,depth+1);
 }
 for(const c of response.parse(categories).data)visit(c);
 for(const id of parents.keys()){
   const path=new Set<string>();
   let parent:string|undefined=id;
   while(parent){
     check(!path.has(parent)&&seen.has('category'+parent),'bad-hierarchy');
     path.add(parent);parent=parents.get(parent);
   }
 }
 for(const entry of response.parse(packages).data){
   const p=pkg.parse(entry),links=new Set(groups.get(p.id));
   if(p.category){check(seen.has('category'+p.category.id),'unknown-category');links.add(p.category.id)}
   push({kind:'package',id:p.id,payload:JSON.stringify({...p,categories:[...links].sort()}),
    status:p.disabled?'disabled':p.hidden?'hidden':p.evidence?.availability??'listed'});
 }
 for(const id of groups.keys())check(seen.has('package'+id),'inconsistent-endpoints');
 check([...seen.values()].some(x=>x.kind==='package')&&[...seen.values()].some(x=>x.kind==='category'),'empty-snapshot');
 return [...seen.values()];
}
export async function pull(token:string,request:Requester=fetch,sleep=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms))){
 check(/^[a-zA-Z0-9_-]{6,128}$/.test(token),'no-store-identifier');
 async function get(path:string){
  for(let attempt=0;attempt<3;attempt++){
   let pause=300*2**attempt+Math.floor(Math.random()*150);
   try{
    const r=await request('https://headless.tebex.io/api/accounts/'+token+path,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'}});
    if(r.ok){
      check(r.status===200&&!r.headers.get('link')?.includes('rel="next"'),'partial-response');
      check(Number(r.headers.get('content-length')||0)<=4000000,'oversize');
      const reader=r.body?.getReader();check(reader,'empty-response');
      const decode=new TextDecoder();let size=0,raw='';
      for(;;){
        const step=await reader.read();if(step.done)break;
        size+=step.value.byteLength;
        if(size>4000000){await reader.cancel();throw new Failure('oversize')}
        raw+=decode.decode(step.value,{stream:true});
      }
      try{return JSON.parse(raw+decode.decode()) as unknown}catch{throw new Failure('malformed-json')}
    }
    await r.body?.cancel();
    check(r.status===429||r.status===408||r.status>=500,'provider-'+r.status);
    const delay=r.headers.get('retry-after');
    const ms=delay?(/^\d+$/.test(delay)?Number(delay)*1000:Date.parse(delay)-Date.now()):0;
    if(Number.isFinite(ms))pause=Math.max(pause,ms);
    if(pause>3000||attempt===2)throw new Failure('deferred-'+r.status,Date.now()+Math.max(pause,60000));
   }catch(e){
    if(e instanceof Failure)throw e;
    if(attempt===2)throw new Failure('network-timeout');
   }
   await sleep(pause);
  }
  throw new Failure('retry-budget');
 }
 return normalize(await get('/categories?includePackages=1'),await get('/packages'));
}
const fingerprint=async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
export async function snapshot(db:D1Database,scope:Mode){
 const [a,b]=await db.batch<DbState|Cached>([
  db.prepare('SELECT version,last_ok,next_try FROM feed_state WHERE scope=?').bind(scope),
  db.prepare('SELECT kind,id,payload,status,fingerprint,changed FROM feed_item WHERE scope=? ORDER BY kind,id').bind(scope)
 ]);
 return {state:(a!.results[0] as DbState|undefined)??{version:0,last_ok:null,next_try:null},rows:b!.results as Cached[]};
}
function price(s:string){const p=JSON.parse(s);return p.currency? p.currency+' '+p.base_price+' / '+p.total_price:undefined}
export async function sync(db:D1Database,scope:Mode,actor:Reason,load:()=>Promise<Item[]>,dry=true){
 const previous=await snapshot(db,scope);
 const {state}=previous;
 let time=new Date().toISOString();
 const audit=(result:string,detail:unknown)=>db.prepare('INSERT INTO feed_audit(scope,at,actor,result,detail) VALUES(?,?,?,?,?)')
  .bind(scope,time,actor,result,JSON.stringify(detail));
 try{
  check(!state.next_try||state.next_try<=Date.now(),'cooldown');
  const rows=await load();time=new Date().toISOString();
  check(rows.length,'empty-snapshot');
  check(rows.every(r=>r.payload.length<=200000),'oversize-item');
  const index=new Map(previous.rows.map(p=>[p.kind+p.id,p]));
  const current=new Map(rows.map(p=>[p.kind+p.id,p]));
  check(current.size===rows.length,'duplicate');
  const changes:Change[]=[],writes:D1PreparedStatement[]=[];
  for(const [k,old] of index)if(!current.has(k))current.set(k,{...old,status:'missing-review'});
  for(const [k,row] of current){
   const old=index.get(k);
   if(row.payload===old?.payload&&row.status===old.status)continue;
   const digest=await fingerprint(JSON.stringify([row.payload,row.status,state.version+1]));
   const before=old?price(old.payload):undefined,after=price(row.payload);
   const prior=JSON.parse(old?.payload??'{}'),next=JSON.parse(row.payload);
   const fields=[...new Set([...Object.keys(prior),...Object.keys(next)])].filter(n=>JSON.stringify(prior[n])!==JSON.stringify(next[n]));
   changes.push({kind:row.kind,id:row.id,event:!old?'discovered':row.status==='missing-review'?'missing-review':old.status!==row.status?'availability':before!==after?'price':'metadata',before,after,fields});
   writes.push(db.prepare('INSERT INTO feed_item(scope,kind,id,fingerprint,payload,status,changed) VALUES (?,?,?,?,?,?,?) ON CONFLICT(scope,kind,id) DO UPDATE SET fingerprint=excluded.fingerprint,payload=excluded.payload,status=excluded.status,changed=excluded.changed')
    .bind(scope,row.kind,row.id,digest,row.payload,row.status,time));
  }
  check(JSON.stringify(changes).length<950000,'review-size-limit');
  if(dry){await audit('dry-run',changes).run();return {ok:true,dry,changes,version:state.version,candidate:rows}}
  // Fail the entire batch on a competing successful refresh. No partial snapshots.
  await db.batch([
    db.prepare('INSERT INTO feed_guard(ok) SELECT CASE WHEN COALESCE((SELECT version FROM feed_state WHERE scope=?),0)=? THEN 1 ELSE 0 END').bind(scope,state.version),
    db.prepare('DELETE FROM feed_guard WHERE ok=1'),...writes,
    db.prepare('INSERT INTO feed_state(scope,version,last_ok,next_try) VALUES(?,?,?,NULL) ON CONFLICT(scope) DO UPDATE SET version=excluded.version,last_ok=excluded.last_ok,next_try=NULL').bind(scope,state.version+1,time),
    audit('applied',changes)
  ]);
  return {ok:true,dry,changes,version:state.version+1};
 }catch(err){
  const code=err instanceof Failure?err.message:err instanceof z.ZodError?'schema-rejected':'conflict-or-storage';
  const writes=[audit('held',{code})];
  if(err instanceof Failure&&err.retryAt)writes.push(db.prepare('INSERT INTO feed_state(scope,version,next_try) VALUES(?,0,?) ON CONFLICT(scope) DO UPDATE SET next_try=max(coalesce(next_try,0),excluded.next_try) WHERE version=?').bind(scope,err.retryAt,state.version));
  await db.batch(writes);
  return {ok:false,code,version:state.version,changes:[]};
 }
}
type Bindings={DB:D1Database;TEBEX_PUBLIC_TOKEN?:string;REFRESH_CRON?:string;SYNC_MODE?:string};
export default {
 async scheduled(controller:ScheduledController,env:Bindings){
  if(!env.REFRESH_CRON||controller.cron!==env.REFRESH_CRON||!env.TEBEX_PUBLIC_TOKEN)return;
  const result=await sync(env.DB,'headless','scheduled',()=>pull(env.TEBEX_PUBLIC_TOKEN!),env.SYNC_MODE!=='local-apply');
  if(!result.ok)throw new Error(result.code);
 }
};

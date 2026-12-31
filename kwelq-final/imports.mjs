import {URL} from 'node:url';
import {z} from 'zod';
import {normalize,snapshot,sync} from '../kwelq-desk/sync.ts';
import {digest} from '../kwelq-selection/owner.mjs';
import {all} from '../kwelq-desk/db.mjs';

export class Hold extends Error{}
const guard=(ok,msg)=>{if(!ok)throw new Hold(msg)};
// Reject non-printing characters except line breaks and tabs.
// eslint-disable-next-line no-control-regex
export const clean=value=>!/(?:[\u0000-\u0008\u000b\u000c\u000e-\u001f]|[\w.+-]+@[\w.-]+\.[a-z]+|-----BEGIN |(?:gh[pousr]_|github_pat_|sk_(?:live|test)_|AKIA)[\w-]{8,}|(?:password|api[_-]?key|secret|access[_-]?token|authorization)\s*[:=]|\/api\/webhooks\/|Bearer\s+\S+)/i.test(value);
const field=z.string().trim().min(1).max(400).refine(clean);
const id=z.string().regex(/^[1-9]\d{0,17}$/);
const money=z.string().regex(/^(0|[1-9]\d{0,11})(?:\.\d{1,6})?$/);
const optional=type=>type.optional().or(z.literal(''));
const reference=z.string().max(1500).refine(s=>{try{
 const u=new URL(s);return clean(s)&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&/^(?:[a-z0-9-]+\.)*(?:tebex\.io|tebex\.net|cloudfront\.net|youtube\.com|youtu\.be|vimeo\.com|kwelq\.com)$/.test(u.hostname);
}catch{return false}});
const common={captured:z.string().datetime(),category_id:id,category:field,parent_id:optional(id)};
const schema=z.strictObject({...common,package_id:id,title:field,currency:z.string().regex(/^[A-Z]{3}$/),base_price:money,total_price:money,
 availability:z.enum(['active','hidden','disabled','unknown']),delivery:z.enum(['eligible','ineligible','unknown']),
 framework:optional(field),dependencies:optional(field),subscription:optional(field),discount:optional(field),
 cfx_asset:optional(z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/)),image:optional(reference),video:optional(reference),
 licence_reference:optional(field),description:optional(field.max(12000)),installation:optional(field.max(6000))});
const keys=Object.keys(schema.shape);
const sample={captured:'2026-01-01T00:00:00Z',category_id:'99999991',category:'EXAMPLE ONLY',package_id:'99999992',title:'EXAMPLE ONLY',currency:'USD',base_price:'0.00',total_price:'0.00',availability:'unknown',delivery:'unknown'};
export const templates={json:JSON.stringify([Object.fromEntries(keys.map(k=>[k,sample[k]||'']))],null,2),csv:keys.join(',')+'\r\n'+keys.map(k=>sample[k]||'').join(',')+'\r\n'};
// Strict RFC-style quoting. Do not coerce IDs or money to floating point.
function csv(text){
 const rows=[];let line=[],value='',quoted=false,closed=false;
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n';
  if(quoted){
   if(c==='"'){if(text[i+1]==='"'){value+='"';i++}else{quoted=false;closed=true}}
   else value+=c;
  }else if(c===','||c==='\n'||c==='\r'){
   line.push(value);value='';closed=false;
   guard(line.length<=keys.length,'Too many columns.');
   if(c!==','){
    if(line.length>1||line[0]!=='')rows.push(line);
    if(c==='\r'&&text[i+1]==='\n')i++;
    line=[];guard(rows.length<=2001,'Limit each file to 2,000 rows.');
   }
  }else if(c==='"'&&!value&&!closed)quoted=true;
  else{guard(c!=='"'&&!closed,'Invalid CSV quotes. Double quotes inside a quoted cell.');value+=c}
 }
 guard(!quoted,'Unclosed CSV quote.');
 const head=rows.shift()||[];
 guard(new Set(head).size===head.length&&head.every(k=>keys.includes(k)),'Unexpected or duplicate CSV heading. Use the template headings.');
 return rows.map((a,i)=>{guard(a.length===head.length,'Wrong column count in data row '+(i+1));return Object.fromEntries(head.map((k,j)=>[k,a[j]]))});
}
export function parseFile(format,raw){
 const text=raw.replace(/^\uFEFF/,'');
 let rows;
 try{rows=format==='csv'?csv(text):JSON.parse(text)}catch(e){if(e instanceof Hold)throw e;throw new Hold('Invalid JSON. Use an array of catalogue rows.')}
 guard(Array.isArray(rows)&&rows.length>0&&rows.length<=2000,'Supply 1–2,000 catalogue rows.');
 const cats=new Map(),packages=new Map();let captured;
 for(const [i,obj] of rows.entries()){
  const no='Row '+(i+1)+' · ';
  const only=obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>keys.includes(k))&&keys.filter(k=>!Object.hasOwn(common,k)).every(k=>!Object.hasOwn(obj,k)||obj[k]==='');
  const result=only?z.object(common).safeParse(obj):schema.safeParse(obj);
  if(!result.success)throw new Hold(no+'check '+(result.error.issues[0].path[0]||'unexpected columns')+'. Use strings and remove sensitive information.');
  const v=result.data;
  guard(![v.title,v.category].includes('EXAMPLE ONLY')&&v.package_id!=='99999992'&&v.category_id!=='99999991',no+'replace all example data.');
  guard(Date.parse(v.captured)<=Date.now()+60000&&(!captured||v.captured===captured),no+'use one UTC capture time for the entire file.');
  captured=v.captured;
  const c={id:v.category_id,name:v.category,parent:v.parent_id?{id:v.parent_id}:null};
  guard(!cats.has(c.id)||JSON.stringify(cats.get(c.id))===JSON.stringify(c),no+'conflicting category name or parent.');
  cats.set(c.id,c);if(only)continue;
  guard(!packages.has(v.package_id),no+'duplicate package ID.');
  packages.set(v.package_id,{id:v.package_id,name:v.title,category:{id:c.id},currency:v.currency,base_price:v.base_price,total_price:v.total_price,
   description:v.description||null,image:v.image||null,evidence:{availability:v.availability,delivery:v.delivery,
    dependencies:(v.dependencies||'').split('|').map(x=>x.trim()).filter(Boolean),
    ...Object.fromEntries(['framework','subscription','discount','cfx_asset','video','licence_reference','installation'].filter(k=>v[k]).map(k=>[k,v[k]]))}});
 }
 try{return normalize({data:[...cats.values()]},{data:[...packages.values()]}).map(r=>({...r,payload:JSON.stringify({...JSON.parse(r.payload),observed:captured})}))}
 catch{throw new Hold('Check category parents, URL and field lengths. Include at least one package.')}
}
const request=z.strictObject({op:z.literal('import'),format:z.enum(['csv','json']),text:z.string().min(1).max(1500000),confirm:z.string().length(64).optional()});
export async function ingest(db,body){
 const {format,text,confirm}=request.parse(body),items=parseFile(format,text);
 const before=await snapshot(db,'creator'),fingerprint=digest(JSON.stringify([before.state.version,items]));
 guard(!confirm||confirm===fingerprint,'The input or Creator snapshot changed. Preview again.');
 const result=await sync(db,'creator','import',async()=>items,!confirm);
 guard(result.ok,'Import held. Check the audit trail.');
 const packages=items.filter(x=>x.kind==='package'),seen=new Set(packages.map(r=>r.id));
 const summary=packages.map(r=>{
  const a=all.find(x=>x.packageId===r.id),p=JSON.parse(r.payload);
  return {id:r.id,title:p.name,status:r.status,price:p.currency+' '+p.base_price+' / '+p.total_price,
   comparison:!a?'New · private':a.currency!==p.currency||String(a.priceCents/100)!==p.total_price?'Price check':a.title!==p.name?'Title change':'Recorded price matches'};
 });
 return {fingerprint,applied:!!confirm,summary,changes:result.changes,missing:all.filter(p=>!seen.has(p.packageId)).map(p=>p.packageId)};
}

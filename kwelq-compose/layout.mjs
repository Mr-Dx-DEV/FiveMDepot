import {createHash,randomUUID} from 'node:crypto';

import ts from 'typescript';
import {z} from 'zod';
import {parseHTML} from '../../km02f/node_modules/linkedom/esm/index.js';
import {clean} from '../../../kwelq-final/imports.mjs';
import {check} from './engine.mjs';
import {active,sites,ratio} from './schema.mjs';
import {append,audit,current,unpack} from './db.mjs';
const key=s=>'u'+createHash('sha256').update(s).digest('hex').slice(0,18);
const sessions=new Map();
const plain=z.string().trim().min(1).max(2000).regex(/^[^<>\u202a-\u202e\u2066-\u2069]+$/u).refine(t=>clean(t)&&!/javascript\s*:|\bon\w+\s*=|data\s*:|https?:\/\//i.test(t));
const date=z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/).refine(x=>Number.isFinite(Date.parse(x+'Z'))&&new Date(x+'Z').toISOString().slice(0,16)===x);
const asset=z.string().regex(/^[a-zA-Z0-9_-]{1,95}$/);
const hex=z.string().regex(/^#[0-9a-f]{6}$/i);
const edit=z.strictObject({
 text:plain,href:z.string().regex(/^\/(agency|store|docs|support)\/[a-z0-9/-]*$/),start:date,end:date,hidden:z.boolean(),
 image:asset,video:asset,poster:asset,background:asset,alt:plain,ink:hex,paper:hex,rank:z.int().min(0).max(4096),
 motion:z.enum(['Still','Follow theme'])
}).partial();
const layer=z.strictObject({access:z.enum(['Listed','Unlisted','Private']),changes:z.record(z.string().regex(/^u[a-f0-9]{18}$/),edit)});
const command=z.strictObject({site:z.enum(Object.keys(sites)),op:z.enum(['open','draft','publish','history']),path:z.string().max(230).regex(/^\/[a-z0-9_/-]*$/),
 token:z.string().uuid().optional(),v:z.int().nonnegative().optional(),base:z.int().nonnegative().optional(),data:layer.optional(),confirm:z.boolean().optional(),revision:z.int().positive().optional()});
const on=x=>!x?.hidden&&(!x?.start||Date.parse(x.start+'Z')<=Date.now())&&(!x?.end||Date.parse(x.end+'Z')>Date.now());
const record=(list,path)=>list.find(x=>x.id===path);
const bare={access:'Listed',changes:{}};
function getSession(s,token,site,path){
 const entry=sessions.get(token);
 if(entry&&entry.until>Date.now()&&s?.id===entry.id&&entry.site===site&&entry.path===path)return entry;
}
export const canPreview=(s,u,site,path)=>!!getSession(s,u.searchParams.get('canvas'),site,path);
export async function editor(db,s,input,origin,inspect){
 const q=command.parse(input),{site,path,op}=q;
 const pathKey='/'+site+path;
 const pub='layout-'+site,own='draft-'+site;
 const main=record(await current(db,pub),path),draft=record(await current(db,own),path);
 const base=main?.v||0,v=draft?.v||0;
 if(op==='history'){
  const row=await db.prepare('SELECT * FROM revisions WHERE site=? AND id=? AND v=?').bind(pub,path,q.revision).first();
  check(row);return unpack(row).data;
 }
 if(op==='open'){
  for(const [k,val] of sessions)if(val.until<Date.now())sessions.delete(k);
  if(sessions.size>=100)sessions.delete(sessions.keys().next().value);
  const spec=await inspect(pathKey),token=randomUUID();
  check(Array.isArray(spec.parts));
  const data=draft?.data||main?.data||bare;
  sessions.set(token,{id:s.id,site,path,until:Date.now()+1800000,data,spec});
  return {...spec,data,base,v,token,preview:origin+pathKey+'?canvas='+token};
 }
 const entry=getSession(s,q.token,site,path);
 check(entry,'Reopen this page to start a new editing session.');
 check(q.base===base&&q.v===v,'Newer changes exist. Reopen the editor.');
 const data=q.data,publishing=op==='publish';
 check(data&&(!publishing||q.confirm===true));
 const spec=publishing?await inspect(pathKey):entry.spec;
 const parts=new Map(spec.parts.map(x=>[x.id,x]));
 for(const [id,d] of Object.entries(data.changes)){
  const item=parts.get(id);
  if(!item){check(JSON.stringify(d)===JSON.stringify(main?.data.changes[id]),'A component has changed. Reset unavailable overrides.');continue}
  for(const field of Object.keys(d))check(item.fields.includes(field),'Unsupported field');
  if(d.href)check(spec.routes.includes(d.href),'Select a visible route');
  if(d.start&&d.end)check(d.start<d.end,'End must follow start.');
  if(d.paper||d.ink)check(d.ink&&d.paper&&ratio(d.ink,d.paper)>=4.5,'Choose a foreground and background with 4.5:1 contrast.');
  for(const f of ['image','poster','background','video'])if(d[f])check(spec.media.some(m=>m.id===d[f]&&m.type===(f==='video'?'video':'image')),'Select published media in this workspace.');
 }
 const make=site=>append(db,{site,id:path,v:site===pub?base:v,kind:'Layout',status:site===pub?'Published':'Draft',data});
 await db.batch([make(own),...(publishing?[make(pub)]:[]),audit(db,site,s.role,'Layout '+op,path)]);
 entry.data=data;entry.until=Date.now()+1800000;
 return {base:base+Number(publishing),v:v+1};
}
export function visibility(site,layers,hidden,path,list){
 for(const r of layers){
  const url='/'+site+r.id;
  if(r.data.access==='Private'||r.data.access==='Unlisted'&&url!==path)hidden.add(url);
 }
 if(site==='store'&&list.some(x=>x.id==='game-fivem'&&!active(x)))hidden.add('/store/games/fivem');
 for(const slug of ['devyn-backitems','employment-lb-phone']){
  if(hidden.has('/store/resources/'+slug)||hidden.has('/store/games/fivem')){
   hidden.add('/store/resources/'+slug);hidden.add('/docs/products/'+slug);
   if(slug.startsWith('employment'))hidden.add('/agency/portfolio/employment');
  }
 }
}
function library(rows,media){
 return rows.filter(x=>x.kind==='Media'&&active(x)&&x.data.proof&&media.data.get(x.data.file)).map(x=>({
  id:x.id,title:x.data.title,alt:x.data.alt,type:media.data.get(x.data.file).mime.split('/')[0]
 }));
}
export function style(site,layers,rows,s,u,media){
 const path=u.searchParams.get('page');
 const data=getSession(s,u.searchParams.get('canvas'),site,path)?.data||record(layers,path)?.data;
 const lib=library(rows,media);
 const css=['video.part-player{display:block;max-width:100%;margin:1rem auto;border-radius:12px}'];
 if(data?.access==='Private'&&!getSession(s,u.searchParams.get('canvas'),site,path))return css.join('');
 if(data)for(const [id,d] of Object.entries(data.changes)){
  if(!on(d))continue;
  const selector='[data-part="'+id+'"]';
  if(d.paper)css.push(selector+'{color:'+d.ink+'!important;background-color:'+d.paper+'!important;-webkit-text-fill-color:currentColor!important}');
  if(d.background&&lib.some(m=>m.id===d.background))css.push(selector+'{background-image:linear-gradient(#0009,#0009),url("/'+site+'/__media/'+d.background+'")!important;background-size:cover!important}');
  if(d.motion==='Still')css.push(selector+','+selector+' *{animation:none!important;transition:none!important;transform:none!important}');
 }
 return css.join('\n');
}

const tidy=t=>t.replace(/\s+/g,' ').trim();
const unit='section,main>.paths,.category-strip,.after-collection,article,.card,.project,[data-panel],details,.classic-display,.n3xdir-banner';
const selector=unit+',h1,h2,h3,h4,p,li,summary,blockquote,a,img,.lua-line,.depot-label,.pick-tabs button,.modes button,.eyebrow,.lead,.kicker,figcaption,dt,dd';
const textOnly=e=>[...e.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim());
function scan(doc,site,sub){
 const counts=new Map(),parts=[],nodes=new Map(),groups=new Map();
 const identify=e=>{
  if(!e)return 'main';
  if(groups.has(e))return groups.get(e);
  const name=[e.localName,e.id,e.getAttribute('data-origin')||e.getAttribute('property')||e.getAttribute('name'),e.getAttribute('data-id'),e.getAttribute('class')?.replace(/\b(current|active)\b/g,'').trim(),e.getAttribute('href'),e.getAttribute('src'),e.dataset.pick,e.dataset.view].join('|');
  const anchor=e.closest('article,.card,.project')===e?e.querySelector('a')?.getAttribute('href'):'';
  const label=e.matches('h1,h2,h3,h4,p,.lua-line,summary,li,button')?tidy(e.textContent).slice(0,100):'';
  const seed=[e.parentElement?identify(e.parentElement):site+sub,name,anchor,label].join('/');
  const i=counts.get(seed)||0;counts.set(seed,i+1);
  const id=key(seed+'#'+i);groups.set(e,id);return id;
 };
 function add(e,kind,fields,text='',node=null){
  const id=node?key(identify(e)+':'+textOnly(e).indexOf(node)):identify(e);
  const group=fields.includes('rank')?identify(e.parentElement):'';
  const href=e.getAttribute('href')||'';
  const name=tidy(text||e.getAttribute('alt')||e.querySelector('h1,h2,h3,summary')?.textContent||e.getAttribute('class')||e.localName).slice(0,95);
  parts.push({id,kind,group,name,text,href,fields,alt:e.getAttribute('alt')||'',region:e.closest('footer')?'Footer':e.closest('header,#navigation')?'Navigation':e.closest('.classic-hero')?'Showcase':'Page'});
  nodes.set(id,{e,node});
 }
 const base=['hidden','start','end','motion','paper','ink'];
 for(const e of doc.querySelectorAll('head title,head meta[name="description"],head meta[property="og:title"],head meta[property="og:description"]')){
  const title=e.localName==='title',field=title?'Page title':e.getAttribute('property')||'Meta description';
  const text=title?e.textContent:e.getAttribute('content');
  add(e,'SEO',['text'],text||'');
  parts.at(-1).name=field;parts.at(-1).region='Metadata';
 }
 for(const e of doc.querySelectorAll(selector)){
  if(!e.closest('main,header,footer,#navigation')||e.closest('svg,dialog,.launcher,form,pre:not(.inert-code pre),[aria-hidden=true]')&&!e.matches('.lua-line')||e.matches('details.launcher'))continue;
  if(e.closest('.n3xdir-row')&&!e.matches('article'))continue;
  if(e.matches('.lua-line')){add(e,'Terminal', [...base,'text'],e.textContent.slice(2));continue}
  if(e.matches('img')){add(e,e.closest('.classic-shot')?'Slide':'Image',[...base,'image','alt','rank']);continue}
  if(e.matches(unit)){
   add(e,e.matches('article,.project,.card')?'Card':'Section',[...base,'rank','background','video','poster']);continue;
  }
  const link=e.matches('a'),target=e.getAttribute('href')||'',btn=e.matches('button');
  const kind=link?(target.includes('/c/')?'Category':'Link'):btn?'Control':e.matches('h1,h2,h3,h4')?'Heading':'Copy';
  const allowed=link&&/^\/(store|agency|docs|support)\//.test(target)&&!e.closest('.resource,.project,.n3xdir-row');
  const fields=btn&&e.matches('[data-view]')?['motion','ink','paper']:[...base];
  if(allowed)fields.push('href');
  if(link&&e.parentElement.matches('nav,.chips,.category-strip,.tabs,footer'))fields.push('rank');
  const nested=link&&e.querySelector('span:not([aria-hidden])');
  if(nested&&!textOnly(e).length&&textOnly(nested).length===1&&tidy(nested.textContent)===tidy(e.textContent)){
   const [node]=textOnly(nested);
   add(e,kind,[...fields,'text'],node.textContent.trim(),node);continue;
  }
  const texts=textOnly(e);
  if(texts.length===1)add(e,kind,[...fields,'text'],texts[0].textContent.trim(),texts[0]);
  else{
   add(e,kind,kind==='Heading'?[...fields,'text']:fields,tidy(e.textContent));
   for(const t of texts)add(e,'Text run',['text','hidden','start','end'],t.textContent.trim(),t);
  }
  if(e.matches('h1,h2,h3,a'))for(const child of e.querySelectorAll('strong,em,b,span:not([aria-hidden]),small')){
   if(child.closest('svg,.lua-line')||child.matches(selector))continue;
   for(const t of textOnly(child))add(child,'Text run',['text','hidden','start','end'],t.textContent.trim(),t);
  }
 }
 return {parts,nodes};
}
function repair(doc,hidden){
 for(const a of doc.querySelectorAll('a[href]')){
  const url=a.getAttribute('href').split(/[?#]/)[0];
  if(hidden.has(url))(a.closest('.resource,.card,.project,.n3xdir-row')||a).remove();
 }
 for(const opt of doc.querySelectorAll('select[name=category] option'))if(hidden.has('/store/c/'+opt.value))opt.remove();
 const picker=doc.querySelector('.art-picker');
 if(picker){
  const shots=[...doc.querySelectorAll('.classic-shot img')];
  if(!shots.length)picker.closest('.classic-display')?.remove();
  else{
   picker.replaceChildren(...shots.map((img,i)=>{
    const b=img.picker;b.setAttribute('aria-pressed',String(!i));b.textContent=String(i+1).padStart(2,'0');
    b.setAttribute('aria-label',b.textContent+' · Show '+b.dataset.name+' artwork');
    img.toggleAttribute('hidden',!!i);return b;
   }));
   const caption=doc.querySelector('.art-caption b');if(caption)caption.textContent=shots[0].picker.dataset.name;
  }
 }
 for(const el of doc.querySelectorAll('.resource,.n3xdir-row')){
  if(!el.querySelector('h2 a,a[href*="/resources/"]')||!el.querySelector('h2'))el.remove();
 }
 const tabs=[...doc.querySelectorAll('[data-pick]')];
 if(!tabs.length)doc.querySelector('.pick-controls')?.remove();
 else if(!tabs.some(x=>x.getAttribute('aria-pressed')==='true'))tabs[0].setAttribute('aria-pressed','true');
 const root=doc.querySelector('.n3xdir');
 if(root&&!root.querySelector('.n3xdir-results')){
  for(const e of root.querySelectorAll('.n3xdir-controls,.n3xdir-count,.n3xdir-empty'))e.remove();
 }
 for(const group of doc.querySelectorAll('.switcher')){
  const choices=[...group.querySelectorAll('button')];
  for(const b of choices)if(b.panel&&!b.panel.isConnected)b.remove();
 }
}
export function project({html,site,sub,rows,hidden,layers,inspect,s,u,media,routes}){
 const entry=getSession(s,u.searchParams.get('canvas'),site,sub);
 if(u.searchParams.has('canvas')&&!entry)return null;
 const layer=entry?.data||record(layers,sub)?.data||bare;
 if(site==='store'&&sub==='/'){
  const base=rows.find(r=>r.data.path==='/'&&r.kind==='Page'&&r.id.startsWith('base-'));
  if(base?.v>1){
   const {document}=parseHTML(html);
   if(base.data.seoTitle)document.title=base.data.seoTitle;
   for(const [selector,content] of [['meta[name=description]',base.data.description],['meta[property="og:title"]',base.data.ogTitle]])if(content)document.querySelector(selector)?.setAttribute('content',content);
   html=document.toString();
  }
 }
 if(!entry&&!inspect&&!Object.keys(layer.changes).length&&!hidden.size)return html;
 const {document:doc}=parseHTML(html);
 const {parts,nodes}=scan(doc,site,sub);
 const lib=library(rows,media);
 if(inspect)return {parts,media:lib,routes};
 const uri=(id,type)=>lib.some(x=>x.id===id&&x.type===type)?'/'+site+'/__media/'+id:'';
 const groups=new Map();
 const shots=[...doc.querySelectorAll('.classic-shot img')];
 const controls=[...doc.querySelectorAll('.art-picker button')];
 shots.forEach((e,i)=>{e.picker=controls[i]});
 for(const group of doc.querySelectorAll('.switcher')){
  const panels=group.parentElement.querySelectorAll('[data-panel]');
  group.querySelectorAll('button').forEach((b,i)=>{b.panel=panels[i]});
 }
 for(const item of parts){
  const {id,kind,group}=item,{e,node}=nodes.get(id),d=layer.changes[id]||{};
  if(!on(d)){
   if(e.matches('.classic-shot img')&&e.picker)e.picker.remove();
   if(kind==='Text run'&&node)node.remove();else e.remove();
   continue;
  }
  if(group){
   if(!groups.has(group))groups.set(group,[]);
   groups.get(group).push({e,rank:d.rank});
  }
  if(!Object.keys(d).length)continue;
  e.dataset.part=id;
  if(d.text){
   if(kind==='SEO'){
    if(e.localName==='title')e.textContent=d.text;else e.setAttribute('content',d.text);
   }
   else if(kind==='Terminal')e.replaceChildren(e.querySelector('small'),doc.createTextNode(d.text));
   else if(!node&&kind==='Heading')e.textContent=d.text;
   else if(node)node.textContent=node.textContent.replace(/\S[\s\S]*\S|\S/,()=>d.text);
   if(e.hasAttribute('aria-label')&&kind!=='Text run')e.setAttribute('aria-label',d.text);
  }
  if(d.href){if(routes.includes(d.href))e.setAttribute('href',d.href);else e.remove()}
  if(d.image&&uri(d.image,'image')){
   e.removeAttribute('srcset');e.setAttribute('src',uri(d.image,'image'));e.setAttribute('alt',lib.find(x=>x.id===d.image).alt);
  }
  if(d.alt)e.setAttribute('alt',d.alt);
  if(e.picker&&d.alt)e.picker.dataset.name=d.alt;
  if(uri(d.video,'video')){
   const v=doc.createElement('video');v.className='part-player';v.setAttribute('controls','');v.setAttribute('preload','none');
   v.setAttribute('aria-label',lib.find(x=>x.id===d.video).alt);v.setAttribute('src',uri(d.video,'video'));
   if(uri(d.poster,'image'))v.setAttribute('poster',uri(d.poster,'image'));e.append(v);
  }
 }
 for(const items of groups.values()){
  if(!items.some(x=>x.rank!==undefined))continue;
  const slots=items.map(({e})=>{const slot=doc.createComment('slot');e.before(slot);return slot});
  items.sort((a,b)=>(a.rank??9999)-(b.rank??9999)).forEach(({e},i)=>slots[i].replaceWith(e));
 }
 if(entry){
  for(const {id} of parts){const {e}=nodes.get(id);e.setAttribute('data-scan-'+id,'')}
  const tag=doc.createElement('script');tag.setAttribute('src','/'+site+'/__point.js');doc.body.append(tag);
 }
 repair(doc,hidden);
 if(Object.keys(layer.changes).length){
  const link=doc.createElement('link');link.setAttribute('rel','stylesheet');
  link.setAttribute('href','/'+site+'/__parts.css?page='+encodeURIComponent(sub)+(entry?'&canvas='+u.searchParams.get('canvas'):''));
  doc.head.append(link);
 }
 return doc.toString();
}

// Work on complete literal rows only. Preserve the actual interaction controllers.
let script,arrays;
function index(source){
 if(source===script)return arrays;
 script=source;arrays=[];
 const file=ts.createSourceFile('local.js',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 function visit(n){
  if(ts.isArrayLiteralExpression(n)&&n.elements.length){
   const items=n.elements.map(e=>e.getText(file));
   const kind=items.every(x=>x.startsWith('{slug:'))?'catalogue':items[0].startsWith('["installation",')?'docs':items[0].startsWith('["orders",')?'support':
    items.every(x=>x.startsWith('["'))&&items.some(x=>x.includes(',"docs",')||x.includes(',"support",'))?'tree':'';
   if(kind){arrays.push({kind,items,start:n.getStart(file),end:n.end});return}
  }
  ts.forEachChild(n,visit);
 }
 visit(file);return arrays.reverse();
}
export function client(source,hidden,ids){
 let js=source
  .replace('X(".paths").addEventListener','X(".paths")?.addEventListener')
  .replace('X(".help input").addEventListener','X(".help input")?.addEventListener')
  .replace('n.append(s,a,f),e.after(n)','n.append(s,a,f),e?.after(n)')
  .replace('if(c){let E=$("img",c)','if(c&&$("img",c)){let E=$("img",c)');
 if(hidden.has('/docs/versions'))js=js.replace('if(r){let E=N("a","","Version notes','if(false){let E=N("a","","Version notes');
 const slugs=['employment-lb-phone','devyn-backitems'].filter(x=>hidden.has('/store/resources/'+x));
 if(hidden.size){
  for(const {kind,items,start,end} of index(js)){
   const visible=items.filter(row=>{
    if(kind==='catalogue')return !slugs.some(x=>row.includes('slug:"'+x+'"'));
    const parts=[...row.matchAll(/"([^"]*)"/g)].map(m=>m[1]);
    const url=kind==='tree'?'/'+parts[2]+'/'+parts[3]:'/'+kind+'/'+parts[0];
    return !hidden.has(url);
   });
   js=js.slice(0,start)+'['+visible.join(',')+']'+js.slice(end);
  }
  if(slugs.length){
   js=js.replace(/(\w+)\.slug==="employment-lb-phone"\?"employment":"backitems"/g,slugs.length===2?'""':slugs.includes('devyn-backitems')?'"employment"':'"backitems"');
   if(slugs.includes('devyn-backitems'))js=js.replace(/(?:devyn[- ])?backitems/gi,'');
   if(slugs.includes('employment-lb-phone'))js=js.replace(/employment(?:-lb-phone| for LB Phone)?/gi,'');
  }
 }
 js=js.replace(/\w+\('footer \[data-site="'\+(\w+)\+'"\]'\)\.href/g,(_,site)=>'(location.origin+"/"+'+site+')');
 if(ids){
  const visible=hidden.has('/store/free')||hidden.has('/store/c/free-assets')?[]:ids.filter(x=>!hidden.has('/store/free/resource/'+x));
  const clear=`(function(){try{for(const [k,allowed] of Object.entries(${JSON.stringify({'n3x.community.bookmarks.v1':visible})})){
   if(localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(JSON.parse(localStorage.getItem(k)).filter(id=>allowed.includes(String(id)))))}
  }catch{}})();\n`;
  js=clear+js;
  if(slugs.length)js=`try{for(const k of ['n3x.saved','n3x.recent'])if(localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(JSON.parse(localStorage.getItem(k)).filter(x=>${JSON.stringify(['employment-lb-phone','devyn-backitems'].filter(x=>!slugs.includes(x)))}.includes(x))))}catch{};\n`+js;
 }
 return js;
}

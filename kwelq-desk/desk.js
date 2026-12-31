/* global document,window,fetch */
import {n,p,label,link,btn,pill,select,input,say,dialog,section,row,empty,pairs,$} from './ui.js';
import {reviews,sources} from './reviews.js';
const pages={
 home:'Overview',inventory:'Tebex inventory',reconcile:'Reconciliation',missing:'Evidence gaps',products:'Product gallery',sync:'Synchronization',github:'GitHub selection',free:'Free placements',reviews:'Review lab',manage:'Licensing & approval',audit:'Audit trail',next:'Owner checklist'
};
const main=$('main'),prefix='http://127.0.0.1:8832/',privateURL='http://127.0.0.1:8833/store/';
const fmt=(amount,currency='USD')=>currency+' '+(amount/100).toFixed(2);
const tools=(...c)=>n('div','tools',...c);
const date=v=>v?new Date(v).toISOString().slice(0,16).replace('T',' ')+' UTC':'Never';
const missing='Evidence required';
const nav=$('nav');
let db,cleanup,report,selected='baseline',simulation='initial';
const approved=()=>db.free.map(r=>r.title);
for(const [key,name] of Object.entries(pages)){
 if(key==='home'||key==='inventory'||key==='github'||key==='manage')nav.append(label(({home:'Workspace',inventory:'Commerce',github:'Community',manage:'Controls'})[key]));
 nav.append(link(name,'#'+key));
}
async function api(body){
 const res=await fetch(body?'/action':'/state',{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Desk':$('meta[name="desk"]').content},body:body?JSON.stringify(body):undefined});
 const o=await res.json();if(!res.ok)throw Error(o.error?.message||'Local request held');return o.data;
}
function table(headings,content){
 const grid=n('table','',n('thead','',n('tr','',...headings.map(t=>n('th','',t)))),n('tbody','',...content.map(c=>n('tr','',...c.map(v=>n('td','',v))))));
 const wrap=n('div','table',grid);wrap.tabIndex=0;return wrap;
}
function bar(title,value,context,url){return link('',url,'stat').appendChild(n('div','',label(title),n('strong','',value),p(context))).parentElement}
function overview(){
 const hero=n('section','hero',label('N3X   /   RELEASE WORKSPACE'),n('h2','','Catalogue',n('br'),'under review.'),p('Review the recorded inventory, compare sources and check the evidence for each release.'),row(link('Explore inventory →','#inventory','primary'),link('View private store ↗',privateURL,'ghost')));
 const stats=n('section','stats',bar('Tebex records',db.all.length,'Current total unknown','#reconcile'),bar('Repositories',db.repos.rows.length,db.repos.rows.filter(r=>r.private).length+' private · owner view','#github'),bar('Approved free',db.free.length,'Pinned sources','#free'),bar('Synthetic feedback','5,245','Four isolated datasets','#reviews'));
 main.append(hero,stats,n('div','two',
 section('Ready to inspect',p('All recorded packages remain unavailable. Preview the studio, check the original list prices and compare configurations.'),row(link('Bundle Studio ↗',privateURL+'#bundle'),link('Compare ↗',privateURL+'#compare'),link('Explorer ↗',privateURL+'#maps'))),
 section('Evidence required',p('Creator-only visibility, fulfilment and rights remain open. No provider or publication action is available.'),link('Review owner steps →','#next'))));
}
function decision(r,field){
 return db.decisions.find(d=>d.scope===r.scope&&d.kind===r.kind&&d.id===r.id&&d.field===field&&d.fingerprint===r.fingerprint)?.value||'pending';
}
function control(r,field,title=field){
 const options=field==='cover'?db.fields.cover.slice(0,r.payload.images.length+1):db.fields[field];
 const dropdown=select(title,options,async value=>{
  dropdown.disabled=true;
  try{
   await api({op:'decide',kind:r.kind,id:r.id,scope:r.scope,fingerprint:r.fingerprint,field,value});
   db=await api();
   say('Local review saved. Publication stays locked.');
   for(const match of document.querySelectorAll('select[data-revision]'))if(match.dataset.revision===r.fingerprint&&match.dataset.field===field)match.value=value;
   if(field!=='publication'&&value!=='verified')for(const x of document.querySelectorAll('[data-publication]'))if(x.dataset.publication===r.id)x.value=decision(r,'publication');
  }catch(err){say(err.message);dropdown.value=decision(r,field)}
  finally{dropdown.disabled=false}
 },decision(r,field));
 dropdown.dataset.revision=r.fingerprint;dropdown.dataset.field=field;
 if(field==='publication')dropdown.dataset.publication=r.id;
 return dropdown;
}
function checks(r){
 return section('Local licensing checklist',p('Review evidence offline before marking a check verified. These local marks never change provider data, prices, public listings or owner approval.'),
  ...['licence','media','category','metadata','delivery','security','price','publication'].map((field,i)=>n('div','check',n('span','',['Licence and seller authority','Media rights and approval','Category and parent','Description, framework, dependencies','Asset mapping and fulfilment','Security and platform review','Price, currency, subscription','Local review outcome'][i]),control(r,field))));
}
const item=id=>db.feeds.baseline.rows.find(x=>x.kind==='package'&&x.id===id);
function entry(p){return link(p.title,'#product/'+p.packageId,'title')}
function product(id){
 const a=db.all.find(r=>r.packageId===id);if(!a)return main.append(empty('That identifier is outside the recorded catalogue.'));
 const r=item(id);
 main.append(link('← Inventory','#inventory'),n('section','hero product',label('COLLECTION ART　/　'+a.category+'　/　'+a.packageId),n('h2','',a.title),row(pill(fmt(a.priceCents,a.currency)),pill('Tebex · Unavailable','hold')),p(a.description),link('Open product preview ↗',privateURL+'products/n3x-'+id,'primary')),
 n('div','two',section('Recorded metadata',pairs([['Observation','18 December 2026 · Public store'],['Framework claim',a.compatibility],['Dependencies',missing],['Installation / revisions',missing],['Discount / subscription',missing],['Cfx.re / delivery',missing],['Rights',a.rights],['Specific issue',a.issue||'Verify seller claims and licence'],['Customer reviews','No approved feed']]),
 row(link('Provider listing ↗',a.url),link('Documentation ↗',prefix+'docs/compatibility'),link('Support ↗',prefix+'support/products'),link('Synthetic reviews →','#reviews/store/'+id))),checks(r)),
 section('Media references · rights pending',p('Source links only. No recorded image is approved for display. No approved gameplay video.'),row(...a.images.map((u,i)=>link('Reference '+(i+1)+' ↗',u))),row(label('Proposed cover'),control(r,'cover'),label('Proposed category'),control(r,'placement')),p('Proposals stay local. Changing either resets the review outcome. The recorded listing stays unchanged.'),row(link('Compare ↗',privateURL+'#compare'),link('Local bundle ↗',privateURL+'#bundle'))),
 section('Other recorded scripts',...db.all.filter(v=>v!==a).slice(0,3).map(v=>p(entry(v)))));
}
function browse(view){
 let term='',filter='All',order='Recorded';
 const area=n('div'),count=n('output');
 const search=input('Search title, ID or framework',v=>{term=v.trim().toLowerCase();render()});
 const filters=tools(search,select('Inventory filter',['All','Flagged','Framework missing','Media pending','Reviewed locally'],v=>{filter=v;render()}),select('Order',['Recorded','Price ↑','Price ↓','Title'],v=>{order=v;render()}),count);
 function render(){
  const rows=db.all.filter(a=>(a.title+' '+a.packageId+' '+(a.compatibility||'')).toLowerCase().includes(term)&&
   (filter==='All'||filter==='Flagged'&&a.issue||filter==='Framework missing'&&!a.compatibility||filter==='Media pending'||filter==='Reviewed locally'&&decision(item(a.packageId),'publication')==='reviewed'));
  if(order!=='Recorded')rows.sort((a,b)=>order==='Title'?a.title.localeCompare(b.title):(a.priceCents-b.priceCents)*(order==='Price ↑'?1:-1));
  count.textContent=rows.length+' / '+db.all.length;
  if(!rows.length)return area.replaceChildren(empty('No records match. Try another filter.'));
  if(view==='products')return area.replaceChildren(n('div','grid',...rows.map((a,i)=>{
    const cover=link('', '#product/'+a.packageId,'cover variation'+(i%4));
    cover.append(label('SCRIPT　 /　 '+a.packageId),n('b','',a.title.split('|')[0].slice(0,22)),n('small','','Collection art · Cover pending'));
    return n('article','card',cover,n('div','inset',entry(a),p(a.compatibility||'Framework unconfirmed'),row(pill(fmt(a.priceCents)),link('Preview ↗',privateURL+'products/n3x-'+a.packageId))));
  })));
  if(view==='manage')return area.replaceChildren(table(['Package','Licence','Media','Classification','Review'],rows.map(a=>[entry(a),...['licence','media','category','publication'].map(f=>control(item(a.packageId),f,f+' '+a.packageId))])));
  if(view==='missing')return area.replaceChildren(table(['ID','Listing','Framework claim','Image refs','Additional issue'],rows.map(a=>[a.packageId,entry(a),a.compatibility||pill('Missing','hold'),a.images.length,a.issue||'Shared gaps apply'])));
  area.replaceChildren(table(['ID','Recorded package','Price · USD','Framework claim','Images','Status'],rows.map(a=>[a.packageId,entry(a),fmt(a.priceCents),a.compatibility||'Unconfirmed',a.images.length,pill('Held','hold')])));
 }
 main.append(n('div','warning',view==='manage'?'Private checklist only. Open each name to review all seven checks. Nothing can be published.':view==='missing'?'Across all records, confirm original price, active status, discounts, subscription, dependencies, Cfx.re mapping, delivery, release notes, media and seller authority.':'18 Dec 2026 · Historical public observation. Current listing status and Creator-only inventory remain unverified.'),filters,area);
 if(view==='inventory'||view==='manage')main.append(section('Category review',...db.feeds.baseline.rows.filter(r=>r.kind==='category').map(r=>n('div','check',link(r.payload.name+' · '+db.all.filter(a=>a.category===r.payload.name).length+' ↗',r.payload.source),control(r,'category','Review '+r.payload.name)))));
 render();
}
function reconcile(){
 main.append(n('div','warning','Recorded on 18 December 2026. Current coverage is unverified. A missing record stays in its previous snapshot. The provider base and total can differ from the displayed amount.'),
  section('Recorded coverage',row(...db.feeds.baseline.rows.filter(x=>x.kind==='category').map(c=>pill(c.payload.name+' · '+db.all.filter(p=>p.category===c.payload.name).length))),
   p('No verified subcategory list. All recorded products require current visibility, delivery, discounts, subscription and Cfx.re evidence. Seller claims remain subject to review.'),
   row(link('Evidence gaps →','#missing'),link('Product gallery →','#products'))));
 const allIds=new Set(db.all.map(a=>a.packageId));
 for(const scope of ['headless','creator'])for(const r of db.feeds[scope].rows)if(r.kind==='package')allIds.add(r.id);
 const lines=[...allIds].map(id=>{
  const a=db.all.find(r=>r.packageId===id);
  const columns=['headless','creator'].map(s=>{
    const x=db.feeds[s].rows.find(r=>r.kind==='package'&&r.id===id);
    if(!x)return db.feeds[s].state.version?'Absent · review':'Awaiting source';
    const t=x.payload;
    return n('div','',btn(t.name,()=>detail(x),'text'),p(t.currency+' '+t.base_price+' / '+t.total_price+' · '+x.status),
      a&& (a.currency!==t.currency||String(a.priceCents/100)!==t.total_price)?pill('Price check','hold'):null);
  });
  return [id,a?entry(a):pill('New discovery'),a?fmt(a.priceCents):'—',...columns,pill('Unavailable','hold')];
 });
 main.append(row(link('Open synchronization →','#sync'),btn('Print report',()=>window.print())),table(['Package','Recorded','Observed','Headless · base / total','Creator · base / total','Commerce'],lines),
  section('Recorded descriptions and issues',...db.all.map(a=>n('article','brief',row(entry(a),pill(a.packageId)),p(a.description),p((a.compatibility||'Framework unknown')+' · '+a.images.length+' media references · '+fmt(a.priceCents)),a.issue?n('div','warning',a.issue):null))));
 for(const source of ['creator','headless']){
  const list=db.feeds[source].rows.filter(r=>r.kind==='category');
  if(list.length)main.append(section(source+' categories',table(['ID','Name','Parent','State'],list.map(r=>[r.id,btn(r.payload.name,()=>detail(r),'text'),r.payload.parent||'—',r.status]))));
 }
}
function detail(r){
 dialog(label(r.scope+' / '+r.kind+' '+r.id),n('h2','',r.payload.name),pairs(Object.entries(r.payload).map(([k,v])=>[k,typeof v==='object'?JSON.stringify(v):String(v)])),r.kind==='package'?checks(r):control(r,'category'));
}
function synchronization(){
 const lab=db.feeds[selected],live=selected==='headless',sim=selected==='lab',ready=live?db.configured:selected==='creator'?db.creator:true;
 const scope=select('Source',[['baseline','Recorded inventory'],['lab','Synthetic sync lab'],['headless','Tebex Headless'],['creator','Creator evidence']],v=>{selected=v;report=null;draw()},selected);
 const test=select('Simulation',[['initial','Initial sample'],['change','Price change + new + missing']],value=>{simulation=value},simulation);
 async function perform(dry){
   for(const el of actions.querySelectorAll('button'))el.disabled=true;
   say('Checking local catalogue…');
   try{report=await api({op:'sync',scope:selected,scenario:test.value,dry});db=await api();draw();say(report.ok?'Run recorded · '+report.changes.length+' changes':'Held · '+report.code)}
   catch(err){say(err.message)}
   finally{for(const el of actions.querySelectorAll('button'))el.disabled=!ready}
 }
 const actions=tools(scope,sim?test:null,btn('Dry run',()=>perform(true)),btn('Refresh local snapshot',()=>perform(false),'primary'));
 for(const el of actions.querySelectorAll('button'))el.disabled=!ready;
 main.append(actions,n('div','warning',sim?'SIMULATION · Seed the initial sample, then choose the change scenario. These IDs cannot enter the inventory.':ready?'Only the selected local D1 scope can change. No schedules are active.':live?'Awaiting a server-side store identifier. No network refresh attempted.':'Awaiting a sanitized Creator catalogue file. No customer or payment data.'),
 section('Refresh status',pairs([['Last success',date(lab.state.last_ok)],['Version',String(lab.state.version)],['Retry after',lab.state.next_try?date(lab.state.next_try):'No delay'],['Scheduling','Off · explicit Worker binding required']])));
 if(report?.dry&&report.candidate&&selected!=='baseline')main.append(section('Incoming records · dry run only',table(['ID','Name','Type','Status'],report.candidate.map(r=>[r.id,JSON.parse(r.payload).name,r.kind,r.status]))));
 if(report)main.append(section(report.ok?(report.dry?'Dry run · no inventory writes':'Local snapshot updated'):'Refresh held · '+report.code,
  report.changes.length?table(['Kind','ID','Change','Previous','Incoming','Fields'],report.changes.map(c=>[c.kind,c.id,c.event,c.before||'—',c.after||'—',c.fields?.join(', ')||'—'])):p('No changes applied.')));
 if(lab.rows.length)main.append(table(['Kind','ID','Record','State','Last change'],lab.rows.map(r=>[r.kind,r.id,btn(r.payload.name,()=>detail(r),'text'),r.status,date(r.changed)])));
 main.append(section('Local test evidence',db.tests?table(['Check','Result'],db.tests.map(t=>[t.name,pill(t.status)])):p('Test results pending.')),link('Audit history →','#audit'));
}
function reason(r){
 if(r.approved)return 'Approved pin only. Preserve upstream notices and the reviewed revision.';
 if(r.private)return 'Private. Exclude from public placement. Owner release and rights review required.';
 if(r.disabled||r.flags.includes('empty or disabled'))return 'No reviewable release. Exclude.';
 if(!r.license||r.license==='NOASSERTION')return 'Rights unclear. Hold until licence and redistribution evidence are confirmed.';
 if(r.archived)return 'Archived. Review maintenance and compatibility before any selection.';
 if(r.fork)return 'Check upstream ownership, licence terms and fork changes before selection.';
 return 'Review relevance, release provenance, dependencies, media and security before selection.';
}
function repoView(r){
 const q=r.approved,m=r.mentions||[],framework=m.filter(a=>['qbcore','qb-core','qbox','esx'].includes(a)),deps=m.filter(a=>!framework.includes(a));
 const placement=q?'Preserve the approved source links':r.private||r.disabled?'Exclude from public pages':r.group==='FiveM'||r.group==='RedM'?'N3X candidate if verified':r.group==='Other'?'No placement proposed':'Kwelq open-source portfolio candidate';
 dialog(label((r.private?'PRIVATE · ':'PUBLIC REPOSITORY · ')+r.group),n('h2','',r.name),link(r.url+' ↗',r.url),p(r.description||'No repository description.'),
 pairs([['Source',r.fork?'Fork':'Owner repository'],['Original creator',q?.credit||r.creator],['Upstream',r.upstream?link(r.upstream,'https://github.com/'+r.upstream):'No verified upstream link'],
 ['Licence',q?.licence||r.license],['Release',q?.release||r.release&&r.release+' · suitability unverified'||'None established'],['Approved revision',q?.revision||'None'],
 ['Game',q?'FiveM':m.includes('fivem')?'FiveM mentioned':m.includes('redm')?'RedM mentioned':'Unverified'],['Framework',q?.compatibility||framework.join(', ')&&framework.join(', ')+' mentioned'||missing],
 ['Dependencies',q?.requirements||deps.length&&'README keywords only · '+deps.join(', ')||missing],['Installation',q?.note||(r.install?'Setup heading found. Verify before use.':'Unverified')],
 ['Manifests',r.manifest?.join(', ')],['Maintenance',r.archived?'Archived':r.disabled?'Disabled':'Last push '+date(r.pushed)],['Security','Source audit pending · no code executed'],
 ['Placement',placement],['Evidence limits',r.flags.join(', ')||'Metadata, selected media folders and README indicators only']]),
 p(reason(r)),section('Possible media · source links only',p(r.readmeMedia?'README contains image references. Artwork and screenshot rights remain unverified.':'No confirmed screenshots.'),row(...r.media.map((url,i)=>link('File '+(i+1)+' ↗',url)))),
 q?pill('Pinned source'):row(label('Owner shortlist'),control(r,'selection'),label('Licence'),control(r,'licence')));
}
function github(){
 let term='',kind='All disciplines',scope='All repositories';
 const area=n('div','grid'),count=n('output');
 function render(){
  const rows=db.repos.rows.filter(r=>(kind==='All disciplines'||kind===r.group)&&(r.name+' '+r.description+' '+r.creator).toLowerCase().includes(term)&&
   (scope==='All repositories'||scope==='Private'&&r.private||scope==='Forks'&&r.fork||scope==='Shortlist'&&decision(r,'selection')==='shortlist'||scope==='Approved pins'&&r.approved||scope==='Additional'&&!r.approved));
  count.textContent=rows.length+' / '+db.repos.rows.length;
  area.replaceChildren(...rows.map(r=>n('article','repo',row(pill(r.private?'Private':r.fork?'Fork':'Owner'),label(r.group)),btn(r.name,()=>repoView(r),'repo-title'),
    p(r.description||'No description supplied.'),n('small','',(r.license||'No licence found')+' · '+(r.release||'No confirmed release')),p(reason(r)),row(btn('Inspect ↗',()=>repoView(r)),r.approved?pill('Approved pin'):control(r,'selection','Selection for '+r.name)))));
  if(!rows.length)area.append(empty('No repositories match these criteria. No additional resources are approved.'));
 }
 main.append(n('div','warning','Owner-only metadata · '+db.repos.visible+' public and '+db.repos.rows.filter(r=>r.private).length+' private. Categories are recommendations. A shortlist cannot publish or grant rights.'),
 tools(input('Search repositories',v=>{term=v.toLowerCase();render()}),select('Discipline',['All disciplines','FiveM','RedM','Other games','Developer tools','Discord bots','Automation','Web development','Open-source utilities','Other'],v=>{kind=v;render()}),
 select('Visibility and status',['All repositories','Additional','Private','Forks','Shortlist','Approved pins'],v=>{scope=v;render()}),count),area);render();
}
function free(){
 main.append(n('div','two',...db.free.map(r=>n('article','card',n('div','art '+r.slug),n('div','inset',label('Free · '+r.licence),n('h2','',r.title),p(r.description),p(r.requirements),p(r.note),
  pairs([['Credit',r.credit],['Revision',r.revision]]),row(link('Product ↗',prefix+'store/resources/'+r.slug),link('Guide ↗',prefix+'docs/products/'+r.slug),link('Source ↗','https://github.com/Mr-Dx-DEV/'+r.repository+(r.release?'/releases/tag/'+r.release:'/tree/'+r.revision)),r.upstream?link('Upstream ↗','https://github.com/'+r.upstream):null))))),
 section('Placement preview',...Object.entries({'Homepage and featured resources':'store/','Complete catalogue':'store/store','Free collection':'store/c/free-assets','FiveM':'store/games/fivem','Scripts':'store/c/scripts','Documentation':'docs/products','Troubleshooting':'docs/troubleshooting','Portfolio':'agency/portfolio','Related resources':'store/resources/devyn-backitems'}).map(([name,path])=>p(link(name+' ↗',prefix+path)))));
}
function audit(){
 main.append(p('Most recent 150 local events. Full history stays in local D1.'),table(['Time · UTC','Scope','Action','Result','Detail'],db.history.map(h=>[date(h.at),h.scope,h.actor,h.result,btn('Inspect',()=>dialog(label('Local event '+h.serial),n('pre','',JSON.stringify(JSON.parse(h.detail),null,2))))])));
}
function next(){
 main.append(...[
 ['Completed','Recorded package inventory, two pinned free releases, owner repository gallery, local D1 tests, source placement and local management.'],
 ['Simulated','The sync lab and 5,245 feedback examples use isolated data. Reviews reset on reload. No customer records were accessed.'],
 ['Awaiting evidence','Provide a sanitized Creator category and package export, including disabled and hidden rows, captured date, exact IDs, currency, pricing, visibility and delivery metadata. Configure the store identifier only in the local server environment. Never send secrets, customer records or payment details.'],
 ['Awaiting approval','Shortlist repository names and exact releases. Confirm licences, source attribution and media rights. For historical testimonials supply consent and source references through a separately approved private import.'],
 ['Blocked','Public publication, checkout, actual fulfilment, live intake and remote schedules remain locked. MP34B HOLD. Stripe for eligible offerings only. Designated gaming packages remain assigned to Tebex.'],
 ['Next assignment · KM02E.2','Run Headless and Creator dry runs, inspect all discrepancies, reconcile ID and category coverage, review evidence and freeze a fresh candidate. Obtain owner visual approval before returning to KM03 packaging and independent K10.']
 ].map(([a,b])=>section(a,p(b))),row(link('Inventory →','#inventory'),link('Shortlist →','#github'),link('Tests →','#sync')));
}
function draw(){
 cleanup?.();cleanup=null;
 const [key,arg,id]=window.location.hash.slice(1).split('/'),page=key==='product'||Object.hasOwn(pages,key)?key:'home';
 const title=page==='product'?'Package review':pages[page];
 for(const a of nav.querySelectorAll('a'))a.classList.toggle('current',a.hash==='#'+(page==='product'?'inventory':page));
 const active=nav.querySelector('.current');
 if(active&&window.innerWidth<781)nav.scrollLeft=active.offsetLeft-22;
 main.replaceChildren(n('header','',n('div','',label('KWELQ    /    '+(page==='reviews'?'SYNTHETIC ONLY':'OWNER WORKSPACE')),n('h1','',title)),pill('Local · No checkout')));
 if(page==='home')overview();
 if(['inventory','missing','products','manage'].includes(page))browse(page);
 if(page==='product')product(arg);
 if(page==='github')github();
 if(page==='free')free();
 if(page==='reviews')cleanup=reviews(Object.hasOwn(sources,arg)?arg:'agency',[...approved(),...db.all.map(r=>r.title)],main,db.all.find(r=>r.packageId===id)?.title);
 if(page==='sync')synchronization();
 if(page==='reconcile')reconcile();
 if(page==='audit')audit();
 if(page==='next')next();
}
window.addEventListener('hashchange',()=>{if(!db)return;$('dialog').close();draw();main.focus({preventScroll:true});window.scrollTo(0,0)});
api().then(data=>{db=data;draw()}).catch(()=>main.replaceChildren(empty('Workspace unavailable. Reload the local server and try again.')));

/* global window */
import {n,p,label,link,btn,pill,select,input,say,section,row,empty,pairs,dialog} from '../kwelq-desk/ui.js';
const route=(id,mode='edit')=>'#'+mode+'/'+id;
const key=r=>({id:r.id,stamp:r.stamp});
const tick=(title,checked=false)=>{
 const x=n('input');x.type='checkbox';x.checked=checked;x.setAttribute('aria-label',title);return x;
};
const field=(title,el)=>n('label','field',title,el);
const status=()=>{const el=p('');el.setAttribute('role','status');return el};
const pick=(title,options,selected)=>select(title,options,()=>{},selected);
async function save(ctx,button,body,msg,redirect){
 button.disabled=true;msg.textContent='Saving locally…';
 try{
  const result=await ctx.api(body);await ctx.refresh();
  if(redirect)window.location.hash=route(result.id,'preview');else ctx.draw();
  say('Saved to local review history');
 }catch(e){msg.textContent=e.message}finally{button.disabled=false}
}
function imports(ctx){
 const {main,api,table}=ctx;
 const file=n('input');file.type='file';file.accept='.csv,.json';
 const msg=status(),panel=n('div','stack');
 const example=type=>{const el=n('a','ghost','Download '+type.toUpperCase());el.href='/template.'+type;el.download='template.'+type;return el};
 const start=btn('Preview import',async()=>{
  panel.replaceChildren();start.disabled=true;file.disabled=true;
  try{
   const source=file.files[0];
   if(!source||!/.+\.(?:json|csv)$/i.test(source.name)||source.size>1500000)throw Error('Choose a UTF-8 JSON or CSV file up to 1.5 MB.');
   const body={op:'import',format:source.name.split('.').pop().toLowerCase(),text:await source.text()};
   const preview=await api(body);
   msg.textContent='Preview only · '+preview.summary.length+' packages · '+preview.missing.length+' recorded IDs absent';
   const apply=btn('Save Creator snapshot locally',async()=>{
    apply.disabled=true;file.disabled=true;start.disabled=true;
    try{
     await api({...body,confirm:preview.fingerprint});await ctx.refresh();
     msg.textContent='Creator snapshot saved. Recorded prices and publication settings are unchanged.';
     file.value='';panel.replaceChildren(row(link('Compare sources →','#reconcile'),link('Open workspace →','#work')));
    }catch(e){msg.textContent=e.message}
    finally{file.disabled=false;start.disabled=false}
   },'primary');
   panel.append(table(['ID','Title','State','Base / total','Compared with recorded price'],preview.summary.map(r=>[r.id,r.title,r.status,r.price,r.comparison])),
    section('Snapshot changes',p('Absent recorded package IDs · '+(preview.missing.join(', ')||'None')),
     p('A saved snapshot replaces the local Creator observation. Previous Creator rows absent from this file stay flagged for review. No live products change.'),
     preview.changes.length?table(['Type','ID','Change','Fields'],preview.changes.map(c=>[c.kind,c.id,c.event,c.fields.join(', ')||'—'])):p('No changes.'),
     row(apply,btn('Cancel',()=>{panel.replaceChildren();msg.textContent='Preview discarded.'}))));
  }catch(e){msg.textContent=e.message}
  finally{start.disabled=false;file.disabled=false}
 },'primary');
 file.onchange=()=>{panel.replaceChildren();msg.textContent=''};
 main.append(n('div','warning','Private Creator evidence for n3x.tebex.io only. Never import credentials, orders, payments or customer information.'),
 n('div','two',section('1   Prepare a clean file',p('In Tebex Creator, open the N3X store and review every category and package, including hidden or disabled entries. Export catalogue data if available or transcribe the fields into this template.'),
 row(example('csv'),example('json')),
 p('Replace the example entirely. Use strings, UTF-8 and one UTC capture time. Keep prices as decimal amounts in the original currency. Use unknown where delivery or visibility is unclear.'),
 p('Each package ID appears once. Repeat a category ID and name for its products. For empty or parent categories fill only captured, category_id, category and optional parent_id. Separate dependency names with |.')),
 section('2   Validate and compare',p('Required fields · captured, category_id, category, package_id, title, currency, base_price, total_price, availability and delivery.'),
 p('Availability · active, hidden, disabled or unknown. Delivery · eligible, ineligible or unknown. Include the actual base and total shown by Tebex. No inferred discounts.'),
 field('Sanitized catalogue',file),row(start,link('Compare current sources','#reconcile')),msg)),panel);
}
function categories(ctx){
 const {categories,custom}=ctx.db.work;
 const name=n('input');name.maxLength=90;
 const msg=status();
 const add=btn('Create category',()=>save(ctx,add,{op:'category',name:name.value,remove:false},msg));
 const list=n('div','row',...custom.map(c=>{const remove=btn('Remove '+c,()=>save(ctx,remove,{op:'category',name:c,remove:true},msg));return remove}));
 const details=n('details','panel',n('summary','','Manage categories · '+categories.length),p('Assign categories in the editor or in bulk. Only empty local categories can be removed.'),
 row(field('Local category name',name),add),list,msg);
 return details;
}
let term='',scope='All origins',view='All states',group='All categories';
function workspace(ctx){
 const {main,db,table}=ctx,w=db.work,selected=new Set(),area=n('div','stack'),msg=status();
 if(!w.categories.includes(group))group='All categories';
 const tags={'All states':()=>true,'Featured':r=>r.fields.featured&&!r.fields.hidden,'Draft':r=>r.fields.state==='Draft','In review':r=>r.fields.state==='In review','Hidden':r=>r.fields.hidden,'Archived':r=>r.fields.state==='Archived','Pending':r=>r.locked};
 const search=input('Find a title or ID',value=>{term=value;render()});search.value=term;
 const action=pick('Bulk action',['Hide','Unhide','Feature','Unfeature','Draft','In review','Archive','Assign category']);
 const category=pick('Bulk category',w.categories);category.hidden=true;action.onchange=()=>category.hidden=action.value!=='Assign category';
 const submit=btn('Apply',()=>{
  const patch={Hide:{hidden:true},Unhide:{hidden:false},Feature:{featured:true},Unfeature:{featured:false},Draft:{state:'Draft'},'In review':{state:'In review'},Archive:{state:'Archived'},'Assign category':{category:category.value}}[action.value];
  const targets=w.records.filter(r=>selected.has(r.id));
  if(action.value==='Feature'&&targets.some(r=>r.fields.hidden)||action.value==='Unhide'&&targets.some(r=>r.fields.state==='Archived')){msg.textContent='Restore archived products to Draft and unhide before featuring.';return}
  save(ctx,submit,{op:'bulk',items:targets.map(key),patch},msg);
 },'primary');
 const total=status();
 function render(){
  const items=w.records.filter(r=>(scope==='All origins'||scope===r.source||scope===r.site)&&tags[view](r)&&(group==='All categories'||group===r.fields.category)&&[r.fields.title,r.id,r.fields.compatibility,r.fields.github].join(' ').toLowerCase().includes(term.trim().toLowerCase()));
  const selectAll=tick('Select visible products');selectAll.onchange=()=>{for(const r of items)if(!r.locked){if(selectAll.checked)selected.add(r.id);else selected.delete(r.id)}render()};
  function count(){
   total.textContent=items.length+' shown · '+selected.size+' selected';
   submit.disabled=!selected.size;
   selectAll.checked=items.some(r=>!r.locked)&&items.every(r=>r.locked||selected.has(r.id));
  }
  const list=items.map(r=>{
   const f=r.fields,box=tick('Select '+r.id,selected.has(r.id));box.disabled=!!r.locked;
   box.onchange=()=>{if(box.checked)selected.add(r.id);else selected.delete(r.id);count()};
   return [box,n('div','',link(f.title,route(r.id,'preview')),label(r.id+' · '+r.site)),f.category,
    n('div','',r.locked?'Pending':f.state,p([f.hidden?'Hidden':'Private',f.featured?'Featured':''].filter(Boolean).join(' · '))),
    n('div','',r.price||'—',p(r.route)),row(r.locked?null:link('Edit',route(r.id)),link('Guide',route(r.id,'guide')))];
  });
  count();area.replaceChildren(items.length?table([selectAll,'Candidate','Category','State','Provider','Actions'],list):empty('No candidates match the filters.'));
 }
 main.append(n('div','workspace-head',n('div','',label('Private inventory'),n('h2','',w.records.length+' candidates'),p('Changes stay local. Featured placement applies to the preview only.')),row(link('New product +','#edit/new','primary'),link('Import','#imports','ghost'))),
 ...featuredShelf(w),categories(ctx),n('div','tools finder',search,select('Origin',['All origins','Agency','N3X','Local','GitHub','Tebex'],v=>{scope=v;render()},scope),
 select('Status',Object.keys(tags),v=>{view=v;render()},view),select('Category filter',['All categories',...w.categories],v=>{group=v;render()},group)),
 n('div','bulk',total,action,category,submit,btn('Clear selection',()=>{selected.clear();render()})),msg,area);render();
}
function featuredShelf(w){
 const featured=w.records.filter(r=>r.fields.featured&&!r.fields.hidden&&!r.locked&&r.fields.state!=='Archived');
 if(!featured.length)return [];
 return [section('Featured locally',n('div','proof-grid',...featured.map(r=>{
  const tile=link('',route(r.id,'preview'),'stack'),img=n('img');
  img.alt='';img.loading='lazy';img.src=r.fields.images.length?'/'+r.fields.images[0]:r.hero;
  tile.append(img,label(r.site),n('strong','',r.fields.title));return tile;
 })))];
}
function editor(ctx,r){
 const {db,main}=ctx,w=db.work,lib=w.library,f=r?.fields||{state:'Draft',category:'Unclassified',images:[]};
 const controls={};
 function box(key,title,large=false){
  const x=n(large?'textarea':'input');x.value=f[key]||'';controls[key]=x;
  return field(title,x);
 }
 const site=pick('Destination',r?[r.site]:['Agency','N3X'],r?.site||'Agency');site.disabled=!!r;
 const category=pick('Category',w.categories,f.category),state=pick('State',['Draft','In review','Archived'],f.state);
 const source=pick('GitHub source',[['','No source']],''),docs=pick('Documentation',[['','No linked guide'],...lib.docs],f.docs||'');
 function options(){
  source.replaceChildren(n('option','','No source'));source.firstChild.value='';
  for(const item of db.repos.rows.filter(x=>x.site===site.value&&!x.pending)){
   const o=n('option','',item.name);o.value=item.source;source.append(o);
  }
  source.value=f.github||'';source.disabled=r?.source==='GitHub';
 }
 site.onchange=options;options();
 const eligibility=p('');
 function routing(){eligibility.textContent=r?.route||(site.value==='Agency'?'Stripe planned only for eligible Agency offerings. Eligibility pending.':'Unassigned. Gaming products require platform review.');}
 site.addEventListener('change',routing);routing();
 const images=[...f.images],grid=n('div','media-choices');
 function tiles(){
  grid.replaceChildren(...lib.images.map(file=>{
   const i=images.indexOf(file),img=n('img');img.src='/'+file;img.alt='';
   const b=btn('',()=>{if(i>=0)images.splice(i,1);else images.push(file);tiles();grid.children[lib.images.indexOf(file)].focus()});
   b.append(img,n('span','',(i>=0?(i+1)+' · ':'')+file));b.setAttribute('aria-pressed',String(i>=0));return b;
  }));
 }
 tiles();
 const video=pick('Video preview',[['','No approved clip'],...lib.videos],f.video||'');
 const hidden=tick('Hidden',f.hidden),featured=tick('Featured',f.featured),msg=status();
 const saveBtn=btn('Save & preview',()=>{
  if(!controls.title.value.trim()){controls.title.focus();msg.textContent='Enter a title.';return}
  if(featured.checked&&(hidden.checked||state.value==='Archived')){msg.textContent='Uncheck Featured before hiding or archiving.';return}
  const fields={...Object.fromEntries(Object.entries(controls).map(([k,el])=>[k,el.value])),state:state.value,category:category.value,github:source.value,docs:docs.value,
   images,video:video.value,hidden:hidden.checked,featured:featured.checked};
  save(ctx,saveBtn,r?{op:'edit',item:key(r),fields}:{op:'create',site:site.value,fields},msg,true);
 },'primary');
 main.append(row(link('← Workspace','#work'),r?.proof?link('Original evidence',r.proof):null),
 n('div','dossier',n('div','stack',section('Product details',box('title','Title'),box('description','Editorial description',true),
  field('Destination',site),field('Category',category),field('GitHub source',source),p('Only retained sources at the chosen destination can be linked.')),
 section('Setup & release',box('compatibility','Compatibility'),box('dependencies','Dependencies',true),box('guide','Setup notes',true),field('Documentation',docs),box('version','Version or revision'),box('notes','Change notes',true))),
 n('div','stack',section('Review settings',eligibility,r?.price?pill(r.price+' · locked'):null,
 field('State',state),row(n('label','',hidden,' Hidden'),n('label','',featured,' Featured')),p('Archiving also hides a product. Restore to Draft before unhiding.')),
 section('Media sequence',p('Select in display order. Use only rights-cleared assets for the correct resource. Collection artwork is illustrative.'),grid,field('Video preview',video),
 p('Local approved files only. No media is sent to a provider.')))),row(saveBtn,link('Cancel','#work'),msg));
}
function preview(ctx,r,guide){
 const {main,db}=ctx,f=r.fields,repo=db.repos.rows.find(x=>r.id==='g-'+x.id);
 const others=db.work.records.filter(x=>x.site===r.site&&x.id!==r.id&&!x.fields.hidden&&!x.locked).sort((a,b)=>Number(b.fields.category===f.category)-Number(a.fields.category===f.category)||Number(b.fields.featured)-Number(a.fields.featured)).slice(0,4);
 const image=n('img','stage-art');image.alt='Illustrative cover for '+f.title;
 const pics=f.images.length?f.images:[r.hero.slice(1)];
 const show=i=>image.src='/'+pics[i];show(0);
 const media=n('div','stack',image,p('Editorial imagery · private review'),pics.length>1?row(...pics.map((name,i)=>btn('Image '+(i+1),()=>show(i)))):null);
 if(f.video){const clip=n('video','stage-art');clip.controls=true;clip.preload='none';clip.src='/'+f.video;clip.setAttribute('aria-label','Local preview');media.append(clip)}
 const refs=row(r.proof?link('Source evidence',r.proof):null,f.github?link('GitHub ↗',f.github):null,
  f.docs?link('Documentation ↗','http://127.0.0.1:8832'+f.docs):null,link('Support ↗','http://127.0.0.1:8832/support/'));
 main.append(row(link('← Workspace','#work'),r.locked?null:link('Edit',route(r.id)),link(guide?'Product preview':'Setup & documentation',route(r.id,guide?'preview':'guide'))),
 n('div','warning',r.guard+' · '+r.route+' · '+(f.hidden?'Hidden from placement':f.featured?'Featured locally':'Private')+' · No release authority'),
 n('div','profile',guide?null:media,n('div','bio',label(r.site+'   /   '+f.category),n('h2','',f.title),r.price?pill(r.price):null,p(f.description||'Description pending.'),refs)));
 if(guide)main.lastChild.classList.add('guide-view');
 main.append(n('div','two',section('Setup & dependencies',pairs([['Framework',f.compatibility],['Dependencies',f.dependencies],['Revision',f.version]]),
  n('p','preserve',f.guide||'Installation instructions are awaiting verified source material. Do not install from this review.'),
  repo?.server?p('Obtain the full component rights inventory and a sanitized schema. Keep integrations offline and inspect the private findings before any test.'):null,
  repo?link('Read the full setup and security review',r.proof):null),
 section('Revision history',...(r.history.length?r.history.map(h=>n('div','brief',label('Local '+h.revision+' · '+h.at.slice(0,16)+' UTC'),p(h.version||'Unversioned'),p(h.notes||'Editorial change'))):[p('No local revisions.')]),
 ...Object.entries(r.observed||{}).map(([k,v])=>p(k+' · '+v.status+' · '+v.amount)))),
 section('Related resources',...(others.length?others.map(o=>p(link(o.fields.title,route(o.id,'preview')))):[p('No other reviewed candidates at this destination.')])));
}
function visuals(ctx){
 const {main,db}=ctx,shots=db.work.library.captures,list=n('div','proof-grid');
 let category='All',term='',size=1440;
 const count=status();
 function render(){
  const filtered=shots.filter(x=>(category==='All'||x.group===category)&&x.title.toLowerCase().includes(term));
  count.textContent=filtered.length+' captures';list.classList.toggle('mobile',size===390);
  list.replaceChildren(...filtered.map(item=>{
   const img=n('img');img.alt=item.title+' at '+size+' pixels';img.loading='lazy';img.src='/shots/'+item.key+'-'+size+'.webp';
   const view=btn('',()=>{const full=n('img','full');full.src=img.src;full.alt=img.alt;dialog(label(item.group),n('h2','',item.title),link('Open screen ↗',item.href),full)});
   view.append(img);
   return n('article','stack',view,label(item.group),link(item.title,item.href));
  }));
  if(!filtered.length)list.append(empty('No matching captures.'))
 }
 main.append(p('Local review captures. Open an image to inspect it or follow the title to the working page.'),
 n('div','tools finder',input('Search screens',v=>{term=v.toLowerCase();render()}),select('Collection',['All',...new Set(shots.map(x=>x.group))],v=>{category=v;render()}),
 select('Viewport',[['1440','Desktop'],['390','Mobile']],v=>{size=Number(v);render()}),count),list);render();
}
export function extend(ctx){
 const {page,arg,db,main}=ctx;
 if(page==='imports')imports(ctx);
 if(page==='summary')summary(ctx);
 if(page==='work')workspace(ctx);
 if(page==='visual')visuals(ctx);
 const id=page==='product'?'t-'+arg:page==='resource'?'g-'+arg:arg;
 const r=db.work.records.find(x=>x.id===id);
 if(['resource','product'].includes(page)&&r)main.querySelector('header').after(row(link('Product preview',route(id,'preview')),link('Setup guide',route(id,'guide')),r.locked?null:link('Edit candidate',route(id))));
 if(['edit','preview','guide'].includes(page)){
  if(page==='edit'&&arg==='new')return editor(ctx);
  if(!r||page==='edit'&&r.locked)return main.append(empty('Candidate unavailable or locked.'));
  if(page==='edit')editor(ctx,r);else preview(ctx,r,page==='guide');
 }
 if(['sync','reconcile'].includes(page))main.querySelector('header').after(row(link('Import JSON or CSV →','#imports','primary')));
 if(page==='home')main.querySelector('header').after(row(link('Product workspace','#work','primary'),link('Import catalogue','#imports'),link('Visual acceptance','#visual'),link('Inventory summary','#summary')));
}
function summary({db,main,table}){
 const rows=db.repos.rows,eligible=rows.filter(r=>r.approved).length,catalogue=db.work.records,
 count=fn=>String(rows.filter(fn).length);
 const imported=scope=>db.feeds[scope].rows.filter(r=>r.kind==='package'&&r.status!=='missing-review').length;
 main.append(n('div','workspace-head',n('div','',label('KM02E.2   /   Local only'),n('h2','','Inventory & release holds'),
 p('Recorded evidence and private drafts · No public changes')),link('View workspace','#work','primary')),
 table(['Inventory','Count','Scope'],[
  [link('Retained sources','#github'),String(rows.length),'29 Agency, 31 N3X, one pending'],
  ['Excluded public sources','11','Owner exclusions are locked'],
  ['Excluded private sources','19','Previous private inventory excluded by public ID allowlist'],
  [link('Eligible resources','#free'),String(eligible),'Existing approved GitHub pins only'],
  [link('Still on hold','#register'),String(rows.length-eligible),'Additional evidence or approval needed, including the pending item'],
  ['Unresolved root licence',count(r=>!r.identified),'Mixed, absent or unconfirmed'],
  [link('Key alerts','#github/priority'),count(r=>r.priority),'Pattern matches only. Check credentials privately.'],
  [link('Recorded Tebex packages','#inventory'),String(db.all.length),'Historical ID, price, currency and provider locked'],
  [link('Additional package IDs','#reconcile'),String(catalogue.filter(r=>r.source==='Tebex').length-db.all.length),'Local observations only'],
  ['Creator / Headless',imported('creator')+' / '+imported('headless'),'Observed rows by source. Current coverage remains unverified.'],
  [link('Paid media pending','#products'),String(db.all.length),db.all.reduce((n,r)=>n+r.images.length,0)+' references. No product-specific rights cleared for display.'],
  ['Repository illustrations',String(rows.length-eligible),'Editorial covers in place of unverified screenshots'],
  [link('Missing framework claims','#missing'),String(db.all.filter(x=>!x.compatibility).length),'All recorded packages still need current delivery and rights evidence'],
  ['Local drafts',String(catalogue.filter(x=>x.source==='Local').length),'Separate from provider inventory']
 ]),
 section('Before KM02F',p('Import sanitized Creator data and review any differences. Privately verify credential findings and asset permissions. Keep superpowers pending and resolve the older N3X placement for Devyn Backitems.'),
 row(link('Import guide','#imports'),link('Placement notes','#github/flags'),link('Visual acceptance','#visual'))));
}
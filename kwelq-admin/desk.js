/* global window,document,localStorage,location,history */
import {n,$,auth,origin,api,btn,control,icon,a,small,label,p,pill,h,field,input,select,box,note,dialog,toast,row,spread,stack,pair,table,tr,stamp} from './ui.js';
import {sites,common,kinds,can,active,reviews} from './schema.mjs';
import {edit} from './edit.js';
import {catalogue,tools} from './operations.js';
const names={agency:'Agency',store:'N3X',docs:'Docs',support:'Support'};
const titles={tour:'Acceptance gallery',home:'Overview',content:'Content library',catalogue:'Catalogue',media:'Media library',themes:'Theme studio',reviews:'Feedback',assistant:'Assistant',seo:'Search & SEO',activity:'Activity',access:'People & access',recovery:'Recovery',settings:'Site settings',studio:'Catalogue studio',edit:'Editor',create:'New record',tickets:'Tickets',github:'GitHub resources',tebex:'Tebex',business:'Agency services',articles:'Documentation'};
const mark=id=>n('span','sitemark '+id,({agency:'K',docs:'D',store:'N',support:'S'})[id]);
const c={dirty:false};
let route='home',site=auth.sites?.[0],draft,serial=0;
const prefs=key=>'km02f:'+auth.role+':'+site+':'+key;
const saved=(key,def)=>{
 try {
  const value=JSON.parse(localStorage.getItem(prefs(key))||'null');
  if(Array.isArray(def))return Array.isArray(value)&&value.every(x=>typeof x==='string')?value:def;
  return typeof value===typeof def?value:def;
 }catch{return def}
};
const remember=(key,value)=>{try{localStorage.setItem(prefs(key),JSON.stringify(value));return true}catch{return false}};
const dark=()=>saved('dark',window.matchMedia('(prefers-color-scheme: dark)').matches);
const hasFeedback=()=>reviews.some(k=>can(auth.role,site,k));
const navItems=()=>[
 ['Workspace'],['home','grid'],['content','pages'],['catalogue','box',can(auth.role,site,'Product')],['business','layers',can(auth.role,site,'Service')],['articles','layers',can(auth.role,site,'Article')],['tickets','chat',can(auth.role,site,'Ticket')],
 ['media','gallery',can(auth.role,site,'Media')],['themes','palette',can(auth.role,site,'Theme')],['reviews','heart',hasFeedback()],['seo','globe'],
 ['Operations'],['github','link',auth.role==='Owner'],['tebex','box',site==='store'&&auth.role==='Owner'],['studio','layers',auth.role==='Owner'],['assistant','bolt',can(auth.role,site,'Assistant')],['activity','clock'],
 ['Administration'],['tour','gallery',auth.role==='Owner'],['settings','layers',can(auth.role,site,'Settings')],['access','guard',auth.role==='Owner'],['recovery','lock',auth.role==='Owner']
].filter(x=>x[2]!==false);
function href(path){return '#'+site+'/'+path}
function go(path){
 if(location.hash===href(path))render();else location.hash=href(path);
}
async function reload(path){
 const num=++serial;
 const result=await api('/api/view?site='+site);
 if(num!==serial||result.site!==site||result.role!==auth.role)return;
 c.db=result;
 if(path)go(path);else render();
}
function command(q){return api('/api/command',{site,...q})}
function dup(kind,data){draft=data;go('create/'+kind)}
function leave(){if(!c.dirty)return true;if(!window.confirm('Leave this editor? Your last autosaved draft stays in this session.'))return false;c.dirty=false;return true}
let previous='';
async function navigate(){
 const hash=decodeURIComponent(location.hash.slice(1)),parts=hash.split('/');
 if(!leave()){history.replaceState(null,'',previous);return}
 $('dialog').close();
 const target=auth.sites.includes(parts[0])?parts.shift():auth.sites[0];
 route=parts.join('/')||'home';
 previous=location.hash||'#'+target+'/home';
 const change=site!==target;
 if(change){c.db=null;draft=null;c.types=[]}
 site=target;
 if(!c.db||change){$('#app').replaceChildren(n('main','skeleton','Loading '+sites[site]+'…'));await reload()}
 else render();
 window.scrollTo(0,0);
}
function switcher(){
 dialog('Switch workspace',...auth.sites.map(k=>a([mark(k),sites[k]],'#'+k+'/home','btn result')));
}
function palette(){
 const query=input('Search workspace','','search'),list=stack();
 query.placeholder='Pages, products, actions…';
 function show(){
  const q=query.value.toLowerCase().trim();
  const results=[...navItems().filter(x=>x[1]).map(([k])=>[titles[k],k]),
   ...c.db.records.map(x=>[x.kind+' · '+x.data.title,'edit/'+x.id,x.data.body+' '+x.data.summary+' '+x.data.tags]),
   ...c.db.products.map(x=>[x.id+' · '+x.title,'catalogue/'+x.id])].filter(x=>x.join(' ').toLowerCase().includes(q)).slice(0,25);
  list.replaceChildren(...results.map(([name,path])=>btn(name,()=>{$('dialog').close();go(path)},'result')));
  if(!results.length)list.append(p('No matching records in this workspace.'));
 }
 query.oninput=show;show();
 const d=dialog('Search '+sites[site],query,list);
 d.onkeydown=e=>{
  if(!query.isConnected)return;const options=[query,...list.querySelectorAll('button')];
  if(e.key==='Enter'&&document.activeElement===query)options[1]?.click();
  if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();options[(options.indexOf(document.activeElement)+(e.key==='ArrowUp'?-1:1)+options.length)%options.length].focus()}
 };query.focus();
}
function create(){
 const choices=c.types.filter(k=>can(auth.role,site,k,true)&&!['Settings','Assistant','Feedback settings'].includes(k));
 if(!choices.length)return toast('Read-only workspace');
 const type=select('Record type',choices);
 dialog('New record',field('Record type',type),btn('Continue',()=>{$('dialog').close();go('create/'+type.value)},'primary'));
}
function render(){
 const [page,arg]=route.split('/'),db=c.db;
 const smallLayout=window.innerWidth<=850;
 document.body.classList.toggle('dark',dark());
 document.body.classList.toggle('compact',!smallLayout&&saved('compact',false));document.body.classList.remove('open');
 const aside=n('aside','',n('div','brand',icon('logo'),n('span','caption','Kwelq')),
  btn([mark(site),n('span','caption',sites[site]+'  ⌄')],switcher,'switch'));
 aside.querySelector('.switch').setAttribute('aria-label',aside.querySelector('.switch').textContent.trim()+' · Switch workspace');
 const favorites=saved('favorites',[]);
 const nav=n('nav');nav.setAttribute('aria-label','Administration');
 const link=(k,key)=>{const el=a([icon(key),n('span','caption',titles[k])],href(k),'nav'+(k===page?' current':''));el.title=titles[k];el.setAttribute('aria-label',titles[k]);if(k===page)el.setAttribute('aria-current','page');return el};
 if(favorites.length){nav.append(n('div','sectionname','Favorites'));for(const k of favorites)if(navItems().some(x=>x[0]===k))nav.append(link(k,'star'))}
 for(const [k,key] of navItems())nav.append(key?link(k,key):n('div','sectionname',k));
 aside.append(nav,n('footer','',n('strong','',auth.role),small('Local session · KM02F')));
 const toggle=control('Toggle menu','menu',()=>{if(window.innerWidth<=850){document.body.classList.toggle('open');aside.inert=!document.body.classList.contains('open');if(!aside.inert)aside.querySelector('button').focus()}else{remember('compact',!saved('compact',false));document.body.classList.toggle('compact')}});
 const bar=n('header','bar',row(toggle,btn(mark(site),switcher,'quiet'),n('div','crumb',a(names[site],href('home')),small('/'),titles[page]||'Overview')),
 row(btn([icon('search'),n('span','caption','Search workspace'),small('Ctrl K')],palette,'finder'),
 control('Toggle favourite','star',()=>{if(!navItems().some(x=>x[0]===page))return toast('Choose a management page to favourite.');remember('favorites',favorites.includes(page)?favorites.filter(x=>x!==page):[...favorites,page]);render()}),
 control('Toggle theme','moon',e=>{const on=document.body.classList.toggle('dark');remember('dark',on);e.currentTarget.setAttribute('aria-pressed',String(on))}),
 a('Preview ↗',origin+'/'+site+'/','btn preview'),control('Sign out','lock',async()=>{if(leave()){await api('/api/account',{op:'logout'});location.reload()}})));
 bar.querySelector('[aria-label="Toggle theme"]').setAttribute('aria-pressed',String(document.body.classList.contains('dark')));
 bar.querySelector('.quiet:nth-child(2)').setAttribute('aria-label',sites[site]+' · Choose site');
 const main=n('main');main.id='main';main.tabIndex=-1;
 const frame=n('div','frame',bar,main);frame.addEventListener('click',e=>{if(document.body.classList.contains('open')&&!toggle.contains(e.target)){aside.inert=true;document.body.classList.remove('open')}});
 aside.inert=smallLayout;
 $('#app').replaceChildren(aside,frame);
 Object.assign(c,{site,main,types:[...common,...kinds[site]].filter(k=>can(db.role,site,k)),go,reload,command,duplicate:dup,create,href});
 const record=db.records.find(x=>x.id===arg);
 if(Object.hasOwn(titles,page)&&!['edit','create'].includes(page)&&!navItems().some(x=>x[0]===page))return go('home');
 if(page==='edit'&&record)edit(c,record.kind,record);
 else if(page==='create'&&can(db.role,site,arg,true)){edit(c,arg,null,draft);draft=null}
 else if(page==='home')home();
 else if(page==='tour'&&auth.role==='Owner'){
  const items=n('div','split');
  main.append(n('h1','','Acceptance gallery'),note('Recorded in the isolated test workspace. Local demonstration data only. No sound.'),items);
  for(const [file,title,desc,poster,other,link] of [
   ['product','01 / Product management','Search the catalogue, save editorial notes, then restore recorded fields.','product-detail','product-overview','store/catalogue'],
   ['theme','02 / Theme studio','Duplicate the design, change typography and check the phone layout.','theme-editor','','agency/themes'],
   ['visibility','03 / Visibility and history','Publish a support section, hide it, restore its previous version and archive it.','history','','support/content'],
   ['mobile','04 / Mobile navigation','Filter the Agency library and switch workspaces and appearance.','mobile-dark','mobile-library','agency/content']
  ]){
   const film=n('video','demo');
   film.controls=true;film.preload='none';film.poster='/evidence/'+poster+'.png';film.src='/evidence/'+file+'.mp4';film.setAttribute('aria-label',title);
   items.append(box(title,film,p(desc),row(a('Open workspace','#'+link,'btn'),a('Screenshot ↗',film.poster),other?a('Overview ↗','/evidence/'+other+'.png'):null)));
  }
 }
 else if(page==='activity')main.append(n('h1','','Activity'),activity(db.trail));
 else if(['content','themes','business','articles','media','reviews','tickets'].includes(page))library(page,arg);
 else if(page==='catalogue')catalogue(c,arg);
 else if(['assistant','settings'].includes(page))go('edit/'+page);
 else if(['studio','github','tebex'].includes(page)&&auth.role==='Owner'){
  const tab=page==='github'?'github':page==='tebex'?'reconcile':arg||'work';
  const embedded=n('iframe');embedded.title='KM02E.2 studio';embedded.src='/studio#'+tab;
  main.append(spread(h(titles[page]),a('Open full studio ↗',embedded.src,'btn')));
  if(page==='github')main.append(row(btn('Check GitHub for updates',async()=>{
   const {rows}=await api('/api/github',{});
   dialog('Public selection · read-only',p('61 retained. Changes require manual review. Nothing was repinned.'),...rows.sort((x,y)=>y.changed.length-x.changed.length).map(x=>spread(a(x.name,'/studio#resource/'+x.id),small(x.changed.join(' · ')||'Metadata unchanged'))));
  }),small('Compare push time, licence label and archive status.')));
  if(page==='tebex')main.append(row(a('Import →','/studio#imports'),a('Sync controls →','/studio#sync'),a('Conflicts',href('content/Conflict')),a('Recovery',href('recovery'))));
  main.append(embedded);
 }else tools(c,page);
 main.focus({preventScroll:true});
}
function activity(items){
 return box('Activity log',...items.map(x=>n('div','entry',n('div','',n('strong','',x.action),small(x.who+' · '+x.site)),small(stamp(x.at)))),items.length?null:p('No visible events.'));
}
// Counts only. No ticket contents, names or applicant information on the overview.
function worklists(){
 const rows=c.db.records.filter(r=>r.site===site&&c.types.includes(r.kind));
 const pending=rows.filter(r=>!['Archived','Hidden'].includes(r.status));
 const items=[
  ['drafts','Drafts','Continue editing',rows.filter(r=>r.status==='Draft')],
  ['scheduled','Scheduled','Check timing',rows.filter(r=>r.status==='Scheduled'&&!active(r))],
  ['links','Internal links','Check destinations',broken(rows)]
 ];
 if(hasFeedback())items.push(['feedback','Feedback','Pending or reported',pending.filter(r=>reviews.includes(r.kind)&&['Pending','Reported'].includes(r.data.moderation))]);
 const inbox=['Ticket','Enquiry','Quote request','Contact form'].filter(k=>c.types.includes(k));
 if(inbox.length)items.push(['inbox',site==='agency'?'Enquiries':'Tickets','Unresolved · demo only',pending.filter(r=>inbox.includes(r.kind)&&r.data.stage!=='Resolved')]);
 return items;
}
function home(){
 const {main,db}=c,rows=db.records,goods=db.products;
 const live=rows.filter(active).length;
 const stat=(title,value,caption,path)=>btn([small(title),n('strong','',String(value)),small(caption)],()=>go(path),'stat panel');
 const counts=Object.entries(Object.groupBy(rows,r=>r.kind)).map(([k,list])=>[k,list.length]).sort((x,y)=>y[1]-x[1]).slice(0,6);
 const max=counts[0]?.[1]||1;
 const metrics=box(spread(h('Workspace inventory'),pill('Local D1',true)),p('Select a column to inspect the records.'),n('div','bars',...counts.map(([kind,count])=>{
  const bar=icon('grid');bar.setAttribute('viewBox','0 0 40 120');bar.setAttribute('preserveAspectRatio','none');
  const part=bar.firstChild,height=Math.max(6,115*count/max);part.setAttribute('d','M1 120V'+(120-height)+'h38V120Z');part.setAttribute('fill','currentColor');part.setAttribute('stroke','none');
  return btn([n('strong','',String(count)),bar,small(kind.length>10?kind.split(' ')[0].slice(0,8)+'…':kind)],()=>go('content/'+kind));
 })));
 const status=box('Release checks',pair('Publication','On hold'),pair('Payments','Closed'),pair('Media rights','Review required'),pair('Internal links',broken(db.records).length+' to check'),pair('Session','Local only'));
 const bucket=t=>rows.filter(r=>r.kind===t).length;
 main.append(spread(stack(label('Control room   /   '+sites[site]),n('h1','','Overview')),db.role!=='Read-only Auditor'?btn('Create',create,'primary','plus'):pill('Read only')),
 n('section','workbench',spread(h('Work to review'),pill('Local preview')),p('Only records visible in this workspace are counted. Enquiries and feedback use synthetic data. Nothing is sent or published.'),
 n('div','stats',...worklists().map(([key,title,caption,list])=>stat(title,list.length,caption,'content/queue-'+key)))),
 n('div','cols',metrics,status),n('div','cols',activity(db.trail.slice(0,6)),box('Operations',
 pair('Active records',live+' of '+rows.length),can(db.role,site,'Product')?pair('Catalogue records',goods.length):null,c.types.includes('Ticket')?pair('Support tickets',bucket('Ticket')+' demo'):null,
 pair('Media in use',Math.round(Object.values(db.library).reduce((n,x)=>n+x.size,0)/1024)+' KB'),
 pair('Views today',db.counters.find(x=>x.metric==='views')?.n??'Tracking off'),
 pair('Revenue / sales','Unavailable'),pair('AI usage',(db.counters.find(x=>x.metric==='mock')?.n||0)+' simulated'),
 pair('Security events',db.trail.filter(x=>/Denied|Revoke/.test(x.action)).length+' recent'),pair('Local database','Connected'))));
 if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)main.querySelectorAll('.stat strong').forEach(el=>el.animate([{opacity:.2,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:330}));
}
function broken(rows){return rows.filter(x=>x.data.url?.startsWith('/')&&!rows.some(r=>r.data.path===x.data.url&&active(r)))}
function library(page,arg){
 const queue=page==='content'&&worklists().find(([key])=>arg==='queue-'+key);
 const {db,main}=c,group=({themes:['Theme'],media:['Media'],articles:['Article','Installation','Troubleshooting','Category'],business:kinds.agency,tickets:['Ticket','Ticket category','Saved reply','Business hours','Contact channel','Knowledge base'],reviews:[...reviews,'Feedback settings']})[page]||c.types;
 const allowed=group.filter(k=>c.types.includes(k)),choices=allowed.filter(k=>can(db.role,site,k,true)&&!['Settings','Assistant','Feedback settings'].includes(k));
 const search=input('Filter records','','search'),kind=select('Type',['All types',...allowed],allowed.includes(arg)?arg:'All types');
 const status=select('Status',['All statuses','Published','Scheduled','Draft','Hidden','Archived'],arg==='Draft'?'Draft':'All statuses');
 const list=stack(),selection=new Set();let ix=0;
 search.placeholder='Filter by title, body or tag';
 const add=btn('New record',()=>{if(choices.includes(kind.value))return go('create/'+kind.value);if(choices.length===1)return go('create/'+choices[0]);const choice=select('New type',choices,choices.includes(kind.value)?kind.value:choices[0]);dialog('Create',choice,btn('Continue',()=>go('create/'+choice.value),'primary'))},'primary','plus');
 const head=spread(n('h1','',titles[page]),choices.length?add:null);
 if(page==='themes')main.append(note('KM02E is the original preset. Duplicate it to customize. Hide a published preset to restore the original.'));
 if(page==='reviews'){
  const feedback=db.records.filter(x=>reviews.includes(x.kind)&&active(x)&&x.data.moderation==='Approved'&&x.data.consent);
  main.append(note('Local synthetic feedback only. Customer publication is disabled.'),row(...[5,4,3,2,1].map(i=>pill(i+' stars · '+feedback.filter(x=>Number(x.data.rating)===i).length)),auth.role==='Owner'?a('5,245-entry lab ↗','/studio#reviews/'+site):null));
 }
 if(page==='tickets')main.append(note('Local ticket simulation. Use fictional details only. No email or live submission.'));
 if(queue)main.append(spread(h(queue[1]+' · '+queue[2]),a('Show all records',href('content'))));
 main.append(head,row(search,kind,status,btn('Save filter',()=>{toast(remember('filter-'+page,[kind.value,status.value])?'Type and status saved. Search text stays private.':'Storage unavailable')}),btn('Load filter',()=>{
  const [type,state]=saved('filter-'+page,[]);
  kind.value=allowed.includes(type)?type:'All types';
  status.value=[...status.options].some(x=>x.value===state)?state:'All statuses';
  search.value='';selection.clear();draw(true);
 })),list);
 async function batch(items,state){
  if(!items.length)return;
  if(state&&!window.confirm('Set '+items.length+' records to '+state+'?'))return;
  await command({op:'batch',items,status:state,confirm:true});await reload();toast('Workspace updated');
 }
 function draw(reset){
  if(reset)ix=0;
  const records=(queue?queue[3]:db.records).filter(r=>allowed.includes(r.kind)&&(kind.value==='All types'||r.kind===kind.value)&&(status.value==='All statuses'||r.status===status.value)&&Object.values(r.data).join(' ').toLowerCase().includes(search.value.toLowerCase()));
  const start=ix*12,items=records.slice(start,start+12),key=r=>({id:r.id,v:r.v});
  const controls=row(small(selection.size+' selected'),...['Hidden','Draft','Archived'].map(state=>btn(state,()=>batch(records.filter(x=>selection.has(x.id)).map(key),state))));
  const body=items.map((r,j)=>{
   const editable=can(db.role,site,r.kind,true)&&!['default','settings','assistant','wall'].includes(r.id);
   const checkbox=input('Select '+r.data.title,selection.has(r.id),'checkbox');checkbox.disabled=!editable;
   checkbox.onchange=()=>{if(checkbox.checked)selection.add(r.id);else selection.delete(r.id);draw()};
   const menu=()=>dialog(r.data.title,btn('Open',()=>go('edit/'+r.id)),editable?btn('Duplicate',()=>dup(r.kind,r.data)):null,editable?btn(r.status==='Hidden'||r.status==='Archived'?'Restore to Draft':'Hide',()=>{const state=['Hidden','Archived'].includes(r.status)?'Draft':'Hidden';$('dialog').close();return batch([key(r)],state)}):null);
   const el=tr(checkbox,btn(r.data.title,()=>go('edit/'+r.id),'title'),r.kind,pill(r.data.stage||r.data.moderation||r.status,active(r)),small('v'+r.v),btn('Actions',menu));
   el.oncontextmenu=e=>{e.preventDefault();menu()};
   el.draggable=editable;el.ondragstart=e=>e.dataTransfer.setData('text/plain',r.id);el.ondragover=e=>e.preventDefault();
   el.ondrop=async e=>{
    e.preventDefault();const from=records.findIndex(x=>x.id===e.dataTransfer.getData('text/plain'));if(from<0)return;
    const [moving]=records.splice(from,1);records.splice(start+j,0,moving);
    try{await batch(records.filter(x=>!['default','settings','assistant','wall'].includes(x.id)).map((x,i)=>({...key(x),order:i+1})))}catch(err){toast(err.message)}
   };
   return el;
  });
  const prev=btn('Previous',()=>{ix--;draw()}),next=btn('Next',()=>{ix++;draw()});prev.disabled=ix===0;next.disabled=start+12>=records.length;
  list.replaceChildren(spread(small(records.length+' records · drag rows to reorder'),controls),body.length?table(['','Title','Type','State','Version','Manage'],body):note('No records match this view.'),spread(prev,small('Page '+(ix+1)+' of '+Math.max(1,Math.ceil(records.length/12))),next));
 }
 search.oninput=kind.onchange=status.onchange=()=>{selection.clear();draw(true)};draw();
}
export function boot(){
 window.addEventListener('hashchange',()=>navigate().catch(e=>toast(e.message)));
 window.addEventListener('beforeunload',e=>{if(c.dirty){e.preventDefault();e.returnValue=''}});
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){document.body.classList.remove('open');if(window.innerWidth<=850&&$('aside'))$('aside').inert=true}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&c.db){e.preventDefault();palette()}
  if(e.altKey&&e.key.toLowerCase()==='n'&&c.db){e.preventDefault();create()}
 });
 window.addEventListener('resize',()=>{if($('aside'))$('aside').inert=window.innerWidth<=850&&!document.body.classList.contains('open')});
 return navigate();
}

/* global window */
import {n,row,spread,p,small,btn,select,field,input,box,dialog,stack,note,toast,api,origin,a,pill,table,tr,stamp,auth,download,pair} from './ui.js';
import {sites,pages,active,can} from './schema.mjs';
export function catalogue(c,arg){
 const {db,site,main}=c,admin=can(db.role,site,'Product',true),owner=db.role==='Owner';
 const search=input('Search products','','search'),list=stack(),scope=select('Source',['All sources','GitHub','Tebex','Local']);
 search.placeholder='Search products or IDs';
 const record=db.products.find(x=>x.id===arg);
 const run=async job=>{await api('/api/catalogue',{site,job});await c.reload();toast('Inventory revision recorded')};
 const key=r=>({id:r.id,stamp:r.stamp});
 if(record){
  const r=record;
  main.append(a('← Catalogue',c.href('catalogue')),n('h1','',r.title),row(pill(r.guard),pill(r.route),pill(r.price||'No verified price')),
   note('Local review only. Package IDs, evidence, price and provider remain locked.'));
  if(r.fields){
   const f=r.fields,fields={};
   const editor=box('Editorial revision');
   for(const [key,title] of Object.entries({title:'Title',description:'Description',compatibility:'Compatibility',dependencies:'Dependencies',version:'Version',notes:'Change notes',guide:'Installation'})){
    fields[key]=input(title,f[key],['title','version'].includes(key)?'text':'area');editor.append(field(title,fields[key]));
   }
   const status=select('Status',['Draft','In review','Archived'],f.state),hidden=input('Hidden',f.hidden,'checkbox'),feature=input('Featured',f.featured,'checkbox');
   editor.append(row(status,field('Hidden',hidden),field('Featured',feature)));
   const persist=value=>run({op:'edit',item:key(r),fields:value});
   editor.oninput=()=>c.dirty=true;
   editor.append(btn('Save revision',async()=>{
    if(status.value==='Archived'&&!window.confirm('Archive this product?'))return;
    const result={...f,state:status.value,hidden:hidden.checked,featured:feature.checked,...Object.entries(fields).reduce((obj,[k,x])=>({...obj,[k]:x.value}),{})};
    await persist(result);c.dirty=false;
   },'primary'));
   const proposal={title:r.title,summary:f.description,framework:f.compatibility,guide:f.guide,mapping:r.id,source:r.source==='Tebex'?'Tebex':r.approved?'Approved GitHub':'External authorized'};
   const aside=stack(box('Source',p(r.id),p(r.category),p(r.guard),owner?a('Original evidence ↗','/studio'+r.proof):null,btn('Duplicate as proposal',()=>c.duplicate('Product',proposal)),
    owner?a('Advanced gallery and categories ↗','/studio#edit/'+r.id):null));
   if(r.source==='GitHub'&&owner)aside.append(box('GitHub resource',a('Review author, licence and placement ↗','/studio'+r.proof),p('The source pin is immutable. Record proposed updates separately.'),btn('Review new revision',()=>c.duplicate('Resource',{...proposal,revision:r.version}))));
   aside.append(box('Inventory history',p('Rollback appends a new local revision.'),...r.history.map(x=>spread(small('v'+x.revision+' · '+stamp(x.at)),btn('Restore',async()=>{
    if(window.confirm('Restore this editorial revision?'))await api('/api/restore-product',{site,id:r.id,stamp:r.stamp,revision:x.revision}).then(()=>c.reload());
   }))),btn('Restore recorded fields',async()=>{if(window.confirm('Restore original recorded fields?'))await api('/api/restore-product',{site,id:r.id,stamp:r.stamp,revision:0}).then(()=>c.reload())})));
   main.append(n('div','cols',editor,aside));
  }else main.append(p(r.category),p(r.version));
  return;
 }
 const selected=new Set();
 main.append(spread(n('h1','','Catalogue'),admin?btn('Add product',()=>c.go('create/Product'),'primary','plus'):null),
 row(search,scope,admin?a('Product proposals',c.href('content/Product')):null,owner?a('Manage source catalogue ↗','/studio#work'):null),list);
 function draw(){
  const results=db.products.filter(r=>(scope.value==='All sources'||scope.value===r.source)&&(r.title+' '+r.id).toLowerCase().includes(search.value.trim().toLowerCase()));
  const bulk=async patch=>{
   const targets=results.filter(x=>selected.has(x.id));
   if(!targets.length)return toast('Select a product.');
   if(!window.confirm('Change '+targets.length+' local records?'))return;
   await run({op:'bulk',items:targets.map(key),patch});
  };
  list.replaceChildren(spread(small(results.length+' source records'),admin?row(btn('Hide',()=>bulk({hidden:true})),btn('Show',()=>bulk({hidden:false})),btn('Feature',()=>bulk({featured:true})),btn('Archive',()=>bulk({state:'Archived'}))):null),
   table(['','Product','Source','Price','Visibility','Eligibility'],results.map(r=>{
    const cb=input('Select '+r.id,selected.has(r.id),'checkbox');cb.onchange=()=>{if(cb.checked)selected.add(r.id);else selected.delete(r.id)};
    return tr(admin?cb:null,btn(r.title,()=>c.go('catalogue/'+r.id),'title'),r.source,r.price||'—',r.hidden?'Hidden':'Private',r.guard);
   })));
 }
 search.oninput=scope.onchange=()=>{selected.clear();draw()};draw();
}
export function tools(c,page){
 const {db,main,site,command}=c;
 if(page==='access'&&auth.role==='Owner'){
  const role=select('Role',db.roleNames.slice(1)),target=select('Workspace',Object.entries(sites),site);
  main.append(n('h1','','People & access'),note('Only issue a file to a trusted local operator. It grants one sign-in for one site and expires in ten minutes. No invitations are sent.'),
   box('Temporary access',row(role,target,btn('Create access file',async()=>{
    if(!window.confirm('Grant '+role.value+' access to '+target.value+'?'))return;
    const result=await api('/api/account',{op:'grant',site:target.value,role:role.value,confirm:true});
    download('kwelq-'+target.value+'.key',result.grant);toast('One-time file generated');
   },'primary'))),box('Active sessions',...db.sessions.map(s=>spread(stack(n('strong','',s.role),small(s.sites.join(' · ')),small('Expires '+stamp(new Date(s.expires).toISOString()))),
    s.id===auth.id?pill('This session'):btn('Revoke',async()=>{if(window.confirm('End this session immediately?')){await api('/api/account',{op:'revoke',id:s.id,confirm:true});await c.reload()}})))),
   box('Security posture',pair('Hosted Access / MFA','Unconfigured'),pair('Idle timeout','30 minutes'),pair('Absolute timeout','4 hours'),pair('Remote publishing','Disabled')));
  return;
 }
 if(page==='recovery'&&auth.role==='Owner'){
  const file=input('Configuration file','','file');file.accept='.json';
  main.append(n('h1','','Recovery'),box('Prior provider observations',db.observations.length?null:p('No previous Creator or Headless observation. The 29 recorded prices remain locked.'),...db.observations.map(o=>spread(small(o.key+' · '+stamp(o.at)),btn('Preview recovery',async()=>{
    const result=await api('/api/observations',{key:o.key,dry:true});
    if(window.confirm('Restore this observation with '+result.changes+' differences? Missing rows will stay on hold.')){
     await api('/api/observations',{key:o.key,dry:false});await c.reload();toast('Observation restored');
    }
   })))),box('Workspace configuration',btn('Export configuration',async()=>download(site+'-config.json',JSON.stringify(await command({op:'export',confirm:true}),null,2))),field('Import local JSON',file),
   btn('Import as drafts',async()=>{
    if(!file.files.length||file.files[0].size>1200000)return toast('Select a configuration under 1.2 MB.');
    if(!window.confirm('Append imported configuration as draft revisions?'))return;
    await command({op:'import',data:JSON.parse(await file.files[0].text()),confirm:true});await c.reload();toast('Imported as drafts');
   })),box('Database snapshots',p('Simulation restores into a separate temporary database. Media bytes remain in the private media folder.'),
    btn('Create backup',async()=>{await command({op:'backup',confirm:true});await c.reload();toast('Local snapshot saved')},'primary'),
    ...db.backups.map(b=>spread(small(stamp(b.at)),btn('Simulate restore',async()=>{
     const result=await command({op:'simulate',id:b.id,confirm:true});dialog('Restore verified',p(result.rows+' rows restored in a disposable database.'),n('code','',result.hash));
    })))));
  return;
 }
 if(page==='seo'){
  const routes=db.records.filter(x=>pages.includes(x.kind)&&active(x));
  const broken=[];
  for(const r of db.records){
   for(const link of [r.data.url,r.data.destination,...[...(r.data.body||'').matchAll(/\]\((\/[^)]+)\)/g)].map(x=>x[1])]){
    if(link?.startsWith('/')&&!routes.some(x=>x.data.path===link))broken.push(r.data.title+' → '+link);
   }
  }
  const sitemap=origin+'/'+site+'/sitemap.xml';
  main.append(n('h1','','Search & SEO'),row(a('Sitemap ↗',sitemap),a('Robots ↗',origin+'/'+site+'/robots.txt'),a('Redirects',c.href('content/Redirect'))),
   box('Internal link checks',p('Local paths only. Cross-site targets require review.'),...broken.map(p),broken.length?null:p('No unmatched links.')),
   box('Search index',...routes.map(r=>spread(a(r.data.title,c.href('edit/'+r.id)),small(r.data.path)))),
   box('Product schema preview',p('Local draft only. No offers or ratings emitted.'),n('pre','',JSON.stringify(db.products.filter(x=>x.approved&&!x.hidden).map(x=>({'@context':'https://schema.org','@type':'Product',name:x.title})),null,2))));
  return;
 }
 main.append(note('Choose a page available to your role.'));
}

/* global window, document */
import {n,row,spread,p,small,btn,select,field,input,box,dialog,stack,note,media,toast,api,upload,origin,a,pill,label} from './ui.js';
import {fields,defaults,extras,seo,pages,reviews,active,can} from './schema.mjs';
const simple=['Theme','Settings','Assistant','Feedback settings','Ticket','Media','Review','Feedback','Testimonial','Conflict','Quote request','Enquiry','Contact form'];
const safeId=kind=>'new-'+kind.replaceAll(' ','_');
export function edit(c,kind,r=null,copy=null){
 const {site,db,main}=c;
 const locked=!can(db.role,site,kind,true)||r?.id==='default';
 const id=r?.id||safeId(kind),key={id,kind,v:r?.v||0};
 let data={...defaults(kind),...copy,...r?.data},version=r?.status||'Draft';
 const scratch=db.scratch[id];
 if(scratch?.v===key.v&&scratch.kind===kind&&!locked&&window.confirm('Restore your unsaved draft?'))data=scratch.data;
 if(!r&&copy){data.title+=' copy';if(pages.includes(kind))data.path=''}
 const schema=fields(kind),status=small(locked?'Read only':'Drafts autosave for this session'),warning=n('div'),form=stack(),preview=stack();
 const live=n('iframe');live.title='Draft preview';live.setAttribute('sandbox','allow-scripts allow-same-origin');const frame=n('div','screen',live);
 const device=select('Preview size',[['','Fit'],['desktop','Desktop'],['tablet','Tablet'],['phone','Phone']],'',v=>frame.className='screen '+v);
 const internal=['Product','Resource','Conflict','Ticket','Feedback','Review','Testimonial','Assistant','Media','Feedback settings','Bundle','Comparison','Recommendation','Enquiry','Quote request','Contact form'].includes(kind);
 let timer,seq=0;const controls={};
 const get=()=>({...data});
 const act=body=>c.command({...key,...body});
 const refs=db.records.filter(x=>x.kind==='Media'&&x.status!=='Archived');
 const catalogue=db.products.map(x=>[x.id,x.title]);
 function internalPreview(){
  const info=stack(pill('Private · '+kind),n('h2','',data.title||'Untitled'),p(data.summary),p(data.body));
  if(data.mapping){const target=db.products.find(x=>x.id===data.mapping);if(target)info.append(p(target.title),p(target.route),p(target.guard))}
  if(data.members)for(const item of data.members.split(',')){const x=db.products.find(y=>y.id===item);if(x)info.append(spread(p(x.title),pill(x.price||'No recorded price')))}
  if(data.rating)info.append(p('★'.repeat(Math.min(5,Number(data.rating)||0))),p(data.response),small('Synthetic only · no verified purchase claim'));
  for(const file of [data.file,...(data.gallery||'').split(',').map(x=>refs.find(v=>v.id===x)?.data.file),...[data.image,data.attachment,data.before,data.after,data.trailer,data.poster].map(x=>refs.find(v=>v.id===x)?.data.file)]){
   if(file&&db.library[file])info.append(media(site,file,db.library[file].mime));
  }
  if(data.youtube&&/^[a-zA-Z0-9_-]{11}$/.test(data.youtube))info.append(btn('Load YouTube preview',()=>{
   if(!window.confirm('Connect to YouTube for this video?'))return;
   const video=n('iframe');video.title='External video preview';video.referrerPolicy='no-referrer';
   video.src='https://www.youtube-nocookie.com/embed/'+data.youtube;video.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');info.append(video);
  }));
  if(data.history)info.append(n('pre','',data.history));
  preview.replaceChildren(box('Review',info));
 }
 async function show(){
  if(internal){internalPreview();return}
  if(!data.title||pages.includes(kind)&&!data.path){live.src=origin+'/'+site+'/';return}
  if(locked||kind==='Theme'&&id==='default'){live.src=origin+'/'+site+(data.path||'/');return}
  const token=++seq;
  try{
   const result=await api('/api/preview',{site,kind,id,data:get()});
   if(token===seq&&live.isConnected){live.src=result.path;warning.replaceChildren()}
  }catch(e){warning.replaceChildren(note(e.message))}
 }
 function modified(){
  c.dirty=true;status.textContent='Unsaved changes';window.clearTimeout(timer);
  timer=window.setTimeout(async()=>{
   if(!main.isConnected||!form.isConnected||!c.dirty)return;
   try{if(data.title){await act({op:'scratch',data:get()});status.textContent='Draft autosaved · private'}}
   catch(e){status.textContent=e.message}
   await show();
  },700);
 }
 function multiselect(k,type,title){
  const choices=type==='gallery'?refs.filter(r=>db.library[r.data.file]?.mime.startsWith('image/')).map(x=>[x.id,x.data.title]):catalogue;
  const list=stack();
  function draw(){
   const ids=data[k]?data[k].split(','):[];
   const add=select(title,[['','Choose…'],...choices.filter(([v])=>!ids.includes(v))],'',v=>{if(v)update([...ids,v])});
   function update(next){data[k]=next.join(',');draw();modified()}
   list.replaceChildren(label(title),add,...ids.map((v,i)=>{
    const el=spread(n('strong','',choices.find(x=>x[0]===v)?.[1]||v),row(btn('↑',()=>{if(i){ids.splice(i,1);ids.splice(i-1,0,v);update(ids)}}),btn('Remove',()=>update(ids.filter(x=>x!==v)))));
    el.draggable=true;el.ondragstart=e=>e.dataTransfer.setData('text/plain',v);el.ondragover=e=>e.preventDefault();
    el.ondrop=e=>{e.preventDefault();const val=e.dataTransfer.getData('text/plain');if(ids.includes(val)){ids.splice(ids.indexOf(val),1);ids.splice(i,0,val);update(ids)}};
    return el;
   }));
  }
  draw();return list;
 }
 function widget(k){
  const [title,type]=schema[k];
  if(type==='gallery'||type==='catalogueList')return multiselect(k,type,title);
  if(type==='thread'){
   const message=input('Conversation entry','','area'),mode=select('Message type',['Reply','Internal note','Incoming demo']);
   const saved=db.records.filter(x=>x.kind==='Saved reply');
   const history=n('pre','',data.history||'No messages');
   return stack(label('Local conversation'),history,mode,select('Insert saved reply',[['','Saved replies'],...saved.map(x=>[x.id,x.data.title])],'',v=>message.value=saved.find(x=>x.id===v)?.data.body||''),message,btn('Append entry',()=>{
    if(!message.value.trim())return;
    data.history+=(data.history?'\n':'')+new Date().toISOString()+' · '+mode.value+' · '+message.value;
    history.textContent=data.history;message.value='';modified();
   }));
  }
  if(type==='upload'){
   const file=input('Upload file','','file'),bar=n('progress');bar.max=1;bar.value=0;
   file.accept='image/jpeg,image/png,image/webp,video/mp4,video/webm,audio/mpeg';
   file.onchange=async()=>{try{
    const item=await upload(site,file.files[0],bar);
    data.file=item.id;db.library[item.id]=item;modified();toast(item.duplicate?'Duplicate recognized. Reusing the stored file.':'Uploaded to private storage');
   }catch(e){toast(e.message)}};
   return stack(field('Upload or replace · up to 24 MB',file),bar,small('JPEG, PNG and WebP are optimized. MP4, WebM and MP3 stay private until reviewed.'));
  }
  let el;
  if(Array.isArray(type))el=select(title,type,data[k]);
  else if(['image','video','audio','media'].includes(type))el=select(title,[['','None'],...refs.filter(x=>type==='media'||db.library[x.data.file]?.mime.startsWith(type+'/')).map(r=>[r.id,r.data.title])],data[k]);
  else if(type==='parent')el=select(title,[['','No parent'],...db.records.filter(x=>['Category','Game'].includes(x.kind)&&x.id!==id).map(r=>[r.id,r.data.title])],data[k]);
  else if(type==='catalogue')el=select(title,[['','Unmapped'],...catalogue],data[k]);
  else el=input(title,data[k],type==='check'?'checkbox':type||'text');
  if(k==='path'&&r?.id.startsWith('base-'))el.readOnly=true;
  el.oninput=()=>{data[k]=type==='check'?el.checked:el.value;modified()};
  controls[k]=el;
  return type==='check'?n('label','check',el,title):field(title,el,type==='area'||k==='title');
 }
 if(['Ticket','Enquiry','Quote request','Contact form',...reviews].includes(kind))form.append(note('Synthetic local demonstration only. Never enter actual customer information. No email or public feedback is sent.'));
 if(kind==='Product'||kind==='Resource')form.append(note('Private product proposal. Original package IDs, prices and provider assignment stay locked.'));
 const standard=simple.includes(kind)?['title',...(['Theme','Assistant','Settings','Feedback settings'].includes(kind)?[]:['summary','body','tags','category','order'])]:
 ['title','path','summary','body','category','tags','action','url','icon','image','alt','video','order'];
 form.append(box('Content',n('div','fields',...standard.map(widget))));
 if(schema.replace&&r&&/^(base|block)-/.test(r.id))form.append(box('Original layout',widget('replace'),small('Use your own structured content instead of the original template here. Clear this option to restore the template.')));
 if(extras[kind])form.append(box(kind+' settings',n('div','fields',...Object.keys(extras[kind]).map(widget))));
 if(!simple.includes(kind))form.append(n('details','panel',n('summary','','Search & social'),stack(...Object.keys(seo).map(widget))));
 form.append(box('Visibility',row(kind==='Assistant'?null:widget('enabled'),widget('featured')),widget('when'),small('Schedule times are UTC. Scheduled items appear on the next eligible local request.')));
 if(kind==='Media'&&r){
  const linked=db.records.filter(x=>Object.values(x.data).some(v=>typeof v==='string'&&v.split(',').includes(r.id)));
  form.append(box('Usage references',linked.length?null:p('No active references. Archiving removes access while retaining version history.'),...linked.map(x=>a(x.data.title,c.href('edit/'+x.id)))));
 }
 if(kind==='Theme'){
  form.append(btn('Compare with original',()=>dialog('Original and proposed',n('pre','',Object.keys(extras.Theme).map(k=>extras.Theme[k][0]+' · '+defaults('Theme')[k]+' → '+data[k]).join('\n')))));
 }
 if(kind==='Assistant')form.append(btn('Try saved assistant',async()=>dialog('Local simulation',p((await c.command({op:'mock'})).reply))));
 if(locked)for(const el of form.querySelectorAll('input,select,textarea,button'))el.disabled=true;
 if(!internal)preview.append(spread(label('Live preview'),row(device,btn('Refresh',show))),frame);
 const versions=async()=>{
  const {history}=await act({op:'history'});
  dialog('Version history',...history.map(x=>box('Revision '+x.v+' · '+x.status,p(x.at),n('details','',n('summary','','Inspect fields'),n('pre','',JSON.stringify(x.data,null,2))),
   !locked&&x.v!==r.v?btn('Restore version',async()=>{if(window.confirm('Restore this version and its visibility?')){await act({op:'rollback',prior:x.v,confirm:true});document.querySelector('dialog').close();c.dirty=false;await c.reload();toast('Version restored')}}):null)));
 };
 async function save(target){
  window.clearTimeout(timer);
  const confirm=target==='Draft'&&!active(r)||window.confirm('Save as '+target+' in '+site+'? Only this local workspace will change.');
  if(!confirm)return;
  try{const result=await act({op:'save',data:get(),status:target,confirm});c.dirty=false;await c.reload('edit/'+result.id);toast('Saved · revision '+result.version)}
  catch(e){warning.replaceChildren(note(e.message));toast(e.message)}
 }
 const choice=select('Publication status',['Draft','Published','Scheduled','Hidden','Archived'],version);
 const actions=row(btn('← Back',()=>c.go('content/'+kind)),r?btn('History',versions):null,r&&can(db.role,site,kind,true)&&!['Settings','Assistant','Feedback settings'].includes(kind)?btn('Duplicate',()=>c.duplicate(kind,data)):null);
 if(!locked)actions.append(choice,btn('Save changes',()=>save(choice.value),'primary'));
 main.append(spread(n('h1','',kind),pill(version,active(r))),actions,status,warning,n('div','edit',form,n('div','sticky stack',preview)));
 show();
}

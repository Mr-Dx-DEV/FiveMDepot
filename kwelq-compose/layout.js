/* global window,ResizeObserver,structuredClone */
import {n,row,spread,small,pill,btn,field,select,input,origin,api,toast,label} from './ui.js';
import {pages,active} from './schema.mjs';
export async function layout(c){
 const {site,db,main}=c;
 const list=db.records.filter(r=>pages.includes(r.kind)&&active(r)).sort((a,b)=>a.data.path.localeCompare(b.data.path));
 const options=list.map(r=>[r.data.path,r.data.path+'  ·  '+r.data.title]);
 if(site==='store'){
  options.push(['/free','/free  ·  Community directory']);
  if(db.role==='Owner'){
   const {items,profiles}=await api('/api/community');
   const live=items.filter(x=>x.active);
   for(const r of profiles.filter(x=>live.some(v=>v.enabled.includes(x.game))))options.push(['/free/'+r.game,'Community · '+r.name]);
   for(const item of live)options.push(['/free/resource/'+item.id,'Directory · '+item.name]);
  }
 }
 const mount=n('div','composer');main.append(mount);
 let path='/',width=window.innerWidth<620?390:window.innerWidth<940?768:1280,seq=0;
 const request=(op,fields={})=>api('/api/layout',{op,site,path,...fields});
 async function open(next){
  const id=++seq;
  path=next;
  mount.replaceChildren(small('Preparing the local preview…'));
  const page=select('Page',options,path,value=>{if(c.dirty){page.value=path;toast('Wait for the draft or undo invalid changes.');return}open(value)});
  let d;
  try{d=await request('open')}catch(e){mount.replaceChildren(page,small(e.message));return}
  if(id!==seq||!mount.isConnected)return;
  const {parts,media}=d,undo=[],redo=[],selected=new Set();
  let focus=parts.find(x=>x.kind==='Heading')||parts[0],timer,typing,drag,writing=false,waiting=false,query='',filter='';
  const stage=n('div','compose-stage'),frame=n('iframe'),state=small('Draft · '+d.v),outline=n('div','compose-tree'),inspector=n('div','compose-form'),revision=n('div','row');
  frame.title='Local draft preview';frame.src=d.preview;stage.append(frame);
  const resize=()=>{
   const scale=Math.min(1,stage.clientWidth/width);
   frame.style.left=Math.max(0,(stage.clientWidth-width)/2)+'px';frame.style.width=width+'px';frame.style.height=Math.min(2000,stage.clientHeight/(scale||1))+'px';frame.style.transform='scale('+scale+')';
  };
  const watcher=new ResizeObserver(()=>{if(!stage.isConnected)return watcher.disconnect();resize()});
  const versions=()=>{
   const chooser=select('Local revision',Array.from({length:d.base},(_,i)=>[String(d.base-i),'Revision '+(d.base-i)]));
   revision.replaceChildren(...(d.base?[chooser,btn('Restore draft',async()=>{const data=await request('history',{revision:Number(chooser.value)});change(()=>{d.data=data});draw()})]:[small('Original template')]));
  };
  async function save(publish=false){
   window.clearTimeout(timer);
   if(writing){waiting=true;return}
   writing=true;publishButton.disabled=true;
   state.textContent=publish?'Publishing locally…':'Saving…';
   try{
    const result=await request(publish?'publish':'draft',{token:d.token,v:d.v,base:d.base,data:d.data,confirm:publish});
    Object.assign(d,result);
    if(!waiting&&mount.isConnected)c.dirty=false;
    frame.src=d.preview+'&version='+d.v;
    frame.onload=()=>frame.contentWindow.postMessage({part:focus?.id},origin);
    state.textContent='Draft '+d.v+' · saved';
    if(publish){toast('Local revision '+d.base+' published');versions()}
   }catch(e){state.textContent=e.message;toast(e.message)}
   finally{writing=false;publishButton.disabled=false;if(waiting){waiting=false;save()}}
  }
  function change(fn,field=''){
   if(!field||typing!==field)undo.push(structuredClone(d.data));
   if(undo.length>80)undo.shift();
   typing=field;redo.length=0;fn();queue();
  }
  function queue(){
   c.dirty=true;state.textContent='Unsaved changes';window.clearTimeout(timer);
   timer=window.setTimeout(()=>{typing='';save()},450);back.disabled=!undo.length;forward.disabled=!redo.length;
  }
  function travel(from,to){if(!from.length)return;typing='';to.push(d.data);d.data=from.pop();queue();draw()}
  const back=btn('Undo',()=>travel(undo,redo)),forward=btn('Redo',()=>travel(redo,undo));
  back.disabled=forward.disabled=true;
  const publishButton=btn('Publish locally',()=>{if(window.confirm('Publish this revision to the local '+site+' preview?'))return save(true)},'primary');
  const access=select('Page access',['Listed','Unlisted','Private'],d.data.access,x=>change(()=>{d.data.access=x}));
  const devices=row(...[1280,768,390].map((size,i)=>btn(['Desktop','Tablet','Phone'][i],e=>{
   width=size;resize();for(const b of devices.children)b.setAttribute('aria-pressed',String(b===e.currentTarget));
  })));
  devices.children[[1280,768,390].indexOf(width)].setAttribute('aria-pressed','true');
  const search=input('Find component','','search');search.placeholder='Find a component…';search.oninput=()=>{query=search.value.trim().toLowerCase();tree()};
  const kinds=select('Component type',[['','All components'],...new Set(parts.map(x=>x.kind))],'',x=>{filter=x;tree()});
  const edit=id=>d.data.changes[id]||{};
  function set(id,key,v){
   const part=d.data.changes[id]??={};if(v===''||v===undefined)delete part[key];else part[key]=v;
   if(!Object.keys(part).length)delete d.data.changes[id];
  }
  function siblings(x){return parts.filter(t=>t.group===x.group).sort((a,b)=>(edit(a.id).rank??9999)-(edit(b.id).rank??9999))}
  function move(x,pos){
   const peers=siblings(x);if(pos<0||pos>=peers.length)return;
   peers.splice(peers.indexOf(x),1);peers.splice(pos,0,x);
   change(()=>peers.forEach((t,i)=>set(t.id,'rank',i)));draw();
  }
  function tree(){
   const bulk=hide=>{change(()=>{for(const id of selected)set(id,'hidden',hide||undefined)});selected.clear();draw()};
   const order=new Map();
   const items=parts.map(x=>{
    if(!x.group)return x;
    if(!order.has(x.group))order.set(x.group,siblings(x));
    return order.get(x.group).shift();
   }).filter(x=>(!filter||filter===x.kind)&&[x.name,x.region,x.href,x.kind,edit(x.id).text].join(' ').toLowerCase().includes(query));
   outline.replaceChildren();
   if(selected.size)outline.append(row(pill(selected.size+' selected'),btn('Hide',()=>bulk(true)),btn('Show',()=>bulk(false)),btn('Clear',()=>{selected.clear();tree()})));
   for(const x of items){
    const q=edit(x.id),title=q.text||x.name,box=input('Select '+title,selected.has(x.id),'checkbox');
    box.disabled=!x.fields.includes('hidden');
    box.onchange=()=>{if(box.checked)selected.add(x.id);else selected.delete(x.id);tree()};
    const pick=btn('',()=>{focus=x;draw();frame.contentWindow.postMessage({part:x.id},origin)},'compose-pick');
    pick.append(small([x.region,x.kind,q.hidden?'Hidden':'',q.start||q.end?'Timed':''].filter(Boolean).join(' · ')),n('strong','',title));pick.title=x.href||title;
    const item=n('div','compose-item'+(x===focus?' chosen':''),box,pick);
    if(x.group){
     item.draggable=true;item.ondragstart=ev=>{drag=x;ev.dataTransfer.setData('text/plain',x.id)};
     item.ondragover=ev=>{if(drag?.group===x.group)ev.preventDefault()};
     item.ondrop=ev=>{ev.preventDefault();if(drag?.group===x.group)move(drag,siblings(x).indexOf(x));drag=null};
     item.ondragend=()=>{drag=null};
    }
    outline.append(item);
   }
   if(!items.length)outline.append(small('No matching components'));
  }
  function draw(){
   access.value=d.data.access;tree();
   if(!focus)return;
   const x=focus,q=edit(x.id);
   inspector.replaceChildren(spread(label(x.kind),btn('Reset component',()=>{change(()=>delete d.data.changes[x.id]);draw()})));
   const add=(key,title,node)=>{
    if(!x.fields.includes(key))return;
    node.oninput=()=>{change(()=>set(x.id,key,node.value),x.id+key);tree()};
    inspector.append(field(title,node));
   };
   if(x.fields.includes('hidden'))inspector.append(btn(q.hidden?'Show component':'Hide component',()=>{change(()=>set(x.id,'hidden',!q.hidden||undefined));draw()}));
   if(x.group){
    const peers=siblings(x),i=peers.indexOf(x);
    if(peers.length>1)inspector.append(row(i?btn('↑ Earlier',()=>move(x,i-1)):null,i<peers.length-1?btn('↓ Later',()=>move(x,i+1)):null));
   }
   add('text',x.kind==='Terminal'?'Inert example line':'Text',input('Component text',q.text||x.text,x.text.length>48?'area':'text'));
   add('href','Destination',select('Destination',[['','Original · '+x.href],...d.routes],q.href||''));
   add('alt','Alternative text',input('Alternative text',q.alt||x.alt));
   for(const [key,name] of Object.entries({video:'Video',image:'Artwork',background:'Background artwork',poster:'Video thumbnail'})){
    add(key,name,select(name,[['','Default'],...media.filter(m=>m.type===(key==='video'?'video':'image')).map(m=>[m.id,m.title])],q[key]||''));
   }
   if(x.fields.includes('paper')){
    const colors=row();
    for(const [k,t,v] of [['ink','Type','#f5f1f2'],['paper','Surface','#09090c']]){
     const el=input(t,q[k]||v,'color');
     el.oninput=()=>change(()=>{set(x.id,k,el.value);if(!edit(x.id).paper)set(x.id,'paper','#09090c');if(!edit(x.id).ink)set(x.id,'ink','#f5f1f2')},x.id+k);
     colors.append(field(t,el));
    }
    inspector.append(colors);
   }
   add('motion','CSS motion',select('CSS motion',['Follow theme','Still'],q.motion||'Follow theme'));
   add('start','Show from · UTC',input('Start',q.start,'datetime-local'));add('end','Until · UTC',input('End',q.end,'datetime-local'));
  }
  const menu=n('div','compose-menu',page,access,back,forward,state,publishButton);
  const canvas=n('div','compose-board',spread(devices,revision),stage,spread(small('Select a component or drag siblings to reorder.'),row(btn('Media',()=>c.go('media')),btn('Themes',()=>c.go('themes')),btn('SEO',()=>c.go('seo')))));
  const tools=n('div','compose-tools',search,kinds,outline,inspector);
  const orphan=Object.keys(d.data.changes).filter(id=>!parts.some(x=>x.id===id));
  mount.replaceChildren(menu,n('div','compose-grid',tools,canvas));
  const pageRecord=list.find(r=>r.data.path===path);
  if(pageRecord)menu.append(btn('Page settings',()=>c.go('edit/'+pageRecord.id)));
  if(site==='store')menu.append(btn('Motion',()=>c.go('themes')));
  if(orphan.length)mount.append(btn('Forget '+orphan.length+' unavailable overrides',e=>{change(()=>orphan.forEach(k=>delete d.data.changes[k]));e.currentTarget.remove()}));
  watcher.observe(stage);versions();draw();
 }
 await open(options.find(x=>x[0]==='/')?.[0]||options[0]?.[0]);
}

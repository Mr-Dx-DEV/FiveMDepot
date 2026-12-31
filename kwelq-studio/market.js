/* global window,document,__FREE__ */
import {shop} from './shop.js';
const $=(s,scope=document)=>scope.querySelector(s);
const all=(s,scope=document)=>[...scope.querySelectorAll(s)];
function node(tag,cls,text){
  const el=document.createElement(tag);el.className=cls;
  if(text!==undefined)el.textContent=text;
  return el;
}
function control(label,handler,cls=''){
  const b=node('button',cls,label);
  b.type='button';b.addEventListener('click',handler);
  return b;
}
function select(title,values){
  const s=node('select','');
  s.setAttribute('aria-label',title);
  for(const v of values)s.append(node('option','',v));
  return s;
}
const money=n=>'USD '+(n/100).toFixed(2);
const label=p=>p.cents?money(p.cents):'Free';
const terms=v=>v.toLowerCase().replaceAll('qb-core','qbcore');
const supports=(p,key)=>terms(p.compatibility).includes(terms(key));
function order(items,option,product){
  if(option)items.sort((a,b)=>{
    const x=product(a),y=product(b);
    return option===3?x.title.localeCompare(y.title):(x.cents-y.cents)*(option===1?1:-1);
  });
  return items;
}
const orders=['Featured','Price ↑','Price ↓','Name A–Z'];
const types=['All frameworks','QBCore','QBox','ESX','Standalone'];
const presetSlugs=[]; // Only reviewed lists of catalogue slugs. Never override prices.
const places=[]; // Future reviewed {kind,slug,name,x,y,rooms:[{title,description,asset}]}.
function glyph(p,origin){
  if(!p.cents){
    const image=node('img','symbol art-thumb');
    image.loading='lazy';image.width=84;image.height=60;
    image.src=origin+(p.slug==='employment-lb-phone'?'employment':'backitems')+'.webp';image.alt='';
    return image;
  }
  const tile=node('span','symbol type-thumb',p.title.replace(/^N3X\s*\|?\s*/,'').slice(0,2).toUpperCase());
  tile.setAttribute('aria-hidden','true');
  tile.style.setProperty('--hue',String((parseInt(p.slug.slice(-4),10)*7)%360));
  return tile;
}
function atlas(frame,rows,link){
  const controls=node('div','atlas-tabs');
  const scene=node('div','terrain');
  const aside=node('div','location-panel');
  const list=node('div','location-list');
  const panel=node('div','atlas');
  const viewport=node('div','map-plane');
  const buttons=node('div','map-keys');
  let zoom=1,x=0,y=0,drag;
  scene.tabIndex=0;scene.setAttribute('aria-label','Abstract terrain. Use arrow keys to pan after zooming.');
  function move(z,dx=0,dy=0){
    zoom=Math.min(3,Math.max(1,z));
    const clamp=(v,length)=>Math.max(-length*(zoom-1)/2,Math.min(length*(zoom-1)/2,v));
    x=clamp(x+dx,scene.clientWidth);y=clamp(y+dy,scene.clientHeight);
    viewport.style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')';
    scene.classList.toggle('zoomed',zoom>1);
    scale.textContent=Math.round(zoom*100)+'%';
  }
  const scale=node('output','map-scale','100%');
  for(const [symbol,title,fn] of [['+','Zoom in',()=>move(zoom+.5)],['−','Zoom out',()=>move(zoom-.5)],['↺','Reset map',()=>move(1)]]){
    const b=control(symbol,fn);b.setAttribute('aria-label',title);buttons.append(b);
  }
  buttons.append(scale);
  scene.addEventListener('pointerdown',ev=>{
    if(zoom===1||ev.target.closest('button'))return;
    drag=[ev.clientX,ev.clientY];scene.setPointerCapture(ev.pointerId);
  });
  scene.addEventListener('pointermove',ev=>{
    if(!drag||!scene.hasPointerCapture(ev.pointerId))return;
    move(zoom,ev.clientX-drag[0],ev.clientY-drag[1]);drag=[ev.clientX,ev.clientY];
  });
  scene.addEventListener('lostpointercapture',()=>{drag=null;});
  scene.addEventListener('keydown',ev=>{
    const dir={ArrowLeft:[42,0],ArrowRight:[-42,0],ArrowUp:[0,42],ArrowDown:[0,-42]}[ev.key];
    if(dir&&zoom>1){ev.preventDefault();move(zoom,...dir);}
  });
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 800 500');svg.setAttribute('aria-hidden','true');
  // Abstract contours, not geography. No coordinates inferred from product names.
  for(let i=1;i<=38;i++){
    const ring=document.createElementNS(svg.namespaceURI,'path');
    let d='';
    for(let j=0;j<=160;j++){
      const t=j*Math.PI/80;
      const r=(i*9+10)*(1+.21*Math.cos(3*t+i/21)+.13*Math.cos(5*t-.9)+.07*Math.sin(7*t));
      d+=(j?'L':'M')+(368+r*Math.cos(t)*1.46+i*2)+' '+(230+r*Math.sin(t));
    }
    ring.setAttribute('d',d+'Z');svg.append(ring);
  }
  viewport.append(svg);
  scene.append(viewport,buttons,node('span','legend','Abstract terrain · Not a game map'));
  panel.append(scene,aside);
  frame.append(controls,panel,list);
  function show(kind){
    const entries=places.filter(p=>p.kind===kind&&rows.some(row=>row.slug===p.slug));
    all('button',controls).forEach(b=>b.setAttribute('aria-pressed',String(kind===b.textContent)));
    all('.pin',viewport).forEach(b=>b.remove());
    list.replaceChildren();list.setAttribute('aria-label','Available locations');list.setAttribute('role','region');move(1);
    const offset=['Maps','MLOs','Props'].indexOf(kind);
    scene.style.setProperty('--angle',offset*23+'deg');
    function detail(p){
      aside.replaceChildren(node('small','',kind),node('h3','',p.name),link(rows.find(row=>row.slug===p.slug)));
      if(p.preview){const cover=node('img','');cover.alt=p.name;cover.src=p.preview;cover.loading='lazy';aside.append(cover);}
      for(const room of p.rooms){
        const img=node('img','');
        img.loading='lazy';img.src=room.asset;img.alt=room.title;
        aside.append(img,node('p','',room.description));
      }
    }
    entries.forEach(p=>{
      const pin=control(p.name,()=>detail(p),'pin');
      pin.style.left=p.x+'%';pin.style.top=p.y+'%';
      viewport.append(pin);list.append(control(p.name,()=>detail(p)));
    });
    if(entries.length)detail(entries[0]);
    else aside.replaceChildren(node('small','','FiveM / '+kind),node('h3','','No verified '+kind+' yet'),
      node('p','','Locations, interiors and room previews will appear here when the catalogue and media rights are confirmed.'));
  }
  for(const kind of ['Maps','MLOs','Props'])controls.append(control(kind,()=>show(kind)));
  show('Maps');
}
export function market(){
  const privateMode=window.location.hostname==='127.0.0.1'&&Array.isArray(window.n3xWorkbench);
  const rows=privateMode?window.n3xWorkbench:__FREE__;
  const byId=new Map(rows.map(p=>[p.slug,p]));
  const storage='n3x.studio.v2';
  const origin=$('.brand').href;
  const link=p=>{
    const a=node('a','item-link',p.title+' ↗');
    a.href=origin+(p.cents?'products/':'resources/')+p.slug;
    return a;
  };
  const studio=new Set(),compare=new Set();
  let saved=true;
  if(privateMode)try{
    const ids=JSON.parse(window.localStorage.getItem(storage)||'[]');
    if(Array.isArray(ids))for(const id of ids)if(byId.has(id))studio.add(id);
  }catch{saved=false;}
  const dialog=node('dialog','workbench');
  dialog.setAttribute('aria-labelledby','workbench-title');
  document.body.append(dialog);
  const names={bundle:'Bundle studio',compare:'Compare resources',maps:'World explorer'};
  const modes=privateMode?['bundle','compare','maps']:['compare','maps'];
  let mode,trigger;
  function show(next){
    if(!modes.includes(next))return;
    mode=next;
    const title=node('h2','',names[mode]);title.id='workbench-title';
    const head=node('div','work-head');
    const tabs=node('nav','mode-tabs');tabs.setAttribute('aria-label','Resource tools');
    for(const id of modes){
      const btn=control(id==='compare'?'Compare':names[id],()=>show(id));
      btn.setAttribute('aria-pressed',String(mode===id));tabs.append(btn);
    }
    const close=control('×',()=>dialog.close(),'dismiss');close.setAttribute('aria-label','Close resource tools');
    head.append(node('b','','N3X'),tabs,close);
    const body=node('div','work-body');
    const banner=node('div','work-title');
    banner.append(title,node('span','',mode==='maps'?'FiveM / Spatial catalogue':privateMode?'Private preview · No checkout':'GitHub resources · Free'));
    body.append(banner);
    dialog.replaceChildren(head,body);
    if(mode==='maps')atlas(body,rows,link);
    else configure(body,mode==='bundle');
    if(!dialog.open){
      trigger=document.activeElement;
      dialog.showModal();
    }
    dialog.scrollTop=0;
    if(window.innerWidth>900)$('input',body)?.focus({preventScroll:true});
    if(mode==='maps')$('.atlas-tabs button',body).focus({preventScroll:true});
  }
  dialog.addEventListener('close',()=>trigger?.focus({preventScroll:true}));
  function configure(body,bundle){
    const chosen=bundle?studio:compare;
    const filters=node('div','work-filters');
    const query=node('input','');query.type='search';query.placeholder='Find a resource…';query.maxLength=80;query.setAttribute('aria-label','Search resources');
    const framework=select('Framework',types);
    const sort=select('Sort resources',orders);
    const category=select('Collection',['All resources','Scripts','Free resources','Maps & MLOs','Vehicles','Props']);
    filters.append(query,framework,category,sort);
    const list=node('div','picks');
    const summary=node('section','summary');
    const total=node('output','result-total');
    const grid=node('div',bundle?'work-grid':'work-grid comparing');
    const library=node('div','library');
    library.append(total,list);
    grid.append(library,summary);body.append(filters,grid);
    const drawer=node('dialog','selection-drawer');
    drawer.setAttribute('aria-label',bundle?'Selected bundle':'Compared resources');
    const back=control('← Continue browsing',()=>drawer.close(),'continue');
    const bar=control('',()=>{
      drawer.append(summary);drawer.showModal();back.focus();
    },'open-selection');
    bar.setAttribute('aria-haspopup','dialog');
    drawer.append(back);body.append(bar,drawer);
    drawer.addEventListener('close',()=>{grid.append(summary);if(bar.offsetWidth)bar.focus();});
    const refine=control('Filters',()=>{
      const open=filters.classList.toggle('refining');
      refine.setAttribute('aria-expanded',String(open));refine.textContent=open?'Done':'Filters';
    },'refine');
    refine.setAttribute('aria-expanded','false');
    query.after(refine);
    const announce=node('span','notice');
    if(!bundle){
      const focus=control('View comparison ↓',()=>{summary.tabIndex=-1;summary.focus();summary.scrollIntoView({block:'center'});},'jump-review');
      library.prepend(focus);
    }
    announce.setAttribute('role','status');body.append(announce);
    const refresh=()=>{
      const picked=[...chosen].map(id=>byId.get(id));
      summary.replaceChildren();
      const sum=picked.reduce((n,p)=>n+p.cents,0);
      const top=node('div','sum-head');
      top.append(node('span','',bundle?'List price total':'Comparison'),node('strong','',bundle?money(sum):picked.length+' / 3'));
      summary.append(top);
      bar.replaceChildren(node('span','',bundle?'View bundle ('+picked.length+')':'Compare ('+picked.length+'/3)'),node('b','',bundle?money(sum)+' ↑':'View selection ↑'));
      if(picked.length>1)summary.append(control('Clear selection',()=>{
        chosen.clear();
        if(bundle)try{window.localStorage.removeItem(storage);}catch{saved=false;}
        refresh();announce.textContent='Selection cleared.';(drawer.open?back:query).focus();
      },'clear-all'));
      if(!picked.length){
        summary.append(node('h3','',bundle?'Start with one resource.':'Choose up to three.'),
          node('p','',bundle?'See the combined list price and check frameworks before you plan an install.':'Compare requirements, listed compatibility and price side by side.'));
      }else{
        const picks=node('div','selected');
        for(const p of picked){
          const item=node('article','choice');
          const remove=control('×',()=>{
            if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||!item.animate)return toggle(p);
            remove.disabled=true;
            item.animate([{translate:'0 0'},{translate:'15% 0',opacity:0}],{duration:155}).finished.then(()=>{
              if(item.isConnected&&chosen.has(p.slug))toggle(p);
            }).catch(()=>{remove.disabled=false;});
          },'remove');
          remove.setAttribute('aria-label','Remove '+p.title);
          item.append(remove,glyph(p,origin),link(p),node('strong','',label(p)),node('p','',p.compatibility));
          if(!bundle)item.append(node('p','',p.description));
          picks.append(item);
        }
        summary.append(picks);
        const pending=picked.some(p=>/pending|unverified/i.test(p.compatibility));
        const supported=types.slice(1,-1).filter(k=>picked.every(p=>supports(p,k)||supports(p,'Standalone')));
        const selected=framework.selectedIndex&&picked.some(p=>!supports(p,framework.value)&&!supports(p,'Standalone'));
        const warning=pending?'Compatibility unconfirmed for part of this selection.':selected?'A selection does not list this framework.':!supported.length?'No shared framework listed. Review each resource.':'Check dependencies and server versions before installing.';
        summary.append(node('p','caution',warning));
      }
      if(bundle)summary.append(node('small','',saved?'Saved on this device · No discounts or checkout':'Storage unavailable · Kept in this tab only'));
      for(const preset of presetSlugs)if(bundle&&preset.ids.every(id=>byId.has(id)))
        summary.append(control(preset.title,()=>{for(const id of preset.ids)if(!chosen.has(id))toggle(byId.get(id));}));
      for(const el of list.children){
        const b=$('button',el);
        if(!b)continue;
        const picked=chosen.has(el.dataset.id);
        b.setAttribute('aria-pressed',String(picked));
        b.textContent=picked?'✓':'+';
        b.disabled=!picked&&!bundle&&chosen.size>=3;
      }
    };
    function toggle(p){
      const removing=chosen.has(p.slug);
      if(removing)chosen.delete(p.slug);
      else if(bundle||chosen.size<3)chosen.add(p.slug);
      else return;
      if(bundle)try{window.localStorage.setItem(storage,JSON.stringify([...chosen]));saved=true;}catch{saved=false;}
      const fromSummary=summary.contains(document.activeElement);
      refresh();
      if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)for(const n of [$('.sum-head strong',summary),$('b',bar)])n.animate?.([{translate:'0 5px',color:'#ff8894'},{translate:'0 0'}],{duration:260});
      if(fromSummary||drawer.open)($('.remove',summary)||(drawer.open?back:query)).focus({preventScroll:true});
      if(!removing){
        const stack=$('.selected',summary);
        if(bundle)stack.scrollTop=stack.scrollHeight;
      }
      announce.textContent=(removing?'Removed ':'Added ')+p.title+' · '+chosen.size+' selected'+(bundle?' · '+$('.sum-head strong',summary).textContent:'');
    }
    function filter(){
      const termsList=terms(query.value.trim()).split(/\s+/);
      const key=['','scripts','free-assets','mlos-maps','vehicles','props'][category.selectedIndex];
      const found=rows.filter(p=>(!key||key===p.category)&&(!framework.selectedIndex||supports(p,framework.value))&&
        termsList.every(t=>terms([p.title,p.description,p.compatibility].join(' ')).includes(t)));
      order(found,sort.selectedIndex,p=>p);
      total.textContent=found.length+' of '+rows.length+' resources';
      list.replaceChildren();
      for(const [i,p] of found.entries()){
        const el=node('div','pick');
        el.dataset.id=p.slug;
        const symbol=glyph(p,origin);
        const desc=node('div','');
        desc.append(link(p),node('small','',p.compatibility));
        const add=control('+',()=>toggle(p));
        add.setAttribute('aria-label','Select '+p.title);
        el.style.setProperty('--order',Math.min(i,5));
        el.append(symbol,desc,node('strong','',label(p)),add);list.append(el);
      }
      if(!found.length)list.append(node('p','empty','No matching resources. Try another framework or collection.'));
      refresh();
    }
    filters.addEventListener('input',filter);
    filter();
  }
  function launchProduct(p,id){
    const chosen=id==='compare'?compare:studio;
    if(id==='compare'&&chosen.size===3&&!chosen.has(p.slug))chosen.delete(chosen.values().next().value);
    chosen.add(p.slug);
    if(id==='bundle')try{window.localStorage.setItem(storage,JSON.stringify([...chosen]));}catch{saved=false;}
    show(id);
  }
  function openButton(id,caption){
    const b=control(caption,()=>show(id),'tool-link');
    b.setAttribute('aria-haspopup','dialog');
    return b;
  }
  const tray=node('nav','work-tools wrap');tray.setAttribute('aria-label','Explore resources');
  for(const id of modes)if(!$('.night')||id!==(privateMode?'bundle':'compare'))tray.append(openButton(id,names[id]+' ↗'));
  const home=$('.night');
  if(home){
    const actions=$('.feature .actions');
    const cta=openButton(privateMode?'bundle':'compare',privateMode?'Build a bundle':'Compare resources');
    cta.className='outline';actions.lastElementChild.className='free-link';
    actions.append(cta);
    home.after(tray);
  }else $('main').prepend(tray);
  const detail=rows.find(p=>window.location.pathname.endsWith('/'+p.slug));
  if(detail){
    const add=control('Compare this resource',()=>launchProduct(detail,'compare'),'tool-link');
    const container=$('.product-head .actions')||$('.listing .actions');
    container?.append(add);
    if(privateMode)container?.append(control('Open in bundle',()=>launchProduct(detail,'bundle'),'tool-link'));
    if(detail.cents){
      const brief=node('aside','review-brief');
      brief.append(glyph(detail,origin),node('span','','List price · '+label(detail)),node('span','','No published ratings'),node('span','','Performance data unavailable'));
      $('.listing h1')?.after(brief);
      const related=node('section','work-related');
      related.append(node('h2','','More scripts'));
      for(const p of rows.filter(p=>p!==detail&&p.cents).sort((a,b)=>Number(b.compatibility===detail.compatibility)-Number(a.compatibility===detail.compatibility)).slice(0,3))related.append(link(p));
      $('.listing')?.append(related);
    }
  }
  for(const card of all('.paid,.results .resource')){
    const p=rows.find(item=>$('a',card)?.pathname.endsWith('/'+item.slug));
    if(!p)continue;
    const actions=node('div','quick-actions');
    actions.append(control('Compare ↗',()=>launchProduct(p,'compare'),'tool-link'));
    if(privateMode)actions.append(control('Bundle +',()=>launchProduct(p,'bundle'),'tool-link'));
    card.append(actions);
    const placeholder=$('.placeholder',card);
    if(placeholder)placeholder.replaceChildren(glyph(p,origin),node('small','','Script · No approved cover'));
  }
  const results=$('.listing .results');
  if(results&&results.children.length>1){
    const entries=[...results.children].map(card=>({card,p:rows.find(p=>$('a',card)?.pathname.endsWith('/'+p.slug))}));
    if(entries.every(item=>item.p)){
      const sorter=select('Order catalogue',orders);
      const bar=node('label','order-catalogue','Sort by');
      bar.append(sorter);
      results.before(bar);
      sorter.addEventListener('change',()=>{
        for(const {card} of order([...entries],sorter.selectedIndex,item=>item.p))results.append(card);
      });
    }
  }
  shop({rows,privateMode,link,label,glyph,origin,launchProduct,detail});
  const modeFromHash=()=>show(window.location.hash.slice(1));
  window.addEventListener('hashchange',modeFromHash);modeFromHash();
}

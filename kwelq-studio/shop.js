/* global window,document,matchMedia,IntersectionObserver */
const $=(s,scope=document)=>scope.querySelector(s);
const all=(s,scope=document)=>[...scope.querySelectorAll(s)];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function make(tag,name,text){
  const el=document.createElement(tag);el.className=name;
  if(text!==undefined)el.textContent=text;
  return el;
}
function action(name,text,handler){
  const el=make('button',name,text);el.type='button';
  el.addEventListener('click',handler);
  return el;
}
function icon(kind){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const p=document.createElementNS(svg.namespaceURI,'path');
  p.setAttribute('d',({save:'M5 4q0-1 1-1h12q1 0 1 1v17l-7-5-7 5z',prev:'M14 5l-7 7 7 7',next:'M10 5l7 7-7 7',pause:'M9 5v14M15 5v14',play:'M7 4l12 8-12 8Z',close:'M6 6l12 12M18 6 6 18'})[kind]);
  svg.append(p);return svg;
}
function tool(kind,label,fn){
  const b=action('film-tool','',fn);b.append(icon(kind));b.title=label;b.setAttribute('aria-label',label);
  return b;
}
function scene(){
  const hero=$('.night');
  if(!hero)return;
  const rail=$('.cuts',hero);
  const choices=all('.switcher button',rail);
  const step=d=>choices[(Number(hero.dataset.switch)+d+choices.length)%choices.length].click();
  const counter=make('div','film-track');
  const number=make('b','','01');
  const line=make('span','film-line');
  counter.append(number,line,make('span','','03'));
  const pause=tool('pause','Pause artwork motion',()=>{
    const held=hero.classList.toggle('held');
    pause.replaceChildren(icon(held?'play':'pause'));
    pause.title=held?'Resume artwork motion':'Pause artwork motion';
    pause.setAttribute('aria-label',pause.title);
    pause.setAttribute('aria-pressed',String(held));
    hero.dispatchEvent(new window.Event('motionchange'));
  });
  const transport=make('div','transport');
  transport.append(tool('prev','Previous feature',()=>step(-1)),counter,tool('next','Next feature',()=>step(1)),pause);
  rail.prepend(transport);
  const update=()=>{
    const i=Number(hero.dataset.switch);
    number.textContent='0'+(i+1);
    hero.style.setProperty('--cut',String(i));
    hero.style.setProperty('--key',['#ff3b53','#83beff','#ffb46b'][i]);
    if(!reduced.matches&&!hero.matches('.held')){
      const text=$('.feature:not([hidden]) h2',hero);
      text.animate?.([{clipPath:'inset(0 100% 0 0)',translate:'-20px 0'},{clipPath:'inset(0)',translate:'0 0'}],
        {duration:430,easing:'cubic-bezier(.2,.7,.18,1)'});
    }
  };
  hero.addEventListener('selection',update);
  update();
  if(!window.IntersectionObserver)return;
  const view=new IntersectionObserver(entries=>{
    const on=entries.at(-1).isIntersecting;
    hero.classList.toggle('offstage',!on);
  });
  view.observe(hero);
}
function loadSet(key,rows){
  try{
    const list=JSON.parse(window.localStorage.getItem(key)||'[]');
    if(Array.isArray(list))return new Set(list.filter(id=>rows.some(p=>p.slug===id)));
  }catch{ /* Fall back to this document. */ }
  return new Set();
}
// A media entry requires per-release approval, a local asset allowlist, reviewed
// media-src and a captions track. Never infer a gameplay URL from a listing.
const footage=new Map();
function movie(p,container){
  const clip=footage.get(p.slug);
  if(!container||!clip||!clip.rights||!clip.captions||!clip.src)return;
  const v=make('video','gameplay');
  v.controls=true;v.preload='none';v.playsInline=true;v.src=clip.src;
  const captions=make('track','');captions.kind='captions';captions.src=clip.captions;
  captions.srclang='en';captions.label='English';captions.default=true;
  v.append(captions);container.append(v);
}
export function shop({rows,privateMode,link,label,glyph,origin,launchProduct,detail}){
  scene();
  const saved=loadSet('n3x.saved',rows);
  let recent=loadSet('n3x.recent',rows);
  const message=make('span','spoken');
  message.setAttribute('role','status');
  document.body.append(message);
  function persist(k,set){
    try{window.localStorage.setItem(k,JSON.stringify([...set]));}
    catch{message.textContent='Storage unavailable. Changes last until you leave this page.';}
  }
  function visit(p){
    recent=new Set([p.slug,...[...recent].filter(s=>s!==p.slug)].slice(0,6));
    persist('n3x.recent',recent);
  }
  const shelf=make('dialog','store-shelf');
  shelf.setAttribute('aria-label','Resource library');
  const glance=make('dialog','glance');
  glance.setAttribute('aria-label','Quick preview');
  document.body.append(shelf,glance);
  let bucket='Saved';
  const bookmark=tool('save','Saved and recently viewed resources',()=>{render();shelf.showModal();});
  bookmark.classList.add('bookmark');
  bookmark.setAttribute('aria-haspopup','dialog');
  $('.quick').after(bookmark);
  function sync(){
    bookmark.dataset.size=saved.size;
    bookmark.classList.toggle('filled',saved.size>0);
    for(const button of all('[data-book]')){
      const active=saved.has(button.dataset.book);
      button.setAttribute('aria-pressed',String(active));
      button.classList.toggle('filled',active);
      button.setAttribute('aria-label',(active?'Unsave ':'Save ')+rows.find(p=>p.slug===button.dataset.book).title);
      button.title=active?'Remove from saved':'Save resource';
    }
  }
  function save(p){
    const b=tool('save','Save resource',()=>{
      if(saved.has(p.slug))saved.delete(p.slug);else saved.add(p.slug);
      message.textContent=saved.has(p.slug)?'Resource saved.':'Removed from saved.';
      persist('n3x.saved',saved);sync();
      if(shelf.open&&shelf.contains(b)){
        render();($('.shelf-row button',shelf)||$('button',shelf)).focus();
      }
    });
    b.dataset.book=p.slug;return b;
  }
  function render(){
    const tabs=make('div','shelf-tabs');
    for(const name of ['Saved','Recently viewed']){
      const t=action('',name,()=>{bucket=name;render();$('.shelf-tabs [aria-pressed=true]',shelf).focus();});
      t.setAttribute('aria-pressed',String(bucket===name));tabs.append(t);
    }
    tabs.append(tool('close','Close library',()=>shelf.close()));
    const items=bucket==='Saved'?saved:recent;
    shelf.replaceChildren(tabs);
    if(!items.size)shelf.append(make('p','shelf-empty',bucket==='Saved'?'No saved resources. Use the bookmark on a card to keep it here.':'Open a quick preview or a resource to see it here.'));
    for(const id of items){
      const p=rows.find(r=>r.slug===id);
      const row=make('div','shelf-row');
      row.append(glyph(p,origin),link(p),save(p));shelf.append(row);
    }
    if(items.size&&bucket!=='Saved')shelf.append(action('tool-link','Clear recent history',()=>{recent.clear();persist('n3x.recent',recent);render();$('button',shelf).focus();}));
    shelf.append(make('small','','Stored in this browser only.'));
    sync();
  }
  function preview(p){
    visit(p);
    const art=make('div','glance-art');
    if(!p.cents){
      const img=glyph(p,origin);
      img.className='full-illustration';art.append(img,make('small','','Cover illustration'));
    }else art.append(glyph(p,origin),make('small','','No approved cover'));
    const copy=make('div','glance-copy');
    const actions=make('div','glance-actions');
    const open=link(p);open.textContent='Resource details ↗';open.className='button';
    actions.append(open,save(p),action('tool-link','Compare',()=>{glance.close();launchProduct(p,'compare');}));
    if(privateMode)actions.append(action('tool-link','Bundle +',()=>{glance.close();launchProduct(p,'bundle');}));
    copy.append(make('small','',p.cents?'Tebex · Unavailable':'GitHub · Free resource'),make('h2','',p.title),
      make('strong','',label(p)),make('p','',p.description),make('b','framework',p.compatibility));
    if(p.requirements)copy.append(make('p','',p.requirements));
    copy.append(actions);
    glance.replaceChildren(tool('close','Close quick preview',()=>glance.close()),art,copy);
    sync();glance.showModal();
  }
  for(const card of all('.results .resource,.results .paid')){
    const p=rows.find(r=>$('a',card)?.pathname.endsWith('/'+r.slug));
    if(!p)continue;
    const actions=$('.quick-actions',card);
    const quick=action('quick-look','Quick preview',()=>preview(p));
    quick.setAttribute('aria-haspopup','dialog');
    actions.prepend(quick);
    card.append(save(p));
    if(p.cents)actions.before(make('span','framework',p.compatibility));
  }
  if(detail){
    visit(detail);
    const parent=$('.product-head .actions')||$('.review-brief');
    parent?.prepend(save(detail));
    if(!detail.cents){
      const info=make('div','revision');
      info.append(make('b','',detail.release||'Revision '+detail.revision.slice(0,7)),make('span','',detail.licence));
      const guide=$('.product-head a[href*="/products/"]');
      if(guide){
        const history=make('a','','Version notes ↗');
        history.href=guide.href.split('/products/')[0]+'/versions';
        info.append(history);
      }
      $('.facts')?.after(info);
      movie(detail,$('.spec'));
      const viewer=$('.viewer');
      if(viewer){
        const img=$('img',viewer);
        const zoom=action('zoom-img','Zoom in',()=>{
          const big=viewer.classList.toggle('magnified');zoom.textContent=big?'Fit image':'Zoom in';
        });
        viewer.append(zoom);
        img.addEventListener('click',()=>zoom.click());
        viewer.addEventListener('close',()=>{if(viewer.classList.contains('magnified'))zoom.click();});
      }
    }
  }
  const quickSearch=$('.quick+dialog')||$('dialog[aria-label="Catalogue search"]');
  if(quickSearch){
    const field=$('input',quickSearch);
    const results=make('div','search-strip');
    quickSearch.append(results);
    const refresh=()=>{
      const term=field.value.trim().toLowerCase();
      const set=rows.filter(p=>(p.title+' '+p.compatibility).toLowerCase().includes(term)).slice(0,5);
      results.replaceChildren();
      for(const p of set){const a=link(p);a.prepend(glyph(p,origin));results.append(a);}
      if(!set.length)results.append(make('p','','No results. Try a framework or resource name.'));
    };
    field.addEventListener('input',refresh);refresh();
  }
  sync();
  window.addEventListener('pageshow',e=>{
    if(e.persisted){
      saved.clear();for(const id of loadSet('n3x.saved',rows))saved.add(id);
      recent=loadSet('n3x.recent',rows);sync();
    }
  });
}

/* global document,window,history,location,localStorage,matchMedia,URLSearchParams */
(()=>{
 const root=document.querySelector('.n3xdir');
 if(!root)return;
 const storage='n3x.community.bookmarks.v1';
 const saved=new Set();
 try{for(const id of JSON.parse(localStorage.getItem(storage)||'[]'))if(/^\d+$/.test(id))saved.add(id)}catch{ /* session-only fallback */ }
 const buttons=[...root.querySelectorAll('[data-bookmark]')];
 const paint=()=>buttons.forEach(el=>el.setAttribute('aria-pressed',String(saved.has(el.dataset.bookmark))));
 for(const el of buttons)el.addEventListener('click',()=>{
  const id=el.dataset.bookmark;
  if(saved.has(id))saved.delete(id);else saved.add(id);
  try{localStorage.setItem(storage,JSON.stringify([...saved]))}catch{ /* session only */ }
  paint();filter();
 });
 paint();
 const form=root.querySelector('form'),box=root.querySelector('.n3xdir-results');
 const entries=box?[...box.children].map(el=>({el,info:el.dataset,text:[el.innerText,...Object.values(el.dataset)].join(' ').toLowerCase()})):[];
 function filter(animate=false){
  if(!form)return;
  const q=form.elements.q.value.trim().toLowerCase().split(/\s+/);
  const sort=form.elements.sort.value;
  const selected=[...form.querySelectorAll('details select')].filter(el=>el.value);
  const found=entries.filter(({el,info,text})=>{
   const ok=q.every(t=>text.includes(t))&&(!form.elements.saved.checked||saved.has(info.id))&&(sort!=='picks'||info.featured==='true')&&selected.every(el=>(info[el.name]||'').split('|').includes(el.value));
   el.hidden=!ok;
   return ok;
  });
  found.sort(({info:a},{info:b})=>(sort==='recent'?b.updated.localeCompare(a.updated):0)||b.stars-a.stars||b.updated.localeCompare(a.updated));
  const motion=animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  found.forEach(({el},index)=>{
   box.append(el);
   if(motion&&index<5)el.animate?.([{opacity:.65,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:175,delay:index*18});
  });
  root.querySelector('[role=status]').textContent=found.length+' project'+(found.length===1?'':'s');
  root.querySelector('.n3xdir-empty').hidden=!!found.length;
  const params=new URLSearchParams();
  for(const el of form.elements)if(el.name&&el.value&&(el.type!=='checkbox'||el.checked)&&!(el.name==='sort'&&el.value==='stars'))params.set(el.name,el.value);
  history.replaceState(null,'',location.pathname+(params.size?'?'+params:''));
 }
 if(!form)return;
 const start=new URLSearchParams(location.search);
 for(const el of form.elements)if(el.name&&start.has(el.name)){
  if(el.type==='checkbox')el.checked=true;
  else if(el.type==='search')el.value=start.get(el.name).slice(0,100);
  else if([...el.options].some(o=>o.value===start.get(el.name)))el.value=start.get(el.name);
  if(el.closest('details'))el.closest('details').open=true;
 }
 form.onsubmit=e=>{e.preventDefault();filter()};
 form.oninput=()=>filter(true);
 form.onreset=()=>window.setTimeout(()=>filter(true),0);
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 filter();
})();

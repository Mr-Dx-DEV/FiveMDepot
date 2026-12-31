/* global document,window */
const opt=document.querySelector('[data-click-sound]');
if(opt){
 const sound=opt.querySelector('audio'),toggle=opt.querySelector('input');
 document.addEventListener('click',event=>{
  if(toggle.checked&&(event.target===toggle||event.target.closest('a,button'))){
   sound.currentTime=0;
   sound.play().catch(()=>{toggle.checked=false});
  }
 });
}
const menu=document.querySelector('[data-local-menu]');
if(menu){
 const nav=document.querySelector('#navigation');
 const change=expanded=>{menu.setAttribute('aria-expanded',String(expanded));nav.hidden=!expanded&&window.innerWidth<960};
 const reset=()=>{menu.hidden=window.innerWidth>=960;change(false)};
 menu.onclick=()=>change(menu.getAttribute('aria-expanded')!=='true');
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!nav.hidden&&!menu.hidden){change(false);menu.focus()}});
 window.addEventListener('resize',reset);reset();
}
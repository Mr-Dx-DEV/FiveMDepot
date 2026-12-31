/* global window,document,matchMedia,requestAnimationFrame,IntersectionObserver,__MARKET__ */
import {studio} from './studio.js';
import {learn} from './learn.js';
import {particles} from './field.js';
import {market} from './market.js';
const $=s=>document.querySelector(s);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const fine=matchMedia('(pointer:fine)');
// Let the browser own history and navigation, including restored scroll positions.
if(window.navigation?.activation?.from||document.body.matches('.inner')){
  document.body.classList.add('arriving');
}
const header=$('header');
if(header){
  const progress=document.createElement('span');
  progress.className='read-progress';
  header.append(progress);
  let queued=false;
  const sections=[...document.querySelectorAll('.practice,.home .band,.home .paths,.copy > h2')];
  function scroll(){
    queued=false;
    const y=window.scrollY;
    const length=document.documentElement.scrollHeight-window.innerHeight;
    header.classList.toggle('compact',y>94);
    progress.style.transform='scaleX('+Math.min(1,y/Math.max(1,length))+')';
    const section=sections.findLast(el=>el.getBoundingClientRect().top<window.innerHeight*.45);
    for(const el of sections)el.classList.toggle('reading-now',section===el);
    if(!reduced.matches)document.body.style.setProperty('--drift',Math.min(y/9,55)+'px');
  }
  window.addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(scroll);}},{passive:true});
  scroll();
}
// The three paths terminate at the edges of the projected service model.
const drawing=$('.drawing');
if(drawing){
  const circuit=document.createElementNS('http://www.w3.org/2000/svg','svg');
  circuit.classList.add('circuit');
  circuit.setAttribute('viewBox','0 0 550 420');
  circuit.setAttribute('aria-hidden','true');
  for(const [index,d] of ['M-98 172 17 226 82 196 202 252','M582 95 517 125 498 116 352 184','M576 338 483 295 423 323 339 284'].entries()){
    for(const cls of ['track','signal']){
      const path=document.createElementNS(circuit.namespaceURI,'path');
      path.setAttribute('d',d);
      path.setAttribute('pathLength','100');
      path.classList.add(cls,'line'+index);
      circuit.append(path);
    }
  }
  drawing.prepend(circuit);
}
const foot=$('footer');
if(foot){
  const seal=document.createElement('div');
  seal.className='seal wrap';
  seal.setAttribute('aria-hidden','true');
  const svg=foot.querySelector('.brand svg').cloneNode(true);
  seal.append(svg);
  foot.prepend(seal);
}
const blueprint=$('.blueprint');
if(blueprint){
  const nav=document.createElement('div');
  nav.className='stack-links';
  for(const [i,path] of ['installation','configuration','compatibility'].entries()){
    const a=document.querySelector('aside a[href$="/'+path+'"]')?.cloneNode(true);
    if(!a)continue;
    a.textContent=['Install','Configure','Check setup'][i]+' ↗';
    const emphasis=()=>blueprint.dataset.layer=i;
    a.addEventListener('focus',emphasis);
    a.addEventListener('pointerenter',emphasis);
    nav.append(a);
  }
  blueprint.firstElementChild.append(nav);
  blueprint.querySelector('.layers').addEventListener('pointermove',e=>{
    const box=e.currentTarget.getBoundingClientRect();
    blueprint.dataset.layer=Math.min(2,Math.floor((e.clientY-box.top)/box.height*3));
  });
}
for(const pre of document.querySelectorAll('.docs pre')){
  pre.tabIndex=0;
  pre.setAttribute('aria-label','Code example');
}
if(__MARKET__&&$('.store'))market();
if($('.docs,.support'))learn();
studio();
for(const el of document.querySelectorAll('.button,.ink,.night .outline,.stack-links a')){
  for(const child of [...el.childNodes]){
    if(child.nodeType!==3||!child.textContent.trim())continue;
    const label=document.createElement('span');
    label.className='roll';
    label.textContent=child.textContent;
    child.replaceWith(label);
  }
}
const selector='.actions .button,.tools .ink,.card,.platforms a,.chips a,.pick,.resource,.paid,.sculpture,.tint,.feature,.studio,.blueprint,.media figure,.project,.choice,.store-shelf button';
let hovered,frame=0,x=0,y=0,vx=0,vy=0,tx=0,ty=0;
function spring(){
  frame=0;
  if(!hovered||reduced.matches)return;
  vx=(vx+(tx-x)*.17)*.67;vy=(vy+(ty-y)*.17)*.67;
  x+=vx;y+=vy;
  hovered.style.setProperty('--sx',x.toFixed(3));
  hovered.style.setProperty('--sy',y.toFixed(3));
  if(Math.abs(tx-x)+Math.abs(ty-y)+Math.abs(vx)+Math.abs(vy)>.005)frame=requestAnimationFrame(spring);
}
function reset(){
  if(hovered){
    hovered.style.removeProperty('--sx');hovered.style.removeProperty('--sy');
    hovered=null;
  }
  x=y=vx=vy=tx=ty=0;
}
document.addEventListener('pointermove',e=>{
  if(!fine.matches||reduced.matches||e.pointerType!=='mouse')return;
  const el=e.target.closest(selector);
  if(el!==hovered){reset();hovered=el;}
  if(!el)return;
  const box=el.getBoundingClientRect();
  tx=2*(e.clientX-box.left)/box.width-1;ty=2*(e.clientY-box.top)/box.height-1;
  if(!frame)frame=requestAnimationFrame(spring);
},{passive:true});
document.addEventListener('pointerleave',reset);
reduced.addEventListener('change',reset);
if(window.IntersectionObserver){
  const entrances=new IntersectionObserver(entries=>{
    let index=0;
    for(const {target,isIntersecting} of entries)if(isIntersecting){
      entrances.unobserve(target);
      if(!reduced.matches)target.animate?.([{clipPath:'inset(0 0 92% 0)',translate:'0 15px'},{clipPath:'inset(0)',translate:'0 0'}],
        {duration:600,delay:65*(index++%4),easing:'cubic-bezier(.18,.78,.22,1)',fill:'backwards',id:'reveal'});
    }
  });
  for(const el of document.querySelectorAll('.row h2,.intro>h2,.practice h2,.chips a,.fine,.copy>pre')){
    if(el.getBoundingClientRect().top>window.innerHeight)entrances.observe(el);
  }
}
particles();

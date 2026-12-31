/* global document,window,navigator,field,reduced,requestAnimationFrame,cancelAnimationFrame */
const find=(q,el=document)=>el.querySelector(q);
const many=(q,el=document)=>Array.from(el.querySelectorAll(q));
const hero=find('.classic-display');
const tray=find('.work-tools');
const picks=find('.pick-controls');
if(tray){
 const [compare,explore]=tray.querySelectorAll('button');
 if(explore&&!document.querySelector('.maps-available'))explore.remove();
 if(picks&&compare){
  compare.classList.add('classic-compare');picks.append(compare);tray.remove();
 }else if(compare&&find('.listing .order-catalogue')){
  const order=find('.listing .order-catalogue');
  const toolbar=document.createElement('div');toolbar.className='classic-sort';
  order.before(toolbar);toolbar.append(compare,order);tray.remove();
 }else if(!tray.querySelector('button'))tray.remove();
}
const tactile=group=>{
 const buttons=many('button',group);
 group.addEventListener('keydown',e=>{
  if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
  e.preventDefault();
  const i=buttons.indexOf(e.target),n=buttons.length;
  const next=e.key==='Home'?0:e.key==='End'?n-1:(i+(e.key==='ArrowLeft'?-1:1)+n)%n;
  buttons[next].focus();buttons[next].click();
 });
};
if(picks){
 const tabs=many('[data-pick]'),cards=many('.classic-band .resource');
 tactile(find('.pick-tabs'));
 for(const button of tabs)button.addEventListener('click',()=>{
  const choice=button.dataset.pick;
  for(const b of tabs)b.setAttribute('aria-pressed',String(b===button));
  const list=find('.classic-band .results');
  const sorted=choice==='free'?[...cards].sort((a,b)=>find('h2',a).textContent.localeCompare(find('h2',b).textContent)):cards;
  for(const card of sorted){
   list.append(card);card.hidden=choice==='new'&&!card.dataset.release;
   if(!card.hidden&&!reduced.matches)card.animate?.([{opacity:.5,translate:'0 6px'},{opacity:1,translate:'none'}],{duration:170});
  }
  find('.pick-status').textContent=choice==='new'?'Tagged releases':choice==='free'?'Free · A–Z':'FiveM';
 });
}
if(hero){
 const modes=many('[data-view]'),picker=find('.art-picker'),options=many('button',picker);
 const plate=find('.artbox'),art=find('.classic-shot'),shots=many('img',art),terminal=find('.inert-code');
 const caption=find('.art-caption'),hold=find('.hold'),lines=many('.lua-line'),captions=options.map(x=>x.dataset.name);
 const low=navigator.connection?.saveData||navigator.hardwareConcurrency<=2||navigator.deviceMemory<=2||!window.IntersectionObserver||!window.Path2D||document.body.classList.contains('static-classic');
 let code=false,paused=false,index=0,frame=0,dx=0,dy=0,x=0,y=0,seen=true;
 let animations=[];
 const stop=()=>{for(const animation of animations)animation.cancel();animations=[]};
 const still=()=>paused||low||reduced.matches;
 const center=()=>{cancelAnimationFrame(frame);dx=dy=x=y=frame=0;plate.style.removeProperty('transform')};
 const reset=()=>{
  stop();center();
  hero.classList.toggle('held',code||still());
  hero.dispatchEvent(new window.Event('motionchange'));
  hold.hidden=low||reduced.matches;
  const replay=find('.rebuild',hero);if(replay)replay.hidden=code||still();
  if(code&&!still()&&seen&&lines[0]?.animate){
   animations=lines.map((line,i)=>line.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0)'}],{duration:340,delay:i*220,fill:'backwards',easing:'steps(24,end)'}));
  }
 };
 const select=i=>{
  index=(i+shots.length)%shots.length;
  shots.forEach((el,j)=>{el.hidden=j!==index;options[j].setAttribute('aria-pressed',String(index===j))});
  caption.textContent=captions[index]+(index?' / Cover illustration':' / Collection artwork');
  hero.dispatchEvent(new window.Event('selection'));
 };
 for(const [i,b] of options.entries())b.onclick=()=>select(i);
 for(const [i,b] of modes.entries())b.onclick=()=>{
  if(code===Boolean(i))return;
  code=Boolean(i);
  modes.forEach(m=>m.setAttribute('aria-pressed',String(m===b)));
  art.hidden=picker.hidden=code;terminal.hidden=!code;
  caption.textContent=code?'Lua example / Display only':captions[index]+(index?' / Cover illustration':' / Collection artwork');
  reset();
 };
 tactile(picker);tactile(find('.modes'));
 hold.onclick=()=>{
  paused=!paused;
  hold.setAttribute('aria-pressed',String(paused));hold.setAttribute('aria-label',paused?'Resume motion':'Pause motion');
  hold.textContent=paused?'▶':'Ⅱ';reset();
 };
 let touch;
 art.addEventListener('touchstart',e=>{touch=e.touches.length===1?e.touches[0]:null},{passive:true});
 art.addEventListener('touchend',e=>{
  if(!touch)return;
  const last=e.changedTouches[0],distance=touch.clientX-last.clientX;
  if(Math.abs(distance)>48&&Math.abs(distance)>2*Math.abs(touch.clientY-last.clientY))select(index+Math.sign(distance));
  touch=null;
 },{passive:true});
 function step(){
  frame=0;
  if(code||still()||!seen||document.hidden)return center();
  x+=(dx-x)*.15;y+=(dy-y)*.15;
  plate.style.transform='perspective(1150px) rotateY('+x.toFixed(2)+'deg) rotateX('+y.toFixed(2)+'deg)';
  if(Math.abs(dx-x)+Math.abs(dy-y)>.01)frame=requestAnimationFrame(step);
 }
 art.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse'||still()||code)return;
  const b=plate.getBoundingClientRect();
  dx=((e.clientX-b.left)/b.width-.5)*6;dy=(.5-(e.clientY-b.top)/b.height)*5;
  if(!frame)frame=requestAnimationFrame(step);
 });
 art.addEventListener('pointerleave',()=>{dx=dy=0;if(!frame)frame=requestAnimationFrame(step)});
 if(!low){
  field(hero,()=>code?null:shots[index],'hero');
  new window.IntersectionObserver(entries=>{seen=entries.at(-1).isIntersecting;if(!seen){center();stop()}}).observe(hero);
 }
 hold.hidden=!!low||reduced.matches;
 const replay=find('.rebuild',hero);if(replay)replay.hidden=reduced.matches;
 reduced.addEventListener('change',reset);
 window.addEventListener('pagehide',()=>{center();stop()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){center();stop()}});
}

/* global document,window,matchMedia,requestAnimationFrame,cancelAnimationFrame */
import {reviewPage,enqueue,moderate} from '../apps/feedback.ts';
import {n,p,label,link,btn,pill,select,input,say,dialog,section,row,empty} from './ui.js';
export const sources={agency:['Agency',1247,'Client testimonials'],store:['N3X',1583,'Product reviews'],docs:['Docs',1086,'Developer helpfulness'],support:['Support',1329,'Support satisfaction']};
const phrases={
 agency:['The workflow example explained the handoff.','I could compare the steps for a web app.','The portfolio helped me write my brief.','The service selector showed how the work fits together.','I could follow the path from problem to test.'],
 store:['I checked the framework before saving a resource.','I opened the requirements on my phone.','The library kept my shortlist together.','I compared the compatibility notes.','The product gallery showed the source links.'],
 docs:['I used keyboard search to find the checklist.','I checked the revision before changing my setup.','The configuration notes explained observe mode.','I copied the path from the example.','I followed the troubleshooting branch.'],
 support:['I found the order instructions from the help page.','The receipt guide directed me to the provider.','I checked setup before writing my note.','The help topics made the steps easy to scan.','I used the article links from my phone.']
};
const tones=['I still needed a clearer route.','The next step took a few tries.','The essentials were there.','This saved a trip back to the menu.','Everything I needed was close by.'];
const cache=new Map(),names=['Juniper','Cedar','Indigo','Delta','Quartz','Saffron','Robin','Sage','Elm','Violet','River','Reed'];
function data(id,products){
 if(cache.has(id))return cache.get(id);
 const rows=Array.from({length:sources[id][1]},(_,i)=>{
  const score=1+(i*17+Math.floor(i/11))%5;
  const context=['On mobile, ','During setup, ','On my second visit, ','Using a keyboard, ','From the first screen, ','After searching, ','From the menu, ','On desktop, '][(i*5+Math.floor(i/7))%8];
  const sentence=phrases[id][(Math.floor(i/4)+i)%5];
  return {id:'synthetic-'+id+'-'+i,subject:id,author:'Test '+names[i%names.length]+' '+(i+1),score,source:'Demo fixture',state:'approved',submitted:i,consent:true,
   product:id==='store'?products[i%products.length]:null,text:context+(sentence.startsWith('I ')?sentence:sentence[0].toLowerCase()+sentence.slice(1))+' '+tones[score-1]};
 });
 const proof=new Map();
 if(id==='store')for(const r of rows.filter((_,i)=>i%5===0))proof.set(r.id,{subject:id,author:r.author,review:r.id,settled:true});
 const demo={rows,reports:new Set(),proof,events:[]};cache.set(id,demo);return demo;
}
function stars(score){
 const el=n('span','stars','★'.repeat(score)+'☆'.repeat(5-score));el.setAttribute('aria-label',score+' out of 5 stars');return el;
}
function avatar(r){
 if(r.avatar&&/^\/avatars\/[\w-]+\.webp$/.test(r.avatar)){const img=n('img','avatar');img.src=r.avatar;img.alt='';return img}
 return n('span','avatar',r.author.split(' ').slice(1,3).map(k=>k[0]).join(''));
}
export function reviews(id,products,main,initialProduct){
 const [site,,title]=sources[id],{rows,reports,proof,events}=data(id,products);
 const tabs=row(...Object.entries(sources).map(([k,[text,count]])=>link(text+' · '+count.toLocaleString('en-US'),'#reviews/'+k,k===id?'tab active':'tab')));
 const note=n('div','warning','SYNTHETIC DEMONSTRATION　·　Fictional identities, ratings and simulated receipts. Local session only. Never published.');
 const wall=n('div','wall'),summary=n('div','metrics'),list=n('div','reviews-list'),queue=n('div','queue'),pages=row(),log=n('div','log');
 let term='',page=1,score=0,order='latest',product=initialProduct||'';
 const preference=matchMedia('(prefers-reduced-motion: reduce)');
 let paused=preference.matches,hover=false,active=true,frame,last=0;
 const pause=btn(paused?'Play wall':'Pause wall',()=>{paused=!paused;pause.textContent=paused?'Play wall':'Pause wall';play()});
 function adapt(){
   pause.disabled=preference.matches;pause.textContent=preference.matches?'Motion reduced':paused?'Play wall':'Pause wall';play();
 }
 const lanes=[0,1,2].map(i=>{
   const lane=n('div','lane');lane.tabIndex=0;lane.setAttribute('aria-label','Review row '+(i+1));lane.setAttribute('role','region');wall.append(lane);
   lane.onkeydown=e=>{
    if(e.target===lane&&['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();lane.scrollBy({left:e.key==='ArrowRight'?280:-280,behavior:preference.matches?'instant':'smooth'})}
   };return lane;
 });
 const positions=[0,0,0];
 function play(){
  cancelAnimationFrame(frame);
  if(paused||preference.matches||hover||document.hidden||!active||wall.matches(':focus-within')||document.querySelector('dialog[open]')||!wall.isConnected)return;
  last=0;
  function tick(time){
    const elapsed=last?Math.min(48,time-last):0;last=time;
    lanes.forEach((lane,i)=>{
      const half=lane.scrollWidth/2;
      if(half<=lane.clientWidth||!half)return;
      positions[i]=(positions[i]+half+elapsed*(i===1?-.026:.022+i*.004))%half;
      lane.scrollLeft=positions[i];
    });
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
 }
 function stop(){cancelAnimationFrame(frame)}
 wall.onpointerenter=()=>{hover=true;stop()};wall.onpointerleave=()=>{hover=false;lanes.forEach((l,i)=>positions[i]=l.scrollLeft);play()};
 wall.onpointerdown=e=>{if(e.pointerType==='touch'){paused=true;pause.textContent='Play wall';stop()}};
 wall.onfocusin=stop;wall.onfocusout=()=>window.queueMicrotask(play);
 const observer=window.IntersectionObserver?new window.IntersectionObserver(entries=>{active=entries[0].isIntersecting;play()}):null;
 observer?.observe(wall);document.addEventListener('visibilitychange',play);
 preference.addEventListener('change',adapt);
 const modal=document.querySelector('dialog');modal.addEventListener('close',play);
 function action(r,next){
  if(next==='reported')reports.add(r.id);
  else if(next==='dismissed')reports.delete(r.id);
  else {moderate(r,next);reports.delete(r.id)}
  events.unshift(next+' · '+r.id);
  modal.close();render();say('Demo '+next);pause.focus({preventScroll:true});
 }
 function card(r,short=false){
   const open=btn('',()=>{
    stop();
    const details=[label('Synthetic data · '+site),n('h2','',r.author),stars(r.score),p(r.text),p(r.product||title),p('Source · '+r.source+' / Consent recorded for demo only')];
    if(proof.has(r.id))details.push(pill('Simulated receipt match'));
    if(r.state==='approved')details.push(row(reports.has(r.id)?btn('Dismiss report',()=>action(r,'dismissed')):btn('Report abuse',()=>action(r,'reported')),btn('Remove locally',()=>action(r,'removed'))));
    if(r.state==='pending')details.push(row(btn('Approve in demo',()=>action(r,'approved'),'primary'),btn('Reject',()=>action(r,'rejected'))));
    dialog(...details);
   },'quote');
   open.append(row(avatar(r),n('b','',r.author),stars(r.score)),p(r.text));
   if(!short)open.append(n('small','',r.product||title,proof.has(r.id)?' · Simulated receipt':'',' · Details ↗'));
   return open;
 }
 function animateRows(matches){
  for(const [i,lane] of lanes.entries()){
   const entries=matches.slice(i*8,i*8+8);
   lane.hidden=!entries.length;lane.replaceChildren();
   for(let j=0;j<(entries.length>=5?2:1);j++)for(const r of entries){
    const el=card(r,true);if(j){el.tabIndex=-1;el.setAttribute('aria-hidden','true')}lane.append(el)
   }
   positions[i]=i===1?Math.max(0,lane.scrollWidth/2-1):0;lane.scrollLeft=positions[i];
  }
  play();
 }
 function render(){
  const pool=rows.filter(r=>(!product||product===r.product)&&(!term||(r.text+' '+r.author).toLowerCase().includes(term)));
  const result=reviewPage(pool,{subject:id,page,score,order},proof);page=result.page;
  const dist=n('div','dist');
  for(let i=5;i>=1;i--){
    const meter=n('progress');meter.max=Math.max(1,result.total);meter.value=result.counts[i-1];meter.setAttribute('aria-label',i+' stars');
    dist.append(row(n('span','',i+' ★'),meter,n('span','',result.counts[i-1])));
  }
  summary.replaceChildren(n('div','',label('Synthetic only'),n('strong','',result.average?.toFixed(2)||'—'),p(result.total.toLocaleString('en-US')+' approved examples')),dist);
  const subset=pool.filter(r=>r.state==='approved'&&(!score||r.score===score));
  animateRows(subset.slice(0,24));
  list.replaceChildren(...result.items.map(item=>card(pool.find(r=>r.id===item.id))));
  if(!result.items.length)list.append(empty('No matching examples. Clear the search or change the filter.'));
  const back=btn('← Previous',()=>{page--;render();pages.firstChild.focus()});
  const next=btn('Next →',()=>{page++;render();pages.lastChild.focus()});
  back.disabled=page<=1;next.disabled=page>=result.pages;
  pages.replaceChildren(back,p('Page '+page+' of '+result.pages+' · '+result.matched+' matches'),next);
  const pending=rows.filter(r=>r.state==='pending'||reports.has(r.id));
  queue.replaceChildren(n('h3','','Review queue · '+pending.length),...pending.map(r=>n('div','',pill(reports.has(r.id)?'Reported':'Pending'),card(r))));
  if(!pending.length)queue.append(p('No pending examples. Submit a test entry or report a card to try moderation.'));
  log.replaceChildren(...events.slice(0,8).map(e=>p(e)));
 }
 const filters=row(input('Search demo feedback',v=>{term=v.trim().toLowerCase();page=1;render()}),select('Stars',[[0,'All stars'],5,4,3,2,1],v=>{score=Number(v);page=1;render()}),
  select('Order',[['latest','Newest'],['highest','Highest first'],['lowest','Lowest first']],v=>{order=v;page=1;render()}));
 if(id==='store')filters.append(select('Product',[['','All products'],...products],v=>{product=v;page=1;render()},product));
 const form=n('form','submission'),text=n('textarea'),agree=n('input'),trap=n('input');
 text.required=true;text.minLength=20;text.maxLength=800;text.setAttribute('aria-label','Test entry');text.placeholder='Use fictional test text only. 20–800 characters.';
 agree.type='checkbox';agree.required=true;trap.hidden=true;trap.tabIndex=-1;trap.autocomplete='off';
 const rating=select('Demo rating',[[0,'Choose rating'],5,4,3,2,1],()=>{});
 const target=select('Review target',products,()=>{},product||products[0]);
 const error=n('span','error');error.setAttribute('role','alert');
 form.append(rating,...(id==='store'?[target]:[]),text,trap,n('label','',agree,' I consent to this session-only example.'),n('button','primary','Submit to demo queue'),error);
 form.onsubmit=e=>{
  e.preventDefault();error.textContent='';
  try{
   enqueue(rows,{id:'synthetic-'+id+'-'+rows.length,author:'Test Operator',subject:id,source:'Demo fixture',submitted:Date.now()},
    {consent:agree.checked,text:text.value,score:Number(rating.value),website:trap.value});
   if(id==='store')rows.at(-1).product=target.value;
   form.reset();events.unshift('Submitted · '+rows.at(-1).id);render();say('Example queued locally.');
  }catch(err){error.textContent=err.message}
 };
 const feed=n('section','feedback '+id,tabs,note,row(n('h2','',title),pause),wall,filters,summary,list,pages,n('div','two',section('Test submission',form),section('Moderation',queue,log)));
 main.append(feed);render();adapt();
 return ()=>{stop();observer?.disconnect();document.removeEventListener('visibilitychange',play);preference.removeEventListener('change',adapt);modal.removeEventListener('close',play)};
}

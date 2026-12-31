/* global document */
import {enqueue,moderate,reviewPage} from './feedback.ts';

const get=id=>document.getElementById(id);
const subject='synthetic-demo';
const rows=[3,5,4,2,1,4,3,2,5,1,4,2].map((score,i)=>({
  subject,author:'',source:'Demo fixture',submitted:i,id:String(i),score,consent:true,
  text:'Synthetic example '+(i+1)+' for layout and rating tests.',state:'approved'
}));
let page=1;
const output=document.querySelector('output');
function add(parent,tag,text,cls=''){
  const el=document.createElement(tag);
  el.textContent=text;
  el.className=cls;
  parent.append(el);
  return el;
}
function display(parent,row,pending){
  const card=add(parent,'article','');
  add(card,'small',row.source+' · '+row.score+' / 5 ★'+(row.verified?' · Verified purchase':''));
  add(card,'p',row.text);
  const actions=add(card,'div','','row');
  function decision(label,next){
    add(actions,'button',label).onclick=()=>{
      moderate(rows.find(r=>r.id===row.id),next);
      output.textContent='Demo review '+next+'.';
      render();
      (pending?get('rating'):get('score')).focus({preventScroll:true});
    };
  }
  if(pending){
    decision('Approve','approved');
    decision('Reject','rejected');
  }else decision('Remove','removed');
}
function render(){
  const result=reviewPage(rows,{subject,page,score:Number(get('score').value),order:get('order').value});
  page=result.page;
  const stats=get('stats');
  stats.replaceChildren();
  const average=add(stats,'div','');
  add(average,'strong',result.average===null?'—':result.average.toFixed(1)+' / 5');
  add(average,'p',result.total+' demo reviews');
  const bars=add(stats,'div','');
  for(let i=5;i>0;i--){
    const count=result.counts[i-1];
    const bar=add(bars,'div',i+'★','bar');
    const progress=add(bar,'progress','');
    progress.max=result.total||1;
    progress.value=count;
    progress.setAttribute('aria-label',i+' stars');
    add(bar,'span',count);
  }
  get('summary').textContent=result.matched?result.matched+' matches · Page '+page+' of '+result.pages:'No matching demo reviews.';
  get('reviews').replaceChildren();
  result.items.forEach(row=>display(get('reviews'),row,false));
  get('back').disabled=page<=1;
  get('next').disabled=page>=result.pages;
  const queue=get('queue');
  queue.replaceChildren();
  rows.filter(r=>r.state==='pending').forEach(row=>display(queue,row,true));
  if(!queue.children.length)add(queue,'p','No examples waiting for a decision.');
}
for (const id of ['score','order']) get(id).onchange=()=>{page=1;render();};
get('next').onclick=()=>{page++;render();};
get('back').onclick=()=>{page--;render();};
document.querySelector('form').onsubmit=e=>{
  e.preventDefault();
  try{
    enqueue(rows,{id:String(rows.length),subject,author:'demo-session',source:'Local demo',submitted:Date.now()},
      {score:Number(get('rating').value),text:get('body').value,consent:get('consent').checked,website:get('website').value});
    e.target.reset();
    output.textContent='Queued locally. Approve or reject the example below.';
    render();
  }catch(error){output.textContent=error.message;}
};
render();

// Only this explicit local rehearsal connects the closed preview to a synthetic principal.
/* global document,window */
import process from 'node:process';
import {pathToFileURL} from 'node:url';
import {local} from '../apps/local.mjs';
import {chrome} from './enquiry-local.mjs';
import {lab,ownerPage,bind} from './recruitment-local.mjs';
import {customerDispatch} from './review-session.mjs';

function mount(subject){
  const section=document.getElementById('reviews');
  const panel=section.querySelector('.kq-submit'),list=section.querySelector('.kq-review-list');
  const field=key=>panel.querySelector('[data-'+key+']');
  const topic=field('topic'),submit=field('submit-review'),clear=field('clear-review');
  panel.open=true;
  panel.querySelector('summary').textContent='Synthetic review · local only';
  const banner=document.createElement('p');
  banner.textContent='Fictional test data only. No real customer reviews or purchases.';
  list.before(banner);
  topic.value=subject;
  topic.dispatchEvent(new window.Event('change'));
  field('review-policy').textContent='Use TEST DATA at the start of your alias and feedback. Only the preselected topic has simulated evidence. Nothing leaves this lab.';
  const filter=topic.cloneNode(true);
  filter.removeAttribute('data-topic');filter.removeAttribute('required');
  filter.options[0].textContent='All topics';filter.value='';
  const label=document.createElement('label');label.textContent='Show reviews for';label.append(filter);
  const refresh=document.createElement('button');refresh.textContent='Refresh reviews';
  const live=document.createElement('div');live.setAttribute('role','status');
  list.before(label,refresh,live);
  let generation=0;
  async function load(page=1,focus=false){
    const current=++generation;
    list.replaceChildren();list.setAttribute('aria-busy','true');
    live.textContent='Loading reviews…';
    try{
      const result=await window.sampleFeedback({action:'page',subject:filter.value,page});
      if(current!==generation)return;
      if(!result.ok)throw Error();
      // Only server-rendered, escaped reviewList output crosses this isolated binding.
      list.innerHTML=result.data;
      live.textContent=list.querySelector('.kq-stats')?'Showing approved samples.':'';
      if(focus)list.focus();
    }catch{
      if(current===generation)live.textContent='Reviews unavailable. Use Refresh reviews to try again.';
    }finally{if(current===generation)list.removeAttribute('aria-busy')}
  }
  refresh.onclick=()=>load();filter.onchange=()=>load();
  list.onclick=event=>{
    const anchor=event.target.closest('[data-page]');
    if(anchor){event.preventDefault();load(Number(anchor.dataset.page),true)}
  };
  const status=panel.querySelector('[role=status]');
  submit.disabled=false;submit.textContent='Submit sample review';
  submit.onclick=async()=>{
    for(const control of panel.querySelectorAll('select,textarea,input'))if(!control.reportValidity())return;
    const input={subject:topic.value,score:Number(panel.querySelector('input[type=radio]:checked').value),
      display:field('display').value,text:field('text').value,consent:field('consent').checked,
      privacy:field('privacy-ok').checked,website:field('trap').value};
    submit.disabled=true;
    try{
      const result=await window.sampleFeedback({action:'submit',input});
      if(!result.ok)throw Error();
      clear.click();status.textContent='Pending manual review. Nothing has been published.';
    }catch{
      status.textContent='Sample not accepted. Check the sample format and remove contact details. Allow 30 seconds between topics. One review per topic.';
    }finally{submit.disabled=false;status.focus()}
  };
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){generation++;list.replaceChildren();live.textContent=''}
    else load();
  });
  section.scrollIntoView();
  return load();
}

export async function reviewPage(browser,server,state,site,options={}){
  const principal=state.reviewers.get(site);
  if(!principal||principal.site!==site)throw Error('Unavailable');
  const page=await browser.newPage({viewport:{width:1280,height:860},...options,serviceWorkers:'block',acceptDownloads:false});
  const home=server.origin+'/'+site+'/';
  await page.context().route('**/*',r=>{
    const req=r.request();
    if(req.method()!=='GET'||!req.url().startsWith(home)||req.isNavigationRequest()&&req.url()!==home)return r.abort();
    return r.continue();
  });
  await bind(page,home,input=>customerDispatch(state.inbox,principal,input),'sampleFeedback');
  await page.goto(home);
  await page.evaluate(mount,state.proof.get(site));
  return page;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const server=await local(0,true),state=lab();
  let browser;
  try{
    browser=await chrome(false);
    for(const site of state.reviewers.keys())await reviewPage(browser,server,state,site);
    const owner=await ownerPage(browser,state);
    await owner.getByRole('link',{name:/Customer reviews/}).click();
    await owner.waitForEvent('close',{timeout:0});
  }finally{state.inbox.close();await browser?.close();await server.close()}
}

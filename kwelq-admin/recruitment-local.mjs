// Explicit local rehearsal only. Neither the owner UI nor any write is served by HTTP.
import {readFileSync} from 'node:fs';
import {URL,pathToFileURL} from 'node:url';
import process from 'node:process';
import {z} from 'zod';
import {DatabaseSync} from 'node:sqlite';
import {projectStore} from './projects.mjs';
import {local} from '../apps/local.mjs';
import {mark} from '../apps/identity.ts';
import {chrome} from './enquiry-local.mjs';
import {syntheticInbox} from './intake.mjs';
import {supportDispatch} from './support.mjs';
import {timeFields} from '../kwelq-visual/contact.mjs';
import {reviewDispatch,reviewSubjects} from './review-session.mjs';
import {fictionalPDF} from './recruitment.mjs';
/* global document,window */

const id=z.int().positive();
const actions={
  list:{search:z.string().max(120),status:z.string().max(12)},
  details:{id},cv:{id},review:{id},note:{id,message:z.string().max(800)},
  decision:{id,result:z.enum(['accepted','declined'])},brief:{id,brief:id},
  assign:{id,brief:id,price:z.strictObject({minor:z.int(),currency:z.string().length(3)})}
};
const command=z.discriminatedUnion('action',Object.entries(actions).map(([action,shape])=>
  z.strictObject({site:z.enum(['agency','store']),action:z.literal(action),...shape})));

export function dispatch(inbox,owners,input,projects){
  const cmd=command.parse(input);
  const owner=owners.get(cmd.site);
  if(!owner||owner.site!==cmd.site)throw Error('Unavailable');
  const key=cmd.id;
  switch(cmd.action){
    case 'list':return inbox.applications(owner,{search:cmd.search,status:cmd.status});
    case 'details':{
      const detail=inbox.details(owner,key);
      if(detail.state==='accepted'){
        detail.projects=projects?.assignments(owner,key)??[];
        const assigned=new Set([...inbox.plans(owner).map(p=>p.brief),...inbox.scopedBriefs(owner)]);
        detail.briefs=inbox.queue(owner,'enquiry').filter(b=>!assigned.has(b.id)&&b.state!=='declined')
          .map(b=>({id:b.id,state:b.state,topic:b.fields.topic,details:b.fields.details}));
      }
      return detail;
    }
    case 'cv':return {text:inbox.readCV(owner,key),history:inbox.history(owner,key,'application')};
    case 'note':return inbox.note(owner,key,cmd.message);
    case 'review':return inbox.review(owner,key);
    case 'decision':return inbox.decide(owner,key,'application',cmd.result);
    case 'brief':
      if(inbox.details(owner,key).state!=='accepted')throw Error('Unavailable');
      return inbox.decide(owner,cmd.brief,'enquiry','accepted');
    case 'assign':return inbox.plan(owner,cmd.brief,key,cmd.price);
  }
}

export function lab({seed=true,database=new DatabaseSync(':memory:'),now=Date.now}={}){
  const owners=new Map(),developers=new Map(),clients=[],principals=[];
  for(const site of ['agency','store']){
    const add=role=>{
      const user=Object.freeze({site,role,id:'test-'+role.toLowerCase()});
      principals.push(user);
      return user;
    };
    owners.set(site,add('Owner'));developers.set(site,add('Developer'));clients.push(add('Client'));
  }
  const reviewers=new Map();
  for(const site of owners.keys()){
    const user=Object.freeze({id:'test-feedback',site,role:'Client'});
    principals.push(user);reviewers.set(site,user);
  }
  // Pre-existing synthetic service/product scope. No submitted field establishes eligibility.
  const proof=new Map([['agency','web'],['store',Object.keys(reviewSubjects.store)[0]]]);
  const inbox=syntheticInbox({principals,database,now,subjects:reviewSubjects,
    experience:(site,author,_key,subject)=>reviewers.get(site)?.id===author&&proof.get(site)===subject});
  if(seed)for(const client of clients)inbox.submit(client,'enquiry',{
    topic:'TEST DATA '+client.site+' project',details:'TEST DATA fictional interface prototype',consent:true
  });
  const customers=new Map(clients.map(user=>[user.site,user]));
  const projects=projectStore({inbox,database,now,customers});
  return {inbox,owners,developers,reviewers,proof,customers,projects};
}

async function isolated(browser,options){
  return browser.newPage({viewport:{width:1280,height:860},...options,serviceWorkers:'block',acceptDownloads:false});
}
// A capability is scoped to one top-level document in a fresh, intercept-only browser context.
// Never expose it on a shared profile, regular listener or real admin session.
export async function bind(page,location,handle,name='recruitment'){
  await page.exposeBinding(name,async({frame},input)=>{
    try{
      if(frame!==page.mainFrame()||![location].flat().includes(frame.url()))return {ok:false};
      return {ok:true,data:await handle(input)};
    }catch{return {ok:false}}
  });
}

export const ownerPage=(browser,state,options={},start='/')=>deskPage(browser,state,options,null,start);
export function customerPage(browser,state,site,options={}){
  if(!['agency','store'].includes(site))throw Error('Unavailable');
  return deskPage(browser,state,options,site);
}
async function deskPage(browser,{inbox,owners,customers,projects},options,site,start){
  const page=await isolated(browser,options);
  const origin=site?'https://customer.invalid':'https://owner.invalid';
  const folder='kwelq-admin/';
  let current=owners.has('agency')?'agency':'store',theme='auto';
  const authorize=key=>{
    const owner=owners.get(key);
    if(inbox.ownerSite(owner)!==key)throw Error('Unavailable');
    return owner;
  };
  const files=new Map([
    ['/overview',['text/html; charset=utf-8',folder+'owner.html']],
    ['/projects',['text/html; charset=utf-8',folder+'owner.html']],
    ['/meetings',['text/html; charset=utf-8',folder+'requests.html']],
    ['/owner.js',['text/javascript; charset=utf-8',folder+'owner.js']],
    ['/shell.js',['text/javascript; charset=utf-8',folder+'shell.js']],
    ['/owner.css',['text/css',folder+'owner.css']],
    ['/', ['text/html; charset=utf-8','kwelq-admin/recruitment.html']],
    ['/requests',['text/html; charset=utf-8',folder+'requests.html']],
    ['/requests.js',['text/javascript; charset=utf-8',folder+'requests.js']],
    ['/requests.css',['text/css',folder+'requests.css']],
    ['/reviews',['text/html; charset=utf-8','kwelq-admin/reviews.html']],
    ['/reviews.js',['text/javascript; charset=utf-8','kwelq-admin/reviews.js']],
    ['/desk.js',['text/javascript; charset=utf-8','kwelq-admin/recruitment.js']],
    ['/desk.css',['text/css','kwelq-admin/recruitment.css']],
    ['/dm.woff2',['font/woff2','apps/media/dm.woff2']]
  ]);
  await page.context().route('**/*',r=>{
    const req=r.request(),url=new URL(req.url()),file=files.get(url.pathname);
    if(req.method()!=='GET'||!file||url.origin!==origin||url.search||req.frame()!==page.mainFrame())return r.abort();
    if(site&&!['/requests','/requests.js','/requests.css','/desk.css','/dm.woff2'].includes(url.pathname))return r.abort();
    if(!site){
      try{authorize(current)}catch{
        return r.fulfill({status:403,contentType:'text/plain',body:'Owner workspace unavailable.',headers:{'cache-control':'no-store'}});
      }
    }
    let body=readFileSync(file[1]);
    if(file[0].startsWith('text/html')){
      body=body.toString('utf8').replace('<!--time-->',timeFields).replace('data-customer=""','data-customer="'+(site??'')+'"');
      if(!site){
        body=body.replace('<html lang="en">','<html lang="en" data-theme="'+theme+'">')
          .replace('<title>', '<link rel="preload" href="/dm.woff2" as="font" type="font/woff2" crossorigin><title>')
          .replace(/<body([^>]*)>/,'<link rel="stylesheet" href="/owner.css"><body$1 data-workspace="'+current+'"><template id="owner-mark">'+mark+'</template><script src="/shell.js" defer></script>');
      }
    }
    return r.fulfill({contentType:file[0],body,headers:{
      'cache-control':'no-store','referrer-policy':'no-referrer',
      'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    }});
  });
  if(site){
    const scope=new Map([[site,customers.get(site)]]);
    await bind(page,origin+'/requests',input=>supportDispatch(inbox,scope,input),'requestsDesk');
  }else{
    const secure=handle=>async input=>{
      const key=current;
      if(input?.site!==key)throw Error('Unavailable');
      const owner=authorize(key);
      const result=await handle(input,owner);
      if(current!==key||authorize(key)!==owner)throw Error('Unavailable');
      return result;
    };
    await bind(page,origin+'/',secure(input=>dispatch(inbox,owners,input,projects)));
    await bind(page,origin+'/reviews',secure(input=>reviewDispatch(inbox,owners,input)),'moderation');
    await bind(page,[origin+'/requests',origin+'/meetings'],secure(input=>supportDispatch(inbox,owners,input)),'requestsDesk');
    await bind(page,origin+'/overview',secure((input,owner)=>{
      z.strictObject({site:z.string()}).parse(input);
      return projects.overview(owner);
    }),'overviewDesk');
    await bind(page,origin+'/projects',secure((input,owner)=>{
      const {command}=z.strictObject({site:z.string(),command:z.unknown()}).parse(input);
      return projects.manage(owner,command);
    }),'projectsDesk');
    const pages=[...files].filter(([,file])=>file[0].startsWith('text/html')).map(([path])=>origin+path);
    await bind(page,pages,input=>{
      authorize(current);
      const change=z.union([z.strictObject({site:z.enum(['agency','store'])}),
        z.strictObject({theme:z.enum(['dark','light'])})]).parse(input);
      if(change.site){authorize(change.site);current=change.site}
      else theme=change.theme;
    },'ownerSettings');
    if(!pages.includes(origin+start))throw Error('Unavailable');
  }
  await page.goto(origin+(site?'/requests':start));
  return page;
}

function mountSample(site){
  const panel=document.querySelector('.kq-application');
  panel.open=true;
  panel.querySelector('summary').textContent='Synthetic application · local only';
  panel.querySelector('[data-privacy]').textContent='Use fictional entries only. Start written answers with TEST DATA. Use sample@example.invalid and the example.invalid or github.example.invalid domains.';
  panel.querySelector('[data-policy]').textContent='The simulated owner can review this sample for 30 days. A decision clears notes and CVs. Accepted roster details last 90 days and rejected history lasts 7 days. Closing the lab clears everything.';
  const file=panel.querySelector('[type=file]').parentElement;
  const attach=document.createElement('input');attach.type='checkbox';
  file.className='kq-check';file.replaceChildren(attach,'Use the built-in fictional PDF instead (2 MiB limit, no uploads)');
  const submit=panel.querySelector('button'),clear=panel.querySelector('[data-clear-sample]');
  const status=document.createElement('p');status.setAttribute('role','status');status.tabIndex=-1;
  panel.append(status);
  submit.disabled=false;submit.textContent='Submit sample';
  clear.addEventListener('click',()=>{attach.checked=false;status.textContent=''});
  const defaults={name:'TEST DATA '+(site==='agency'?'Studio':'Gaming'),email:'sample@example.invalid',
    skills:site==='agency'?'TEST DATA Web development':'TEST DATA Lua scripting',
    introduction:'TEST DATA I enjoy making interfaces.',experience:'TEST DATA I built a sample dashboard.',
    portfolio:'https://example.invalid/sample',github:'https://github.example.invalid/sample'};
  const fields=panel.querySelectorAll('[data-field]');
  for(const field of fields){
    if(field.tagName==='SELECT')field.selectedIndex=1;
    else if(defaults[field.dataset.field])field.value=defaults[field.dataset.field];
  }
  submit.onclick=async()=>{
    const input={};
    for(const field of fields){
      if(!field.reportValidity())return;
      if(field.type==='checkbox')input[field.dataset.field]=field.checked;
      else if(field.value)input[field.dataset.field]=field.value;
    }
    if(input.cv&&attach.checked){status.textContent='Choose a link or the fictional PDF.';status.focus();return}
    submit.disabled=true;
    try{
      const result=await window.recruitment({input,attach:attach.checked});
      if(!result.ok)throw Error();
      clear.click();status.textContent='Sample received for private review. No message sent.';
    }catch{
      status.textContent='Sample unavailable. Check the fictional fields and links. Only one application per profile is allowed.';
      submit.disabled=false;
    }
    status.focus();
  };
  panel.scrollIntoView();
}

export async function applicantPage(browser,server,{inbox,developers},site,options={}){
  const principal=developers.get(site);
  if(!principal||principal.site!==site)throw Error('Unavailable');
  const page=await isolated(browser,options),home=server.origin+'/'+site+'/';
  await page.context().route('**/*',r=>{
    const req=r.request();
    if(req.method()!=='GET'||!req.url().startsWith(home)||req.isNavigationRequest()&&req.url()!==home)return r.abort();
    return r.continue();
  });
  await bind(page,home,body=>{
    const {input,attach}=z.strictObject({input:z.record(z.string(),z.union([z.string(),z.boolean()])),attach:z.boolean()}).parse(body);
    if(attach)input.document={name:'sample.pdf',type:'application/pdf',bytes:fictionalPDF()};
    inbox.submit(principal,'application',input);
  });
  await page.goto(home);
  await page.evaluate(mountSample,site);
  return page;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const server=await local(0),state=lab();
  let browser;
  try{
    browser=await chrome(false);
    for(const site of state.developers.keys())await applicantPage(browser,server,state,site);
    const owner=await ownerPage(browser,state);
    await owner.waitForEvent('close',{timeout:0});
  }finally{state.inbox.close();await browser?.close();await server.close()}
}

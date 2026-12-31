/* global document,window */
import {n,auth,api,btn,p,h,box,field,input,select,pill,stack,spread,row,small,toast} from './ui.js';
import {lifecycle} from '../worker/src/domain/enquiries.ts';

// This module has no public route. A privileged shell supplies an existing
// session. The server independently checks every read and write.
export function mountInbox(root,session){
  if(session?.role!=='Owner'||!session.sites?.includes('agency')||!session.csrf)throw Error('Unavailable');
  Object.assign(auth,session);
  const q=input('Search enquiries'),status=select('Filter status',[['','All statuses'],...lifecycle]);
  const list=stack(),detail=stack(),count=n('div','');
  const query=n('form','stack',field('Search enquiries',q),field('Filter status',status),n('button','primary','Search'));
  count.setAttribute('role','status');
  const call=body=>api('/api/enquiries',body);
  const local=session.synthetic===true;
  const actionLabel=local?'Capture reply':'Send reply';
  let offset=0,busy=false,selected='';
  const theme=btn('Dark mode',()=>{
    document.body.classList.toggle('dark');
    theme.setAttribute('aria-pressed',String(document.body.classList.contains('dark')));
  });
  document.body.classList.toggle('dark',window.matchMedia('(prefers-color-scheme: dark)').matches);
  theme.setAttribute('aria-pressed',String(document.body.classList.contains('dark')));
  root.replaceChildren(spread(n('h1','','Agency inbox'),theme),
    p(local?'Synthetic data · Local capture only · No email leaves this device.':'Private · Agency owner'),
    n('div','inbox-layout',stack(box('Find a request',query),count,list),detail));
  async function lock(fn){
    if(busy)return;
    busy=true;
    root.setAttribute('aria-busy','true');
    try{await fn()}catch(err){toast(err.message||'Request unavailable. Refresh and try again.')}
    finally{busy=false;root.removeAttribute('aria-busy')}
  }
  async function refresh(){
    const page=await call({action:'list',q:q.value,status:status.value||undefined,offset});
    count.textContent=page.items.length?'Showing '+(offset+1)+'–'+(offset+page.items.length):'No matching enquiries.';
    list.replaceChildren(...page.items.map(item=>{
      const b=btn('',()=>lock(()=>open(item.reference)),'inbox-record');
      b.append(n('strong','',item.name),pill(item.status),small(item.reference),small(item.updated));
      b.setAttribute('aria-current',String(item.reference===selected));
      return b;
    }),row(offset?btn('Previous',()=>lock(async()=>{offset-=25;await refresh()})):null,
      page.more?btn('Next',()=>lock(async()=>{offset+=25;await refresh()})):null));
  }
  query.onsubmit=e=>{e.preventDefault();void lock(async()=>{offset=0;await refresh()})};
  async function open(reference){
    const item=await call({action:'detail',reference});
    selected=reference;
    await refresh();
    render(item);
    detail.querySelector('h2').focus();
  }
  function render(item){
    const {reference,version}=item;
    const change=(action,extra={})=>lock(async()=>{
      const updated=await call({action,reference,version,...extra});
      render(updated);
      toast('Saved · '+updated.status);
      await refresh();
    });
    const title=h(item.name);title.tabIndex=-1;
    const facts=Object.entries(item.brief).map(([key,val])=>{
      const text=Array.isArray(val)?val.join('\n'):val;
      return text?stack(n('strong','',key),p(text)):null;
    });
    const details=box('Request',spread(title,pill(item.status)),small(reference),p(item.email),
      small('Created '+item.created+' · Updated '+item.updated+' · Expires '+item.expires),...facts,
      btn('Refresh details',()=>lock(()=>open(reference))));
    const stages=select('Next status',[['','Choose a status'],...item.next]);
    if(item.next.length)details.append(row(stages,btn('Update status',()=>{
      if(!stages.value)return toast('Choose a status.');
      if(['Accepted','Declined','Archived'].includes(stages.value)&&!window.confirm('Mark this enquiry '+stages.value+' internally? No email or commitment will be made.'))return;
      return change('status',{status:stages.value});
    })));
    const messages=stack(...item.mail.map(m=>{
      const section=box(m.kind==='reply'?'Owner reply':m.kind==='notice'?'Owner notification':'Acknowledgement',
        spread(pill(m.state),small(m.attempts+' attempt(s) · '+m.updated)),p(m.body));
      if(['failed','queued'].includes(m.state)&&m.attempts<3)section.append(btn('Retry delivery',()=>{
        if(window.confirm('Retry this message once?'))return change('retry',{message:m.id,confirm:true});
      }));
      if(['sending','unknown'].includes(m.state))section.append(p('Check delivery evidence before resending. Automatic retry is blocked.'));
      return section;
    }));
    const reply=input('Reply to client','','area');reply.maxLength=4000;
    const thread=box('Conversation',small('Original message · '+item.created),p(item.brief.description),messages);
    if(item.status!=='Archived')thread.append(field('Reply to client',reply),
      p('Only the text you type here is included. Notes, assignment and pricing stay private.'),
      btn(actionLabel,()=>{
        if(!reply.value.trim())return toast('Enter a reply.');
        if(window.confirm(actionLabel+' for '+item.email+'?'))return change('reply',{confirm:true,text:reply.value});
      },'primary'));
    const note=input('Internal note','','area');note.maxLength=2000;
    const history=box('Private history',...item.history.map(event=>stack(small(event.created+' · '+event.kind),p(event.detail))),
      field('Internal note',note),btn('Save note',()=>change('note',{text:note.value})));
    const scope=input('Scope',item.scope,'area'),price=input('Price',item.minor?(item.minor/100).toFixed(2):'');
    price.inputMode='decimal';
    const currency=select('Currency',['USD','EUR','GBP','BDT'],item.currency||'USD');
    const timeline=input('Project timeline',item.timeline),delivery=input('Delivery details',item.delivery,'area');
    const project=box('Private project plan',p('Internal planning only. No quotation, payment or client commitment.'),
      field('Scope',scope),row(field('Price',price),field('Currency',currency)),
      field('Project timeline',timeline),field('Delivery details',delivery));
    if(!['Completed','Declined','Archived'].includes(item.status))project.append(btn('Save plan',()=>{
      if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(price.value))return toast('Enter a positive price with at most two decimals.');
      const [whole,part='']=price.value.split('.');
      return change('scope',{scope:scope.value,minor:Number(whole)*100+Number(part.padEnd(2,'0')),
        currency:currency.value,timeline:timeline.value,delivery:delivery.value});
    }));
    else for(const el of [scope,price,currency,timeline,delivery])el.disabled=true;
    project.append(p('Assigned developer · '+(item.developer||'Unassigned')));
    if(['Accepted','In Progress'].includes(item.status)&&item.scope&&item.roster.length){
      const developer=select('Accepted developer',[['','Choose a developer'],...item.roster]);
      project.append(field('Accepted developer',developer),btn('Assign internally',()=>{
        if(developer.value&&window.confirm('Record this assignment without sharing the brief?'))return change('assign',{developer:developer.value});
      }));
    }else project.append(small('Assignment requires an accepted project, a saved plan and an approved agency developer.'));
    detail.replaceChildren(details,thread,history,project);
  }
  void lock(refresh);
}

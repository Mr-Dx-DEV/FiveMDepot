/* global document,window */
(()=>{
  const get=id=>document.getElementById(id);
  const node=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el};
  function button(label,onclick,style=''){
    const el=node('button',label);el.onclick=onclick;el.className=style;return el;
  }
  const customer=document.body.dataset.customer,owner=!customer;
  const names={agency:'Agency',store:'Store'};
  const states={open:'Open',answered:'Answered',closed:'Closed',pending:'Pending owner approval',
    proposed:'New time proposed',confirmed:'Confirmed',rejected:'Rejected'};
  const events={submitted:'Submitted',reply:'Reply',close:'Closed',confirm:'Confirmed',reject:'Rejected',
    propose:'New time proposed',agree:'Time accepted by requester'};
  const site=customer||document.body.dataset.workspace;
  let kind=owner&&window.location.pathname==='/meetings'?'meeting':'ticket',busy=false,categories=[];
  const rows=get('rows'),detail=get('detail'),message=get('message'),status=get('status'),search=get('search');
  const utc=value=>new Date(value).toISOString().slice(0,16).replace('T',' ')+' UTC';
  const slotText=slot=>slot.date+' · '+slot.time+' · '+slot.zone+' · '+slot.minutes+' min\n'+utc(slot.start)+' – '+utc(slot.end);
  function report(text,error=false){
    message.dataset.error=String(error);message.textContent=text;
  }
  async function request(command){
    const result=await window.requestsDesk({site,command});
    if(!result.ok)throw Error();
    return result.data;
  }
  async function run(work){
    if(busy)return;
    busy=true;report('Loading…');
    try{await work()}
    catch{
      rows.replaceChildren();detail.replaceChildren();get('new').hidden=true;
      report('Request unavailable, invalid or changed. Refresh all to check your access and latest status.',true);
      get('reset').focus();
    }finally{busy=false}
  }
  function input(label,type,key,max=100){
    const field=node(type==='textarea'?'textarea':'input');
    if(type==='textarea')field.rows=4;else field.type=type;
    field.autocomplete='off';field.required=true;field.maxLength=max;field.dataset.key=key;
    if(type==='email')field.placeholder='sample@example.invalid';
    else field.placeholder='TEST DATA …';
    const holder=node('label',label);holder.append(field);detail.append(holder);
    return field;
  }
  function schedule(){
    const el=get('schedule').content.firstElementChild.cloneNode(true);
    const zone=el.querySelector('[data-slot=zone]');
    const existing=new Set([...zone.options].map(option=>option.value));
    for(const name of Intl.supportedValuesOf?.('timeZone')||[])if(!existing.has(name))zone.append(node('option',name));
    detail.append(el);return [...el.querySelectorAll('[data-slot]')];
  }
  function valid(fields){
    for(const field of fields){
      field.setCustomValidity('');
      if(field.dataset.key&&field.type!=='email'&&(!field.value.startsWith('TEST DATA ')||field.value.length<12||/[<>@]|https?:|www\./i.test(field.value)))
        field.setCustomValidity('Start with TEST DATA and add at least two characters. Leave out links and contact details.');
      if(field.type==='email'&&!/^sample[-a-z0-9]*@example\.invalid$/.test(field.value))
        field.setCustomValidity('Use sample@example.invalid.');
      field.oninput=()=>field.setCustomValidity('');
      if(!field.reportValidity())return false;
    }
    return true;
  }
  function slot(fields){
    const result=Object.fromEntries(fields.map(el=>[el.dataset.slot,el.value]));
    result.minutes=Number(result.minutes);return result;
  }
  function save(command){
    return run(async()=>{
      const data=await request(command);
      if(data.problem){
        report(data.problem,true);
        let problem=detail.querySelector('.problem');
        if(!problem){problem=node('p');problem.className='problem';problem.tabIndex=-1;detail.append(problem)}
        problem.textContent=data.problem;problem.focus();return;
      }
      await load(data.id);
    });
  }
  function create(){
    if(owner||busy)return;
    const meeting=kind==='meeting';
    report('New '+names[site]+' request');
    detail.replaceChildren(node('h2',meeting?'Propose a meeting':'New support request'),
      node('p',meeting?'Proposals are pending until the owner confirms. These times do not show availability.':
        'Keep credentials, private links and payment details out of this thread.'));
    const topic=input(meeting?'Discussion topic':'Subject','text','topic');
    const fields=[topic];
    let category,times;
    if(meeting){
      fields.push(input('Name','text','name',70),input('Reply email','email','email',160));
      times=schedule();
    }else{
      const label=node('label','Category');category=node('select');
      for(const categoryName of categories)category.append(node('option',categoryName));
      label.append(category);detail.append(label);
    }
    fields.push(input(meeting?'Discussion details':'What happened?','textarea','message',1200));
    const check=node('input');check.type='checkbox';check.required=true;
    const label=node('label');label.className='check';label.append(check,'I agree to private review of this fictional request.');
    detail.append(label,button(meeting?'Send proposal':'Open request',()=>{
      if(!valid([...fields,...(times??[]),check]))return;
      const values=Object.fromEntries(fields.map(field=>[field.dataset.key,field.value]));
      save({action:kind,...values,consent:check.checked,...(meeting?{slot:slot(times)}:{category:category.value})});
    },'primary'));
    topic.focus();
  }
  function show(data){
    const {id,version,state}=data,meeting=kind==='meeting';
    const change=(action,args={})=>save({id,version,action,...args});
    for(const item of rows.children)item.setAttribute('aria-current',String(item.dataset.key===String(id)));
    report(names[site]+' · '+states[state]);
    detail.replaceChildren(node('h2',data.topic),node('small',names[site]+' · #'+id+' · '+(data.category||'Meeting')+' · '+utc(data.created)));
    const stamp=node('p',states[state]);stamp.className='stamp';detail.append(stamp);
    if(meeting){
      const block=node('p',slotText(data.slot));block.className='slot';
      detail.append(block,node('p',data.name+' · '+data.email));
      if(state!=='confirmed')detail.append(node('p','No meeting is confirmed.'));
      if(state==='confirmed')detail.append(node('p','Confirmed in this rehearsal only. No calendar invitation or link was created.'));
    }
    detail.append(node('h3','Private conversation'));
    for(const event of data.events){
      const entry=node('section');entry.dataset.owner=String(event.actor==='Owner');
      entry.append(node('strong',event.actor+' · '+events[event.action]),node('p',utc(event.at)+' · '+states[event.state]));
      if(event.message)entry.append(node('p',event.message));
      if(event.slot)entry.append(node('small',slotText(event.slot)));
      detail.append(entry);
    }
    if(!meeting||state!=='rejected'){
      const actions=node('div');actions.className='actions';
      if(!meeting&&state!=='closed')actions.append(button('Close request',()=>change('close')));
      if(meeting&&owner&&state==='pending')actions.append(button('Confirm meeting',()=>change('confirm'),'primary'));
      if(meeting&&!owner&&state==='proposed')actions.append(button('Accept proposed time',()=>change('agree'),'primary'));
      detail.append(actions);
      if(state!=='closed'||!owner){
        const reply=input(state==='closed'?'Reply to reopen':'Private message','textarea','message',1200);
        const send=node('div');send.className='actions';
        send.append(button('Send reply',()=>{if(valid([reply]))change('reply',{message:reply.value})},'primary'));
        if(owner&&meeting&&['pending','proposed'].includes(state)){
          send.append(button('Reject with message',()=>{if(valid([reply]))change('reject',{message:reply.value})},'danger'));
        }
        detail.append(send);
      }
      if(owner&&meeting){
        detail.append(node('h3','Reschedule'),node('p','A new proposal needs requester agreement and fresh owner confirmation.'));
        const times=schedule();
        if(state==='confirmed')detail.append(node('p','Replacing the confirmation releases the previous time immediately.'));
        detail.append(button(state==='confirmed'?'Release and propose new time':'Propose new time',()=>{
          if(valid(times))change('propose',{slot:slot(times)});
        }));
      }
    }
    detail.append(button('Back to requests',()=>search.focus()));
    detail.focus();
  }
  async function load(selected){
    if(selected){status.value='all';search.value=''}
    const result=await request({action:'list',kind,status:status.value,search:search.value});
    categories=result.categories;get('new').hidden=owner;
    rows.replaceChildren();
    for(const item of result.items){
      const entry=button(item.topic,()=>run(async()=>show(await request({action:'read',id:item.id}))));
      entry.dataset.key=item.id;
      entry.append(node('small','#'+item.id+' · '+states[item.state]));
      rows.append(entry);
    }
    if(!result.items.length)rows.append(node('p','No matching requests. Try Refresh all.'));
    report(result.items.length+' request'+(result.items.length===1?'':'s'));
    if(selected)show(await request({action:'read',id:selected}));
    else detail.replaceChildren(node('h2',names[site]+(kind==='ticket'?' support':' meetings')),node('p',
      owner?'Select a request to review its private history.':'Select a request or create a new one. Only your own conversations appear here.'));
  }
  function reset(){
    search.value='';status.replaceChildren();
    for(const key of ['all',...(kind==='ticket'?['open','answered','closed']:['pending','proposed','confirmed','rejected'])]){
      const option=node('option',states[key]||'All statuses');option.value=key;status.append(option);
    }
    for(const tab of document.querySelectorAll('nav button[data-kind]'))
      tab.setAttribute('aria-pressed',String(tab.dataset.kind===kind));
    get('new').textContent=kind==='ticket'?'New support request':'Request a meeting';
    return load();
  }
  get('role').textContent=owner?'Owner':names[site]+' client';
  if(owner){
    document.querySelector('main header').hidden=true;
    document.querySelector('main nav').hidden=true;
    document.querySelector('h1').textContent=kind==='meeting'?'Meeting requests':'Support conversations';
  }
  for(const tab of document.querySelectorAll('[data-kind]'))tab.onclick=()=>run(()=>{kind=tab.dataset.kind;return reset()});
  get('new').onclick=create;
  get('filter').onclick=status.onchange=()=>run(()=>load());
  search.onkeydown=e=>{if(e.key==='Enter')run(()=>load())};
  get('reset').onclick=()=>run(reset);
  window.addEventListener('pagehide',()=>{rows.replaceChildren();detail.replaceChildren();search.value=''});
  run(reset);
})();

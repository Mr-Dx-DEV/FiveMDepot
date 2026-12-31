/* global document,window */
(()=>{
  const site=document.body.dataset.workspace,agency=site==='agency',home=window.location.pathname==='/overview';
  const main=document.querySelector('main'),get=id=>document.getElementById(id);
  const node=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el};
  const link=(path,name)=>{const a=node('a',name);a.href=path;return a};
  const stamp=at=>new Date(at).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});
  const message=get('message'),refresh=get('refresh'),panel=get('overview');
  const title=(agency?'Agency':'Store')+(home?' overview':' projects');
  document.title=title+' · Kwelq owner';
  document.querySelector('h1').textContent=title;
  get('intro').textContent=home?'Private queues and recent activity. Refresh to check for new requests.':
    'Drafts stay private. No quotes, replies or assignments are sent. Begin each written entry with TEST DATA.';
  let busy=false;
  async function run(work){
    if(busy)return;
    busy=true;message.textContent='Loading…';message.dataset.error='false';
    main.setAttribute('aria-busy','true');
    try{message.textContent=await work()}
    catch{
      for(const el of [panel,get('detail'),get('rows')])el?.replaceChildren();
      message.dataset.error='true';
      message.textContent='Workspace unavailable or record changed. Check access and sample fields, then refresh before trying again.';
      refresh.focus();
    }finally{busy=false;main.removeAttribute('aria-busy')}
  }
  const queues={
    enquiry:['Projects','/projects','in intake'],application:['Applications','/','undecided'],
    review:['Reviews','/reviews','pending'],ticket:['Support','/requests','open'],meeting:['Meetings','/meetings','pending']
  };
  async function overview(){
    const response=await window.overviewDesk({site});
    if(!response.ok)throw Error();
    const {cards,recent}=response.data;
    const tiles=node('div'),activity=node('section'),log=node('ol');
    tiles.className='tiles';activity.className='recent';
    let total=0;
    for(const [key,[name,path,caption]] of Object.entries(queues)){
      const counts=cards[key],tile=link(path,''),label=node('div',name),arrow=node('span','↗');
      arrow.setAttribute('aria-hidden','true');label.append(arrow);
      tile.className='tile';tile.dataset.active=String(counts.waiting>0);
      tile.append(label,node('b',counts.total),node('small',counts.waiting+' '+caption));
      total+=counts.total;tiles.append(tile);
    }
    activity.append(node('h2','Recent activity'),node('p','Latest actions in this workspace. Open the queue to review individual records.'));
    for(const {kind,event,at} of recent){
      const [name,path]=queues[kind],line=node('li'),time=node('time',stamp(at));
      time.dateTime=new Date(at).toISOString();
      line.append(link(path,name),node('span',event),time);
      log.append(line);
    }
    activity.append(recent.length?log:node('p','No recorded activity yet.'));
    panel.replaceChildren(tiles,activity);
    return total?'Updated '+stamp(Date.now()):'No records yet. Choose a queue to get started.';
  }
  if(home){refresh.onclick=()=>run(overview);refresh.onclick();return}

  main.append(get('projects').content.cloneNode(true));
  const search=get('search'),status=get('status'),rows=get('rows'),detail=get('detail');
  function option(label,value=label){const item=node('option',label);item.value=value;return item}
  for(const name of agency?['New','Under Review','Awaiting Information','Accepted','In Progress','Completed','Declined','Archived']:['New','Accepted','Declined'])
    status.append(option(name));
  async function call(command){
    const result=await window.projectsDesk({site,command});
    if(!result.ok)throw Error();
    return result.data;
  }
  async function list(selected,feedback){
    const items=await call({action:'list',q:search.value,status:status.value});
    rows.replaceChildren();
    for(const item of items){
      const button=node('button',item.name);
      button.append(node('small',item.status+' · '+stamp(item.updated)));
      if(item.reference===selected)button.setAttribute('aria-current','true');
      button.onclick=()=>run(()=>list(item.reference));rows.append(button);
    }
    if(!items.length)rows.append(node('p','No projects found. Reset filters or create a fictional enquiry.'));
    if(selected&&items.some(r=>r.reference===selected)){
      render(await call({action:'detail',reference:selected}));detail.focus();
    }else{
      detail.replaceChildren(node('h2','Project details'),node('p','Choose an enquiry to review the brief and manage a private plan.'));
      if(selected)search.focus();
    }
    return feedback||items.length+' project'+(items.length===1?'':'s');
  }
  function render(item){
    const {reference,version,brief}=item,legacy=reference.startsWith('brief-');
    const badge=node('span',item.status);badge.className='pill';
    detail.replaceChildren(badge,node('h2',item.name),node('small',reference),node('blockquote',brief.description));
    const facts=node('dl');
    const assigned=item.roster.find(r=>r.key===item.developer);
    const values={'Contact':item.email,'Company':brief.company,'Category':brief.category,'Budget':brief.budget,
      'Requested timeline':brief.timeline,'References':brief.links?.join('\n'),'Scope':item.scope,'Timeline':item.timeline,
      'Delivery':item.delivery,'Draft price':item.minor?item.currency+' '+(item.minor/100).toFixed(2):'Unset',
      'Assignment':item.developer?(assigned?.name||'Developer no longer available'):'Unassigned'};
    for(const [label,value] of Object.entries(values))if(value)facts.append(node('dt',label),node('dd',value));
    detail.append(facts);
    function action(title,command,caption,fields,feedback){
      const form=node('form'),button=node('button',caption);
      form.autocomplete='off';button.className='primary';
      form.append(node('h3',title));
      for(const [label,field] of fields){
        const group=node('label',label);field.required=true;group.append(field);form.append(group);
      }
      form.append(button);detail.append(form);
      form.onsubmit=e=>{
        e.preventDefault();
        run(async()=>{
          await call({reference,version,...command()});
          return list(reference,feedback);
        });
      };
    }
    function pick(choices,value=''){
      const select=node('select');select.append(option('Choose…',''),...choices);select.value=value;return select;
    }
    function input(limit,value=''){
      const field=node('input');field.maxLength=limit;field.placeholder='TEST DATA …';field.value=value||'';
      field.pattern='TEST DATA .+';return field;
    }
    if(item.next.length){
      const target=pick(item.next.map(name=>option(name)));
      action('Owner decision',()=>({action:'status',status:target.value}),'Apply status',[['Next status',target]],'Status updated locally.');
    }
    if(!['Completed','Declined','Archived'].includes(item.status)){
      const price=node('input'),scope=input(2000,item.scope),timeline=input(140,item.timeline),delivery=input(800,item.delivery);
      price.type='number';price.min=1;price.max=999999999;price.step=1;price.value=item.minor||'';
      const codes=['USD','EUR','BDT'];if(!legacy)codes.push('GBP');
      const currency=pick(codes.map(c=>option(c)),item.currency);
      action('Private project plan',()=>({action:'scope',scope:scope.value,timeline:timeline.value,delivery:delivery.value,
        currency:currency.value,minor:price.valueAsNumber}),'Save plan',
      [['Scope',scope],['Timeline',timeline],['Delivery terms',delivery],['Price in minor units (100 = 1.00)',price],['Currency',currency]],'Draft plan saved.');
      if(item.scope&&['Accepted','In Progress'].includes(item.status)&&item.roster.length){
        const dev=pick(item.roster.map(d=>option(d.name+' · '+d.key,d.key)));
        action('Draft assignment',()=>({action:'assign',developer:dev.value}),'Assign developer',[['Accepted developer',dev]],'Assignment recorded locally.');
      }else detail.append(node('p','Assignment requires an accepted or active project, a saved plan and an accepted developer in this workspace.'));
    }
    if(!legacy){
      const note=input(2000);
      action('Private notes',()=>({action:'note',text:note.value}),'Save note',[['New note',note]],'Private note saved.');
    }
    if(item.status!=='Archived'&&(!legacy||!item.mail.length)){
      const reply=input(legacy?1200:4000);
      action('Local correspondence',()=>({action:'reply',text:reply.value,confirm:true}),'Record local reply',[['Fictional reply',reply]],'Reply recorded. No message sent.');
    }
    for(const mail of item.mail)if(!mail.kind||mail.kind==='reply')detail.append(node('p',mail.state+' · '+mail.body));
    const history=node('ol');
    for(const event of item.history)history.append(node('li',[stamp(event.created),event.kind,event.detail].filter(Boolean).join(' · ')));
    const back=node('button','Back to queue');back.onclick=()=>search.focus();
    detail.append(node('h3','Project history'),history.children.length?history:node('p','No owner decisions yet.'),back);
  }
  get('sample').onsubmit=e=>{
    e.preventDefault();
    const form=e.currentTarget;
    run(async()=>{
      const {reference}=await call({action:'sample',topic:form.elements.topic.value,details:form.elements.details.value});
      form.reset();form.parentElement.open=false;get('find').reset();
      return list(reference,'Fictional enquiry recorded.');
    });
  };
  get('find').onsubmit=e=>{e.preventDefault();run(()=>list())};
  status.onchange=refresh.onclick=()=>run(()=>list());
  get('clearFilters').onclick=()=>{get('find').reset();run(()=>list())};
  refresh.onclick();
})();

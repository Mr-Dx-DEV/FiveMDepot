/* global window,document */
// Private local context. Display every submitted value as inert text.
(()=>{
  const get=id=>document.getElementById(id);
  const node=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el};
  const button=(text,click,style='')=>{
    const el=node('button',text);
    el.className=style;el.onclick=click;
    return el;
  };
  const time=value=>new Date(value).toLocaleString('en-GB');
  const label={pending:'Pending',reviewing:'In review',accepted:'Accepted',declined:'Rejected'};
  const fields={name:'Name',email:'Email',specialization:'Specialization',availability:'Availability',
    skills:'Skills',experience:'Experience',introduction:'Introduction',portfolio:'Portfolio',github:'GitHub',rosterConsent:'Privacy and roster consent'};
  const detail=get('detail'),rows=get('rows'),search=get('search'),status=get('status'),message=get('message');
  const site=document.body.dataset.workspace;
  let busy=false,timer;
  function report(text,error=false){
    message.textContent=text;message.dataset.error=String(error);
  }
  function conceal(){
    window.clearTimeout(timer);
    if(get('cv'))get('cv').replaceChildren();
    if(get('reveal'))get('reveal').textContent='Show private CV';
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)conceal()});
  window.addEventListener('pagehide',()=>{conceal();rows.replaceChildren();detail.replaceChildren();search.value=''});
  async function run(work){
    if(busy)return;
    busy=true;
    report('Loading applications…');
    try{await work()}
    catch{
      conceal();rows.replaceChildren();detail.replaceChildren();
      report('Unavailable or already updated. Reset the list to check the current record.',true);
      get('reset').focus();
    }finally{busy=false}
  }
  async function request(action,args={}){
    const result=await window.recruitment({site,action,...args});
    if(!result.ok)throw Error('Unavailable');
    return result.data;
  }
  async function list(selected,feedback){
    conceal();
    const items=await request('list',{search:search.value,status:status.value});
    rows.replaceChildren();
    for(const item of items){
      const entry=button(item.name||'Application #'+item.id,()=>run(()=>list(item.id)));
      entry.append(node('small',[label[item.state],item.specialization].filter(Boolean).join(' · ')));
      if(selected===item.id)entry.setAttribute('aria-current','true');
      rows.append(entry);
    }
    if(!items.length)rows.append(node('p','No applications match. Reset to see the full queue.'));
    report(feedback||items.length+' application'+(items.length===1?'':'s'));
    if(selected&&items.some(item=>item.id===selected))await show(selected,feedback);
    else{
      detail.replaceChildren(node('h2',site==='agency'?'Agency':'Store & gaming'),node('p','Choose an application for private review.'));
      if(selected)get('filter').focus();
    }
  }
  async function show(id,feedback){
    const item=await request('details',{id});
    const change=(action,args={},text='Saved privately.')=>run(async()=>{
      await request(action,{id,...args});
      await list(id,text);
    });
    detail.replaceChildren(node('h2',item.fields.name||'Application #'+id),
      node('small','#'+id+' · '+label[item.state]+' · Expires '+time(item.expires)));
    if(feedback)detail.append(node('p',feedback));
    const facts=node('dl');
    for(const [key,title] of Object.entries(fields)){
      if(item.fields[key])facts.append(node('dt',title),node('dd',item.fields[key]===true?'Acknowledged':item.fields[key]));
    }
    detail.append(facts);
    const history=node('ol');
    function events(entries){
      history.replaceChildren(...entries.map(e=>node('li',time(e.at)+' · '+e.actor+' · '+(label[e.event]||e.event))));
    }
    events(item.history);
    if(item.cv){
      const box=node('p');box.id='cv';box.tabIndex=-1;
      const reveal=button('Show private CV',()=>run(async()=>{
        if(box.textContent){conceal();return}
        const result=await request('cv',{id});
        events(result.history);
        if(document.hidden)return;
        box.textContent=result.text;reveal.textContent='Hide private CV';box.focus();
        timer=window.setTimeout(conceal,30000);
      }));
      reveal.id='reveal';
      detail.append(node('h3','CV · '+item.cv),node('p','Text only. Hidden after 30 seconds or when you leave this view.'),reveal,box);
    }
    if(['pending','reviewing'].includes(item.state)){
      detail.append(node('h3','Private notes'));
      for(const note of item.notes)detail.append(node('small',time(note.at)+' · '+note.actor),node('p',note.message));
      const title=node('label','New note · begin with TEST DATA and add at least two characters');
      const note=node('textarea');note.maxLength=800;note.rows=3;note.autocomplete='off';title.append(note);
      note.oninput=()=>note.setCustomValidity('');
      detail.append(title,button('Save private note',()=>{
        if(!/^TEST DATA .{2,790}$/u.test(note.value.trim())||/[<>\p{Cc}\p{Cf}]/u.test(note.value.trim())){
          note.setCustomValidity('Use one line of fictional text starting with TEST DATA.');note.reportValidity();return;
        }
        change('note',{message:note.value},'Private note saved.');
      }));
      detail.append(node('h3','Owner decision'),node('p','Both decisions remove the CV, notes and contact details. Rejection removes the entire profile.'));
      const actions=node('div');actions.className='actions';
      if(item.state==='pending')actions.append(button('Start review',()=>change('review',{},'In review.')));
      function confirmDecision(result){
        conceal();
        const confirm=button(result==='accepted'?'Confirm acceptance':'Confirm rejection',
          ()=>change('decision',{result},label[result]+'. No notification sent.'),'primary');
        actions.replaceChildren(confirm,button('Cancel',()=>run(()=>list(id))));
        confirm.focus();
      }
      actions.append(button('Accept',()=>confirmDecision('accepted'),'primary'),button('Reject',()=>confirmDecision('declined'),'danger'));
      detail.append(actions);
    }else if(item.state==='accepted'){
      if(item.projects.length){
        detail.append(node('h3','Assigned Agency projects'));
        for(const project of item.projects)detail.append(node('p',project.reference+' · '+project.status+' · '+project.currency+' '+(project.minor/100).toFixed(2)));
      }
      detail.append(node('h3','Draft assignment'),node('p','Choose an accepted brief and set the price. Nothing is shared or charged.'));
      for(const draft of item.drafts)detail.append(node('p','Brief #'+draft.brief+' · '+draft.minor+' minor units · '+draft.currency));
      for(const brief of item.briefs){
        detail.append(node('h3','Brief #'+brief.id+' · '+brief.topic));
        if(brief.state==='pending'){
          detail.append(node('p',brief.details),button('Accept brief',()=>change('brief',{brief:brief.id},'Brief accepted.')));
          continue;
        }
        const price=node('input');price.type='number';price.min=1;price.max=999999999;price.step=1;price.required=true;
        const currency=node('select');
        for(const code of ['USD','EUR','BDT'])currency.append(node('option',code));
        const amount=node('label','Price in minor units'),unit=node('label','Currency');
        amount.append(price);unit.append(currency);
        detail.append(amount,unit,button('Save draft assignment',()=>{
          if(price.reportValidity())change('assign',{brief:brief.id,price:{minor:price.valueAsNumber,currency:currency.value}},'Assignment saved as a draft.');
        },'primary'));
      }
      if(!item.briefs.length)detail.append(node('p','No unassigned quick briefs. Open Projects to manage scoped work and assignments.'));
    }else detail.append(node('p','Profile and attachments removed.'));
    detail.append(node('h3','Status history'),history,button('Back to queue',()=>search.focus()));
    detail.focus();
  }
  const reset=()=>{search.value='';status.value='all';return list()};
  get('reset').onclick=()=>run(reset);
  get('filter').onclick=status.onchange=()=>run(()=>list());
  search.onkeydown=e=>{if(e.key==='Enter')run(()=>list())};
  run(reset);
})();

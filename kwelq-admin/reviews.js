/* global window,document */
(()=>{
  const get=id=>document.getElementById(id);
  function node(tag,text=''){
    const el=document.createElement(tag);el.textContent=text;return el;
  }
  function button(text,action,style=''){
    const el=node('button',text);el.onclick=action;el.className=style;return el;
  }
  function labelled(title,field){
    const label=node('label',title);label.append(field);return label;
  }
  function option(value,label){
    const el=node('option',label);el.value=value;return el;
  }
  const time=t=>new Date(t).toLocaleString('en-GB');
  const rows=get('rows'),detail=get('detail'),search=get('search'),status=get('status'),
    subject=get('subject'),score=get('score'),message=get('message');
  const site=document.body.dataset.workspace;
  let busy=false;
  async function request(action,args={}){
    const result=await window.moderation({site,action,...args});
    if(!result.ok)throw Error('Unavailable');
    return result.data;
  }
  async function run(action){
    if(busy)return;
    busy=true;
    message.textContent='Loading reviews…';message.dataset.error='false';
    try{await action()}
    catch{
      detail.replaceChildren();rows.replaceChildren();
      message.textContent='Could not complete that action. Check your access and sample text, then reset to reload.';
      message.dataset.error='true';get('reset').focus();
    }finally{busy=false}
  }
  async function list(selected,feedback){
    const filters={search:search.value,status:status.value};
    if(subject.value)filters.subject=subject.value;
    if(score.value)filters.score=Number(score.value);
    const {items,subjects}=await request('list',{filters});
    subject.replaceChildren(option('','All topics'),...Object.entries(subjects).map(([k,v])=>option(k,v)));
    subject.value=filters.subject||'';
    rows.replaceChildren();
    for(const item of items){
      const entry=button(item.display,()=>run(()=>show(item.id)));
      entry.dataset.key=item.id;
      entry.append(node('small',item.title),node('small',item.score+' / 5 · '+item.state));
      rows.append(entry);
    }
    if(!items.length)rows.append(node('p','No matching reviews. Reset the filters or return after a submission.'));
    message.textContent=feedback||items.length+' review'+(items.length===1?'':'s');
    if(items.some(item=>item.id===selected))await show(selected,feedback);
    else{
      detail.replaceChildren(node('h2',site==='agency'?'Agency services':'Store products'),node('p','Select a review to see its original wording and moderation history.'));
      if(selected)get('reset').focus();
    }
  }
  async function show(id,feedback){
    const item=await request('details',{id});
    for(const entry of rows.children)entry.setAttribute('aria-current',String(entry.dataset.key===String(id)));
    const save=(action,args,text)=>run(async()=>{
      await request(action,{id,...args});
      await list(id,text);
    });
    message.textContent=feedback||'Review #'+id;
    detail.replaceChildren(node('h2',item.display),node('small','#'+id+' · '+time(item.created)+' · '+item.state),
      node('h3',item.title),node('strong',item.score+' out of 5 stars'),node('blockquote',item.text));
    if(feedback)detail.append(node('p',feedback));
    detail.append(node('p',item.eligible?'Synthetic experience matches this topic. Consent recorded. No verification badge.':
      'No matching experience evidence. This review cannot appear in the preview.'));
    function editor(action,title,caption,success){
      const input=node('textarea');input.rows=3;input.maxLength=800;input.autocomplete='off';
      input.oninput=()=>input.setCustomValidity('');
      detail.append(labelled(title+' · start with TEST DATA',input),button(caption,()=>{
        if(!/^TEST DATA .{2,790}$/u.test(input.value)||/[<>\p{Cc}\p{Cf}]/u.test(input.value)){
          input.setCustomValidity('Use one line of fictional text starting with TEST DATA and at least two more characters.');
          input.reportValidity();return;
        }
        save(action,{text:input.value},success);
      }));
    }
    if(item.state==='pending'||item.state==='hidden'){
      detail.append(node('h3','Manual approval'));
      const check=node('input');check.type='checkbox';check.required=true;check.disabled=!item.eligible;
      const label=node('label');label.className='check';label.append(check,'I checked the experience, relevance and privacy of this review.');
      const approve=button('Approve review',()=>{
        if(check.reportValidity())save('decide',{decision:{action:'approve',experienceChecked:check.checked,privacyChecked:check.checked}},'Approved for the synthetic preview.');
      },'primary');
      approve.disabled=!item.eligible;
      detail.append(label,approve);
    }
    if(['pending','approved','hidden'].includes(item.state)){
      const hide=item.state==='approved';
      const reason=node('select');reason.required=true;reason.append(option('','Select a reason'));
      for(const [key,label] of Object.entries({privacy:'Private information',spam:'Spam',abuse:'Abuse',irrelevant:'Unrelated feedback',unverified:'Missing evidence',duplicate:'Duplicate'}))
        reason.append(option(key,label));
      detail.append(node('h3',hide?'Remove from view':'Rejection'),labelled('Decision reason',reason),
        button(hide?'Hide review':'Reject review',()=>{
          if(reason.reportValidity())save('decide',{decision:{action:hide?'hide':'reject',reason:reason.value}},hide?'Review hidden.':'Review rejected.');
        },'danger'));
    }
    if(item.response||item.state==='approved'&&item.eligible){
      detail.append(node('h3','Owner response'));
      if(item.response){
        const response=node('p',item.response);response.className='reply';detail.append(response);
      }else editor('respond','Visible with this review. Leave out contact details','Publish sample response','Response added.');
    }
    detail.append(node('h3','Private notes'));
    for(const note of item.notes)detail.append(node('small',time(note.at)+' · '+note.actor),node('p',note.message));
    editor('note','Private owner note','Save private note','Private note saved.');
    const history=node('ol');
    for(const event of item.history)history.append(node('li',time(event.at)+' · '+event.actor+' · '+event.event));
    detail.append(node('h3','Decision history'),history,button('Back to filters',()=>search.focus()));
    detail.focus();
  }
  function reset(){
    search.value='';subject.value='';score.value='';status.value='all';
    return list();
  }
  for(const filter of [status,subject,score])filter.onchange=()=>run(()=>list());
  get('filter').onclick=()=>run(()=>list());
  search.onkeydown=e=>{if(e.key==='Enter')run(()=>list())};
  get('reset').onclick=()=>run(reset);
  window.addEventListener('pagehide',()=>{rows.replaceChildren();detail.replaceChildren();search.value=''});
  run(reset);
})();

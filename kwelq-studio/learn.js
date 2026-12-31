/* global document,window,matchMedia */
const $=s=>document.querySelector(s);
function make(tag,cls,text){
  const n=document.createElement(tag);
  n.className=cls;
  if(text)n.textContent=text;
  return n;
}
function route(site,path){
  return $('footer [data-site="'+site+'"]').href.replace(/\/$/,'')+'/'+path;
}
const guides=[
  ['installation','Installation','install setup server backup requirements'],
  ['configuration','Configuration','payroll item placement jobs settings'],
  ['compatibility','Compatibility','framework qbcore qbox dependencies'],
  ['troubleshooting','Troubleshooting','missing countdown payment spawn'],
  ['versions','Versions & changes','changelog release revision'],
  ['products','Product index','n3x resources'],
  ['products/employment-lb-phone','Employment for LB Phone','jobs payslips duty neon'],
  ['products/devyn-backitems','Devyn Backitems','spawn items clothing']
];
const help=[
  ['orders','Existing orders','payment purchase receipt transaction tebex'],
  ['refunds','Refund enquiries','billing dispute payment tebex'],
  ['delivery','Delivery help','order missing download access purchase'],
  ['products','Product support','setup install server dependency employment backitems'],
  ['agency','Agency enquiries','project services brief'],
  ['contact','Contact options','note help'],
  ['faq','Frequently asked questions','faq'],
  ['knowledge','Knowledge base','guides']
];
function search(parent,field,tray,status,site,modal){
  const articles=site==='docs'?guides:help;
  function update(){
    const query=field.value.trim().toLowerCase();
    const words=query.split(/\s+/).slice(0,12);
    const results=articles.map(([path,title,tags])=>{
      const label=title.toLowerCase();
      const score=words.reduce((v,w)=>v+(label.startsWith(w)?7:label.includes(w)?4:(path+' '+tags).includes(w)?1:-100),0);
      return {title,path,score};
    }).filter(a=>a.score>0).sort((a,b)=>b.score-a.score);
    tray.replaceChildren();
    tray.hidden=!modal&&!query;
    for(const {path,title} of results.slice(0,modal?8:5)){
      const a=make('a','');
      a.href=route(site,path);
      const match=words.find(w=>w&&title.toLowerCase().includes(w));
      if(match){
        const i=title.toLowerCase().indexOf(match);
        a.append(title.slice(0,i),make('mark','',title.slice(i,i+match.length)),title.slice(i+match.length));
      }else a.textContent=title;
      tray.append(a);
    }
    if(!results.length){
      const a=make('a','','No direct match · Browse all '+(site==='docs'?'guides':'help articles')+' →');
      a.href=route(site,site==='docs'?'':'knowledge');tray.append(a);
    }
    status.textContent=tray.hidden?'':!results.length?'No direct match.':tray.childElementCount+' suggestions. Use arrow keys to navigate.';
  }
  field.addEventListener('input',update);
  field.addEventListener('focus',update);
  if(modal){
    parent.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&e.target===field){e.preventDefault();tray.firstElementChild?.click();}
      if(!['ArrowUp','ArrowDown'].includes(e.key))return;
      const items=[field,...tray.children];
      e.preventDefault();
      items[(items.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
    });
  }
}
function palette(){
  const tools=make('div','guide-tools');
  const open=make('button','','Find a guide');
  open.append(make('kbd','',/Mac/.test(window.navigator.platform)?'⌘ K':'Ctrl K'));
  open.setAttribute('aria-keyshortcuts','Control+k Meta+k');
  const theme=make('button','');
  function apply(dark){
    document.body.classList.toggle('dark',dark);
    theme.textContent=dark?'☼  Light':'◐  Dark';
    theme.title='Switch reading theme';
  }
  try{apply(window.localStorage.getItem('kwelq:reading')==='night');}catch{apply(false);}
  theme.onclick=()=>{
    apply(!$('.dark'));
    try{window.localStorage.setItem('kwelq:reading',$('.dark')?'night':'day');}catch{/* session only */}
  };
  tools.append(open,theme);$('.reading').prepend(tools);
  const modal=make('dialog','palette');
  modal.setAttribute('aria-label','Find a guide');
  const field=make('input','');
  field.type='search';field.placeholder='Search guides or topics';
  field.setAttribute('aria-label',field.placeholder);
  const close=make('button','','Close');
  const items=make('div','hits');
  const status=make('span','spoken');status.setAttribute('role','status');
  modal.append(field,close,items,status);document.body.append(modal);
  search(modal,field,items,status,'docs',true);
  open.onclick=()=>{
    if(!modal.showModal){$('.finder input')?.focus();return;}
    modal.showModal();field.focus();field.select();
  };
  close.onclick=()=>modal.close();
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
      e.preventDefault();if(!modal.open)open.click();else field.focus();
    }
  });
  if(window.location.pathname.endsWith('/installation')){
    const list=$('.reading ol');
    if(!list)return;
    list.classList.add('preflight');
    const out=make('p','check-total');out.setAttribute('role','status');
    list.after(out);
    const entries=[...list.children];
    const count=()=>out.textContent=`${list.querySelectorAll(':checked').length} of ${entries.length} checked · This visit only`;
    entries.forEach(li=>{
      const label=make('label','');
      const box=make('input','');box.type='checkbox';box.onchange=count;
      label.append(box,...li.childNodes);li.append(label);
    });
    count();
  }
}
function decision(anchor,technical){
  const block=make('section','decision');
  const header=make('strong','',technical?'What happens in game?':'Where are you stuck?');
  const choices=make('div','issues');
  const answer=make('div','solution');answer.setAttribute('aria-live','polite');
  const cases=technical?[
    ['No countdown','Wait for the first paycheck before changing your payroll settings.','docs','configuration','Check configuration'],
    ['Missing items','Compare the qb-spawn hook and clothing integration with the Backitems instructions.','docs','products/devyn-backitems','Read the guide'],
    ['Version mismatch','Compare the installed revision with the source before reporting a failure.','docs','versions','Find a revision']
  ]:[
    ['Find a receipt','Look for the original Tebex email, including in spam. Keep your receipt private.','support','orders','Check order guidance'],
    ['Missing delivery','Confirm the order status with Tebex before trying another purchase.','support','delivery','Delivery steps'],
    ['Billing','For an existing Tebex purchase, start with the billing provider.','support','refunds','Refund guidance'],
    ['Server setup','Check your framework and required resources against the installation guide.','docs','installation','Open setup checklist']
  ];
  for(const [title,detail,site,path,cta] of cases){
    const btn=make('button','',title);btn.setAttribute('aria-pressed','false');
    btn.onclick=()=>{
      for(const b of choices.children)b.setAttribute('aria-pressed',String(b===btn));
      const next=make('a','',cta+' →');next.href=route(site,path);
      answer.replaceChildren(make('p','',detail),next);
      speak();
    };
    choices.append(btn);
  }
  block.append(header,choices,answer);anchor.after(block);
}
function speak(){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  document.querySelectorAll('.conversation circle').forEach((c,i)=>{
    c.getAnimations().forEach(a=>a.cancel());
    c.animate?.([{translate:'0 0'},{translate:'0 -15px'},{translate:'0 0'}],{duration:440,delay:i*85});
  });
}
export function learn(){
  const docs=!!$('.docs');
  const tray=$('#search-suggestions');
  if(tray)search(tray.parentNode,tray.parentNode.querySelector('input'),tray,tray.nextElementSibling,docs?'docs':'support',false);
  if(docs)palette();
  const path=window.location.pathname;
  if((docs&&path.endsWith('/troubleshooting'))||(!docs&&path.endsWith('/orders'))){
    decision($('.copy .lead')||$('.copy h1')||$('h1'),docs);
  }
  if($('.conversation')){
    decision($('.tint'),false);
    $('.conversation').addEventListener('pointerenter',speak);
    $('.help input').addEventListener('input',speak);
    $('.paths').addEventListener('selection',speak);
  }
}
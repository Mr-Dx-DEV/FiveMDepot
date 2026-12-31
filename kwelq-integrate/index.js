/* global document,window,location,fetch */
(()=>{
const el=(name,text,cls)=>{const x=document.createElement(name);if(text)x.textContent=text;if(cls)x.className=cls;return x};
const nav=document.querySelector('nav'),main=document.querySelector('main');
const pages=['Overview','Gallery','Motion','Administration','Tebex','GitHub','Community','Performance','Assurance','Readiness'];
const jump=(title,url,cls)=>{const a=el('a',title,cls);a.href=url;if(!url.startsWith('#')){a.target='_blank';a.rel='noopener noreferrer'}return a};
const links=(...items)=>{const d=el('div','','links');for(const item of items)d.append(jump(...item));return d};
const action=(text,fn)=>{const b=el('button',text);b.onclick=fn;return b};
const intro=(title,desc,area=main)=>area.append(el('h1',title),el('p',desc,'intro'));
const line=(name,content,tag)=>{const row=el('div','','line'),left=el('div');left.append(el('b',name));if(tag)left.append(el('br'),el('span',tag,'status'+(tag==='Local review'?' ready':'')));row.append(left,typeof content==='string'?el('p',content):content);main.append(row)};
const root='http://127.0.0.1:8841/',sites={agency:'Kwelq Agency',store:'N3X Store',docs:'Documentation',support:'Support'};
const filters=(all,group,render,mode=false)=>{
 const bar=el('div','','filter'),query=el('input'),count=el('small'),grouping=el('select'),view=el('select'),panel=el('div');
 query.type='search';query.placeholder='Search this collection';query.setAttribute('aria-label',query.placeholder);
 const choices=(ctl,name,opts)=>{ctl.setAttribute('aria-label',name);for(const label of opts)ctl.append(el('option',label))};
 choices(grouping,'Filter',['All',...new Set(all.map(group))]);choices(view,'Device',['Desktop','Mobile']);
 count.setAttribute('role','status');bar.append(query,grouping);if(mode)bar.append(view);bar.append(action('Reset',()=>{grouping.selectedIndex=0;query.value='';update()}));main.append(bar,count,panel);
 function update(){const selected=all.filter(r=>(!grouping.selectedIndex||group(r)===grouping.value)&&JSON.stringify(r).toLowerCase().includes(query.value.trim().toLowerCase()));count.textContent=selected.length+' of '+all.length+' results';panel.replaceChildren();if(selected.length)render(panel,selected,view.value.toLowerCase());else panel.append(el('p','No matches. Reset the filters to start again.'))}
 query.oninput=grouping.onchange=view.onchange=update;update();
};
const table=(parent,fields,all)=>{
 const wrap=el('div','','scroll'),grid=el('table'),head=el('tr');wrap.tabIndex=0;
 for(const title of Object.values(fields))head.append(el('th',title));grid.append(head);
 for(const row of all){const tr=el('tr');for(const k of Object.keys(fields))tr.append(el('td',String(row[k]??'—')));grid.append(tr)}wrap.append(grid);parent.append(wrap)
};
function gallery(data){
 intro('Route gallery','Inspect the complete local page at desktop or phone width. Search by path, title or planned hostname. All previews block indexing.');
 filters(data.routes,r=>sites[r.route.split('/')[0]],(panel,all,mode)=>{
 panel.className='gallery '+mode;
 for(const r of all){
 const path='/acceptance/'+mode+'/'+String(r.index).padStart(3,'0')+'.webp';
 const card=action('',()=>{const dialog=el('dialog','',mode),bar=el('div','','cap'),image=el('img');image.src=path;image.alt=r.title;bar.append(action('Close',()=>dialog.close()),el('b',r.title),jump('Open preview ↗',root+r.route));dialog.append(bar,image);dialog.setAttribute('aria-label',r.title);dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal()});
 card.className='shot';const img=el('img');img.loading='lazy';img.alt='';img.src=path;
 const caption=el('span');caption.append(el('strong',r.title),el('small',r.canonical||r.route+' · local search'));caption.className='caption';card.append(img,caption);panel.append(card);
 }
 },true);
}
function render(data){
 const section=pages.find(x=>x===location.hash.slice(1))||'Overview';
 for(const a of nav.children){if(a.hash==='#'+section)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
 main.replaceChildren();window.scrollTo(0,0);
 if(section==='Overview'){
 const top=el('div','','feature');top.append(el('div','KM02H   /   19 DEC 2026   /   OWNER ONLY','label'));
 intro('Ecosystem review','Four sites, one private workspace. Inspect the candidate and its remaining launch requirements.',top);
 top.append(links(['Browse '+data.routes.length+' routes','#Gallery'],['Review decisions','#Readiness','hot']));main.append(top);
 main.append(el('h2','Managed websites'));
 for(const [k,v] of Object.entries(sites))line(v,links(['Open website ↗',root+k+'/'],['Assistant',root+k+'/?assistant=open'],['Manage','/#'+k+'/home'],['Social image',root+k+'/social.png']));
 main.append(el('h2','Catalogue boundaries'));line('GitHub selection','72 public owner decisions. Two existing pins are counted within retained selections. Keep all private repositories out of the website.');
 line('Community directory','52 active links · 89 pending · 3 duplicates · 12 rejected. Frozen local evidence, no live refresh.');
 line('Tebex','29 known packages. Current Creator inventory remains unconfirmed. MP34B HOLD continues.');
 main.append(links(['Owner review checklist','#Readiness'],['Administration','#Administration'],['Test results','#Assurance']));
 }else if(section==='Gallery')gallery(data);
 else if(section==='Administration'){
 intro('Administration','Open a workspace in another tab. The current owner session is required. Keep review evidence private.');
 for(const [k,v] of Object.entries(data.admin))line(sites[k],links(...v));
 main.append(el('h2','Visual editor coverage'));table(main,{kind:'Component',count:'Recorded occurrences',scope:'Validation'},data.kinds);
 line('Fixed controls','Controller logic, form processing, icon paths, security copy, commerce routing, legal constraints and portions of generated search and dialog text stay in code.');
 }else if(section==='Motion'){
 intro('Motion library','KM02H desktop and phone interactions, followed by the earlier private recordings. Playback stays on this device.');
 main.append(links(['Try simulated voice',root+'support/?assistant=voice'],['N3X motion',root+'store/'],['Manage assistants','/#store/assistant']));
 const grid=el('div','','films');main.append(grid);
 for(const [file,name] of Object.entries({'ecosystem-desktop':'KM02H · Products, comparison and search','ecosystem-mobile':'KM02H · Mobile filters and voice','guide-desktop':'KM02G · Assistant desktop','guide-mobile':'KM02G · Mobile and silent voice',editor:'KM02F.2 · Visual editor',queue:'KM02F.2 · Review queue',product:'KM02F · Product management',theme:'KM02F · Themes',visibility:'KM02F · Visibility',mobile:'KM02F · Mobile administration'})){
 const card=el('article'),video=el('video');video.controls=true;video.muted=true;video.preload='none';video.src=(file.startsWith('ecosystem-')?'/acceptance/':'/evidence/')+file+'.mp4';video.setAttribute('aria-label',name);card.append(el('h3',name),video);grid.append(card)}
 }else if(['Tebex','GitHub','Community'].includes(section)){
 const [rows,fields,desc,filter]=section==='Tebex'?[data.packages,{title:'Package',id:'Tebex ID',category:'Category',price:'Recorded price',framework:'Compatibility',media:'Image refs',needs:'Specific checks'},'Original prices and IDs. All 29 require current availability, licensing, mapping, delivery and revocation confirmation. Image references do not establish media rights.','category']:section==='GitHub'?[data.owners,{name:'Repository',id:'ID',site:'Owner decision',status:'Disposition',credit:'Credit',license:'Licence',placement:'Placement note',needs:'Missing evidence or condition'},'72 public records reconciled by ID. Historical rights and authorship review only. No new publication.','status']:[data.community,{name:'Repository',id:'ID',games:'Games',category:'Category',status:'Status',license:'Licence',checked:'Checked',needs:'Reason or next step'},'External projects stay separate. No hosting, redistribution or code-safety endorsement.','status'];
 intro(section,desc);
 if(section==='Tebex')main.append(links(['Blank CSV','/acceptance/tebex.csv'],['Private import','/studio#imports'],['Reconciliation','/#store/tebex']));
 if(section==='Community')main.append(links(['Open directory',root+'store/free'],['Review queue','/#store/community']));
 filters(rows,x=>x[filter],(panel,set)=>table(panel,fields,set));
 }else if(section==='Performance'){
 intro('Laboratory performance','Local Chrome homepages. Interaction shows the longest recorded Event Timing duration during open and minimize, not field INP. The constrained phone uses 4× CPU throttling with simulated device hints.');
 table(main,{site:'Site',kind:'Profile',lcp:'LCP ms',cls:'CLS',event:'Interaction ms',fps:'rAF/s',long:'Long tasks',kb:'KiB'},data.perf);
 line('Targets','LCP ≤ 2,500 ms · CLS ≤ 0.1 · interaction ≤ 200 ms. Headless frame sampling does not demonstrate sustained 60 fps. Zero event duration would mean no qualifying sample.');
 }else if(section==='Assurance'||section==='Readiness'){
 intro(section,section==='Readiness'?'Local evidence only. No launch action is authorized.':'Checks and limitations for this snapshot. Results exclude live services.');
 for(const row of section==='Readiness'?data.decisions:data.checks)line(...row);
 if(section==='Readiness'){main.append(el('h2','Owner checklist'));for(const [key,v] of data.actions)line(key,v)}
 }
 main.focus({preventScroll:true});
}
for(const [i,name] of pages.entries()){const a=jump(name,'#'+name);a.prepend(el('span',String(i+1).padStart(2,'0')));nav.append(a)}
fetch('/acceptance/report.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{render(data);window.addEventListener('hashchange',()=>render(data))}).catch(()=>{main.replaceChildren(el('p','Review unavailable. Unlock the owner workspace and reload.'))});
})();

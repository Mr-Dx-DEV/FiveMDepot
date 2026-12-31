/* global window,document */
import {n,btn,api,box,toast,a,p,spread,small,stack,row,pill,origin,field,input,select,dialog,pair,note} from './ui.js';
const url='/api/community';
export async function community({main}){
 const mount=n('div','community-admin',p('Reading local catalogue…'));main.append(mount);
 let data,selected=new Set(),page=0;
 const filter={game:'',category:'',state:'',search:''};
 const refresh=async()=>{
  data=await api(url);
  if(mount.isConnected)draw();
 };
 const act=async(op,props={},confirm='')=>{
  if(confirm&&!window.confirm(confirm))return;
  await api(url,{op,v:data.v,...props,confirm:!!confirm});
  document.querySelector('dialog[open]')?.close();
  selected.clear();await refresh();toast('Directory · '+op+' recorded');
 };
 const action=(caption,op,ids,confirm)=>btn(caption,()=>act(op,{ids},confirm));
 const heading=(title,sub)=>stack(n('strong','',title),small(sub));
 function editProfile(r){
  const game=input('Permanent slug',r?.game),name=input('Game name',r?.name),order=input('Order',String(r?.order??data.profiles.length),'number');
  game.disabled=!!r;
  const enabled=input('Enable collection',r?.enabled??false,'checkbox');
  const queries=input('Discovery queries',r?.queries.join('\n')||'','area');
  queries.rows=6;
  dialog(r?'Game profile':'New game',field('Game name',name),field('Permanent slug',game),field('Order',order),
   field('Enable when eligible',enabled),field('Category | search phrase or topic',queries),
   small('One per line, for example Mods|topic:factorio-mod. Use a separate line for each alias. Apply a new search to discover additions.'),
   btn('Save profile',()=>act('profile',{profile:{game:game.value.trim(),name:name.value.trim(),enabled:enabled.checked,order:Number(order.value),queries:queries.value.trim().split('\n').filter(Boolean).map(x=>x.split('|').map(y=>y.trim()).join('|'))}}),'primary'));
 }
 function inspect(r){
  const summary=input('Directory summary',r.decision.summary||r.summary||'','area');summary.rows=4;
  const actions=row(),ids=[r.id];
  const add=(t,o,c)=>actions.append(action(t,o,ids,c));
  if(r.allowed)add('Approve','approve','Confirm free availability, project scope, licence and compatibility for this revision?');
  if(r.state!=='rejected')add('Reject','reject','Keep this external project excluded across refreshes?');
  if(r.state==='hidden')add('Restore','restore');else if(r.state!=='rejected')add('Hide','hide');
  if(r.active)add(r.featured?'Remove feature':'Feature',r.featured?'unfeature':'feature');
  if(r.pin||r.decision.pin)add('Unpin','unpin');else if(r.allowed&&r.head)add('Pin revision','pin');
  if(!r.blocked)add('Recheck','recheck','Request public GitHub metadata only and stage a comparison?');
  const body=stack(heading(r.name,'GitHub #'+r.id+' · '+r.state),p(r.why),
   small('Source · '+(r.upstream||r.name)+' · '+(r.license||'License unresolved')),small('Last push · '+(r.updated||'Unknown')),
   small('README indicators · '+(r.signals?.join(', ')||'Unavailable')),small('Head · '+(r.head||'Unknown')),
   r.decision.pin?note('Pin · '+r.decision.pin+' · changes are withheld until reviewed.'):null,
   small('Discovered via '+r.matches.map(m=>[m.game,m.category,m.via].join(' / ')).join(', ')),
   r.active?a('Open local detail',origin+'/store/free/resource/'+r.id):null,
   field('Short editorial summary',summary),btn('Save summary',()=>act('edit',{ids,summary:summary.value})),actions);
  dialog('Project inspection',body);
 }
 function review(){
  const changes=data.changes;
  const root=stack();
  if(!changes)return;
  for(const [key,items] of Object.entries(changes)){
   root.append(n('strong','',key+' · '+items.length));
   for(const id of items){
    const record=data.preview.find(r=>r.id===id);
    root.append(small((record?.name||id)+' · '+(record?.state||'Missing')+' · '+(record?.why||'Check prior snapshot')));
   }
  }
  if(!data.running&&Object.values(changes).some(a=>a.length))root.append(btn('Apply staged catalogue',()=>act('apply',{stamp:data.stamp},'Replace the local directory with this snapshot? Prior visibility decisions persist.'),'primary'));
  dialog('Refresh comparison',root);
 }
 function draw(){
  const {items,profiles,changes,job,running}=data;
  const gameList=profiles.slice().sort((a,b)=>a.order-b.order);
  const tools=n('details','community-tools',n('summary','','Game profiles & search aliases'),
   row(...gameList.map(r=>btn((r.enabled?'':'Off · ')+r.name,()=>editProfile(r))),btn('Add game',()=>editProfile(null),'primary')));
  const sync=n('details','community-tools',n('summary','','Discovery & update history'),
   p(job?.reason||job?.step||'No discovery yet'),small('Last import · '+(data.completed||'None')+' · Scheduled refresh off'),
   p('Requests run on the local operator. All changes are staged for comparison. No GitHub writes.'),
   row(running?null:btn('Refresh discovery',()=>act('refresh',{},'Run a bounded public GitHub search and stage the results?')),
    job?.pending&&!running?btn('Resume cursor',()=>act('resume',{},'Resume the interrupted scan?')):null,
    btn('Check status',refresh),changes?btn('Preview changes',review):null,
    data.backup?btn('Restore snapshot',()=>act('recover',{},'Restore the previous local catalogue?')):null),
   p('Requests in last job · '+(job?.requests??0)+' · failures '+(job?.failures.length??0)),
   ...(job?.failures||[]).map(x=>small(x.label+' · HTTP '+x.status)),
   ...data.runs.slice(0,6).map(x=>small('Scan · '+x.completed+' · '+x.requests+' API calls · '+x.done+' IDs')),
   ...data.history.slice(0,15).map(x=>small(x.at+' · '+x.op+' · '+x.targets.join(', '))));
  const reports=n('details','community-tools',n('summary','','Game inventory & verified destinations'),
   p('Projects can support more than one game. The final row counts each ID once.'),
   ...data.totals.map(r=>spread(n('strong','',r.name),small(r.found+' found · '+r.eligible+' eligible · '+r.imported+' imported · '+r.duplicate+' duplicates · '+r.rejected+' rejected · '+r.pending+' pending · '+r.hidden+' hidden'))),
   ...items.filter(r=>r.active).map(r=>spread(small(r.name+' · '+r.checked.slice(0,10)),a(r.tag?'GitHub release ↗':'GitHub repository ↗',r.url))));
  const search=input('Find projects',filter.search,'search');search.placeholder='Search projects or IDs';
  const results=stack();
  const bulk=stack();
  const options=(k,title,choices)=>select(title,[['',title],...choices],filter[k],value=>{filter[k]=value;page=0;selected.clear();list()});
  const filters=n('div','community-filters',search,
   options('game','All games',gameList.map(r=>[r.game,r.name])),
   options('category','All categories',[...new Set(items.flatMap(r=>r.category?[r.category]:r.matches.map(m=>m.category)))].sort()),
   options('state','All statuses',['eligible','pending','rejected','duplicate','hidden','featured']));
  function selectedActions(){
   const ids=[...selected];
   bulk.replaceChildren(...(ids.length?[row(pill(ids.length+' selected'),action('Hide selected','hide',ids),action('Restore selected','restore',ids),btn('Clear',()=>{selected.clear();list()}))]:[]));
  }
  function list(){
   const filtered=items.filter(r=>(!filter.game||r.games.includes(filter.game))&&(!filter.category||(r.category?r.category===filter.category:r.matches.some(x=>x.category===filter.category)))&&
    (!filter.state||r.state===filter.state||filter.state==='featured'&&r.featured)&&
    (r.name+' '+r.id+' '+(r.summary||'')).toLowerCase().includes(filter.search.toLowerCase()))
    .sort((a,b)=>(b.stars??-1)-(a.stars??-1));
   const size=12,max=Math.max(0,Math.ceil(filtered.length/size)-1);page=Math.min(page,max);
   const part=filtered.slice(page*size,page*size+size);
   const controls=row(page>0?btn('Previous',()=>{page--;list()}):null,small((page+1)+' / '+(max+1)),page<max?btn('Next',()=>{page++;list()}):null);
   results.replaceChildren(spread(n('strong','',filtered.length+' results'),controls));
   if(!part.length)results.append(p('No repositories match these filters.'));
   if(part.length)results.append(row(btn('Select page',()=>{part.forEach(r=>selected.add(r.id));list()})));
   for(const r of part){
    const check=input('Select '+r.name,selected.has(r.id),'checkbox');
    check.onchange=()=>{if(check.checked)selected.add(r.id);else selected.delete(r.id);selectedActions()};
    results.append(n('div','community-item',check,heading(r.name,(r.category||r.matches[0].category)+' · '+r.games.join(', ')+' · '+(r.license||'No licence identified')),
     heading((r.stars==null?'—':'★ '+r.stars)+(r.featured?' · Featured':''),r.why),pill(r.active?'Imported':r.state,r.active),btn('Inspect',()=>inspect(r))));
   }
   selectedActions();
  }
  search.oninput=()=>{filter.search=search.value;page=0;selected.clear();list()};
  const imported=items.filter(r=>r.active).length;
  mount.replaceChildren(spread(n('h1','','Community directory'),a('View directory ↗',origin+'/store/free','btn')),
   n('div','community-kpis',pair('External IDs',items.length),pair('Imported',imported),pair('In review',items.filter(r=>r.state==='pending').length),pair('Duplicates',items.filter(r=>r.state==='duplicate').length)),
   box('External community resources',p('Separate from owner selections and paid products. Public GitHub links only.'),tools,sync,reports),
   box('Repository queue',filters,bulk,results));
  list();
 }
 try{await refresh()}catch{mount.replaceChildren(note('Could not load the local directory. Check your session.'))}
}

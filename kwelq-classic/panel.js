import {n,btn,api,box,toast,a,auth,p,spread,small,stack,row,pill,origin} from './ui.js';
export function storeTools(c,page){
 const {db,main}=c;
 const allowed=['Owner','Administrator'].includes(auth.role);
 const capable=allowed||auth.role==='Store Manager';
 if(page==='themes'&&allowed){
  const current=db.look.classic;
  main.append(box('Storefront preset',spread(stack(n('strong','',current?'N3X Classic Motion':'KM02F original'),small('Store only · refresh the storefront to see the change.')),
  btn(current?'Restore KM02F':'Use N3X Classic Motion',async()=>{
   await api('/api/look',{classic:!current,v:db.look.v});await c.reload();toast('Storefront preset switched');
  },'primary')),row(a('View store ↗',origin+'/store/'),a('FiveM collection ↗',origin+'/store/games/fivem'))));
 }
 if(page==='games'&&capable){
  main.append(n('h1','','Games & hosting'));
  const games=db.records.filter(r=>r.kind==='Game'&&r.id.startsWith('game-'));
  const save=async(r,patch)=>{
   await c.command({op:'save',id:r.id,v:r.v,kind:'Game',data:{...r.data,...patch},status:'Published',confirm:true});
   await c.reload();
  };
  const move=async(index,step)=>{
   const next=[...games];next.splice(index+step,0,...next.splice(index,1));
   await c.command({op:'batch',confirm:true,items:next.map(({id,v},i)=>({id,v,order:i+1}))});await c.reload();
  };
  main.append(box('Game collections',p('Only enabled games with verified resources appear. The storefront shows a game selector when at least two qualify.'),
   ...games.map((r,i)=>spread(stack(n('strong','',r.data.title),small(r.id==='game-fivem'?'FiveM · linked to approved pins':'Hidden · no verified products')),
    row(pill(r.data.enabled?'Enabled':'Disabled',r.data.enabled),btn(r.data.enabled?'Disable '+r.data.title:'Enable '+r.data.title,()=>save(r,{enabled:!r.data.enabled})),
    i?btn('Move up',()=>move(i,-1)):null,i+1<games.length?btn('Move down',()=>move(i,1)):null)))),
   box('Hosting · disabled',p('Private planning only. The /hosting path is reserved. No plans, providers or billing are active.'),
    row(a('View plans',c.href('content/Hosting plan'),'btn'),a('Draft a plan',c.href('create/Hosting plan'),'btn primary'))));
 }
 if(page==='classic'&&auth.role==='Owner'){
  main.append(n('h1','','Classic Motion review'),p('Local captures · identical viewport sizes. Select an image for full resolution.'));
  for(const [tag,name] of [['home1366','Storefront · desktop'],['home390','Storefront · phone'],['fivem1366','FiveM · desktop'],['fivem390','FiveM · phone']]){
   main.append(box(name,n('div','split',...['before','after'].map((value,i)=>{
    const src='/classic-review/'+value+'-'+tag+'.png',img=n('img','demo');img.src=src;img.alt=name+' · '+value;img.loading='lazy';return stack(n('strong','',i?'N3X Classic Motion':'KM02F'),a(img,src));
   }))));
  }
  const video=n('video','demo');video.controls=true;video.preload='none';video.src='/classic-review/motion.mp4';video.setAttribute('aria-label','Showcase and code demonstration');
  main.append(box('Motion study · silent',video));
 }
}
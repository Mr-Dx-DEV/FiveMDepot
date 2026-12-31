import {z} from 'zod';
import {totals} from './totals.mjs';
import {existsSync} from 'node:fs';
import {inventory,diff,visible} from './policy.mjs';
import {root,prefs,read,save,date} from './io.mjs';
import {discover} from './discover.mjs';
const empty={items:{},blocked:[]};
export const snapshot=()=>read('catalogue',empty);
const id=z.string().regex(/^[1-9]\d{0,15}$/);
const text=z.string().trim().min(2).max(320).regex(/^[^<>\p{Cc}\u202a-\u202e\u2066-\u2069]+$/u);
const profile=z.strictObject({game:z.string().regex(/^[a-z][a-z0-9-]{1,35}$/).refine(g=>!['hosting','resource','admin','constructor','prototype'].includes(g)),
 name:z.string().trim().regex(/^[\p{L}\p{N} .+-]{2,44}$/u),enabled:z.boolean(),order:z.int().min(0).max(9999),
 queries:z.array(z.string().trim().regex(/^[\p{L}\p{N} .+-]{2,44}\|(?:topic:)?[\p{L}\p{N} ".+_-]{2,72}$/u)).min(1).max(16)});
const command=z.strictObject({op:z.enum(['profile','refresh','resume','apply','recover','recheck','edit','approve','hide','restore','reject','feature','unfeature','pin','unpin']),
 v:z.int().nonnegative(),ids:z.array(id).min(1).max(250).optional(),profile:profile.optional(),summary:text.optional(),confirm:z.boolean().optional(),stamp:z.string().optional()});
export const canManage=s=>s?.role==='Owner'&&s.sites.includes('store');
export function change(config,input,snap){
 const q=command.parse(input);
 if(q.v!==config.v)throw Error('Stale directory');
 const next=JSON.parse(JSON.stringify(config));
 if(q.op==='profile'){
  const p=profile.parse(q.profile);
  const index=next.profiles.findIndex(x=>x.game===p.game);
  if(index===-1&&next.profiles.length>=250)throw Error('Profile limit');
  next.profiles.splice(index===-1?next.profiles.length:index,1,p);
 }else{
  const items=new Map(inventory(snap,config).map(x=>[x.id,x]));
  if(!q.ids||q.op==='reject'&&!q.confirm)throw Error('Confirm selection');
  for(const id of q.ids){
   const r=items.get(id);
   if(!r)throw Error('Unknown resource');
   const d=next.decisions[id]??={};
   switch(q.op){
    case 'hide':if(!['rejected','hidden'].includes(d.status)){d.prior=d.status==='approved'?'approved':'';d.status='hidden'}break;
    case 'restore':if(d.status==='hidden')d.status=d.prior||'';break;
    case 'reject':d.status='rejected';d.featured=false;break;
    case 'approve':if(!r.allowed||!q.confirm)throw Error('Evidence required');d.status='approved';d.head=r.head;break;
    case 'unfeature':d.featured=false;break;
    case 'feature':if(!r.active)throw Error('Ineligible');d.featured=true;break;
    case 'pin':if(!r.head||!r.allowed)throw Error('Revision unavailable');d.pin=r.head;d.pinnedTag=r.tag||'';break;
    case 'unpin':delete d.pin;delete d.pinnedTag;break;
    case 'edit':d.summary=text.parse(q.summary);break;
    default:throw Error('Unexpected command');
   }
  }
 }
 return next;
}
export function activeDirectory(test=false){
 const config=prefs(test);
 return {profiles:config.profiles,rows:visible(inventory(snapshot(),config))};
}
export function state(test=false){
 const config=prefs(test),snap=snapshot(),stage=read('preview'),job=read('cursor');
 const items=inventory(snap,config);
 return {...config,items,totals:totals(items,config.profiles),stamp:stage?.job.completed,changes:stage?diff(snap,stage):null,
  running:existsSync(root+'running'),job,runs:read('runs',[]),completed:snap.job?.completed,backup:!!read('last-good'),preview:stage?inventory(stage,config).map(({id,name,state,why,stars})=>({id,name,state,why,stars})):[]};
}
export function applySnapshot(stamp,recover=false){
 const next=read(recover?'last-good':'preview'),last=snapshot();
 if(!next?.job.completed||!Object.keys(next.items).length||(!recover&&next.job.completed!==stamp)||existsSync(root+'running'))throw Error('Refresh not ready');
 if(Object.keys(last.items).length)save('last-good',last);
 save('catalogue',next);
}
export function manage(s,input,test=false){
 if(!canManage(s))throw Error('Owner required');
 const q=command.parse(input),config=prefs(test);
 if(config.v!==q.v)throw Error('Stale change');
 let next=config;
 if(['apply','recover','refresh','resume','recheck'].includes(q.op)){
  if(test||!q.confirm||existsSync(root+'running'))throw Error('Unavailable');
  if(q.op==='apply'||q.op==='recover')applySnapshot(q.stamp,q.op==='recover');
  else{
   const cursor=read('cursor');
   if(cursor?.pending&&cursor.reason?.startsWith('Access denied')||Date.parse(cursor?.next)>Date.now())throw Error('Source on hold');
   const only=q.op==='recheck'?q.ids:[];
   if(!only||only.some(id=>!Object.hasOwn(snapshot().items,id)))throw Error('Unknown resource');
   discover({only,refresh:q.op!=='resume',budget:790}).catch(()=>save('error',{when:date(),message:'Discovery stopped. Inspect the cursor and prior snapshot.'}));
  }
 }else next=change(config,q,snapshot());
 next.v++;
 next.history.unshift({at:date(),op:q.op,targets:q.ids||[q.profile?.game||'directory']});
 next.history=next.history.slice(0,250);
 save(test?'qa-controls':'controls',next);
 return {v:next.v};
}

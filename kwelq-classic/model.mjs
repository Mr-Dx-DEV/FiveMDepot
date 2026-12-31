// Stable membership is independent of ownership placement and pricing.
import {freeResources} from '../storefront-local/free.ts';
import {active} from '../kwelq-admin/schema.mjs';
export const games=['FiveM','RedM','Minecraft','Rust','ARK','Other games'];
export const key=name=>name.toLowerCase().replaceAll(' ','-');
export const memberships=freeResources.map(r=>({
 game:'fivem',resource:r.slug,platform:'Cfx.re',frameworks:r.compatibility.split(' or '),
 verifiedRevision:r.revision
}));
export const resources=freeResources.map(r=>({
 slug:r.slug,assetType:'scripts',licence:r.licence,provider:'GitHub',visibility:'approved',
 revision:r.revision,release:r.release||null,title:r.title
}));
export function collections(records,hidden,links=memberships,items=resources){
 return records.filter(r=>r.kind==='Game'&&r.id.startsWith('game-')&&active(r))
  .sort((a,b)=>Number(a.data.order)-Number(b.data.order))
  .map(r=>{
   const game=r.id.slice(5);
   const matches=items.filter(p=>p.visibility==='approved'&&!hidden.has('/store/resources/'+p.slug)&&links.some(l=>l.game===game&&l.resource===p.slug&&l.verifiedRevision===p.revision&&l.frameworks.length&&l.platform));
   return {game,items:matches,title:r.data.title};
  }).filter(c=>c.items.length>0);
}
export const hostingFields={
 plan:['Service family',['VPS','Game hosting'],'VPS'],region:['Region'],cpu:['CPU'],ram:['RAM'],disk:['Storage'],transfer:['Transfer'],os:['Operating system'],
 interval:['Billing interval',['Monthly','Quarterly','Annually'],'Monthly'],currency:['Currency','text','USD'],
 availability:['Availability',['Unavailable','Internal review'],'Unavailable']
};
export const reserved='/hosting';

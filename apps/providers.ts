import { z } from 'zod';

// Offline release policy. No HTTP input, provider discovery, activation switch
// or payment creation. Classification and permission to sell are separate.
const ref=z.string().regex(/^[a-zA-Z0-9_-]{3,80}$/);
const id=z.string().regex(/^[a-z0-9-]{2,90}$/);
const price={cents:z.int().positive(),currency:z.literal('USD')};
const paid=z.discriminatedUnion('provider',[
  z.strictObject({id,provider:z.literal('stripe'),scope:z.enum(['service','software','saas','subscription','independent-digital']),...price}),
  z.strictObject({id,provider:z.literal('tebex'),scope:z.enum(['designated','cfx']),packageId:z.string().regex(/^[1-9][0-9]{0,15}$/),...price}),
]);
const pinned=z.strictObject({id,provider:z.enum(['stripe','tebex']),destination:z.string().max(240)});
const approval=z.strictObject({
  item:paid, seller:ref, rights:ref, eligibility:ref, policies:ref, delivery:ref, owner:ref, reviewer:ref,
  destination:z.string().max(240), expires:z.iso.datetime(),
});
export type PaidItem=z.infer<typeof paid>;
export type Classification='stripe'|'tebex'|'free'|'unavailable';
type Pin=z.infer<typeof pinned>;

// The pin set must be independently reviewed and versioned alongside the item.
// Empty arrays in this candidate. Never derive URLs from product or package IDs.
export function reviewedDestination(item:unknown,records:readonly unknown[],pins:readonly Pin[],now:number):string|null {
  const checked=paid.safeParse(item);
  const reviews=z.array(approval).safeParse(records);
  if(!z.array(pinned).safeParse(pins).success||!checked.success||!reviews.success||!Number.isFinite(now)) return null;
  const p=checked.data;
  const matching=reviews.data.filter(r=>r.item.id===p.id);
  const record=matching[0];
  if(!record||matching.length!==1||JSON.stringify(p)!==JSON.stringify(record.item)||
    Date.parse(record.expires)<=now||record.owner===record.reviewer) return null;
  const href=record.destination;
  if(Object.hasOwn(freeRoutes,p.id)||p.id==='games'||p.id==='services-games'||
    reviews.data.filter(r=>r.destination===href).length!==1) return null;
  const selected=pins.filter(v=>v.id===p.id||v.destination===href);
  const pin=selected[0];
  if(!pin||selected.length!==1||pin.id!==p.id||pin.provider!==p.provider||pin.destination!==href) return null;
  if(p.provider==='tebex'){
    if((p.scope==='designated'||/^n3x-\d+$/.test(p.id))&&p.id!=='n3x-'+p.packageId) return null;
    const match=/^https:\/\/n3x\.tebex\.io\/package\/([1-9][0-9]*)$/.exec(href);
    return match?.[1]===p.packageId?href:null;
  }
  if(/^n3x-\d+$/.test(p.id)) return null;
  return /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+$/.test(href)?href:null;
}

export const serviceRoutes = {
  ai:{provider:'unavailable',intended:'stripe'},
  web:{provider:'unavailable',intended:'stripe'},
  cloud:{provider:'unavailable',intended:'stripe'},
  automation:{provider:'unavailable',intended:'stripe'},
  games:{provider:'unavailable',intended:'scope-review'},
  consulting:{provider:'unavailable',intended:'stripe'},
} as const;
export const freeRoutes = {
  'employment-lb-phone':'free', 'devyn-backitems':'free',
} as const;

// A separate release must supply every paid classification, evidence and pin.
// Agency proposals do not create payment links. No purchase is enabled here.
const releases:readonly PaidItem[]=[];
const approvals:readonly unknown[]=[];
const destinations:readonly Pin[]=[];
export function routeFor(id:string):{provider:Classification,href:string|null} {
  if(Object.hasOwn(freeRoutes,id)) return {provider:'free',href:null};
  const items=releases.filter(p=>p.id===id);
  if(items.length===1&&!Object.hasOwn(serviceRoutes,id)){
    const item=items[0]!;
    const href=reviewedDestination(item,approvals,destinations,Date.now());
    if(href) return {provider:item.provider,href};
  }
  return {provider:'unavailable',href:null};
}

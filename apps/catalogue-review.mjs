// Local only. The public dependency allowlist excludes this file and its input.
import { drafts } from '../storefront-local/catalogue.ts';
import inventory from '../storefront-local/inventory.json' with {type:'json'};
import {freeResources} from '../storefront-local/free.ts';
import { sha } from './asset-policy.mjs';

const tuples='05e26efa741f7ee05e64eaeda7625a3d97d3a33a50141acfb30e75e72ef3cc78';
export function packageRoutes(input=inventory) {
  const rows=drafts(input);
  const records=input.categories.flatMap(g=>g.products);
  const digest=sha(records.map(p=>[p.packageId,p.priceCents,p.currency].join(':')).sort().join(','));
  if(records.length!==29||digest!==tuples) throw Error('Review changed package assignments');
  return records.map((p,i)=>{
    if(!p.url||p.url!=='https://n3x.tebex.io/package/'+p.packageId) throw Error('Review package destination');
    return {
      id:rows[i].slug,packageId:p.packageId,scope:'designated',provider:'tebex',
      cents:p.priceCents,currency:p.currency,availability:'unavailable',href:null
    };
  });
}
export function reviewItems(){
  const routes=packageRoutes();
  return drafts(inventory).map((row,i)=>({...row,assigned:routes[i].provider}));
}

// Project only catalogue facts. No provider destinations, media or ability to sell.
export function reviewRecords(){
  const packages=packageRoutes();
  const paid=drafts(inventory).map((row,i)=>({
    path:'/products/'+row.slug,title:row.title,description:row.description,
    compatibility:row.compatibility,category:row.category,cents:packages[i].cents,
    source:'Tebex · Recorded '+row.observed,notice:row.issue??'Ownership and distribution rights need review.'
  }));
  const free=freeResources.map(row=>({
    path:'/resources/'+row.slug,title:row.title,description:row.description,
    compatibility:row.compatibility,category:'scripts',cents:null,
    source:row.upstream?'Community fork · Upstream '+row.upstream:'Third-party resource · '+row.credit,
    licence:row.licence,requirements:row.requirements,notice:row.note,
    revision:row.release??row.revision.slice(0,12)
  }));
  return [...free,...paid];
}

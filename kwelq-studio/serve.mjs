import {local} from '../apps/local.mjs';
import {version} from './build.mjs';
import {reviewItems} from '../apps/catalogue-review.mjs';
import {freeResources} from '../storefront-local/free.ts';
import inventory from '../storefront-local/inventory.json' with {type:'json'};
import console from 'node:console';
import process from 'node:process';

// Never write the private JS variant to disk. Exclude issues, seller data and provider URLs.
const products=inventory.categories.flatMap(g=>g.products);
const paid=reviewItems().map(({slug,title,compatibility,description,category},i)=>{
  const {priceCents,currency,packageId}=products[i];
  if(currency!=='USD'||!Number.isSafeInteger(priceCents)||slug!=='n3x-'+packageId)throw Error('Inventory mismatch');
  return {slug,title,compatibility,description,category,cents:priceCents};
});
const free=freeResources.map(({slug,title,compatibility,description,requirements,release,revision,licence})=>({slug,title,compatibility,description,requirements,release,revision,licence,category:'free-assets',cents:0}));
const files=await version('preview');
const privateFiles=new Map(files);
privateFiles.set('assets/site.js','window.n3xWorkbench='+JSON.stringify([...free,...paid])+';\n'+files.get('assets/site.js'));
const sites=await Promise.all([local(8822,false,files),local(8823,true,privateFiles)]);
console.log('Closed and private KM02E loopback',sites.map(s=>s.origin));
process.once('SIGINT',()=>Promise.all(sites.map(s=>s.close())));

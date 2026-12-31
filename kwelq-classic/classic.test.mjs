import test from 'node:test';
import assert from 'node:assert/strict';
import {database,seed,current,simulate,backup} from '../kwelq-admin/db.mjs';
import {initializeStore,preset,setPreset} from './catalogue.mjs';
import {games,collections,resources,memberships,hostingFields} from './model.mjs';
import {guardGames,discoverable} from './store.mjs';
import {all} from '../kwelq-desk/db.mjs';
import {reviewItems} from '../apps/catalogue-review.mjs';
import {ratio} from '../kwelq-admin/schema.mjs';
const local=async callback=>{
 const env=await database();
 try{await seed(env.db,[]);await initializeStore(env.db);await callback(env.db)}finally{await env.mf.dispose()}
};
test('only verified memberships on visible pins can produce a collection',()=>local(async db=>{
 const rows=await current(db,'store');
 const hidden=new Set(),groups=collections(rows,hidden);
 assert.equal(groups.length,1);assert.equal(groups[0].game,'fivem');
 assert.equal(groups[0].items.length,2);assert.equal(rows.filter(r=>r.kind==='Game').length,games.length);
 for(const r of rows.filter(r=>r.kind==='Game'))r.data.enabled=true;
 assert.equal(collections(rows,hidden).length,1);
 assert.deepEqual(collections(rows,hidden,[]),[]);
 assert.deepEqual(collections(rows,hidden,memberships.map(l=>({...l,verifiedRevision:'stale'}))),[]);
 assert.deepEqual(collections(rows,hidden,memberships,resources.map(p=>({...p,visibility:'private'}))),[]);
 for(const r of resources)hidden.add('/store/resources/'+r.slug);
 assert.equal(collections(rows,hidden).length,0);
 assert(!discoverable('/games/redm',rows,hidden));
}));
test('hosting and server packs are separate, with no public hosting endpoint',()=>{
 assert(guardGames([],new Set(),'/hosting'));
 assert(!guardGames([],new Set(),'/c/server-packs'));
 assert.deepEqual(hostingFields.plan[1],['VPS','Game hosting']);
 assert.equal(hostingFields.availability[2],'Unavailable');
});
test('versioned preset changes respect scope and survive snapshot simulation',()=>local(async db=>{
 const actor={role:'Owner',sites:['store']};
 const q={v:0,classic:false};
 assert.equal((await preset(db)).classic,true);
 for(const role of ['Store Manager','Read-only Auditor','Content Editor'])await assert.rejects(setPreset(db,{role,sites:['store']},q));
 await assert.rejects(setPreset(db,{role:'Administrator',sites:['docs']},q));
 await setPreset(db,actor,q);await assert.rejects(setPreset(db,actor,q));
 assert.equal((await preset(db)).classic,false);
 await setPreset(db,actor,{v:1,classic:true});
 const snapshot=await backup(db);assert.equal((await simulate(db,snapshot.id)).hash,snapshot.hash);
}));
test('historical paid items still match their immutable ID, order, USD cents and hold',()=>{
 const items=reviewItems();assert.equal(items.length,29);assert.equal(new Set(all.map(p=>p.packageId)).size,29);
 for(const [i,p] of all.entries()){
  assert.equal(items[i].slug,'n3x-'+p.packageId);
  assert.equal(p.currency,'USD');assert(Number.isSafeInteger(p.priceCents));
  assert(String(items[i].price).includes((p.priceCents/100).toFixed(2)));
 }
});
test('text on Classic surfaces and the primary gradient meets minimum contrast',()=>{
 for(const [text,bg] of [['#ffffff','#db244d'],['#ffffff','#bd1239'],['#aea4ae','#09090c'],['#ff4866','#09090c'],['#968a9f','#09090e'],['#ff6a86','#38212d'],['#cbbec6','#111016']])assert(ratio(text,bg)>=4.5,text+' over '+bg);
});
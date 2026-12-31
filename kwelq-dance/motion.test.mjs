import test from 'node:test';
import assert from 'node:assert/strict';
import {database,seed,simulate,backup} from '../kwelq-admin/db.mjs';
import {setPreset as legacy} from '../kwelq-classic/catalogue.mjs';
import {initializeStore,preset,setPreset} from './settings.mjs';
import {scriptListing} from './store.mjs';
import {resources} from '../kwelq-classic/model.mjs';

test('motion flags are independent, scoped, revision checked and compatible with older saves',async()=>{
 const env=await database();
 const db=env.db;
 try{
  await seed(db,[]);
  await initializeStore(db);
  const owner={role:'Owner',sites:['store']};
  const admin={role:'Administrator',sites:['store']};
  await legacy(db,owner,{v:0,classic:false});
  assert.deepEqual(await preset(db),{classic:false,v:1,letters:true,particles:true});
  for(const actor of [{role:'Administrator',sites:['docs']},{role:'Store Manager',sites:['store']}]){
   await assert.rejects(setPreset(db,actor,{v:1,letters:false}));
  }
  for(const delta of [{particles:true,letters:false},{particles:'false'},{arbitrary:1},{}]){
   await assert.rejects(setPreset(db,owner,{v:1,...delta}));
  }
  await setPreset(db,owner,{v:1,letters:false});
  await assert.rejects(setPreset(db,owner,{v:1,particles:false}));
  await setPreset(db,admin,{v:2,classic:true});
  assert.deepEqual(await preset(db),{classic:true,v:3,letters:false,particles:true});
  await setPreset(db,admin,{v:3,particles:false});
  await setPreset(db,owner,{v:4,letters:true});
  assert.deepEqual(await preset(db),{classic:true,v:5,letters:true,particles:false});
  const snapshot=await backup(db);
  assert.equal((await simulate(db,snapshot.id)).hash,snapshot.hash);
 }finally{await env.mf.dispose()}
});
test('scripts category accepts only pinned script resource URLs',()=>{
 const base='<html><body><section class="listing"><div class="no-results">Empty</div></section></body></html>';
 const fixture=slug=>'<article><a href="/store/resources/'+slug+'">Script</a></article>';
 const free=cards=>'<section class="listing"><div class="results">'+cards+'</div></section>';
 const item=resources.find(r=>r.assetType==='scripts'&&r.visibility==='approved');
 const unknown=fixture('unapproved');
 assert.equal(scriptListing(base,free(unknown)),base);
 const result=scriptListing(base,free(fixture(item.slug)+unknown));
 assert(result.includes(item.slug));
 assert(!result.includes('unapproved'));
});

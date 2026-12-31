import test from 'node:test';
import assert from 'node:assert/strict';
import {selection,get,validate} from './owner.mjs';
import {catalogue,stageReview} from './catalogue.mjs';
import {cover} from './art.mjs';
import {database,all} from '../kwelq-desk/db.mjs';
const input=selection(),{remote}=get('verified.json'),repos=catalogue(),{rows}=repos;

test('public owner ID, exclusion, destination and pending lock',()=>{
 assert.deepEqual(rows.map(({name,id,site,keep})=>({name,id,site,keep})),validate(input,remote));
 assert.equal(input.rows.filter(r=>!r.keep).length,11);
 for(const change of [{owner:'other'},{name:'renamed'},{id:'0'},{visibility:'private'},remote[1]]){
  assert.throws(()=>validate(input,[{...remote[0],...change},...remote.slice(1)]));
 }
 assert.throws(()=>validate(input,remote.slice(1)));
 assert.throws(()=>validate({...input,rows:input.rows.map(x=>x.site==='Review'&&x.keep?{...x,site:'Agency'}:x)},remote));
 assert.equal(rows.filter(r=>r.pending).length,1);
 assert.equal(rows.find(r=>r.pending).name,'superpowers');
 assert.equal(all.length,29);
});

test('every resource has a review, distinct cover, pinned provenance or an explicit empty state',()=>{
 const art=new Set();
 for(const r of rows){
  assert.ok(r.description&&r.title&&r.setup&&r.group&&r.rights);
  assert.ok(r.a.head||r.hold==='Empty repository');
  if(r.fork)assert.ok(r.a.parent&&r.a.upstream);
  if(r.server)assert.ok(r.advice&&!r.approved);
  assert.equal(r.origin.head,r.a.head);
  const graphic=r.approved?r.hero:cover(r);
  assert.doesNotMatch(graphic,/script|foreignObject|onload|href=/i);
  art.add(graphic);
 }
 assert.equal(art.size,61);
 assert.deepEqual(rows.filter(r=>r.approved).map(r=>[r.approved,r.site]),[['devyn-backitems','Agency'],['employment-lb-phone','N3X']]);
 assert.equal(rows.find(r=>r.approved==='employment-lb-phone').release,'v1.2.0');
});

test('isolated D1 rejects stale, cross-site, arbitrary, pending and excluded actions and records valid local choices atomically',async()=>{
 const {mf,db}=await database();
 try{
  const r=rows.find(r=>r.site==='Agency'),pending=rows.find(r=>r.pending);
  const op={op:'stage',id:r.id,fingerprint:r.fingerprint,field:'placement',value:'Engineering library'};
  for(const fail of [{id:pending.id,fingerprint:pending.fingerprint},{id:input.rows.find(r=>!r.keep).id},{site:'Agency'},{field:'publication'},{value:'Featured shelf'},{fingerprint:'0'.repeat(64)},{field:'visibility',value:'public'}]){
   await assert.rejects(stageReview(db,repos,{...op,...fail}));
  }
  assert.equal((await db.prepare('SELECT * FROM feed_audit').all()).results.length,0);
  await stageReview(db,repos,op);
  for(const value of r.visibility)await stageReview(db,repos,{...op,field:'visibility',value});
  const records=(await db.prepare('SELECT * FROM decisions').all()).results;
  assert.equal(records.length,2);
  assert.equal(records.find(x=>x.field==='visibility').value,'Hidden from preview');
  assert.equal((await db.prepare('SELECT * FROM feed_audit').all()).results.length,3);
 }finally{await mf.dispose()}
});
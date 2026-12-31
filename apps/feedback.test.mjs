import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enqueue,moderate,reviewPage } from './feedback.ts';

const subject='synthetic-demo';
const context={subject,author:'demo',source:'Demo fixture',id:'1',submitted:0};
const input={score:2,text:'Synthetic example for testing.',consent:true,website:''};
const row={...context,...input,state:'approved'};
test('private demo rejects spam, enforces consent, holds all submissions for moderation',()=>{
  const records=[];
  for(const patch of [{text:'short'},{text:'x'.repeat(801)},{score:0},{score:6},{score:1.5},
    {consent:false},{website:'spam'},...['<img>', 'link.test','@','aaaaaaaa','https:'].map(v=>({text:input.text+v}))]){
    assert.throws(()=>enqueue(records,context,{...input,...patch}));
  }
  enqueue(records,context,{...input,state:'approved',verified:true});
  assert.equal(reviewPage(records,{subject}).average,null);
  assert.throws(()=>enqueue(records,{...context,id:'2'},{...input,text:input.text+' two'}),/Wait/);
  assert.throws(()=>enqueue(records,{...context,id:'2',submitted:60000},input),/already/);
  moderate(records[0],'approved');
  assert.equal(reviewPage(records,{subject}).average,2);
  moderate(records[0],'removed');
  assert.throws(()=>moderate(records[0],'approved'));
  assert.equal(reviewPage(records,{subject}).total,0);
});
test('purchase evidence must match author, review and resource, with settlement',()=>{
  const evidence={subject,review:'1',author:'demo',settled:true};
  for(const patch of [{author:''},{subject:'other'},{review:'2'},{settled:false},{}]){
    const view=reviewPage([row],{subject},new Map([['1',{...evidence,...patch}]]));
    assert.equal(view.items[0].verified,Object.keys(patch).length===0);
    assert.ok(!('author' in view.items[0]));
  }
  const excluded=[{source:''},{consent:false},{state:'rejected'},{score:-1},{subject:'other'}];
  assert.equal(reviewPage(excluded.map(v=>({...row,...v})),{subject}).total,0);
});
test('10,000 demo rows have bounded pages, stable ordering and unfiltered totals',()=>{
  const rows=Array.from({length:10000},(_,i)=>({...row,id:String(i),score:i%5+1,submitted:i}));
  const view=reviewPage(rows,{subject,score:2,page:399});
  assert.equal(view.items.length,5);
  assert.equal(view.matched,2000);
  assert.equal(view.average,3);
  assert.deepEqual(view.counts,[2000,2000,2000,2000,2000]);
  assert.equal(view.items[0].submitted,46);
  assert.equal(reviewPage(rows,{subject,order:'highest'}).items[0].score,5);
  assert.equal(reviewPage(rows,{subject,order:'lowest'}).items[0].score,1);
});

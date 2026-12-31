import test from 'node:test';
import assert from 'node:assert/strict';
import {seeds,defaults,scheduled} from './profiles.mjs';
import {read} from './io.mjs';
import {inventory,visible,destination,diff} from './policy.mjs';
import {change,canManage,snapshot} from './control.mjs';
import {run,limit,query} from './discover.mjs';
import {tile} from './pages.mjs';
import {selection,confirmed} from '../kwelq-selection/owner.mjs';
const config={v:0,profiles:defaults,decisions:{}};
const data=snapshot(),items=inventory(data,config),list=visible(items);
test('owner boundaries, seeds and category evidence remain independent',()=>{
 assert.equal(selection().rows.length,72);
 assert.equal(confirmed().length,61);
 assert.equal(seeds.length,36);
 assert(seeds.every(([, ,id])=>data.items[id]?.seed));
 assert(list.length>36);
 assert.equal(new Set(list.map(r=>r.id)).size,list.length);
 assert(defaults.every(p=>list.some(r=>r.games.includes(p.game))));
 for(const r of list){
  assert(!data.blocked.includes(r.name));
  assert(!selection().rows.some(x=>x.id===r.id));
  assert.equal(data.items[r.id].canonical,r.id);
  assert(data.items[r.id].readme&&r.head&&r.license);
  assert(!('description' in r||'signals' in r||'matches' in r));
 }
 assert(items.some(r=>r.why==='Rule match'));
 assert(!list.some(x=>x.id==='18226889'||x.id==='354186906'||x.id==='487239546'));
 assert(Object.hasOwn(data.items,'5523932'));
 assert.throws(()=>scheduled.run());
});
test('originals win over forks, held records and retired licenses cannot be approved',()=>{
 const base=data.items['219180652'];
 const copy={...base,id:'456',name:'Test/Fork',fork:true};
 const records=inventory({items:{original:base,fork:copy},blocked:[]},config);
 assert.equal(visible(records).length,1);
 assert.equal(records[1].state,'duplicate');
 const id=base.id;
 const hold={items:{[id]:{...base,license:'NOASSERTION'}},blocked:[]};
 assert.throws(()=>change(config,{op:'approve',confirm:true,v:0,ids:[id]},hold));
 assert(!canManage({role:'Administrator',sites:['store']}));
 assert(!canManage({role:'Owner',sites:['docs']}));
});
test('manual exclusion cannot be refreshed away, approval and pins stop revision drift',()=>{
 const id='219180652',ids=[id];
 const swap={...data,items:{...data.items,[id]:{...data.items[id],head:'0'.repeat(40)}}};
 assert.deepEqual(diff(data,swap).changed,ids);
 for(const op of ['approve','pin','reject','hide']){
  const next=change(config,{op,v:0,ids,confirm:true},data);
  assert(!visible(inventory(swap,next)).some(r=>r.id===id));
  if(op==='reject'){
   const after=change(next,{op:'restore',ids,v:0},data);
   assert.equal(inventory(data,after).find(r=>r.id===id).state,'rejected');
  }
 }
 assert.throws(()=>change(config,{op:'approve',v:2,ids,confirm:true},data));
});
test('directory uses escaped text and GitHub-only paths',()=>{
 for(const name of ['//github.com/p','javascript:void(0)','name/..','x/y?goto=evil','user/x%2Fy','user/a#frag','user/a/b','a@evil/test','a\\b/c'])assert.throws(()=>destination({name}));
 for(const tag of ['..','not/safe','https://bad','#foo','?goto=evil'])assert.throws(()=>destination({name:'user/name',tag}));
 assert(!tile({...list[0],summary:'<script>bad()</script>',category:'"><svg onload=bad()>'},{}).includes('<script>'));
 assert(!tile({...list[0],summary:'<img src=x onerror=a()>'},{}).includes('<img'));
 assert.throws(()=>change(config,{v:0,op:'profile',profile:{...defaults[0],queries:['Test|foo&visibility=private']}},data));
});
test('incremental cache, budget stop, retry-after and resumable cursor with isolated mock transport',async()=>{
 const store=new Map([['cache',read('cache')],['catalogue',data]]);
 const readMock=(k,fb)=>store.has(k)?JSON.parse(JSON.stringify(store.get(k))):fb;
 const save=(k,v)=>store.set(k,JSON.parse(JSON.stringify(v)));
 const offline={read:readMock,save,incremental:true};
 const waits=[];let calls=0;
 const cache=store.get('cache');
 const first=Object.keys(cache.search)[0];
 const sample=cache.search[first];delete cache.search[first];
 const getAPI=async path=>{
  assert.match(path,/is%3Apublic.*sort=stars&order=desc/);calls++;
  if(calls===1)return {status:429,headers:{'retry-after':'2'}};
  return {status:200,headers:{},body:{items:sample.items.map(([id,full_name])=>({id,full_name,visibility:'public',private:false}))}};
 };
 await assert.rejects(run({...offline,budget:0,getAPI}),/budget/);
 assert(store.get('cursor').pending);
 const prior=store.get('catalogue');
 await run({...offline,getAPI,pause:async ms=>waits.push(ms)});
 assert.equal(calls,2);assert.deepEqual(waits,[2000]);assert(!store.get('cursor').pending);
 assert.equal(store.get('catalogue'),prior);
 assert.equal(limit(403,{}),0);
 assert(query('topic:luanti',2,5).endsWith('per_page=5&page=2'));
});
test('403 stops the job and leaves last-known-good untouched',async()=>{
 const cache=read('cache');cache.search={};
 const files={cache,catalogue:data};
 let calls=0;
 const opts={incremental:true,read:(k,fb)=>files[k]??fb,save:(k,v)=>{files[k]=v},getAPI:async()=>{calls++;return {status:403,headers:{}}}};
 await assert.rejects(run(opts),/Access denied/);
 await assert.rejects(run(opts),/refused source/);
 assert.equal(calls,1);assert.equal(files.catalogue,data);
});

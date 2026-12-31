// Work exclusively on a duplicate of a stopped workflow fixture.
import {randomBytes} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {seal,recover} from './backup.mjs';
import {json,write,dump} from './common.mjs';
import {database,current} from '../../.wrangler/km041/qa-runtime/db.mjs';
import {localMedia} from './media.mjs';
import console from 'node:console';
const entry=fs.readFileSync('../qa.jsonl','utf8').trim().split('\n').map(JSON.parse).findLast(x=>x.name==='verify'&&x.status===0);
assert(/^\.wrangler\/k41-workflow-[a-zA-Z0-9_-]+\/$/.test(entry.dir));
const root=fs.mkdtempSync('.wrangler/km041/profile-')+'/';
const base=root+'source',out=root+'restore';
for(const folder of ['d1','media'])fs.cpSync(entry.dir+'qa/'+folder,base+'/'+folder,{recursive:true});
const connect=async dir=>{
 const {db,mf}=await database(path.resolve(dir,'d1'));
 try{
  const rows=await Promise.all(['agency','store','support','docs'].map(x=>current(db,x)));
  assert(rows.every(r=>r.length>0));return rows;
 }finally{await mf.dispose()}
};
const rows=await connect(base);
const k=randomBytes(32);
const packet=await seal(base,root+'staging.db',k);
const t=Date.now(),count=recover(packet,out,k);
k.fill(0);
assert(!fs.existsSync(out+'/owner.key'));
assert.deepEqual(await connect(out),rows);
const {img,vid}=json(entry.dir+'evidence.json');
const store=localMedia(out);
assert(store.data.size>=2&&img&&vid);
for(const [id] of store.data){assert.deepEqual(store.get(id,'store'),localMedia(base).get(id,'store'));assert.throws(()=>store.get(id,'docs'))}
const result={restoreMs:Date.now()-t,files:count,media:store.data.size,workspaceRowCounts:rows.map(x=>x.length),allRowsMatch:true};
write(root+'result.json',dump(result));console.log(root,result);

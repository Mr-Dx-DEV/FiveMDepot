import {Miniflare,convertV4MiniflareOptions,Response} from 'miniflare';
import {DatabaseSync,backup as copy} from 'node:sqlite';
import {database,backup,simulate,append,audit,current,migrate} from '../../.wrangler/km02h/runtime/db.mjs';
import {files,read,root,write,dump} from './common.mjs';
import path from 'node:path';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import console from 'node:console';
const dir=fs.mkdtempSync(path.resolve(root,'recovery-'));
const mf=new Miniflare({...convertV4MiniflareOptions({host:'127.0.0.1',port:0,compatibilityDate:'2026-12-08',modules:true,script:'export default {fetch(){return new Response(null,{status:404})}}',d1Databases:['DB'],outboundService:()=>new Response(null,{status:403})}),resourcePersistencePath:dir});
try{
 const db=await mf.getD1Database('DB');
 await db.exec(read('kwelq-desk/migrations/0001_local.sql').split('\n').filter(x=>x.startsWith('CREATE')).join('\n'));
 await db.prepare('INSERT INTO feed_state(scope,version) VALUES(?,?)').bind('lab',7).run();
 await db.exec(read('kwelq-final/migrations/0002_local.sql').split('\n').filter(x=>x.startsWith('CREATE')).join('\n'));
 await migrate(db);
 const r={site:'store',id:'sample',kind:'Page',status:'Draft',v:0,data:{title:'Disposable'}};
 await db.batch([append(db,r),audit(db,'store','Lab','create')]);
 await assert.rejects(db.batch([append(db,{...r,v:1}),db.prepare('INSERT INTO feed_guard VALUES(?)').bind(0)]),/CHECK constraint/);
 assert.equal((await current(db,'store'))[0].v,1);
 assert.equal((await current(db,'agency')).length,0);
 const saved=await backup(db);
 const restored=await simulate(db,saved.id);
 assert.equal(saved.hash,restored.hash);
 assert.equal(restored.rows,3);
}finally{await mf.dispose()}
const file=path.join(dir,files(dir).find(x=>/^d1\/[^/]+\/[0-9a-f]{64}\.sqlite$/.test(x)));
const src=new DatabaseSync(file,{readOnly:true});
const snapshot=dir+'/snapshot.db';
await copy(src,snapshot);src.close();
for(const down of [true,false]){
 const {db,mf}=await database(dir);
 try{
  assert.equal(await db.prepare('SELECT version FROM feed_state WHERE scope=?').bind('lab').first('version'),7);
  assert.equal((await current(db,'store'))[0].data.title,'Disposable');
  if(down){
   await migrate(db,'down');await migrate(db);
   assert.equal((await current(db,'store')).length,0);
  }
 }finally{await mf.dispose()}
 if(down){
  const restore=new DatabaseSync(snapshot,{readOnly:true});await copy(restore,file);restore.close();
 }
}
const restored=new DatabaseSync(file,{readOnly:true});
assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
assert.equal(restored.prepare('PRAGMA foreign_key_check').all().length,0);restored.close();
const summary={fresh:true,upgrade:'0001 > 0002 > 0003',atomicBatchRollback:true,workspaceIsolation:true,reopen:true,logicalRestore:true,downUp:true,physicalRestore:true,integrity:'ok'};
write(dir+'/result.json',dump(summary));console.log(path.basename(dir),summary);

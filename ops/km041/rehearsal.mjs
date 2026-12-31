import {spawnSync,execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import sharp from 'sharp';
import {seal,recover} from './backup.mjs';
import {localMedia} from './media.mjs';
import {can} from '../../.wrangler/km041/qa-runtime/schema.mjs';
import {sessions} from '../../.wrangler/km041/qa-runtime/auth.mjs';
import {Miniflare,convertV4MiniflareOptions,Response} from 'miniflare';
import {DatabaseSync,backup as copy} from 'node:sqlite';
import {database,backup,simulate,append,audit,current,migrate} from '../../.wrangler/km041/qa-runtime/db.mjs';
import {files,read,write,dump} from './common.mjs';
import path from 'node:path';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import console from 'node:console';
const dir=fs.mkdtempSync(path.resolve('.wrangler/km041/','recovery-'));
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

const stopped=spawnSync(process.execPath,['-e',"const db=new (require('node:sqlite').DatabaseSync)(process.argv[1]);db.exec('BEGIN IMMEDIATE; DELETE FROM revisions');process.exit(27)",file],{windowsHide:true,stdio:'inherit'});
assert.equal(stopped.status,27);
const after=new DatabaseSync(file);
assert.equal(after.prepare('select count(*) n from revisions').get().n,1);
after.close();
const media=localMedia(dir);
const png=await sharp({create:{width:18,height:32,channels:3,background:'#135'}}).png().toBuffer();
for(const [input,type] of [[png,'image/jpeg'],[Buffer.from('<svg/>'),'image/png'],[png,'video/mp4'],[Buffer.alloc(24000001),'image/png'],[Buffer.from('bad'),'audio/mpeg']])await assert.rejects(media.put('store',input,type));
const first=await media.put('store',png,'image/png');
assert.equal(first.mime,'image/webp');
assert.equal((await media.put('store',png,'image/png')).duplicate,true);
assert.throws(()=>media.get(first.id,'agency'));
assert.throws(()=>media.get('../','store'));
for(const [type,format,codec] of [['video/mp4','mp4','libx264'],['video/webm','webm','libvpx-vp9'],['audio/mpeg','mp3','libmp3lame']]){
 const audio=format==='mp3';
 const sample=execFileSync(process.env.KQ_TRANSCODE,['-v','error','-f','lavfi','-i',audio?'sine=d=0.6':'color=s=160x90:d=0.5',audio?'-c:a':'-c:v',codec,...(format==='mp4'?['-movflags','frag_keyframe+empty_moov']:[]),'-metadata','title=remove-me','-f',format,'pipe:1'],{windowsHide:true});
 await assert.rejects(media.put('store',sample.subarray(0,50),type));
 const stored=await media.put('store',sample,type);
 const [clean,mime]=media.get(stored.id,'store');
 assert.equal(mime,type);assert(!clean.includes('remove-me'));
 execFileSync(process.env.KQ_TRANSCODE,['-v','error','-xerror','-protocol_whitelist','pipe','-i','pipe:0','-f','null','-'],{input:clean,windowsHide:true});
}
const key=randomBytes(32),target=dir+'-clean';
const envelope=await seal(dir,dir+'-copy.db',key);
write(dir+'-snapshot.enc',envelope);
const bad=Buffer.from(envelope);bad[bad.length-1]^=1;
assert.throws(()=>recover(bad,target,key));assert(!fs.existsSync(target));
assert.throws(()=>recover(envelope,target,randomBytes(32)));
const t=Date.now();
const entries=recover(fs.readFileSync(dir+'-snapshot.enc'),target,key);
key.fill(0);
assert.equal(entries,6);
const clean=localMedia(target);
for(const [id] of media.data)assert.deepEqual(clean.get(id,'store'),media.get(id,'store'));
assert.throws(()=>clean.get(first.id,'support'));
const reopen=await database(target);
try{
 assert.equal((await current(reopen.db,'store'))[0].data.title,'Disposable');
 assert.equal((await current(reopen.db,'agency')).length,0);
 assert(can('Store Manager','store','Product',true));
 assert(!can('Support Agent','store','Product',true));
 assert(!can('Read-only Auditor','store','Product',true));
}finally{await reopen.mf.dispose()}
const elapsed=Date.now()-t;
fs.appendFileSync(path.join(target,'media',first.id),'x');
assert.throws(()=>clean.get(first.id,'store'));
let clock=60000;
const scratch=fs.mkdtempSync(dir+'-auth-')+'/';
const auth=sessions(null,scratch,()=>clock);
for(let i=0;i<20;i++)assert(auth.allow('login',20));
assert(!auth.allow('login',20));clock+=60000;assert(auth.allow('login',20));
fs.unlinkSync(scratch+'owner.key');
Object.assign(summary,{loginWindow:'20 accepted, 21 refused, next minute accepted',interruptedWriteRolledBack:true,aeadInvalidRejected:true,restoredFiles:entries,restoredPermissions:true,media:'PNG to WebP, MP4, WebM, MP3',mediaIsolation:true,corruptRejected:true,restoreMs:elapsed,encryptedBytes:envelope.length});
write(dir+'/result.json',dump(summary));console.log(path.basename(dir),summary);

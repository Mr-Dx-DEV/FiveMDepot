// Stopped local profile only. Callers supply a separate, per-backup 32 byte key.
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {DatabaseSync,backup} from 'node:sqlite';
import {localMedia} from './media.mjs';
import {files,write,sha} from './common.mjs';
const label=Buffer.from('KQ-local-v1');
const db=/^(?:d1\/)?d1\/[a-zA-Z0-9_.-]+\/[0-9a-f]{64}\.sqlite$/;
function validate(base,paths){
 assert.equal(paths.filter(n=>db.test(n)).length,1);
 assert(paths.every(n=>!n.split('/').includes('..')&&(db.test(n)||/^media\/(?:map\.json|[0-9a-f]{64})$/.test(n))));
 const handle=new DatabaseSync(path.join(base,paths.find(n=>db.test(n))),{readOnly:true});
 try{
  assert.equal(handle.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.equal(handle.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{handle.close()}
 const media=localMedia(base);
 for(const [id,item] of media.data)media.get(id,item.site);
 assert.equal(media.data.size,paths.filter(n=>/^media\/[a-f0-9]{64}$/.test(n)).length);
}
export async function seal(base,staging,key){
 const selection=files(base).filter(n=>db.test(n)||n.startsWith('media/'));
 assert(!fs.existsSync(staging));
 validate(base,selection);
 const rows=[];
 let size=0;
 for(const name of selection){
  let file=path.join(base,name);
  if(db.test(name)){
   const handle=new DatabaseSync(file,{readOnly:true});
   try{await backup(handle,staging)}finally{handle.close()}
   file=staging;
  }
  size+=fs.statSync(file).size;
  assert(size<=64000000,'Use a reviewed streaming backup for larger profiles');
  const bytes=fs.readFileSync(file);
  rows.push([name,sha(bytes),bytes.toString('base64')]);
 }
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);
 c.setAAD(label);
 const ciphertext=Buffer.concat([c.update(JSON.stringify(rows)),c.final()]);
 return Buffer.concat([iv,c.getAuthTag(),ciphertext]);
}
export function recover(envelope,empty,key){
 assert(!fs.existsSync(empty)&&envelope.length<90000000);
 const d=createDecipheriv('aes-256-gcm',key,envelope.subarray(0,12));
 d.setAAD(label);
 d.setAuthTag(envelope.subarray(12,28));
 const rows=JSON.parse(Buffer.concat([d.update(envelope.subarray(28)),d.final()]).toString());
 const temp=fs.mkdtempSync(path.resolve(empty)+'.checking-');
 for(const [name,hash,value] of rows){
  assert(!name.split('/').includes('..')&&(db.test(name)||/^media\/(?:map\.json|[0-9a-f]{64})$/.test(name)));
  const bytes=Buffer.from(value,'base64');
  assert.equal(sha(bytes),hash);
  write(path.join(temp,name),bytes);
  assert.equal(sha(fs.readFileSync(path.join(temp,name))),hash);
 }
 validate(temp,rows.map(r=>r[0]));
 fs.renameSync(temp,empty);
 return rows.length;
}

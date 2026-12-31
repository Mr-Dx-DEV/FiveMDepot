import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
export const root='.wrangler/km03-refresh/';
export const sha=x=>createHash('sha256').update(x).digest('hex');
export const read=f=>fs.readFileSync(f,'utf8').replaceAll('\r\n','\n');
export const json=f=>JSON.parse(read(f));
export const dump=x=>JSON.stringify(x,null,2)+'\n';
export const write=(f,b)=>{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b,{flag:'wx'})};
export const hosts={agency:'kwelq.com',store:'store.kwelq.com',docs:'docs.kwelq.com',support:'support.kwelq.com',admin:'admin.kwelq.com',preview:'preview.kwelq.com'};
export function files(dir){
 const list=fs.readdirSync(dir,{recursive:true}).map(f=>f.replaceAll('\\','/')).sort();
 return list.filter(f=>{const st=fs.lstatSync(path.join(dir,f));assert(!st.isSymbolicLink()&&(st.isDirectory()||st.isFile()&&st.nlink===1),'Linked or unexpected input');return st.isFile()});
}
export const tree=dir=>Object.fromEntries(files(dir).map(f=>[f,sha(fs.readFileSync(path.join(dir,f)))]));
export const nameOK=s=>/^[a-z][a-z0-9-]{0,25}$/.test(s);

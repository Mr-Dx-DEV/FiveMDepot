// Record historical public GitHub attribution only. No personal commit fields.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {writeFileSync,existsSync} from 'node:fs';
import {confirmed,get,owner,folder} from './owner.mjs';
const read=promisify(execFile);
const names=confirmed();
let i=0;
async function activity(r){
 const a=get('inspection/'+r.id+'.json');
 if(!a.head)return {id:r.id,head:null};
 const route='repos/'+owner+'/'+r.name+'/commits?per_page=1&sha='+a.head;
 const parse=async page=>(await read('gh',['api','--include',route+'&page='+page,'--jq','.[0] | {login:.author.login,sha:.sha}'],{windowsHide:true,timeout:20000})).stdout;
 try{
  const first=await parse(1);
  const page=first.match(/[?&]page=(\d+)>; rel="last"/i)?.[1]||1;
  const output=page===1?first:await parse(page);
  const {login,sha}=JSON.parse(output.trim().split(/\r?\n/).at(-1));
  if(!/^[a-f0-9]{40}$/.test(sha))throw Error();
  return {id:r.id,head:a.head,sha,login:login&&/^[A-Za-z0-9-]{1,39}$/.test(login)?login:null};
 }catch{return {id:r.id,head:a.head,missing:true}}
}
async function worker(){
 while(i<names.length){
  const row=names[i++];
  const dest=folder+'history-'+row.id+'.json';
  if(!existsSync(dest))writeFileSync(dest,JSON.stringify(await activity(row)),{flag:'wx'});
 }
}
await Promise.all(Array.from({length:4},worker));

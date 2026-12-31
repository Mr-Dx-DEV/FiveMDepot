// Use one independent server, profile, local rate window and browser per QA suite.
import {spawn,spawnSync} from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import process from 'node:process';
import console from 'node:console';
import assert from 'node:assert/strict';
import {read,write} from './common.mjs';
import {setTimeout as wait} from 'node:timers/promises';
const base='.wrangler/km041/';
const probe=port=>new Promise(resolve=>{
 const s=net.connect(port,'127.0.0.1');
 s.once('error',()=>resolve(false));s.once('connect',()=>{s.end();resolve(true)});
});
let resume;
for(const name of process.argv.slice(2)){
 assert(['security','roles','control-center','workflow','hide','special','kinds','ux','boundaries','verify','accessibility','lockdown'].includes(name));
 for(const port of [18840,18841,18832,18833,18834])assert(!(await probe(port)),'QA listener already in use');
 const dir=name==='verify'?resume:fs.mkdtempSync('.wrangler/k41-'+name+'-')+'/';
 assert(dir,'Run workflow immediately before verify');
 if(name==='workflow')resume=dir;
 if(name!=='verify'){
 fs.mkdirSync(dir+'qa');
 fs.cpSync(base+'qa-runtime',dir+'qa-runtime',{recursive:true});
 for(const file of ['server.mjs','control.mjs']){
  const path=dir+'qa-runtime/'+file;
  fs.writeFileSync(path,read(path).replaceAll('.wrangler/km041/',dir).replaceAll('../km041/','../'+dir.split('/')[1]+'/'));
 }
 }
 write(dir+name+'.cjs',read(name==='lockdown'?'ops/km041/lockdown.cjs':base+name+'.cjs'));
 if(name==='workflow'){
  const f=spawnSync(process.env.KQ_TRANSCODE,['-v','error','-f','lavfi','-i','color=c=blue:s=160x90:d=0.5','-c:v','libx264','-movflags','+faststart',dir+'test.mp4'],{windowsHide:true});
  assert.equal(f.status,0);
 }
 const log=fs.openSync(dir+name+'-runtime.log','wx');
 const server=spawn(process.execPath,[dir+'qa-runtime/server.mjs','--qa','--simulate-failure'],{windowsHide:true,stdio:['ignore',log,log]});
 const closed=new Promise(resolve=>server.once('exit',resolve));
 try{
  for(let i=0;i<140&&!await probe(18840);i++){assert.equal(server.exitCode,null,dir);await wait(375)}
  assert(await probe(18841),dir);
  const fd=fs.openSync(dir+name+'-test.log','wx');
  const r=spawnSync(process.execPath,[dir+name+'.cjs'],{windowsHide:true,timeout:180000,stdio:['ignore',fd,fd]});
  fs.closeSync(fd);
  console.log(name,dir,r.status);
  fs.appendFileSync('../qa.jsonl',JSON.stringify({name,dir,status:r.status})+'\n');
  if(r.status!==0)process.exitCode=1;
 }finally{server.kill();await closed;fs.closeSync(log);await wait(500)}
}

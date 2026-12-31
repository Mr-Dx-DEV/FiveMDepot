import {unstable_startWorker} from 'wrangler';
import {resolve} from 'node:path';
import {cpSync,mkdtempSync} from 'node:fs';
import {hosts,json,write,dump} from './common.mjs';
import process from 'node:process';
import console from 'node:console';
const [build,input,output]=process.argv.slice(2);
const source=resolve(build),index=resolve(input,'files.json');
import assert from 'node:assert/strict';
const dest=mkdtempSync(resolve(output+'-'));
console.log(dest);
const result={};
for(const [site,host] of Object.entries(hosts)){
 const dir=dest+'/'+site;
 cpSync(resolve(source,site),dir,{recursive:true});
 const initial=process.cwd();
 process.chdir(dir);
 let server;
 try{
  server=await unstable_startWorker({config:resolve('wrangler.jsonc'),envFiles:[],dev:{remote:false,origin:{hostname:host,secure:true},server:{port:0,hostname:'127.0.0.1'},inspector:false,watch:false,persist:false}});
  await server.ready;
  const get=path=>server.fetch('https://'+host+path,{redirect:'manual'});
  const map=json(index);
  const guarded=site==='admin'||site==='preview';
  let count=0;
  for(const k of Object.keys(map).filter(k=>site==='preview'?!k.startsWith('admin/'):k.startsWith(site+'/'))){
    const p=site==='preview'?'/'+k:k.slice(site.length);
    const r=await get(p);
    assert.equal(r.status,guarded?403:k.endsWith('404.html')?404:200,k+' '+r.status);
    assert.equal(r.headers.get('cache-control'),'no-store');
    if(!guarded){assert(r.headers.get('content-type').startsWith(map[k].mime));assert((await r.arrayBuffer()).byteLength>0)}
    else await r.arrayBuffer();
    count++;
  }
  const m=json(dir+'/manifest.json');
  const binary=Object.keys(m.files).find(k=>k.startsWith('assets/')).slice(6);
  assert.equal((await get(binary)).status,guarded?403:404);
  result[site]={count,rawDenied:true,guarded};console.log(site,count);
 }finally{await server?.dispose();process.chdir(initial)}
}
write(dest+'/result.json',dump(result));
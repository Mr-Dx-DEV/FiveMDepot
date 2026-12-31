// Compare historical exports as inert files. Never import or serve their contents.
import {execFileSync} from 'node:child_process';
import {basename,join,resolve} from 'node:path';
import {lstatSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import process from 'node:process';
import console from 'node:console';
import assert from 'node:assert/strict';
import {targets,sha,safe} from '../apps/asset-policy.mjs';
import {output} from '../apps/build.mjs';
import media from '../apps/media.json' with {type:'json'};

// hero-city.jpg belongs only to the historical comparison, never the public allowlist.
const permitted=new Set(['index.js','sha256.json','assets/site.js','assets/site.css','assets/appearance.js','assets/hero-city.jpg',
  ...media.map(m=>'assets/'+m.file)]);
function snapshot(base,id){
  const files={},root=join(base,output(id));
  for(const dir of ['','assets']){
    const folder=join(root,dir);
    safe(folder);
    for(const file of readdirSync(folder).sort()){
      const name=dir?dir+'/'+file:file;
      if(name==='assets')continue;
      if(!permitted.has(name))throw Error('Unrecognized export entry for '+id);
      const path=join(folder,file);
      safe(path);
      const stat=lstatSync(path);
      assert.ok(stat.isFile()&&stat.nlink===1);
      files[name]=sha(readFileSync(path));
    }
  }
  let manifest;
  try{manifest=JSON.parse(readFileSync(join(root,'sha256.json'),'utf8'))}
  catch{throw Error('Unreadable manifest for '+id)}
  const actual={...files};
  delete actual['sha256.json'];
  const intact=manifest&&Object.keys(actual).length===Object.keys(manifest).length&&
    Object.entries(actual).every(([name,hash])=>manifest[name]===hash);
  return {files,intact};
}
const inventory=base=>Object.fromEntries(targets.map(id=>[id,snapshot(base,id)]));
function run(mode,...args){
  const log=execFileSync(process.execPath,['kwelq-visual/isolate.mjs',mode,...args],{encoding:'utf8',stdio:['ignore','pipe','inherit']});
  const name=basename(log.split(/\r?\n/)[0]);
  assert.match(name,/^prompt15a-(clean|restore)-[A-Za-z0-9_-]+$/);
  const path=resolve('.wrangler',name);
  safe(path);
  const result=JSON.parse(log.split(/\r?\n/).find(line=>line.startsWith('{"results":')));
  assert.equal(result.outbound,0);
  const inputs=JSON.parse(readFileSync(join(path,'inputs.json'),'utf8'));
  for(const [file,hash] of Object.entries(inputs)){
    assert.equal(sha(readFileSync(file)),hash);
    assert.ok(!/^(?:kwelq-admin|storefront-local|kwelq-assist)\//.test(file));
  }
  return {name,result,inputs,packages:inventory(path)};
}
const before=inventory('.');
const first=run('clean'),second=run('clean');
const start=Date.now(),restored=run('restore',first.name);
const restoreMs=Date.now()-start;
for(const repeat of [second,restored]){
  assert.deepEqual(repeat.inputs,first.inputs);
  assert.deepEqual(repeat.packages,first.packages);
  assert.deepEqual(repeat.result,first.result);
}
assert.deepEqual(inventory('.'),before);
const comparison={};
for(const id of targets){
  assert.ok(first.packages[id].intact);
  const old=before[id].files,fresh=first.packages[id].files;
  comparison[id]={priorManifestValid:before[id].intact,priorManifestHash:old['sha256.json'],
    priorOnly:Object.keys(old).filter(k=>!(k in fresh)),
    currentOnly:Object.keys(fresh).filter(k=>!(k in old)),
    changed:Object.keys(fresh).filter(k=>k in old&&old[k]!==fresh[k]),
    identical:Object.keys(fresh).filter(k=>old[k]===fresh[k])};
}
const evidence={runs:[first.name,second.name,restored.name],restoreMs,counts:first.result,comparison,
  inputs:first.inputs,verified:first.packages};
console.log(JSON.stringify({runs:evidence.runs,restoreMs,inputs:Object.keys(first.inputs).length,comparison}));
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});

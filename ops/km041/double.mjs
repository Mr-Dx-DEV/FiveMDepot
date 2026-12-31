import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import console from 'node:console';
import process from 'node:process';
import {tree,write,read,json,dump,sha,hosts} from './common.mjs';
const [first,second,out]=process.argv.slice(2);
assert(!fs.existsSync(out));
const here=path.dirname(fileURLToPath(import.meta.url));
const policy=json(here+'/approved.json');
for(const input of [first,second])assert.equal(sha(dump(tree(input))),policy.base);
for(const [label,input,eol] of [['a',first,'\n'],['b',second,'\r\n']]){
 const dir=out+'/tools-'+label+'/';
 for(const f of ['common.mjs','guard.mjs','access.source','worker.source','aliases.mjs','gateway.source','pack.mjs','approved.json'])write(dir+f,read(here+'/'+f).replaceAll('\n',eol));
 const run=spawnSync(process.execPath,[dir+'pack.mjs',input,out+'/'+label],{stdio:'inherit',windowsHide:true});
 assert.equal(run.status,0);
}
const a=tree(out+'/a');
assert.deepEqual(a,tree(out+'/b'));
const negative=out+'/negative';
fs.cpSync(out+'/a/agency',negative,{recursive:true});
const verify=()=>spawnSync(process.execPath,[negative+'/verify.mjs'],{windowsHide:true}).status;
assert.equal(verify(),0);
fs.appendFileSync(negative+'/worker.mjs','\n');
assert.equal(verify(),1);
fs.copyFileSync(out+'/a/agency/worker.mjs',negative+'/worker.mjs');
assert.equal(verify(),0);
write(negative+'/assets/blocked.txt','unexpected');
assert.equal(verify(),1);
const totals={};
for(const site of Object.keys(hosts)){
 const {files,...stats}=json(out+'/a/'+site+'/manifest.json');
 totals[site]={...stats,files:Object.keys(files).length+1,digest:a[site+'/manifest.json']};
}
const result={input:policy.base,packages:sha(dump(a)),files:Object.keys(a).length,totals};
write(out+'/comparison.json',dump(result));
console.log(result.packages,result.files,'files match. Tamper and unexpected file denied. Pristine rollback passed.');

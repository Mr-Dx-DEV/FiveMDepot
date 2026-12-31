import {readFileSync,existsSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import console from 'node:console';
/* global fetch */
import {folder,digest} from './owner.mjs';
import {catalogue,metrics} from './catalogue.mjs';

const report='docs/project/KWELQ_SELECTION.md';
const files=[report,'.wrangler/owner/kwelq-selection.json',
 ...readdirSync('kwelq-selection').map(f=>'kwelq-selection/'+f),
 ...readdirSync(folder,{recursive:true}).filter(f=>/^(verified\.json|inspection[\\/].+\.json|history-\d+\.json|selection-report\.json|browser\.(json|cjs)|touch\.cjs|disposable\.mjs|.+\.png|types\.log|lint\.log|unit-final\.log|focused\.log)$/.test(f)).map(f=>folder+f)
].sort();
const current=catalogue();
assert.deepEqual(JSON.parse(readFileSync(folder+'selection-report.json','utf8')),JSON.parse(JSON.stringify({...current,counts:metrics(current)})));
let checked=0;
for(const [,href] of readFileSync(report,'utf8').matchAll(/\]\(([^)]+)\)/g)){
 if(href.startsWith('http://127.0.0.1:')){
  const result=await fetch(href,{redirect:'error'});assert.equal(result.status,200,href);await result.arrayBuffer();checked++;
 }else if(!href.startsWith('https://'))assert(existsSync(resolve('docs/project',href)),href);
}
const path=folder+'seal.json',index=Object.fromEntries(files.map(f=>[f,digest(readFileSync(f))]));
if(!existsSync(path))writeFileSync(path,JSON.stringify(index,null,2),{flag:'wx'});
assert.deepEqual(JSON.parse(readFileSync(path,'utf8')),index);
console.log(checked,'local links',files.length,'file hashes',digest(readFileSync(path)));
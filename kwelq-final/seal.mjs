import {readFileSync,writeFileSync,readdirSync,existsSync,statSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import console from 'node:console';
import {digest} from '../kwelq-selection/owner.mjs';
import {templates} from './imports.mjs';
/* global fetch */
const root='.wrangler/km02e2/',doc='docs/project/KWELQ_KM02E2.md';
const json=path=>JSON.parse(readFileSync(root+path,'utf8'));
const files=[doc,'storefront-local/free.ts','storefront-local/inventory.json','.wrangler/owner/kwelq-selection.json','.wrangler/selection/seal.json'];
for(const folder of ['kwelq-final/',root+'captures/']){
 for(const name of readdirSync(folder,{recursive:true})){
  const path=folder+name;if(statSync(path).isFile())files.push(path);
 }
}
for(const name of ['outputs.json','screens.json','qa.json','results.json','updated-candidates.json','regression.log','regression.exit','focused.log','journey.log','video.log','qa.cjs','summary.cjs','captures.cjs','flow.cjs','video-flow.cjs','feedback.cjs','disposable.mjs','journey.cjs','morph.cjs','regress.mjs','candidate-refresh.cjs'])files.push(root+name);
const {temp,hashes}=json('outputs.json');
for(const [site,expected] of Object.entries(hashes)){
 const path=temp+'/apps/'+(site==='preview'?'':site+'/')+'dist/';
 const manifest=path+'sha256.json';
 assert.equal(digest(readFileSync(manifest)),expected);
 for(const [file,sum] of Object.entries(JSON.parse(readFileSync(manifest))))assert.equal(digest(readFileSync(path+file)),sum);
 files.push(manifest);
}
assert.equal(json('results.json').filter(x=>x.status==='Passed').length,20);
assert.equal(json('captures/index.json').length,151);
assert.equal(json('screens.json').counts.length,302);
assert.equal(json('qa.json').metrics.length,160);
for(const name of ['qa','screens','updated-candidates']){
 const data=json(name+'.json');assert.deepEqual(data.errors,[]);assert.deepEqual(data.issues,[]);
 for(const check of data.checks||[])assert.deepEqual(check[2],[]);
}
assert.equal(readFileSync(root+'regression.exit','utf8').trim(),'0');
const links=new Set();
for(const [,url] of readFileSync(doc,'utf8').matchAll(/\]\(([^)]+)\)/g)){
 if(url.startsWith('http://127.0.0.1:'))links.add(url);
 else if(!url.startsWith('https:'))assert(existsSync(resolve('docs/project',url)),url);
}
for(const href of links){
 const res=await fetch(href,{redirect:'error'});assert.equal(res.status,200,href);
 const content=await res.text();
 for(const ext of ['json','csv'])if(href.endsWith('/template.'+ext))assert.equal(content,templates[ext]);
}
const path=root+'seal.json',current=Object.fromEntries(files.sort().map(f=>[f,digest(readFileSync(f))]));
if(!existsSync(path))writeFileSync(path,JSON.stringify(current,null,2),{flag:'wx'});
assert.deepEqual(JSON.parse(readFileSync(path)),current);
console.log(files.length,'verified hashes,',links.size,'local links,',digest(readFileSync(path)));
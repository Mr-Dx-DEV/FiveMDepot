// Standalone first-version fallback, using the already rehearsed 15J response.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,writeFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {plan,project,regular,sha} from './pack-15p.mjs';

const code='export default {fetch(){return new Response(null,{status:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Retry-After":"300"}})}}';
assert.ok(regular(join(project,'kwelq-visual/rollback-15j.mjs')).toString().includes(code));
const [mode,path,...extra]=process.argv.slice(2);
assert.ok(extra.length===0&&(mode==='create'&&!path||mode==='check'&&path));
const root=path?resolve(path):mkdtempSync(resolve(project,'../Kwelq-15P-closed-'));
const pins={};
function file(name,bytes){
  const target=join(root,name);
  if(!path)writeFileSync(target,bytes,{flag:'wx'});
  regular(target,sha(bytes));
  return sha(bytes);
}
for(const {worker} of plan.jobs){
  const dir=join(root,worker);
  if(!path)mkdirSync(dir);
  const config={name:worker,main:'closed.mjs',compatibility_date:'2026-12-08',
    workers_dev:false,preview_urls:false,no_bundle:true};
  const cfg=worker+'/wrangler.jsonc',entry=worker+'/closed.mjs';
  pins[cfg]=file(cfg,JSON.stringify(config,null,2)+'\n');
  pins[entry]=file(entry,code);
  assert.deepEqual(readdirSync(dir).sort(),['closed.mjs','wrangler.jsonc']);
}
const inventory=file('inventory.json',JSON.stringify(pins,null,2)+'\n');
assert.deepEqual(readdirSync(root).sort(),['inventory.json',...plan.jobs.map(j=>j.worker)].sort());
// All source bytes must be known before any local import.
for(const {worker} of plan.jobs){
  const module=await import(pathToFileURL(join(root,worker,'closed.mjs')).href);
  const res=await module.default.fetch();
  assert.equal(res.status,503);
  assert.equal(res.body,null);
  assert.equal(res.headers.get('cache-control'),'no-store');
  assert.equal(res.headers.get('x-robots-tag'),'noindex, nofollow');
}
console.log({root,inventory,closed:plan.jobs.length});

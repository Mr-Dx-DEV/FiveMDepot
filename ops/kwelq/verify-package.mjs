// Standalone verification hook. The reviewer must also compare this file and
// the Worker config to the external review record before invoking Wrangler.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import process from 'node:process';

export const pins={
  agency:'d9dfe1fa5899dbda23384632cb01890e1a4fa741de79c06f41f0c0baf6350927',
  docs:'67666274d17660f1e6f1f9a294561a0eba5c12ab9d6384fc4dfc1f3e863ff456',
  support:'d4f5cd992463f40ad47d8e970a47615e340f46ad27c2ba4960f9187b442b965d',
  store:'f299e216a4444bc7643d71208bca52c332869de400f1bd1e3ea0c5c7a13a65a1',
  preview:'6f4fdd20eb0f723617d47e2dd5eeffae1f81474d5aec5e1feb75084be509b799'
};
export function config(id){
  assert(Object.hasOwn(pins,id));
  return {name:'kwelq-'+id,main:'dist/index.js',compatibility_date:'2026-12-08',no_bundle:true,
    rules:[{type:'Text',globs:[],fallthrough:false}],
    workers_dev:false,preview_urls:false,assets:{directory:'dist/assets',binding:'ASSETS',
      run_worker_first:true,html_handling:'none',not_found_handling:'none'},
    build:{command:'node verify-package.mjs '+id}};
}
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function read(file){
  assert.equal(fs.realpathSync.native(file),resolve(file));
  const stat=fs.lstatSync(file);
  assert(stat.isFile()&&stat.nlink===1);
  return fs.readFileSync(file);
}
export function files(dir,id){
  assert(Object.hasOwn(pins,id));
  const manifest=read(join(dir,'sha256.json'));
  assert.equal(sha(manifest),pins[id]);
  const entries=JSON.parse(manifest);
  const names=Object.keys(entries);
  assert(names.includes('index.js'));
  assert.deepEqual(fs.readdirSync(dir).sort(),['assets','index.js','sha256.json']);
  const assets=names.filter(n=>n!=='index.js');
  assert(assets.every(n=>/^assets\/[a-z0-9-]+\.[a-z0-9]+$/.test(n)));
  assert.deepEqual(fs.readdirSync(join(dir,'assets')).sort(),assets.map(n=>n.slice(7)).sort());
  for(const name of names) assert.equal(sha(read(join(dir,name))),entries[name],name);
  return [...names,'sha256.json'];
}
export function verify(dir,id){
  assert.deepEqual(fs.readdirSync(dir).sort(),['dist','verify-package.mjs','wrangler.jsonc']);
  const raw=read(join(dir,'wrangler.jsonc'));
  assert.deepEqual(JSON.parse(raw),config(id));
  assert.equal(sha(read(join(dir,'verify-package.mjs'))),sha(read(fileURLToPath(import.meta.url))));
  return {manifest:pins[id],config:sha(raw),files:files(join(dir,'dist'),id).length-1};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  verify(dirname(fileURLToPath(import.meta.url)),process.argv[2]);

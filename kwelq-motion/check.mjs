// Re-use the exact closed-package checks in a fresh private directory.
import {readFileSync,mkdirSync,writeFileSync,mkdtempSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import process from 'node:process';
import assert from 'node:assert/strict';
import console from 'node:console';
import {join,resolve} from 'node:path';
import {version} from './build.mjs';
import {sha,targets,safe} from '../apps/asset-policy.mjs';
import {reviewItems} from '../apps/catalogue-review.mjs';

const folder='.wrangler/km02d';
mkdirSync(folder,{recursive:true});safe(folder);
const root=mkdtempSync(folder+'/verified-');
const held=reviewItems();
assert.equal(held.length,29);
for(const id of targets){
  const files=await version(id);
  const path=id==='preview'?'apps/':'apps/'+id+'/';
  mkdirSync(join(root,path,'dist/assets'),{recursive:true});
  const cfg=path+(id==='preview'?'preview.jsonc':'wrangler.jsonc');
  writeFileSync(join(root,cfg),readFileSync(cfg),{flag:'wx'});
  for(const [name,bytes] of files){
    const dest=join(root,path,'dist',name);
    writeFileSync(dest,bytes,{flag:'wx'});
    assert.equal(sha(readFileSync(dest)),sha(bytes));
    if(/\.(js|css)$/.test(name)){
      for(const p of held)assert(!bytes.toString().includes(p.slug)&&!bytes.toString().includes(p.title));
    }
  }
  console.log(id,sha(files.get('sha256.json')));
}
execFileSync(process.execPath,[resolve('apps/verify-closed.mjs')],{cwd:root,stdio:'inherit'});
console.log('Verified in',root);
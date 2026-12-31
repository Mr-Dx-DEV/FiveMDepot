// Offline preflight for an independent reviewer. This command cannot issue acceptance.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import console from 'node:console';
import {read,sha} from './verify-package.mjs';
const dir='.wrangler/km03-local/review-uAqL0u';
const zip=join(dir,'checkpoint.zip');
const bytes=read(join(dir,'manifest.json'));
assert.equal(sha(bytes),'e78e25c48d13011e396479de6e9c861f379c4db2b1567ac3679439cc0329fa03');
assert.equal(sha(read(zip)),'186e8cc3931628b9deaa9ff8b346a8bf840007381e44a5ab2f51242aba55460c');
const {base,blobs}=JSON.parse(bytes);
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
assert.equal(git('rev-parse','HEAD'),base);
assert.equal(git('branch','--show-current'),'develop');
assert.equal(git('diff','--cached','--name-only'),'');
const paths=Object.keys(blobs).sort();
assert.equal(paths.length,49);
const list=execFileSync('tar.exe',['-tf',zip],{encoding:'utf8'}).trim().split(/\r?\n/);
assert.deepEqual(list.sort(),paths);
for(const f of paths){
  const file=execFileSync('tar.exe',['-xOf',zip,f],{maxBuffer:16*1024*1024});
  assert.equal(sha(file),blobs[f].sha256,f);
  assert.equal(git('hash-object','--path='+f,f),blobs[f].oid,f);
  assert.equal(sha(read(join(dir,'regression',f))),blobs[f].sha256,f);
}
const clean='.wrangler/km03-local/containment-Ad57uQ';
const record=JSON.parse(read(join(clean,'summary.json')));
assert.equal(record.develop,base);
assert.equal(record.main,'5427eab334b8f41efd624ab593e4783bf031b1fd');
assert.deepEqual(Object.keys(record.replacements),['database.sql','config.php','core/catalog.php']);
for(const [f,pair] of Object.entries(record.replacements)){
  assert.equal(sha(execFileSync('git',['show',record.main+':'+f])),pair.before,f);
  assert.equal(sha(read(join(clean,f))),pair.after,f);
}
console.log('49 archive entries match working Git blobs and clean rehearsal. Three separate containment digests match. K10 decision outstanding.');

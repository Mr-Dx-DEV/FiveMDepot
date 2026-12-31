import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import process from 'node:process';
import test from 'node:test';
import {URL} from 'node:url';
import {publicationTree} from './plan-15g.mjs';

const manifest=JSON.parse(readFileSync(new URL('./publication-15g.json',import.meta.url)));
const {sites,seed}=manifest;
const git=(args,input)=>execFileSync('git',['--no-optional-locks','--no-replace-objects',...args],{
  input,env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'}
}).toString().trimEnd();

test('review record contains one existing replacement object and no removed SQL',()=>{
  assert.deepEqual(Object.keys(seed).sort(),['branch','base','baseTree','operation','path','mode',
    'localReview','sha256','blob','migrations','resultTree'].sort());
  assert.equal(seed.operation,'replace');
  assert.equal(seed.path,'database.sql');
  assert.equal(seed.mode,'100644');
  assert.equal(git(['hash-object','--no-filters',seed.localReview]),seed.blob);
  assert.equal(git(['rev-parse',seed.base+':migrations']),seed.migrations);
  assert.equal(manifest.authorized||manifest.deploy||manifest.automaticBuild,false);
  assert.equal(sites.baseTree,seed.resultTree);
});

test('tree ordering and serialization agree with existing Git migration metadata',()=>{
  const rows=git(['ls-tree',seed.base+':migrations']).split('\n');
  assert.equal(rows.length,20);
  const entries=rows.map(row=>{
    const [,blob,file]=/^100644 blob ([a-f0-9]{40})\t(.+)$/.exec(row);
    return {path:'kwelq-public/'+file,blob};
  });
  assert.equal(publicationTree(entries.reverse()),seed.migrations);
});

test('read-only Git hashing confirms every publication blob without line-ending filters',()=>{
  const base=resolve(process.env.KWELQ_FROZEN_15D,'monorepo');
  const names=sites.files.map(({path})=>{
    assert.match(path,/^kwelq-public\/[\w./-]+$/);
    assert.ok(!path.split('/').includes('..'));
    return join(base,path).replaceAll('\\','/');
  });
  assert.equal(names.length,70);
  const hashes=git(['hash-object','--no-filters','--stdin-paths'],names.join('\n')+'\n').split(/\r?\n/);
  assert.deepEqual(hashes,sites.files.map(x=>x.blob));
  assert.equal(publicationTree(sites.files),sites.subtree);
});

test('duplicate paths, case collisions, traversal, root overlay and file/directory conflicts refused',()=>{
  const a={path:'kwelq-public/apps/file',blob:'0'.repeat(40)};
  for (const path of [a.path,'kwelq-public/apps/File','kwelq-public/Apps/other','kwelq-public/../x',
    'kwelq-public/.git/config','apps/file','kwelq-public/apps','kwelq-public/apps/file/sub']) {
    assert.throws(()=>publicationTree([a,{...a,path}]));
  }
});

test('unlisted, missing and changed content cannot retain the approved subtree identity',()=>{
  const extra={path:'kwelq-public/extra.txt',blob:'0'.repeat(40)};
  const rest=sites.files.slice(1);
  for (const change of [[...sites.files,extra],rest,[{...sites.files[0],blob:extra.blob},...rest]]) {
    assert.notEqual(publicationTree(change),sites.subtree);
  }
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {digest,exactTree,expectedFiles,prior,sites} from './verify-15b.mjs';
import {safe} from '../apps/asset-policy.mjs';
import {publicMedia} from '../apps/public-media.mjs';

const approved={'app/index.js':digest('fixture'),'app/assets/site.css':digest('css')};
function create(files){
  safe('.wrangler');
  const root=mkdtempSync('.wrangler/prompt15b-test-');
  mkdirSync(join(root,'app','assets'),{recursive:true});
  for(const [path,data] of Object.entries(files))writeFileSync(join(root,path),data,{flag:'wx'});
  return root;
}
const clean={'app/index.js':'fixture','app/assets/site.css':'css'};
test('exact public candidate set has no additional targets or private inputs',()=>{
  const expected=expectedFiles(),names=[];
  for(const [id,host] of Object.entries(sites)){
    names.push(host+'/wrangler.jsonc',host+'/dist/index.js',host+'/dist/sha256.json');
    for(const name of ['appearance.js','site.css','site.js',...publicMedia[id]])names.push(host+'/dist/assets/'+name);
    assert.equal(prior.verified[id].intact,true);
  }
  assert.equal(names.length,35);
  assert.deepEqual(Object.keys(expected).sort(),names.sort());
  assert.ok(!names.some(n=>/admin|preview|\.env|\.sqlite|inventory|\.pdf|employment|backitems|hero-city/i.test(n)));
});
test('allowlist rejects extra files before reading them, even if hidden',()=>{
  exactTree(create(clean),approved);
  for(const path of ['.env.example','app/index.js.map','app/assets/extra.js','app/assets/notes.txt']){
    const root=create({...clean,[path]:'synthetic-only'});
    assert.throws(()=>exactTree(root,approved),{message:'Unexpected or missing release entry'});
  }
});
test('missing, renamed, modified and path-escaping inputs are rejected',()=>{
  for(const files of [{'app/index.js':'fixture'},{'app/index.js':'fixture','app/assets/other.css':'css'}])
    assert.throws(()=>exactTree(create(files),approved),/missing release entry/);
  assert.throws(()=>exactTree(create({...clean,'app/index.js':'different'}),approved),/digest mismatch/);
  const root=create(clean);
  for(const key of ['../outside','/absolute','app/../other','app\\other','app/file:stream'])
    assert.throws(()=>exactTree(root,{[key]:digest('test')}));
});

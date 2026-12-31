import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {join} from 'node:path';
import {infrastructure,prepare} from './prepare.mjs';
import {pins,sha,read,verify} from './verify-package.mjs';

const root='.wrangler/km03-local';
const out=root+'/packages-W5BFJx';
const plan=infrastructure();
test('exact offline host boundary and deny policy',()=>{
  assert.deepEqual(plan.workers.flatMap(w=>w.domains.map(d=>d.pattern)).sort(),
    ['docs.kwelq.com','kwelq.com','preview.kwelq.com','store.kwelq.com','support.kwelq.com','www.kwelq.com']);
  assert.deepEqual(plan.zone.reserved,['admin.kwelq.com']);
  assert(plan.workers.every(w=>!w.enabled&&w.priorVersion===null));
  assert.equal(plan.access.domain,'preview.kwelq.com');
  assert.deepEqual(plan.access.policies,[{decision:'deny',include:[{everyone:{}}]}]);
  assert(!plan.access.bypass&&!plan.access.serviceAuth&&!plan.access.ACCESS_TRUST);
  assert(!plan.repository.auto_build_enabled&&!plan.repository.previews_enabled);
  assert.throws(()=>prepare('../review-uAqL0u'));
});
test('exact seven disabled inbound aliases, no real destination or sending',()=>{
  assert.deepEqual(plan.mail.rules.map(r=>r.matchers[0].value),
    'hello contact sales support billing privacy security'.split(' ').map(a=>a+'@kwelq.com'));
  assert(!plan.mail.enabled&&!plan.mail.outbound&&!plan.mail.catchAll&&!plan.mail.destination);
  for(const r of plan.mail.rules){
    assert(!r.enabled&&r.matchers.length===1&&r.matchers[0].type==='literal'&&r.matchers[0].field==='to');
    assert.deepEqual(r.actions,[{type:'forward',value:[]}]);
  }
});
// These checks use the private KM03 evidence. Never add the directory to CI.
test('all five packages match external record and Wrangler dry-run byte for byte',()=>{
  const bytes=read(out+'/checks.json');
  assert.equal(sha(bytes),'8ec579a93bac0d8b7b812be7003e09392402eb50f7dc94ab2cba7ea7a6cde7be');
  const checks=JSON.parse(bytes);
  assert.equal(sha(read(out+'/plan.json')),checks.plan);
  assert.deepEqual(JSON.parse(read(out+'/plan.json')),plan);
  assert.equal(sha(read('ops/kwelq/verify-package.mjs')),checks.hook);
  for(const id of Object.keys(pins)){
    assert.deepEqual(verify(join(out,id),id),checks.checks[id]);
    const dry=join(out,'dry-'+id);
    assert.deepEqual(fs.readdirSync(dry).sort(),['README.md','index.js']);
    assert.deepEqual(read(join(dry,'index.js')),read(join(out,id,'dist/index.js')));
  }
});
test('reject extra files, changed bytes, cross-app reuse and enabled routes',()=>{
  const dir=fs.mkdtempSync(root+'/negative-');
  fs.cpSync(out+'/preview',dir,{recursive:true});
  const check=()=>verify(dir,'preview');
  check();
  assert.throws(()=>verify(dir,'store'));
  const change=(path,transform)=>{
    const f=join(dir,path);
    const before=read(f);
    fs.writeFileSync(f,transform(before));
    assert.throws(check);
    fs.writeFileSync(f,before);
    check();
  };
  change('wrangler.jsonc',b=>JSON.stringify({...JSON.parse(b),workers_dev:true}));
  for(const path of ['verify-package.mjs','dist/index.js','dist/sha256.json','dist/assets/site.js'])
    change(path,b=>b+'\n');
  fs.writeFileSync(join(dir,'dist/assets/unlisted.txt'),'synthetic rejection test');
  assert.throws(check);
});

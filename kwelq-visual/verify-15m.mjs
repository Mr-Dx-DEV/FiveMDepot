// Read-only validation of the inactive proposal. No runner, builds or Git writes.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import process from 'node:process';
import console from 'node:console';
import {runInNewContext} from 'node:vm';
import {compare,pins} from './compare-15m.mjs';
import {digest,exactTree,read} from './verify-15b.mjs';
import {publicationTree} from './plan-15g.mjs';
const require=createRequire(import.meta.url);
const {yaml}=require('../.wrangler/p3qa/node_modules/playwright-core/lib/utilsBundle.js');
const plan=JSON.parse(readFileSync('kwelq-visual/publication-15m.json','utf8'));
const {seed,sites}=plan;
const bytes=readFileSync('kwelq-visual/ci-15m.yml.proposal');
assert.equal(createHash('sha256').update(bytes).digest('hex'),pins.workflow);
const ci=yaml.parse(bytes.toString());
const git=(...args)=>execFileSync('git',['--no-optional-locks','--no-replace-objects',...args],{
  env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'}
}).toString().trimEnd();
const job=ci.jobs.verify;
assert.deepEqual(Object.keys(ci.jobs),['verify']);
assert.equal(job.name,'Windows verification');
assert.equal(job['runs-on'],'windows-latest');
assert.equal(job.if,undefined);
assert.deepEqual(ci.permissions,{contents:'read'});
assert.deepEqual(ci.on,{pull_request:{branches:['main']},push:{branches:['main',sites.branch,seed.branch]}});
assert.equal(job.permissions,undefined);
assert.equal(job.env.npm_config_ignore_scripts,'true');
assert.equal(job.env.WRANGLER_SEND_METRICS,'false');
assert.equal(job.env.npm_config_audit,'false');
const [checkout,setup,guard,build]=job.steps;
assert.deepEqual(checkout.with,{'persist-credentials':false,'fetch-depth':1});
assert.deepEqual(setup.with,{'node-version':'22.24.0',architecture:'x64','package-manager-cache':false});
const previous=yaml.parse(git('show','dc6c14d:.github/workflows/ci.yml'));
assert.deepEqual(job.steps.filter(s=>s.uses).map(s=>s.uses),previous.jobs.verify.steps.filter(s=>s.uses).map(s=>s.uses));
assert.ok(!/pull_request_target|secrets\.|continue-on-error|upload-artifact|--remote|npx |id-token|environment:/.test(bytes.toString()));
assert.ok(job.steps.every(s=>!s.if));
assert.deepEqual(job.steps.filter(s=>s.run?.includes(' deploy ')).map(s=>s.run),
  ['node node_modules/wrangler/bin/wrangler.js deploy --dry-run --env preview']);
assert.equal(bytes.toString().match(/npm\.cmd ci --ignore-scripts --include=dev --include=optional/g)?.length,2);
// Derive proposed Git object names in memory using the repository's native object format.
const oid=(kind,b)=>createHash('sha1').update(kind+' '+b.length+'\0').update(b).digest('hex');
const raw=(mode,name,id)=>Buffer.concat([Buffer.from(mode+' '+name+'\0'),Buffer.from(id,'hex')]);
function hash(entries) {
  const key=e=>Buffer.from(e.name+(e.mode==='40000'?'/':''));
  const sorted=[...entries].sort((a,b)=>Buffer.compare(key(a),key(b)));
  return oid('tree',Buffer.concat(sorted.map(e=>raw(e.mode,e.name,e.id))));
}
const entries=git('ls-tree','-z',seed.base).split('\0').filter(Boolean).map(row=>{
  const [meta,name]=row.split('\t');
  const [mode,,id]=meta.split(' ');
  return {mode:mode.replace(/^0/,''),name,id};
});
assert.equal(hash(entries),seed.baseTree);
assert.ok(!entries.some(e=>['.github','kwelq-public'].includes(e.name)));
entries.find(e=>e.name===seed.path).id=seed.blob;
assert.equal(hash(entries),seed.resultTree);
const site={name:'kwelq-public',mode:'40000',id:sites.subtree};

const workflow=oid('blob',bytes);

const folder=(name,id)=>({mode:'40000',name,id});
const workflows=hash([{name:'ci.yml',mode:'100644',id:workflow}]);
entries.push(folder('.github',hash([folder('workflows',workflows)])));

const expectedA=hash(entries);
const expectedB=hash([...entries,site]);
assert.equal(expectedA,pins.A);
assert.equal(expectedB,pins.B);
assert.equal(sites.baseTree,pins.A);
assert.equal(sites.resultTree,pins.B);
assert.equal(plan.workflow.blob,workflow);
assert.equal(plan.workflow.sha256,pins.workflow);
assert.equal(seed.resultTree,pins.correction);
assert.equal(sites.subtree,pins.sites);
assert.equal(seed.base,pins.base);
assert.deepEqual(guard.env,{REVIEW_A:'${{ vars.KWELQ_REVIEW_A }}',REVIEW_B:'${{ vars.KWELQ_REVIEW_B }}'});
for(const j of plan.jobs)assert.ok(build.run.includes(j.worker.slice(6)+" = '"+j.expectedManifestSHA256+"'"));

// Only the previously corrected isolated postimage. Never inspect the legacy preimage.
const schema=read('.wrangler/prompt15f-seed-Tuqtie/database.sql');
const [mid,a,merged,b,sha,wrong]='123456'.split('').map(x=>x.repeat(40));
const graph={
  [pins.base]:{tree:pins.original},[mid]:{tree:pins.correction,parents:[pins.base]},
  [a]:{tree:pins.A,parents:[mid]},[merged]:{tree:pins.A,parents:[pins.base,a]},
  [b]:{tree:pins.B,parents:[merged]}
};
const content=(_,file)=>file==='database.sql'?schema:bytes;
const check=(args,replace={},read=content)=>compare(args,id=>replace[id]??graph[id],read);
const A=['A',a],B=['B',b,merged,a];
const records=[check(A),check(B)];
const negatives=[
  [A,{[mid]:{tree:pins.correction,parents:[wrong]}}],
  [A,{[mid]:{tree:wrong,parents:[pins.base]}}],
  [A,{[a]:{tree:pins.A,parents:[mid,wrong]}}],
  [B,{[merged]:{tree:pins.A,parents:[pins.base,wrong]}}],
  [B,{[b]:{tree:pins.B,parents:[a]}}],
  [B,{[b]:{tree:pins.A,parents:[merged]}}],
  [A,{},(_,name)=>name==='database.sql'?schema:Buffer.from('drift')],
  [A,{},(_,name)=>name==='database.sql'?Buffer.from('drift'):bytes],
  [['B',b,'main',a]]
];
for(const args of negatives)assert.throws(()=>check(...args),{code:'ERR_ASSERTION'});

const script=guard.run.split("\n'@ | node -")[0].slice(3);
const root=process.env.KWELQ_FROZEN_15M;
const frozen=join(root,sites.sourceRoot);
const manifest=read(join(root,'release-manifest.json'));
assert.equal(digest(manifest),'8a08ba7491c39742b6269be6593d51086f84ae2060f426adcfee66490f5c4663');
assert.equal(digest(manifest),sites.manifestHash);
const release=JSON.parse(manifest);
assert.equal(release.subtree,pins.sites);
assert.equal(publicationTree(sites.files),pins.sites);
assert.equal(release.evidence['publication.tsv'],sites.listHash);
const allowed={...release.evidence,'release-manifest.json':sites.manifestHash,
  'SHA256SUMS.txt':digest(sites.manifestHash+'  release-manifest.json\n')};
for(const [prefix,files] of [[sites.sourceRoot,release.source],['candidate',release.candidate]]){
  for(const [name,hash] of Object.entries(files))allowed[prefix+'/'+name]=hash;
}
exactTree(root,allowed);
assert.deepEqual(JSON.parse(read(join(root,'cloudflare-plan.json'))).jobs,plan.jobs);
assert.equal(sites.files.length,71);
for(const f of sites.files){
  const name=f.path.slice('kwelq-public/'.length);
  assert.equal(release.source[name],f.sha256);
  const data=read(join(frozen,name));
  assert.equal(data.length,f.bytes);
  assert.equal(oid('blob',data),f.blob);
  assert.equal(digest(data),f.sha256);
}
assert.throws(()=>exactTree(root,{...allowed,'release-manifest.json':'0'.repeat(64)}));
assert.throws(()=>exactTree(root,{...allowed,'unexpected.txt':'0'.repeat(64)}));
assert.throws(()=>publicationTree([...sites.files,sites.files[0]]));
const dependencies=new Map();
for(const f of ['package.json','package-lock.json']){
  dependencies.set(f,git('show',pins.base+':'+f)+'\n');
  dependencies.set(join('/scratch',f),readFileSync(join(frozen,f),'utf8'));
}
let cases=0;
function simulate(stage,eventName,change={}){
  cases++;
  const rec=records[stage];
  const branch=stage?sites.branch:seed.branch;
  const push=eventName!=='pr', feature=eventName==='feature';
  const ref=eventName==='main'?'main':branch;
  const head=feature?rec.head:sha;
  const payload={repository:{id:plan.repositoryId},after:head,before:change.base??rec.base,
    pull_request:{base:{ref:'main',sha:change.base??rec.base},head:{ref,sha:change.tip??rec.head,repo:{id:plan.repositoryId}}}};
  const parents=change.parents??(feature?[rec.parent]:[rec.base,rec.head]);
  const event={GITHUB_SHA:head,GITHUB_EVENT_PATH:'event',GITHUB_ENV:'env',RUNNER_TEMP:'/tmp',
    GITHUB_EVENT_NAME:push?'push':'pull_request',GITHUB_REF_NAME:ref,GITHUB_HEAD_REF:push?'':ref,
    GITHUB_REF:'refs/heads/'+ref,[stage?'REVIEW_B':'REVIEW_A']:change.record??JSON.stringify(rec)};
  const top=(stage?[...entries,site]:entries).map(e=>e.mode.padStart(6,'0')+' '+(e.mode==='40000'?'tree':'blob')+' '+e.id+'\t'+e.name+'\0').join('');
  const repo={
    'rev-parse HEAD':head,
    'rev-parse HEAD^{tree}':change.tree??rec.tree,
    'cat-file commit HEAD':'tree '+rec.tree+'\n'+parents.map(x=>'parent '+x+'\n').join('')+'\nmessage',
    'cat-file blob HEAD:.github/workflows/ci.yml':change.workflow??bytes,
    'ls-tree -z HEAD':top,
    'ls-tree -rz HEAD .github':'100644 blob '+workflow+'\t.github/workflows/ci.yml\0',
    'ls-tree HEAD -- kwelq-public':stage?'040000 tree '+sites.subtree+'\tkwelq-public':'',
    'ls-tree -rz HEAD:kwelq-public':sites.files.map(f=>'100644 blob '+f.blob+'\t'+f.path.slice('kwelq-public/'.length)+'\0').join('')
  };
  let flags='',count=0;
  const modules={
    'node:assert/strict':assert,'node:crypto':{createHash},'node:path':require('node:path'),
    'node:fs':{readFileSync:f=>f==='event'?JSON.stringify(payload):f===change.drift?'changed':dependencies.get(f),
      mkdtempSync:()=>'/scratch',mkdirSync:()=>{},writeFileSync:()=>{count++},appendFileSync:(_,s)=>{flags+=s}},
    'node:child_process':{execFileSync:(_,args)=>{
      if(args[0]==='cat-file'&&args[2].length===40)return Buffer.from(args[2]);
      return Buffer.from(repo[args.join(' ')]);
    }}
  };
  try{
    runInNewContext(script,{require:n=>modules[n],process:{env:event,version:process.version,arch:process.arch}},{timeout:3000});
  }catch(err){
    if(flags)throw Error('Approval emitted before rejection',{cause:err});
    throw err;
  }
  return {count,flags};
}
for(const stage of [0,1]){
  for(const kind of ['pr','feature','main']){
    const ok=simulate(stage,kind);
    assert.equal(ok.count,stage?71:0);
    assert.ok(ok.flags.startsWith('SITE_READY='+(stage?'yes':'no')));
    for(const change of [{record:''},{record:JSON.stringify(records[1-stage])},{parents:[wrong]},
      {workflow:'wrong'},{tree:wrong},{drift:'package-lock.json'},{drift:'package.json'},
      ...(stage?[{drift:join('/scratch','package-lock.json')},{drift:join('/scratch','package.json')}]:[]),
      ...(kind==='feature'?[]:[{base:wrong}]),...(kind==='pr'?[{tip:wrong}]:[])]){
      assert.throws(()=>simulate(stage,kind,change),{code:'ERR_ASSERTION'});
    }
  }
}
console.log({workflow,expectedA,expectedB,historyCases:negatives.length+2,eventCases:cases});

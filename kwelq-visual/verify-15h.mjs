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
const require=createRequire(import.meta.url);
const {yaml}=require('../.wrangler/p3qa/node_modules/playwright-core/lib/utilsBundle.js');
const plan=JSON.parse(readFileSync('kwelq-visual/publication-15g.json'));
const {seed,sites}=plan;
const bytes=readFileSync('kwelq-visual/ci-15h.yml.proposal');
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
assert.deepEqual(ci.on,{pull_request:{branches:['develop','main']},push:{branches:['develop','main','feat/**',seed.branch]}});
assert.equal(job.steps[0].with['persist-credentials'],false);
assert.equal(job.steps[1].with['node-version'],'22.24.0');
const current=yaml.parse(git('show','dc6c14d:.github/workflows/ci.yml'));
assert.deepEqual(job.steps.filter(s=>s.uses).map(s=>s.uses),current.jobs.verify.steps.filter(s=>s.uses).map(s=>s.uses));
const pkg=JSON.parse(git('show',seed.base+':package.json'));
for (const script of ['lint','test','typecheck','cf-typegen','build:preview','verify:assets']) {
  assert.ok(pkg.scripts[script]);
  assert.ok(job.steps.some(s=>s.run?.includes('npm run '+script)||s.run==='npm '+script));
}
assert.equal(pkg.scripts['db:migrate:local'],undefined);
assert.equal(git('ls-tree',seed.base,'worker/migrations'),'');
assert.ok(!/pull_request_target|secrets\.|continue-on-error|upload-artifact|--remote/.test(bytes.toString()));
assert.deepEqual(job.steps.filter(s=>s.run?.includes(' deploy ')).map(s=>s.run),
  ['node node_modules/wrangler/bin/wrangler.js deploy --dry-run --env preview']);
for (const j of plan.jobs) assert.ok(job.steps[3].run.includes(j.expectedManifestSHA256));

// Run only the inline decision and export logic against synthetic process, Git and filesystem interfaces.
const inline=job.steps[2].run.split("\n'@ | node -")[0].slice(3);
function simulate(ref,present,{schema=seed.blob,tree=sites.subtree,mode='100644',push=false}={}) {
  const output=new Map();
  let flags='';
  const api={
    'node:assert/strict':assert,
    'node:path':{join,dirname:require('node:path').dirname},
    'node:fs':{mkdtempSync:()=>'/scratch',mkdirSync:()=>{},writeFileSync:(p,data,o)=>{
      assert.equal(o.flag,'wx');
      assert.ok(!output.has(p));
      output.set(p,data.toString());
    },appendFileSync:(_,s)=>{flags+=s}},
    'node:child_process':{execFileSync:(cmd,args)=>{
      assert.equal(cmd,'git');
      const last=args.at(-1);
      if(args[0]==='cat-file') return Buffer.from(last);
      assert.equal(args[0],'ls-tree');
      const entries={
        'database.sql':'100644 blob '+schema+'\tdatabase.sql',
        'migrations':'040000 tree '+seed.migrations+'\tmigrations',
        'kwelq-public':present?'040000 tree '+tree+'\tkwelq-public':'',
        'HEAD:kwelq-public':sites.files.map(f=>mode+' blob '+f.blob+'\t'+f.path.slice('kwelq-public/'.length)+'\0').join('')
      };
      return Buffer.from(entries[last]);
    }}
  };
  runInNewContext(inline,{require:id=>api[id],process:{env:{RUNNER_TEMP:'/temp',GITHUB_ENV:'file',
    GITHUB_EVENT_NAME:push?'push':'pull_request',GITHUB_REF_NAME:ref,GITHUB_HEAD_REF:push?'':ref}}},{timeout:3000});
  assert.equal(output.size,present?70:0);
  if(present) for(const f of sites.files) assert.equal(output.get(join('/scratch',f.path.slice('kwelq-public/'.length))),f.blob);
  assert.ok(flags.includes('SITE_READY='+(present?'yes':'no')));
}
simulate(seed.branch,false);
simulate(sites.branch,true);
simulate('main',true,{push:true});
for(const args of [[sites.branch,false],[seed.branch,true],[seed.branch,false,{schema:'wrong'}],
  [sites.branch,true,{tree:'wrong'}],[sites.branch,true,{mode:'120000'}]]) assert.throws(()=>simulate(...args));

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
assert.equal(hash([...entries,site]),sites.resultTree);
const workflow=oid('blob',bytes);
const folder=(name,id)=>({mode:'40000',name,id});
const workflows=hash([{name:'ci.yml',mode:'100644',id:workflow}]);
entries.push(folder('.github',hash([folder('workflows',workflows)])));
console.log(JSON.stringify({simulations:8,workflow,sha256:createHash('sha256').update(bytes).digest('hex'),
  proposedA:hash(entries),proposedB:hash([...entries,site])}));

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
import {validateSchema} from './preflight-15f/seed.mjs';
const require=createRequire(import.meta.url);
const {yaml}=require('../.wrangler/p3qa/node_modules/playwright-core/lib/utilsBundle.js');
const plan=JSON.parse(readFileSync('kwelq-visual/publication-15g.json'));
const {seed,sites}=plan;
const bytes=readFileSync('kwelq-visual/ci-15i.yml.proposal');
const ci=yaml.parse(bytes.toString());
const git=(...args)=>execFileSync('git',['--no-optional-locks','--no-replace-objects',...args],{
  env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'}
}).toString().trimEnd();
// Review only the corrected file and fixed reference paths. Never log SQL or PHP text.
const schema=readFileSync('.wrangler/prompt15f-seed-Tuqtie/database.sql');
validateSchema(schema);
assert.equal(seed.base,'5427eab334b8f41efd624ab593e4783bf031b1fd');
assert.equal(git('rev-parse',seed.base+':migrations'),'3ffe3ba59cec9963d65cc88264c1afd062cefd6d');
const productTable=/CREATE TABLE `products` \(([\s\S]+?)\) ENGINE/i.exec(schema.toString())?.[1];
assert.ok(productTable?.includes('`user_id` VARCHAR(36) NOT NULL'));
assert.ok(productTable.includes('FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)'));
const products=git('show',seed.base+':migrations/010_products.sql');
const owners=products.match(/SELECT id FROM users WHERE role = 'ADMIN' ORDER BY created_at LIMIT 1/g);
assert.equal(owners?.length,24);
for(const path of ['api/v1/auth.php','core/google.php','core/discord.php']){
  const inserts=git('show',seed.base+':'+path).split('\n').filter(line=>/INSERT INTO users/i.test(line));
  assert.ok(inserts.length===1 && /\brole\b.*VALUES.*'BUYER'/.test(inserts[0]));
}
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
const pkg=JSON.parse(git('show',seed.base+':package.json'));
for(const name of ['typecheck','lint','test','cf-typegen','build:preview','verify:assets']) {
  assert.ok(pkg.scripts[name]);
  assert.ok(job.steps.some(s=>s.run?.startsWith('npm.cmd run '+name)||s.run==='npm.cmd '+name));
}
assert.equal(pkg.scripts['db:migrate:local'],undefined);
assert.equal(git('ls-tree',seed.base,'worker/migrations'),'');
assert.ok(job.steps.some(s=>s.run?.includes('Unexpected migration inputs')));
for (const j of plan.jobs) assert.ok(build.run.includes(j.worker.slice(6)+" = '"+j.expectedManifestSHA256+"'"));
const semver=require('semver');
const siteLock=readFileSync(join(process.env.KWELQ_FROZEN_15D,sites.sourceRoot,'package-lock.json'));
assert.equal(createHash('sha256').update(siteLock).digest('hex'),sites.files.find(f=>f.path==='kwelq-public/package-lock.json').sha256);
const locks=[JSON.parse(git('show',seed.base+':package-lock.json')),JSON.parse(siteLock)];
const compatible=(a,platform)=>!a||(!a.includes('!'+platform)&&(a.includes(platform)||a.every(s=>s.startsWith('!'))));
for(const lock of locks){
  assert.equal(lock.lockfileVersion,3);
  assert.ok(lock.packages['node_modules/@esbuild/win32-x64']);
  for(const [key,p] of Object.entries(lock.packages)){
    if(key){
      assert.match(p.resolved,/^https:\/\/registry\.npmjs\.org\//);
      assert.match(p.integrity,/^sha512-[A-Za-z0-9+/]+=*$/);
    }
    if(compatible(p.os,'win32')&&compatible(p.cpu,'x64')&&p.engines?.node) assert.ok(semver.satisfies('22.24.0',p.engines.node),key);
  }
}
assert.ok(locks[0].packages['node_modules/@cloudflare/workerd-windows-64']);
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
assert.equal(oid('blob',schema),seed.blob);
const folder=(name,id)=>({mode:'40000',name,id});
const workflows=hash([{name:'ci.yml',mode:'100644',id:workflow}]);
entries.push(folder('.github',hash([folder('workflows',workflows)])));

const expectedA=hash(entries);
const expectedB=hash([...entries,site]);
const inline=guard.run.split("\n'@ | node -")[0].slice(3);
const id=plan.repositoryId;
const sha='1'.repeat(40);
let simulations=0;
function simulate({ref=seed.branch,present=false,push=false,base=present?sha:seed.base,repo=id,head=id,
  target='main',checkoutSha=sha,version=process.version,extra='',changed='',otherWorkflow='',siteTree=sites.subtree,
  siteMode='100644',eventName=push?'push':'pull_request',fileCount=70}={}){
  simulations++;
  const output=new Map();
  let flags='';
  const event={repository:{id:repo},after:sha,before:base,
    pull_request:{head:{repo:{id:head},ref},base:{ref:target,sha:base}}};
  const all=present?[...entries,{...site,id:siteTree}]:entries;
  const top=all.map(e=>e.mode.padStart(6,'0')+' '+(e.mode==='40000'?'tree':'blob')+' '+
    (e.name===changed?sha:e.id)+'\t'+e.name+'\0').join('')+extra;
  const api={
    'node:assert/strict':assert,'node:crypto':{createHash},'node:path':require('node:path'),
    'node:fs':{readFileSync:()=>JSON.stringify(event),mkdtempSync:()=>'/scratch',mkdirSync:()=>{},
      writeFileSync:(p,data,o)=>{assert.equal(o.flag,'wx');assert.ok(!output.has(p));output.set(p,data.toString());},
      appendFileSync:(_,s)=>{flags+=s}},
    'node:child_process':{execFileSync:(cmd,args)=>{
      assert.equal(cmd,'git');
      if(args[0]==='cat-file') return Buffer.from(args.at(-1));
      const answers={
        'rev-parse HEAD':checkoutSha,
        'ls-tree -z HEAD':top,
        'ls-tree -rz HEAD .github':'100644 blob '+workflow+'\t.github/workflows/ci.yml\0'+otherWorkflow,
        'ls-tree HEAD -- kwelq-public':present?'040000 tree '+siteTree+'\tkwelq-public':'',
        'ls-tree -rz HEAD:kwelq-public':sites.files.slice(0,fileCount).map(f=>siteMode+' blob '+f.blob+'\t'+f.path.slice('kwelq-public/'.length)+'\0').join('')
      };
      return Buffer.from(answers[args.join(' ')]);
    }}
  };
  const env={RUNNER_TEMP:'/tmp',GITHUB_EVENT_PATH:'event',GITHUB_ENV:'env',GITHUB_EVENT_NAME:eventName,
    GITHUB_SHA:sha,GITHUB_REF:'refs/heads/'+ref,GITHUB_REF_NAME:ref,GITHUB_HEAD_REF:push?'':ref};
  try {
    runInNewContext(inline,{require:key=>api[key],process:{version,arch:process.arch,env}},{timeout:3000});
  } catch(err){
    if(flags||output.size) throw Error('Late rejection',{cause:err});
    throw err;
  }
  return {flags,output};
}
const B={ref:sites.branch,present:true};
for(const input of [{},B,{push:true},{...B,push:true},{push:true,ref:'main'},{...B,push:true,ref:'main'}]){
  const {flags,output}=simulate(input);
  assert.equal(output.size,input.present?70:0);
  assert.equal(flags,input.present?'SITE_READY=yes\nSITE_ROOT=/scratch\n':'SITE_READY=no\n');
  if(input.present) for(const f of sites.files) assert.equal(output.get(join('/scratch',f.path.slice('kwelq-public/'.length))),f.blob);
}
for(const input of [{ref:sites.branch},{present:true},{base:sha},{...B,base:seed.base},{ref:'other'},{head:0},
  {repo:0},{target:'develop'},{checkoutSha:'wrong'},{version:'v22.18.0'},{eventName:'pull_request_target'},
  {push:true,ref:'main',base:sha},{...B,push:true,ref:'main',base:seed.base},
  ...['database.sql','migrations','package.json','scripts','package-lock.json','wrangler.jsonc'].map(changed=>({changed})),
  {extra:'100644 blob '+sha+'\textra\0'},{otherWorkflow:'100644 blob '+sha+'\t.github/workflows/extra.yml\0'},
  {...B,siteTree:sha},{...B,fileCount:69},{...B,siteMode:'120000'}]){
  assert.throws(()=>simulate(input),err=>err.code==='ERR_ASSERTION'||err.name==='TypeError'&&input.siteMode==='120000');
}
console.log(JSON.stringify({ownerLookups:owners.length,simulations,workflow,sha256:createHash('sha256').update(bytes).digest('hex'),
  proposedA:expectedA,proposedB:expectedB,dependencies:locks.map(x=>Object.keys(x.packages).length-1)}));

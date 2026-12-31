// Repackage only reviewed branding changes over the pinned 15B source proposal.
// Run from the checkout root after the isolated app tests. No publication operations.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import process from 'node:process';
import console from 'node:console';
import {digest,exactTree,expectedFiles,read,sites} from './verify-15b.mjs';

assert.equal(process.version,'v22.24.0');
const baseline=resolve(process.argv[2]),runName=process.argv[3];
assert.match(runName,/^prompt13-apps-[A-Za-z0-9_-]+$/);
const tested=resolve('.wrangler',runName);
const index=read(join(baseline,'release-manifest.json'));
const parent=digest(index);
assert.equal(parent,'5c814cd7bfafde8dd08ec2d28218102d0cfc4a5ac02d4033e178c24fd1c80174');
const m=JSON.parse(index);
assert.deepEqual(m.candidate,expectedFiles());
exactTree(join(baseline,'source'),m.source);
exactTree(join(baseline,'candidate'),m.candidate);
const originalPlan=read(join(baseline,'cloudflare-plan.json'));
assert.equal(digest(originalPlan),m.evidence['cloudflare-plan.json']);
const plan=JSON.parse(originalPlan);
assert.equal(plan.deploy,false);
assert.equal(plan.automaticBuild,false);
const source={},candidate={},outputs={},deps={};
const changes=['apps/store/app.json','apps/ui.ts','apps/agency/index.ts'];
const prefix='kwelq-public';
const blocked=/(?:five|5)[\s._-]*m[\s._-]*depot|storefront-local|N3X Store/i;
const json=value=>JSON.stringify(value,null,2)+'\n';
const list=['SHA256\tBytes\tLineEndings\tSourceRelative\tProposedRepositoryPath'];
function write(path,data){
  mkdirSync(dirname(path),{recursive:true});
  assert.equal(realpathSync.native(dirname(path)),resolve(dirname(path)));
  writeFileSync(path,data,{flag:'wx'});
}
assert.equal(realpathSync.native('.wrangler'),resolve('.wrangler'));
const scratch=mkdtempSync(resolve('.wrangler','prompt15d-')),cwd=join(scratch,prefix);
for(const name of Object.keys(m.source).sort()){
  const data=changes.includes(name)?read(name):read(join(baseline,'source',name));
  if(![...m.derivedSources,...m.addedSources].includes(name)){
    assert.equal(digest(data),digest(read(name)),name);
    assert.equal(digest(data),digest(read(join(tested,name))),name);
  }
  assert.equal(digest(data)!==m.source[name],changes.includes(name),name);
  if(!data.includes(0))assert.ok(!blocked.test(data.toString()),name);
  source[name]=digest(data);
  const eol=data.includes(0)?'binary':data.toString().includes('\r\n')?'CRLF':'LF';
  list.push([source[name],data.length,eol,name,prefix+'/'+name].join('\t'));
  write(join(cwd,name),data);
}
exactTree(cwd,source);
// Reuse existing dependencies in scratch only. No install, .env or provider config.
function mirror(dir){
  assert.equal(realpathSync.native(dir),resolve(dir));
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    if(entry.name.startsWith('.')||['src','node_modules'].includes(entry.name))continue;
    const name=dir+'/'+entry.name;
    if(entry.isDirectory())mirror(name);
    else if(/\.(js|mjs|cjs|json)$/.test(name)){
      const data=read(name);
      deps[name]=digest(data);
      write(join(cwd,name),data);
    }
  }
}
for(const id of ['hono','zod'])mirror('node_modules/'+id);
for(const [file,hash] of Object.entries(m.requirements.tools))assert.equal(digest(read(file)),hash);
const env={npm_config_offline:'true',WRANGLER_SEND_METRICS:'false'};
for(const key of ['PATH','SystemRoot','WINDIR','ComSpec','PATHEXT','NUMBER_OF_PROCESSORS'])
  if(process.env[key])env[key]=process.env[key];
const tmp=mkdtempSync(join(scratch,'temp-'));
for(const key of ['HOME','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP','WRANGLER_HOME'])env[key]=tmp;
for(const [id,host] of Object.entries(sites)){
  const job=plan.jobs.find(j=>j.host===host);
  job.root=prefix;
  assert.equal(job.worker,'kwelq-'+id);
  assert.equal(job.configuration,'apps/'+id+'/wrangler.jsonc');
  assert.equal(job.binding,'ASSETS');
  for(const op of ['build','verify']){
    assert.equal(job[op],'node apps/build.mjs '+op+' '+id);
    execFileSync(process.execPath,['apps/build.mjs',op,id],{cwd,env,stdio:['ignore','pipe','inherit']});
  }
  const app=JSON.parse(read(join(cwd,'apps',id,'app.json')));
  assert.equal(app.origin,'https://'+host);
  if(id==='store')assert.equal(app.entry,job.entry);
  for(const [path,oldHash] of Object.entries(m.candidate)){
    if(!path.startsWith(host+'/'))continue;
    const name='apps/'+id+'/'+path.slice(host.length+1);
    const data=read(join(cwd,name)),hash=digest(data);
    assert.equal(hash,digest(read(join(tested,name))),name);
    assert.equal(hash!==oldHash,name===job.bundle||name===job.manifest,name);
    if(!data.includes(0))assert.ok(!blocked.test(data.toString()),name);
    outputs[name]=hash;
    candidate[path]=hash;
  }
  job.expectedManifestSHA256=outputs[job.manifest];
}
exactTree(cwd,{...source,...deps,...outputs});
const root=mkdtempSync(resolve('..','Kwelq-15D-'));
const monorepo=join(root,'monorepo',prefix);
for(const name of Object.keys(source))write(join(monorepo,name),read(join(cwd,name)));
for(const path of Object.keys(candidate)){
  const [host,...parts]=path.split('/');
  const id=Object.keys(sites).find(k=>sites[k]===host);
  write(join(root,'candidate',path),read(join(cwd,'apps',id,...parts)));
}
exactTree(monorepo,source);
exactTree(join(root,'candidate'),candidate);
plan.repository='Mr-Dx-DEV/Kwelq';
plan.status='PROPOSED ONLY';
const evidence={'publication.tsv':list.join('\n')+'\n','cloudflare-plan.json':json(plan)};
const tools=['kwelq-visual/release-15d.mjs','apps/hosts.test.mjs','apps/public.test.mjs'];
const manifest={brand:'Kwelq',showcase:'N3X',decision:'HOLD',publicationAuthorized:false,externalAttestation:false,
  priorManifest:parent,sourceRoot:'monorepo/'+prefix,source,candidate,changes,algorithm:'SHA-256',
  evidence:Object.fromEntries(Object.entries(evidence).map(([p,data])=>[p,digest(data)])),
  checks:Object.fromEntries(tools.map(p=>[p,digest(read(p))])),excluded:m.excluded,
  runtime:{node:process.version,binary:digest(read(process.execPath)),dependencies:m.requirements.runtime,build:m.requirements.build},
  bindingNames:['ASSETS'],environmentNames:[],secretNames:[],blockers:m.blockers};
for(const [name,data] of Object.entries(evidence))write(join(root,name),data);
write(join(root,'release-manifest.json'),json(manifest));
write(join(root,'SHA256SUMS.txt'),digest(json(manifest))+'  release-manifest.json\n');
console.log(json({root,scratch,manifest:digest(json(manifest)),files:Object.keys(candidate).length}));

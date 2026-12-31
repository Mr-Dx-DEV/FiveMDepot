// Run from the checkout root. Build only the four pinned public packages.
// No deployment or installation steps. Every destination is new.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,writeFileSync,readdirSync,realpathSync} from 'node:fs';
import {basename,dirname,join,resolve} from 'node:path';
import process from 'node:process';
import console from 'node:console';
import {checkpoint,digest,exactTree,expectedFiles,prior,read,sites} from './verify-15b.mjs';
import {publicMedia} from '../apps/public-media.mjs';
import {SECRET_PATTERNS} from '../scripts/asset-policy.mjs';

const json=value=>JSON.stringify(value,null,2)+'\n';
const write=(file,data)=>{
  mkdirSync(dirname(file),{recursive:true});
  assert.equal(realpathSync.native(dirname(file)),resolve(dirname(file)));
  writeFileSync(file,data,{flag:'wx'});
};
function current(path){
  const bytes=read(path);
  if(digest(bytes)!==prior.inputs[path])throw Error('Checkpoint input drift');
  return bytes;
}
for(const path of Object.keys(prior.inputs))current(path);
const root=resolve('..');
assert.equal(realpathSync.native(root),root);
assert.equal(realpathSync.native('.wrangler'),resolve('.wrangler'));
const workspace=mkdtempSync(join(root,'Kwelq-15B-'));
console.log(workspace);
const source=join(workspace,'source'),candidate=join(workspace,'candidate');
const scratch=mkdtempSync(resolve('.wrangler','prompt15b-'));
const ids=Object.keys(sites);
const sources={};
const add=(name,data)=>{
  if(SECRET_PATTERNS.some(p=>p.test(data.toString())))throw Error('Source screening failed');
  write(join(source,name),data);
  sources[name]=digest(data);
};
// Positive list is the SHA-256 pinned 15A input ledger minus these entries.
// Skip preview-only and previous rehearsal tools. Replace mixed metadata below.
const omitted=['apps/preview.ts','apps/route.ts','apps/preview.jsonc','apps/check-preview.mjs',
  'apps/verify-closed.mjs','kwelq-visual/isolate.mjs','kwelq-visual/compare-exports.mjs'];
const derived=['package.json','package-lock.json','apps/media.json'];
for(const name of Object.keys(prior.inputs)){
  if(!omitted.includes(name)&&!derived.includes(name))add(name,current(name));
}
const media=JSON.parse(current('apps/media.json'));
const approved=new Set(Object.values(publicMedia).flat());
const kept=media.filter(item=>approved.has(item.file));
assert.deepEqual(new Set(kept.map(item=>item.file)),approved);
for(const row of kept)assert.equal(sources['apps/media/'+row.file],row.sha256);
add('apps/media.json',json(kept));
assert.equal(read('.node-version').toString().trim(),'22');
add('.node-version','22\n');
add('.gitignore','node_modules/\ndist/\n.wrangler/\n.env*\n.dev.vars*\n*.log\n*.sqlite*\n*.sql\n*.pem\n*.key\n*.pdf\n');
// Materialize a private, build-only proposal. No scripts inherited from the legacy package.
const lock=JSON.parse(current('package-lock.json')).packages;
const version=id=>lock['node_modules/'+id].version;
const pkg={name:'kwelq-public',version:'0.0.0',private:true,type:'module',
  engines:{node:'>=22.19.0'},dependencies:{hono:version('hono'),zod:version('zod')},
  devDependencies:{esbuild:version('esbuild')}};
const packages={'':{...pkg}};
delete packages[''].private;
delete packages[''].type;
for(const name of ['hono','zod','esbuild',...Object.keys(lock['node_modules/esbuild'].optionalDependencies)]){
  const key='node_modules/'+name;
  const row=lock[key];
  assert.ok(row.integrity.startsWith('sha512-')&&row.resolved.startsWith('https://registry.npmjs.org/'));
  if(name.startsWith('@esbuild/'))assert.equal(row.version,version('esbuild'));
  packages[key]={...row};
  if(name==='esbuild'||name.startsWith('@esbuild/'))packages[key].dev=true;
}
add('package.json',json(pkg));
add('package-lock.json',json({name:pkg.name,version:pkg.version,lockfileVersion:3,requires:true,packages}));
exactTree(source,sources);

const toolVersions={};
for(const id of ['esbuild','@esbuild/win32-x64','hono','zod','miniflare','workerd','@cloudflare/workerd-windows-64']){
  const installed=JSON.parse(read('node_modules/'+id+'/package.json')).version;
  assert.equal(installed,version(id));
  toolVersions[id]=installed;
}
const hashes=names=>Object.fromEntries(names.map(name=>[name,digest(read(name))]));
const tools=hashes(['node_modules/esbuild/lib/main.js','node_modules/@esbuild/win32-x64/esbuild.exe',
  'node_modules/@cloudflare/workerd-windows-64/bin/workerd.exe','kwelq-visual/verify-15b.mjs','kwelq-visual/release-15b.mjs']);
const env={};
for(const key of ['PATH','SystemRoot','WINDIR','ComSpec','PATHEXT','NUMBER_OF_PROCESSORS'])
  if(process.env[key])env[key]=process.env[key];
const guard=join(scratch,'offline.cjs');
write(guard,String.raw`
const {Socket}=require('node:net');
const connect=Socket.prototype.connect;
Socket.prototype.connect=function(...args){
  const [opt,second]=Array.isArray(args[0])?args[0]:args;
  const host=typeof opt==='object'?opt.host:typeof second==='string'?second:undefined;
  if(host&&!['localhost','127.0.0.1','::1','[::1]'].includes(host))throw Error('Nonlocal socket blocked');
  return connect.apply(this,args);
};
`);
function run(cwd,args){
  const tmp=mkdtempSync(join(scratch,'temp-'));
  const clean={...env,WRANGLER_SEND_METRICS:'false',CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false',
    npm_config_offline:'true',npm_config_update_notifier:'false',NODE_OPTIONS:'--require="'+guard.replaceAll('\\','/')+'"'};
  for(const key of ['HOME','USERPROFILE','APPDATA','LOCALAPPDATA','XDG_CONFIG_HOME','TEMP','TMP','WRANGLER_HOME'])clean[key]=tmp;
  return execFileSync(process.execPath,args,{cwd,env:clean,encoding:'utf8',stdio:['ignore','pipe','inherit']});
}
// Mirror only already installed JS dependencies into disposable build roots.
// The local esbuild API is resolved from the checkout. No dependency enters the workspace.
function mirror(dir,cwd){
  assert.equal(realpathSync.native(dir),resolve(dir));
  for(const entry of readdirSync(dir,{withFileTypes:true})){
    if(entry.name.startsWith('.')||entry.name==='src'||entry.name==='node_modules')continue;
    const path=join(dir,entry.name);
    if(entry.isDirectory())mirror(path,cwd);
    else if(/\.(?:js|mjs|cjs|json)$/.test(entry.name))write(join(cwd,path),read(path));
  }
}
const builds=[];
const expected=expectedFiles();
function build(targets,collect){
  const cwd=mkdtempSync(join(scratch,'build-'));
  for(const name of Object.keys(sources))write(join(cwd,name),read(join(source,name)));
  exactTree(cwd,sources);
  for(const pkg of ['hono','zod'])mirror('node_modules/'+pkg,cwd);
  for(const op of ['build','verify'])run(cwd,['apps/build.mjs',op,...targets]);
  const manifests={};
  for(const id of targets){
    const host=sites[id],base=join(cwd,'apps',id);
    exactTree(join(base,'dist'),prior.verified[id].files);
    for(const [name,hash] of Object.entries(expected)){
      if(!name.startsWith(host+'/'))continue;
      const bytes=read(join(base,name.slice(host.length+1)));
      assert.equal(digest(bytes),hash);
      if(collect)write(join(candidate,name),bytes);
    }
    manifests[id]=digest(read(join(base,'dist/sha256.json')));
  }
  builds.push({directory:basename(cwd),manifests});
}
build(ids,false);
for(const id of ids)build([id],true);
exactTree(candidate,expected);
const verifier='kwelq-visual/verify-15b.mjs';
const routes=JSON.parse(run(process.cwd(),[verifier,candidate]));
const restore=join(scratch,'restore');
for(const path of Object.keys(expected))write(join(restore,path),read(join(candidate,path)));
assert.deepEqual(JSON.parse(run(process.cwd(),[verifier,restore])),routes);
exactTree(source,sources);
exactTree(candidate,expected);
for(const name of Object.keys(prior.inputs))current(name);
assert.deepEqual(hashes(Object.keys(tools)),tools);
const plan={status:'PROPOSED ONLY',automaticBuild:false,deploy:false,environmentVariables:[],secrets:[],
  jobs:ids.map(id=>({host:sites[id],root:'.',worker:'kwelq-'+id,configuration:'apps/'+id+'/wrangler.jsonc',
    entry:'apps/'+id+(['store','docs'].includes(id)?'/public.ts':'/index.ts'),
    build:'node apps/build.mjs build '+id,verify:'node apps/build.mjs verify '+id,
    bundle:'apps/'+id+'/dist/index.js',assets:'apps/'+id+'/dist/assets',binding:'ASSETS',
    manifest:'apps/'+id+'/dist/sha256.json'}))};
write(join(workspace,'cloudflare-plan.json'),json(plan));
write(join(workspace,'routes.json'),json(routes));
const oldOnly=[...new Set(ids.flatMap(id=>prior.comparison[id].priorOnly.map(path=>path.slice(7))))];
const findings=Object.fromEntries(['Historical database credentials','Legacy administrator seed','NextAuth signing trust',
  'Resend and Google integrations','Historical hosting and GitHub exposure','Build custody and independence',
  'Hosted administration and sessions','Access and alternate origins','Preview assistant and service boundary',
  'Distribution and business rights','Tebex and Stripe','Backup protection and availability'].map((component,i)=>
    [String(i+1).padStart(2,'0'),{severity:i<2?'Critical':'High',component,status:'OPEN'}]));
const manifest={decision:'HOLD',externalAttestation:false,publicationAuthorized:false,checkpoint,
  hashAlgorithm:'SHA-256',source:sources,candidate:expected,derivedSources:derived,addedSources:['.node-version','.gitignore'],
  evidence:{'cloudflare-plan.json':digest(json(plan)),'routes.json':digest(json(routes))},
  excluded:{policy:'Default deny. Only exact paths in source and candidate above are included in each respective tree.',
    omittedInputs:omitted,replacedInputs:derived,withheldMedia:oldOnly.map(file=>'apps/media/'+file),
    previousExports:[...ids.map(id=>'apps/'+id+'/dist/**'),'apps/dist/**','dist/**'],
    privateOrUnrelated:['.git/**','.github/**','.wrangler/**','node_modules/**','**/.env*','**/.dev.vars*','**/*.pem','**/*.key',
      '**/credentials.json','**/*.sql','**/*.sqlite*','**/*.db','**/*.dump','**/*.pdf','**/*.doc*','**/*.log','**/*.tmp','**/*.map',
      '**/uploads/**','**/backups/**','**/*.php','admin/**','dashboard/**','api/**','core/**','worker/** except worker/src/domain/sanitize.ts',
      'kwelq-admin/**','kwelq-assist/**','storefront-local/**','ops/**','docs/**','wrangler.jsonc','images/**','**/inventory.json'],
    candidateAlsoExcludes:'All build source, dependency files, verification tools and review evidence. Config and checksums are control files outside dist/assets.'},
  requirements:{nodeLine:22,minimum:'22.19.0',runtime:pkg.dependencies,build:pkg.devDependencies,
    bindingNames:['ASSETS'],secretNames:[],environmentNames:[],toolVersions,observedNode:process.version,
    platform:process.platform,arch:process.arch,nodeBinary:digest(read(process.execPath)),tools},
  replay:{scratch:basename(scratch),builds,restored:true,checks:routes.checks,pages:routes.pages,links:routes.links,outbound:routes.outbound},
  blockers:findings};
const text=json(manifest);
write(join(workspace,'release-manifest.json'),text);
write(join(workspace,'SHA256SUMS.txt'),digest(text)+'  release-manifest.json\n');
console.log(json({workspace,scratch,digest:digest(text),sources:Object.keys(sources).length,files:Object.keys(expected).length,checks:routes.checks}));

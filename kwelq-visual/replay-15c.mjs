// Read-only against the 15B workspace. One joint build on the pinned Node line.
// No Git or provider operations. All outputs go to a new ignored directory.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readdirSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import console from 'node:console';
import {digest,exactTree,expectedFiles,read,sites} from './verify-15b.mjs';

assert.equal(process.version,'v22.24.0');
const base=resolve(process.argv[2]);
const pin='5c814cd7bfafde8dd08ec2d28218102d0cfc4a5ac02d4033e178c24fd1c80174';
const raw=read(join(base,'release-manifest.json'));
assert.equal(digest(raw),pin);
const m=JSON.parse(raw);
assert.deepEqual(m.candidate,expectedFiles());
const tree={...m.evidence,'release-manifest.json':pin,'SHA256SUMS.txt':digest(pin+'  release-manifest.json\n')};
for(const dir of ['source','candidate']){
  for(const [name,hash] of Object.entries(m[dir]))tree[dir+'/'+name]=hash;
}
exactTree(base,tree);
for(const [file,hash] of Object.entries(m.requirements.tools))assert.equal(digest(read(file)),hash);
for(const [id,version] of Object.entries(m.requirements.toolVersions)){
  assert.equal(JSON.parse(read(join('node_modules',id,'package.json'))).version,version);
}
const prefix='kwelq-public/';
const paths=Object.keys(m.source).sort();
assert.equal(paths.length,70);
assert.equal(new Set(paths.map(path=>path.toLowerCase())).size,paths.length);
assert.equal(realpathSync.native('.wrangler'),resolve('.wrangler'));
const root=mkdtempSync(resolve('.wrangler','prompt15c-'));
console.log(root);
const cwd=join(root,prefix);
function write(path,bytes){
  mkdirSync(dirname(path),{recursive:true});
  assert.equal(realpathSync.native(dirname(path)),resolve(dirname(path)));
  writeFileSync(path,bytes,{flag:'wx'});
}
const rows=['SHA256\tBytes\tLineEndings\tSourceRelative\tProposedRepositoryPath'];
for(const name of paths){
  const data=read(join(base,'source',name));
  const text=data.toString();
  const endings=data.includes(0)?'binary':text.includes('\r\n')?(/(?<!\r)\n/.test(text)?'mixed':'CRLF'):'LF';
  rows.push([m.source[name],data.length,endings,name,prefix+name].join('\t'));
  write(join(cwd,name),data);
}
exactTree(cwd,m.source);
const list=rows.join('\n')+'\n';
write(join(root,'publication-15C.tsv'),list);
// Use only already present build dependencies, outside the reviewed source snapshot.
const dependencies={};
function mirror(path){
  assert.equal(realpathSync.native(path),resolve(path));
  for(const entry of readdirSync(path,{withFileTypes:true})){
    if(entry.name.startsWith('.')||['src','node_modules'].includes(entry.name))continue;
    const file=path+'/'+entry.name;
    if(entry.isDirectory())mirror(file);
    else if(/\.(?:js|mjs|cjs|json)$/.test(file)){
      const data=read(file);
      write(join(cwd,file),data);
      dependencies[file]=digest(data);
    }
  }
}
for(const name of ['hono','zod'])mirror('node_modules/'+name);
const guard=join(root,'local-only.cjs');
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
function run(directory,...args){
  const tmp=mkdtempSync(join(root,'temp-'));
  const env={WRANGLER_SEND_METRICS:'false',CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false',
    npm_config_offline:'true',npm_config_update_notifier:'false',NODE_OPTIONS:'--require="'+guard.replaceAll('\\','/')+'"'};
  for(const key of ['PATH','SystemRoot','WINDIR','ComSpec','PATHEXT','NUMBER_OF_PROCESSORS'])
    if(process.env[key])env[key]=process.env[key];
  for(const key of ['HOME','USERPROFILE','APPDATA','LOCALAPPDATA','XDG_CONFIG_HOME','TEMP','TMP','WRANGLER_HOME'])env[key]=tmp;
  return execFileSync(process.execPath,args,{cwd:directory,env,encoding:'utf8',stdio:['ignore','pipe','inherit']});
}
for(const op of ['build','verify'])run(cwd,'apps/build.mjs',op,...Object.keys(sites));
const plan=JSON.parse(read(join(base,'cloudflare-plan.json')));
assert.equal(plan.jobs.length,4);
assert.equal(plan.deploy,false);
assert.equal(plan.automaticBuild,false);
const candidate=join(root,'candidate'),outputs={};
for(const [id,host] of Object.entries(sites)){
  const job=plan.jobs.find(row=>row.host===host);
  assert.equal(job.worker,'kwelq-'+id);
  assert.equal(job.configuration,'apps/'+id+'/wrangler.jsonc');
  assert.equal(job.build,'node apps/build.mjs build '+id);
  assert.equal(job.verify,'node apps/build.mjs verify '+id);
  for(const [path,hash] of Object.entries(m.candidate)){
    if(!path.startsWith(host+'/'))continue;
    const relative='apps/'+id+'/'+path.slice(host.length+1);
    const result=read(join(cwd,relative));
    assert.equal(digest(result),hash);
    assert.ok(Buffer.compare(result,read(join(base,'candidate',path)))===0);
    write(join(candidate,path),result);
    outputs[relative]=hash;
  }
}
exactTree(cwd,{...m.source,...dependencies,...outputs});
exactTree(candidate,m.candidate);
const routes=JSON.parse(run(process.cwd(),'kwelq-visual/verify-15b.mjs',candidate));
assert.deepEqual(routes,JSON.parse(read(join(base,'routes.json'))));
exactTree(base,tree);
const evidence={priorManifest:pin,node:process.version,binary:digest(read(process.execPath)),source:paths.length,
  listDigest:digest(list),matched:Object.keys(outputs).length,checks:routes.checks,pages:routes.pages,
  links:routes.links,outbound:routes.outbound,independentAttestation:false,decision:'HOLD'};
write(join(root,'result.json'),JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify(evidence));

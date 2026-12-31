// Local, offline CI entry. Run from the trusted tools checkout, outside the publication tree.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readdirSync, realpathSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {publicationTree} from './plan-15g.mjs';
import {revision} from './source-15m.mjs';
import {verify} from './check-15m.mjs';
import process from 'node:process';
import console from 'node:console';
import {digest, exactTree, read, sites} from './verify-15b.mjs';

const pin = '9534c3a28b25280123d9de530607d7dd8e770e567ae06eba546a75fe02817cc2';
const tools = {
  'esbuild/lib/main.js':'61ec0ba144ff93f4bf0e96ad6fab6f430ede0aa13e27ace8063ed63ba416b3cd',
  'esbuild/package.json':'9d0bc453f4e791553c4cc2298ba023b409241fd9801e494741666eb0f6051490',
  '@esbuild/win32-x64/esbuild.exe':'c7bee37877d0aa6a046e52783fa0a2cf1a9ce5579d68bb3083bda99d4bff18ef'
};

export function checkpoint(root) {
  const buf = read(join(root,'release-manifest.json'));
  assert.equal(digest(buf),pin,'Unrecognized release');
  const m = JSON.parse(buf);
  assert.equal(m.sourceRoot,'monorepo/kwelq-public');
  assert.equal(m.publicationAuthorized,false);
  assert.equal(m.decision,'HOLD');
  const tree = {...m.evidence,'release-manifest.json':pin,'SHA256SUMS.txt':digest(pin+'  release-manifest.json\n')};
  for (const [prefix,entries] of [[m.sourceRoot,m.source],['candidate',m.candidate]]) {
    for (const [name,hash] of Object.entries(entries)) tree[prefix+'/'+name]=hash;
  }
  assert.equal(Object.keys(tree).length,109);
  exactTree(root,tree);
  return m;
}

export function checkPublication(base,m,tsv) {
  // No reads of unexpected paths. Reject extra siblings as well as subtree drift.
  const approved = Object.fromEntries(Object.entries(m.source).map(([n,h])=>['kwelq-public/'+n,h]));
  exactTree(base,approved);
  const [header,...rows] = tsv.trimEnd().split('\n');
  assert.equal(header,'SHA256\tBytes\tLineEndings\tSourceRelative\tProposedRepositoryPath');
  assert.equal(rows.length,71);
  const seen = new Set();
  for (const row of rows) {
    const cells = row.split('\t');
    const [hash,size,eol,name,path] = cells;
    if (cells.length!==5 || path!=='kwelq-public/'+name || !Object.hasOwn(approved,path) ||
        approved[path]!==hash || seen.has(path.toLowerCase())) throw Error('Publication row mismatch');
    seen.add(path.toLowerCase());
    const data = read(join(base,path));
    assert.equal(String(data.length),size);
    assert.equal(data.includes(0)?'binary':data.toString().includes('\r\n')?'CRLF':'LF',eol);
  }
  assert.equal(seen.size,Object.keys(approved).length);
  for (const path of [...m.excluded.withheldMedia,...m.excluded.omittedInputs]) assert.ok(!Object.hasOwn(m.source,path));
}

function copyPinned(file,to,hash) {
  const data = read(file);
  if (digest(data)!==hash) throw Error('Changed input');
  mkdirSync(dirname(to),{recursive:true});
  writeFileSync(to,data,{flag:'wx'});
}

// Mirror only the JS runtime files already used in the reviewed 15D build.
// The local dependency cache is not independent provenance.
function dependencies(cwd,m) {
  const files = {};
  function copy(name,hash) {
    const path='node_modules/'+name;
    copyPinned(path,join(cwd,path),hash);
    files[path]=hash;
  }
  function mirror(dir) {
    const path='node_modules/'+dir;
    assert.equal(realpathSync.native(path),resolve(path));
    for (const item of readdirSync(path,{withFileTypes:true})) {
      if (item.name.startsWith('.') || ['src','node_modules'].includes(item.name)) continue;
      assert.ok(!item.isSymbolicLink());
      const name=dir+'/'+item.name;
      if (item.isDirectory()) mirror(name);
      else if (/\.(js|mjs|cjs|json)$/.test(name)) copy(name,digest(read('node_modules/'+name)));
    }
  }
  const lock=JSON.parse(read(join(cwd,'package-lock.json')));
  for (const [name,version] of Object.entries({...m.runtime.dependencies,...m.runtime.build})) {
    assert.equal(lock.packages['node_modules/'+name].version,version);
    assert.equal(JSON.parse(read('node_modules/'+name+'/package.json')).version,version);
  }
  for (const [file,hash] of Object.entries(tools)) {
    if (file.endsWith('.exe')) copyPinned('node_modules/'+file,join(dirname(cwd),'esbuild.exe'),hash);
    else copy(file,hash);
  }
  for (const name of ['hono','zod']) mirror(name);
  return files;
}

const old=resolve(process.argv[2]);
const m=checkpoint(old);
assert.equal(process.version,m.runtime.node);
assert.equal(digest(read(process.execPath)),m.runtime.binary);
const plan=JSON.parse(read(join(old,'cloudflare-plan.json')));
assert.equal(plan.repository,'Mr-Dx-DEV/Kwelq');
assert.equal(plan.jobs.length,4);
assert.equal(plan.deploy,false);
assert.equal(plan.automaticBuild,false);
assert.deepEqual(plan.environmentVariables,[]);
assert.deepEqual(plan.secrets,[]);
const files=revision(join(old,m.sourceRoot),m);
const source=Object.fromEntries([...files].map(([k,v])=>[k,digest(v)]));
const put=(file,data)=>{mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data,{flag:'wx'});};
const json=value=>JSON.stringify(value,null,2)+'\n';
function clean(){
  assert.equal(realpathSync.native('.wrangler'),resolve('.wrangler'));
  const scratch=mkdtempSync(resolve('.wrangler','prompt15m-ci-'));
  const cwd=join(scratch,'kwelq-public');
  for(const [path,data] of files)put(join(cwd,path),data);
  exactTree(cwd,source);
  const candidate={},paths={};
  const deps=dependencies(cwd,m);
  const tmp=mkdtempSync(join(scratch,'temp-'));
  const env={npm_config_offline:'true',WRANGLER_SEND_METRICS:'false',
    ESBUILD_BINARY_PATH:join(scratch,'esbuild.exe')};
  for (const key of ['SystemRoot','WINDIR','ComSpec','PATHEXT','NUMBER_OF_PROCESSORS'])
    if (process.env[key]) env[key]=process.env[key];
  for (const key of ['HOME','USERPROFILE','APPDATA','LOCALAPPDATA','TEMP','TMP']) env[key]=tmp;
  const outputs={};
  for (const [id,host] of Object.entries(sites)) {
    const job=plan.jobs.find(j=>j.host===host);
    assert.equal(job.root,'kwelq-public');
    assert.equal(job.worker,'kwelq-'+id);
    assert.equal(job.configuration,'apps/'+id+'/wrangler.jsonc');
    assert.equal(job.binding,'ASSETS');
    assert.equal(job.expectedManifestSHA256,m.candidate[host+'/dist/sha256.json']);
    for (const op of ['build','verify']) {
      assert.equal(job[op],'node apps/build.mjs '+op+' '+id);
      execFileSync(process.execPath,['apps/build.mjs',op,id],{cwd,env,stdio:['ignore','pipe','inherit'],timeout:90000});
    }
    for(const name of Object.keys(m.candidate)){
      if(!name.startsWith(host+'/'))continue;
      const local='apps/'+id+name.slice(host.length);
      paths[name]=join(cwd,local);
      candidate[name]=outputs[local]=digest(read(paths[name]));
    }
  }
  assert.equal(Object.keys(outputs).length,35);
  exactTree(cwd,{...source,...deps,...outputs});
  return {candidate,paths};
}
const {candidate,paths}=clean();
assert.deepEqual(clean().candidate,candidate);
const root=mkdtempSync(resolve('..','Kwelq-15M-'));
console.log(root);
const base=join(root,m.sourceRoot);
for(const [path,data] of files)put(join(base,path),data);
const output=join(root,'candidate');
for(const [path,hash] of Object.entries(candidate))copyPinned(paths[path],join(output,path),hash);
const checks=await verify(output,candidate,files.get('THIRD-PARTY-NOTICES.txt'));
const rows=[],list=['SHA256\tBytes\tLineEndings\tSourceRelative\tProposedRepositoryPath'];
for(const name of [...files.keys()].sort()){
  const b=files.get(name),sha256=source[name],path='kwelq-public/'+name,bytes=b.length;
  const eol=b.includes(0)?'binary':b.includes('\r\n')?'CRLF':'LF';
  const blob=createHash('sha1').update('blob '+bytes+'\0').update(b).digest('hex');
  rows.push({path,bytes,eol,sha256,blob});
  list.push([sha256,bytes,eol,name,path].join('\t'));
}
const tsv=list.join('\n')+'\n';
const subtree=publicationTree(rows);
const {excluded,runtime,bindingNames,environmentNames,secretNames,sourceRoot}=m;
checkPublication(join(root,'monorepo'),{source,excluded},tsv);
for(const j of plan.jobs)j.expectedManifestSHA256=candidate[j.host+'/dist/sha256.json'];
const evidence={};
for(const [path,data] of Object.entries({'publication.tsv':tsv,'cloudflare-plan.json':json(plan)})){
  put(join(root,path),data);
  evidence[path]=digest(data);
}
const manifest=json({brand:'Kwelq',release:'15M',decision:'HOLD',publicationAuthorized:false,externalAttestation:false,
  priorManifest:pin,algorithm:'SHA-256',sourceRoot,subtree,source,candidate,evidence,checks,excluded,runtime,bindingNames,environmentNames,secretNames});
const manifestHash=digest(manifest);
put(join(root,'release-manifest.json'),manifest);
const sums=manifestHash+'  release-manifest.json\n';
put(join(root,'SHA256SUMS.txt'),sums);
const tree={...evidence,'release-manifest.json':manifestHash,'SHA256SUMS.txt':digest(sums)};
for(const [prefix,entries] of [[sourceRoot,source],['candidate',candidate]])for(const [k,v] of Object.entries(entries))tree[prefix+'/'+k]=v;
exactTree(root,tree);
const p=JSON.parse(read('kwelq-visual/publication-15g.json'));
p.sites={branch:p.sites.branch,operation:'add',mode:'100644',sourceRoot,manifestHash,listHash:digest(tsv),subtree,files:rows};
p.jobs=plan.jobs;
for(const asset of p.media)for(const id of asset.sites)assert.equal(candidate[sites[id]+'/dist/assets/'+asset.file],asset.sha256);
put(join('.wrangler','publication-'+root.split('Kwelq-').at(-1)+'.json'),json(p));
console.log({manifestHash,subtree,files:rows.length,checks:checks.checks,pages:checks.pages,links:checks.links,outbound:checks.outbound});

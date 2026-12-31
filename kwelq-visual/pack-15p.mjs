// Offline adapter. The 15M export is input only. No provider, Git or deployment commands.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,lstatSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';

export const frozen=resolve('E:/Project/Kwelq-15M-pKpOCe');
export const project=dirname(dirname(fileURLToPath(import.meta.url)));
export const sha=x=>createHash('sha256').update(x).digest('hex');
export function regular(path,hash){
  const f=lstatSync(path);
  assert.ok(f.isFile()&&f.nlink===1&&!f.isSymbolicLink()&&realpathSync.native(path)===resolve(path),'Untrusted input path');
  const data=readFileSync(path);
  if(hash)assert.ok(sha(data)===hash,'Input digest mismatch');
  return data;
}
export const plan=JSON.parse(regular(join(project,'kwelq-visual/publication-15m.json'),'83911f26f0a2c8ddf4d4410f4e39bf64329a5f976de6eae30aa4cd5ad405602d'));
export const manifest=JSON.parse(regular(join(frozen,'release-manifest.json'),plan.sites.manifestHash));
assert.equal(Object.keys(manifest.candidate).length,35);
assert.equal(plan.sites.files.length,71);
const json=value=>JSON.stringify(value,null,2)+'\n';

// Embedded as a dependency-free local preflight, never part of dist/assets.
const guard=String.raw`
import {createHash} from 'node:crypto';
import {lstatSync,readdirSync,readFileSync,realpathSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const dir=dirname(fileURLToPath(import.meta.url));
assert.equal(realpathSync.native(dir),dir);
const allowed=new Set(['wrangler.jsonc','verify.mjs','dist']);
for(const item of readdirSync(dir))assert.ok(allowed.has(item)||item==='.wrangler','Unexpected package input');
function check(folder){
  const path=resolve(dir,folder);
  assert.ok(realpathSync.native(path)===path&&lstatSync(path).isDirectory());
  const names=Object.keys(pins).filter(k=>k.startsWith(folder+'/')).map(k=>k.slice(folder.length+1).split('/')[0]);
  assert.deepEqual(readdirSync(path).sort(),[...new Set(names)].sort());
}
check('dist');
check('dist/assets');
for(const [name,digest] of Object.entries(pins)){
  const path=resolve(dir,name),st=lstatSync(path);
  assert.ok(st.isFile()&&st.nlink===1&&realpathSync.native(path)===path);
  assert.ok(createHash('sha256').update(readFileSync(path)).digest('hex')===digest,'Release file changed');
}
`.trimStart();

export function parts(job){
  const prefix=job.host+'/';
  const id=job.worker.slice(6);
  const data=new Map();
  const pins={};
  for(const [path,hash] of Object.entries(manifest.candidate)){
    if(!path.startsWith(prefix))continue;
    const name=path.slice(prefix.length);
    data.set(name,regular(join(frozen,'candidate',path),hash));
    pins[name]=hash;
  }
  const original=JSON.parse(data.get('wrangler.jsonc'));
  assert.deepEqual(original,{name:job.worker,main:'dist/index.js',compatibility_date:'2026-12-08',
    workers_dev:false,preview_urls:false,assets:{directory:'dist/assets',binding:'ASSETS',
      run_worker_first:true,html_handling:'none',not_found_handling:'none'},
    build:{command:'node apps/build.mjs verify '+id}});
  assert.equal(pins['dist/sha256.json'],job.expectedManifestSHA256);
  const expected=JSON.parse(data.get('dist/sha256.json'));
  assert.deepEqual(Object.fromEntries([...data].filter(([k])=>k.startsWith('dist/')&&k!=='dist/sha256.json')
    .map(([k,v])=>[k.slice(5),sha(v)])),expected);
  // Only the local adapter config changes. No domain, route, dev URL or database.
  const config=json({...original,no_bundle:true,build:{command:'node verify.mjs',cwd:'.'}});
  data.set('wrangler.jsonc',config);
  pins['wrangler.jsonc']=sha(config);
  data.set('verify.mjs','const pins='+json(pins).trimEnd()+';\n'+guard);
  return data;
}
function checkSet(root,files){
  const dirs=new Map([['',new Set()]]);
  for(const name of files.keys()){
    const seg=name.split('/');
    let dir='';
    for(let i=0;i<seg.length;i++){
      dirs.get(dir).add(seg[i]);
      dir=dir?dir+'/'+seg[i]:seg[i];
      if(i<seg.length-1&&!dirs.has(dir))dirs.set(dir,new Set());
    }
  }
  for(const [dir,names] of dirs){
    const path=resolve(root,dir);
    assert.ok(lstatSync(path).isDirectory()&&realpathSync.native(path)===path);
    const actual=readdirSync(path);
    assert.ok(actual.length===names.size&&actual.every(n=>names.has(n)),'Unexpected package entries');
  }
  for(const [name,data] of files)regular(join(root,name),sha(data));
}
export function pack(root){
  const files=new Map();
  for(const job of plan.jobs)for(const [name,data] of parts(job))files.set(job.worker+'/'+name,data);
  const index=json({release:plan.sites.manifestHash,automaticBuild:false,deploy:false,
    files:Object.fromEntries([...files].map(([k,v])=>[k,sha(v)]))});
  files.set('inventory.json',index);
  if(!root){
    root=mkdtempSync(resolve(project,'../Kwelq-15P-'));
    for(const [name,data] of files){
      const path=join(root,name);
      mkdirSync(dirname(path),{recursive:true});
      writeFileSync(path,data,{flag:'wx'});
    }
  }
  checkSet(root,files);
  for(const job of plan.jobs)execFileSync(process.execPath,['verify.mjs'],{
    cwd:join(root,job.worker),env:{SystemRoot:process.env.SystemRoot},stdio:'pipe',timeout:10000});
  return {root,workers:plan.jobs.length,inventory:sha(index)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [action,root,...extra]=process.argv.slice(2);
  assert.ok(!extra.length&&((action==='create'&&!root)||(action==='check'&&root)),'Use create or check <directory>');
  console.log(pack(root&&resolve(root)));
}

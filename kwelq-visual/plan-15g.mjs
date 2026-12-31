// Offline review only. Calculate proposed Git identities in memory without writing objects.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync, readFileSync, realpathSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {URL, pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {base, pin, validateSchema} from './preflight-15f/seed.mjs';

const sql='database.sql';
const prefix='kwelq-public';
const review='.wrangler/prompt15f-seed-Tuqtie/database.sql';
const manifestHash='9534c3a28b25280123d9de530607d7dd8e770e567ae06eba546a75fe02817cc2';
const listHash='18534032a3737aaba9feaa25e5b6a81ea0186217f8c1328ee7639031db76a775';
const sha=data=>createHash('sha256').update(data).digest('hex');
function read(path,hash) {
  assert.equal(realpathSync.native(path),resolve(path));
  const info=lstatSync(path);
  assert.ok(info.isFile() && info.nlink===1);
  const bytes=readFileSync(path);
  if (sha(bytes)!==hash) throw Error('Input changed');
  return bytes;
}
const git=(...args)=>execFileSync('git',['--no-optional-locks','--no-replace-objects',...args],{
  env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'},stdio:['ignore','pipe','pipe']
}).toString().trimEnd();

// SHA-1 here only models this repository's object format. SHA-256 pins approved content.
const oid=(type,data)=>createHash('sha1').update(type+' '+data.length+'\0').update(data).digest('hex');
function tree(entries) {
  const order=entry=>Buffer.from(entry.name+(entry.mode==='40000'?'/':''));
  const sorted=[...entries].sort((a,b)=>Buffer.compare(order(a),order(b)));
  return oid('tree',Buffer.concat(sorted.flatMap(({name,mode,id})=>[
    Buffer.from(mode+' '+name+'\0'),Buffer.from(id,'hex')
  ])));
}
export function publicationTree(files) {
  const root=new Map();
  for (const {path,blob} of files) {
    const parts=path.split('/');
    assert.equal(parts.shift(),prefix);
    assert.match(blob,/^[a-f0-9]{40}$/);
    let branch=root;
    for (const [i,name] of parts.entries()) {
      assert.ok(/^[\w.-]+$/.test(name) && !['.','..','.git'].includes(name.toLowerCase()));
      const leaf=i===parts.length-1;
      const prior=branch.get(name.toLowerCase());
      if (prior && (leaf || prior.name!==name || !prior.children)) throw Error('Conflicting publication paths');
      const item=prior || (leaf ? {name,mode:'100644',id:blob} : {name,mode:'40000',children:new Map()});
      branch.set(name.toLowerCase(),item);
      branch=item.children;
    }
  }
  const encode=dir=>tree([...dir.values()].map(item=>item.children?{...item,id:encode(item.children)}:item));
  return encode(root);
}

export function plan(root) {
  assert.equal(git('rev-parse','--verify','refs/remotes/origin/main'),base);
  assert.equal(git('rev-parse','--show-object-format'),'sha1');
  const entries=git('ls-tree','-z',base).split('\0').filter(Boolean).map(row=>{
    const [meta,name]=row.split('\t');
    const [mode,,id]=meta.split(' ');
    return {name,mode:mode.replace(/^0/,''),id};
  });
  const original=tree(entries);
  assert.equal(original,git('rev-parse',base+'^{tree}'));
  assert.ok(!entries.some(x=>x.name.toLowerCase()===prefix));
  const migrations=entries.find(x=>x.name==='migrations').id;
  assert.equal(migrations,'3ffe3ba59cec9963d65cc88264c1afd062cefd6d');
  const target=entries.find(x=>x.name===sql);
  assert.equal(target.mode,'100644');
  assert.equal(target.id,'580b635319d0ab2c12626704f48847dc1c255185');
  const bytes=read(review,pin);
  validateSchema(bytes);
  const blob=oid('blob',bytes);
  assert.equal(blob,'57661f7aa7757381f917386e2e7f677276775cee');
  assert.equal(git('rev-parse','94a286886daf44c0dcf8de95db5ef46d8ca07a4f:database.sql'),blob);
  target.id=blob;
  const corrected=tree(entries);

  const m=JSON.parse(read(join(root,'release-manifest.json'),manifestHash));
  assert.equal(m.publicationAuthorized,false);
  assert.equal(m.sourceRoot,'monorepo/'+prefix);
  const rows=read(join(root,'publication.tsv'),listHash).toString().trimEnd().split('\n').slice(1);
  const files=rows.map(row=>{
    const [sha256,size,eol,name,path]=row.split('\t');
    assert.equal(path,prefix+'/'+name);
    assert.equal(sha256,m.source[name]);
    const data=read(join(root,m.sourceRoot,name),sha256);
    assert.equal(data.length,Number(size));
    return {path,bytes:data.length,eol,sha256,blob:oid('blob',data)};
  });
  assert.equal(files.length,70);
  assert.equal(Object.keys(m.source).length,files.length);
  const subtree=publicationTree(files);
  const layout=tree([...entries,{name:prefix,mode:'40000',id:subtree}]);
  const cf=JSON.parse(read(join(root,'cloudflare-plan.json'),m.evidence['cloudflare-plan.json']));
  assert.equal(cf.repository,'Mr-Dx-DEV/Kwelq');
  assert.equal(cf.automaticBuild,false);
  assert.equal(cf.deploy,false);
  assert.equal(cf.jobs.length,4);
  const media=JSON.parse(read(join(root,m.sourceRoot,'apps/media.json'),m.source['apps/media.json']));
  for (const item of media) {
    assert.equal(m.source['apps/media/'+item.file],item.sha256);
    for (const {host,worker} of cf.jobs) {
      const key=host+'/dist/assets/'+item.file;
      assert.equal(m.candidate[key],item.sites.includes(worker.slice(6))?item.sha256:undefined);
    }
  }
  return {repository:cf.repository,repositoryId:1384783106,authorized:false,deploy:false,automaticBuild:false,
    seed:{branch:'security/remove-shared-seed',base,baseTree:original,operation:'replace',path:sql,
      mode:target.mode,localReview:review,sha256:pin,blob,migrations,resultTree:corrected},
    sites:{branch:'feat/kwelq-public-source',baseTree:corrected,operation:'add-only',mode:'100644',
      sourceRoot:m.sourceRoot,manifestHash,listHash,subtree,resultTree:layout,files},jobs:cf.jobs,media};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const result=plan(resolve(process.argv[2]));
  if (process.argv[3]==='--print') console.log(JSON.stringify(result,null,2));
  else {
    assert.deepEqual(result,JSON.parse(readFileSync(new URL('./publication-15g.json',import.meta.url))));
    console.log('Exact proposed seed change, 70 blobs, 4 Worker mappings and media scopes matched.');
  }
}

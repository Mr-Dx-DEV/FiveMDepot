// "plan" only reads Git tree metadata and the approved postimages.
// Future owner-only A and B modes create local commits in an isolated bare repository.
// No staging in the development checkout. No login, remote fetch, push, PR or settings API.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,realpathSync} from 'node:fs';
import {join,resolve,dirname,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {plan,manifest,regular,frozen,project,sha} from './pack-15p.mjs';
import {pins,compare} from './compare-15m.mjs';

const {seed,sites,workflow}=plan;
const noRef='0'.repeat(40);
const identity='Mr-Dx-DEV';
const hash=(kind,data)=>createHash('sha1').update(kind+' '+data.length+'\0').update(data).digest('hex');
const env={GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'NUL',GIT_NO_LAZY_FETCH:'1',
  GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:'file',GIT_OPTIONAL_LOCKS:'0'};
for(const key of ['SystemRoot','WINDIR','ComSpec','PATH','PATHEXT','TEMP','TMP'])if(process.env[key])env[key]=process.env[key];
function git(dir,args,input){
  return execFileSync('git',['--no-replace-objects','-c','core.hooksPath=NUL','-c','gc.auto=0',...args],{
    cwd:dir,env,input,stdio:['pipe','pipe','pipe'],windowsHide:true,maxBuffer:16*1024*1024});
}
const out=(dir,args,input)=>git(dir,args,input).toString().trimEnd();
function initial(){
  const rows=out(project,['ls-tree','-z',seed.base]).split('\0').filter(Boolean);
  return rows.map(row=>{
    const [,mode,id,name]=/^(\d+) (?:tree|blob|commit) ([0-9a-f]{40})\t([^\t\n]+)$/.exec(row);
    return {name,mode:mode.replace(/^0/,''),id};
  });
}
// Build exact Git objects as byte buffers. Only approved hashes can reach the writer.
export function assemble(){
  assert.equal(seed.base,pins.base);
  assert.equal(sites.subtree,pins.sites);
  assert.equal(sites.files.length,71);
  assert.equal(sha(regular(join(project,'kwelq-visual/compare-15m.mjs'))),'4fb83c88ba5ddf4b79f2ac129d26dd8133c36e0a7589b9bb5df0da5978b12384');
  const objects={A:[],B:[]};
  const object=(stage,type,bytes)=>{
    const id=hash(type,bytes);
    if(stage)objects[stage].push({id,type,bytes});
    return id;
  };
  function tree(stage,entries){
    const key=e=>Buffer.from(e.name+(e.mode==='40000'?'/':''));
    const sorted=[...entries].sort((a,b)=>Buffer.compare(key(a),key(b)));
    return object(stage,'tree',Buffer.concat(sorted.flatMap(e=>[
      Buffer.from(e.mode+' '+e.name+'\0'),Buffer.from(e.id,'hex')
    ])));
  }
  function add(stage,meta,data){
    assert.equal(sha(data),meta.sha256);
    const id=object(stage,'blob',data);
    assert.equal(id,meta.blob);
    return {name:basename(meta.path),mode:'100644',id};
  }
  const folder=(name,id)=>({name,id,mode:'40000'});
  const rows=initial();
  assert.equal(tree(null,rows),pins.original);
  assert.ok(!rows.some(r=>['.github','kwelq-public'].includes(r.name.toLowerCase())));
  const i=rows.findIndex(r=>r.name==='database.sql'&&r.mode==='100644');
  assert.ok(i>=0);
  rows[i]=add('A',seed,regular(join(project,seed.localReview),pins.schema));
  assert.equal(tree('A',rows),pins.correction);
  const file=add('A',workflow,regular(join(project,'kwelq-visual/ci-15m.yml.proposal'),pins.workflow));
  rows.push(folder('.github',tree('A',[folder('workflows',tree('A',[file]))])));
  assert.equal(tree('A',rows),pins.A);
  const root=new Map();
  for(const meta of sites.files){
    const [prefix,...parts]=meta.path.split('/');
    assert.equal(prefix,'kwelq-public');
    assert.ok(parts.every(n=>/^[\w.-]+$/.test(n)&&!['.','..','.git'].includes(n.toLowerCase())));
    const name=parts.join('/');
    assert.equal(manifest.source[name],meta.sha256);
    const data=regular(join(frozen,sites.sourceRoot,name),meta.sha256);
    assert.equal(data.length,meta.bytes);
    let dir=root;
    const leaf=parts.pop();
    for(const part of parts){
      if(!dir.has(part))dir.set(part,new Map());
      dir=dir.get(part);
    }
    assert.ok(!dir.has(leaf));
    dir.set(leaf,add('B',meta,data));
  }
  const encode=dir=>tree('B',[...dir].map(([name,v])=>v instanceof Map?folder(name,encode(v)):v));
  const subtree=encode(root);
  assert.equal(subtree,pins.sites);
  assert.equal(tree('B',[...rows,folder('kwelq-public',subtree)]),pins.B);
  return objects;
}
function checkId(id){
  assert.ok(/^[0-9a-f]{40}$/.test(id)&&id!==noRef);
  return id;
}
function history(dir){
  return [id=>{
    const header=out(dir,['cat-file','commit',checkId(id)]).split('\n\n',1)[0];
    return {tree:checkId(/^tree ([0-9a-f]{40})$/m.exec(header)[1]),
      parents:Array.from(header.matchAll(/^parent ([0-9a-f]{40})$/gm),m=>checkId(m[1]))};
  },(id,path)=>git(dir,['cat-file','blob',checkId(id)+':'+path])];
}
function author(){
  const address=process.env.KWELQ_GITHUB_NOREPLY;
  assert.ok(/^(?:[0-9]+\+)?Mr-Dx-DEV@users\.noreply\.github\.com$/i.test(address),'Owner-approved GitHub noreply attribution required');
  for(const role of ['AUTHOR','COMMITTER']){
    env['GIT_'+role+'_NAME']=identity;
    env['GIT_'+role+'_EMAIL']=address;
  }
}
function inspectDirectory(input){
  const dir=resolve(input);
  assert.ok(dirname(dir)===dirname(project)&&/^Kwelq-15P-git-[A-Za-z0-9]{6}$/.test(basename(dir)));
  assert.equal(realpathSync.native(dir),dir);
  assert.equal(out(dir,['rev-parse','--is-bare-repository']),'true');
  assert.equal(resolve(out(dir,['rev-parse','--absolute-git-dir'])),dir);
  return dir;
}
export function request(args){
  const [stage,approval,location,merge,aHead]=args;
  if(stage==='plan'&&args.length===1)return {write:false,base:seed.base,correction:pins.correction,
    A:pins.A,B:pins.B,blobs:Object.values(assemble()).map(o=>o.filter(e=>e.type==='blob').length)};
  if(stage==='check-merge'&&args.length===5){
    const dir=inspectDirectory(approval);
    const [read,content]=history(dir);
    const which=location;
    assert.ok(which==='A'||which==='B');
    const {tree,parents}=read(checkId(merge));
    assert.equal(tree,pins[which]);
    assert.equal(parents.length,2);
    assert.equal(parents[1],checkId(aHead));
    const approvedA=checkId(out(dir,['rev-parse','refs/heads/'+seed.branch]));
    const expected=which==='A'?approvedA:out(dir,['rev-parse','refs/heads/'+sites.branch]);
    assert.equal(aHead,expected);
    const record=compare(which==='A'?['A',aHead]:['B',aHead,parents[0],approvedA],read,content);
    assert.equal(parents[0],record.base);
    return {verifiedMerge:merge,tree};
  }
  assert.ok((stage==='A'&&args.length===2)||(stage==='B'&&args.length===5),'Expected plan or an authorized local stage');
  assert.equal(approval,'--owner-authorized-local-'+stage);
  assert.equal(process.platform,'win32');
  const objects=assemble();
  author();
  let dir;
  if(stage==='A'){
    dir=mkdtempSync(resolve(project,'../Kwelq-15P-git-'));
    console.error('New local bare directory',dir);
    git(dir,['init','--bare','--object-format=sha1','--template=','--initial-branch=main','.']);
    inspectDirectory(dir);
    git(dir,['fetch','--no-tags','--no-write-fetch-head','--no-auto-maintenance','--no-recurse-submodules',project,seed.base]);
    assert.equal(history(dir)[0](seed.base).tree,pins.original);
  }else{
    dir=inspectDirectory(location);
    assert.equal(out(dir,['rev-parse','refs/heads/'+seed.branch]),checkId(aHead));
    const [read,content]=history(dir);
    compare(['A',aHead],read,content);
    assert.deepEqual(read(checkId(merge)),{tree:pins.A,parents:[pins.base,aHead]});
  }
  const branch='refs/heads/'+(stage==='A'?seed.branch:sites.branch);
  assert.equal(out(dir,['for-each-ref','--format=%(refname)',branch]),'');
  for(const o of objects[stage])assert.equal(out(dir,['hash-object','-w','--stdin','-t',o.type],o.bytes),o.id);
  const commit=(tree,parent,msg)=>checkId(out(dir,['commit-tree',tree,'-p',checkId(parent),'-m',msg]));
  const head=stage==='A'?
    commit(pins.A,commit(pins.correction,pins.base,'Require explicit administrator provisioning'),'Verify protected changes on Windows'):
    commit(pins.B,merge,'Add four isolated Kwelq informational sites');
  const record=compare(stage==='A'?['A',head]:['B',head,merge,aHead],...history(dir));
  git(dir,['update-ref',branch,head,noRef]);
  assert.equal(out(dir,['rev-parse',branch]),head);
  return record;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{console.log(JSON.stringify(request(process.argv.slice(2))))}
  catch(e){console.error('Stopped. No remote operation. Check inputs and authorization.',e.code||'invalid');process.exitCode=1}
}

// Standalone read-only comparison. Run an independently authenticated copy outside the candidate.
// Never accept a record until the designated human has also reviewed the exact outgoing commits.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';

export const pins=Object.freeze({
  base:'5427eab334b8f41efd624ab593e4783bf031b1fd',
  original:'6d30246b1c4dabcc0d8356eb27091b50d47b5fb0',
  correction:'caf8f95e24f98755786a95aef43c14a7c8de4964',
  A:'139d3ead2a02755b45b3511c645cb465ad5d2c54',
  B:'fc72978b4e289cce3b894ee103bc765a098a23b4',
  workflow:'f60775ecbeb249838faa87bab1feae1a9ef44f3da1268b2a53c5eff0bef3e495',
  schema:'f1008c923856fa93d180a51bddd9eacd227470511d8409740f6287b5313df7bf',
  sites:'db0f0ea9bb6f14c139c4e2747a30fc3f8f4c951f'
});
const sha=data=>createHash('sha256').update(data).digest('hex');
const git=(...args)=>execFileSync('git',['--no-optional-locks','--no-replace-objects',...args],{
  env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'},stdio:['ignore','pipe','pipe']
});
function full(id){
  assert.ok(typeof id==='string'&&/^[a-f0-9]{40}$/.test(id)&&!/^0+$/.test(id),'Expected full object ID');
  return id;
}
function metadata(id){
  const headers=git('cat-file','commit',full(id)).toString().split('\n\n',1)[0];
  return {tree:full(/^tree (.*)$/m.exec(headers)?.[1]),
    parents:Array.from(headers.matchAll(/^parent (.*)$/gm),m=>full(m[1]))};
}
const blob=(id,path)=>git('cat-file','blob',full(id)+':'+path);
export function compare(args,read=metadata,content=blob){
  const [stage,head,merged,aHead]=args;
  assert.ok((stage==='A'&&args.length===2)||(stage==='B'&&args.length===4));
  args.slice(1).forEach(full);
  assert.equal(read(pins.base).tree,pins.original);
  const first=stage==='A'?head:aHead;
  const a=read(first);
  assert.equal(a.tree,pins.A);
  assert.equal(a.parents.length,1);
  const intermediate=full(a.parents[0]);
  assert.deepEqual(read(intermediate),{tree:pins.correction,parents:[pins.base]});
  assert.equal(sha(content(intermediate,'database.sql')),pins.schema);
  assert.equal(sha(content(first,'.github/workflows/ci.yml')),pins.workflow);
  if(stage==='B'){
    // The two arguments must separately come from the approved main tip and A record.
    assert.deepEqual(read(merged),{tree:pins.A,parents:[pins.base,first]});
    assert.deepEqual(read(head),{tree:pins.B,parents:[merged]});
    assert.equal(sha(content(head,'.github/workflows/ci.yml')),pins.workflow);
  }
  return {stage,head,base:stage==='A'?pins.base:merged,parent:stage==='A'?intermediate:merged,
    tree:pins[stage],workflow:pins.workflow};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);
  if(args[0]==='files'&&args.length===3){
    assert.equal(sha(readFileSync(args[1])),pins.schema);
    assert.equal(sha(readFileSync(args[2])),pins.workflow);
    console.log('Both proposed files match. No authority or history verified.');
  }else console.log(JSON.stringify(compare(args)));
}

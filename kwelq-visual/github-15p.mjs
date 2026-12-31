// No-argument and plan modes are local and read-only. All future operations are separate.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {realpathSync} from 'node:fs';
import {join,resolve,dirname,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';
import {plan,project} from './pack-15p.mjs';
import {request} from './commits-15p.mjs';

const repo=plan.repository;
const url='https://github.com/'+repo+'.git';
const must=(ok,why)=>{if(!ok)throw Error(why)};
const id=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s)&&!/^0+$/.test(s);
export function gate(meta,policies){
  must(meta.id===plan.repositoryId&&meta.full_name===repo&&meta.default_branch==='main'&&!meta.archived,'Repository drift');
  must(meta.private===true&&meta.visibility==='private','Public disclosure interlock. No write');
  const security=meta.security_and_analysis;
  must(security?.secret_scanning?.status==='enabled'&&security?.secret_scanning_push_protection?.status==='enabled','Scanning parity unconfirmed');
  for(const [i,ref] of ['main','develop'].entries()){
    const p=policies[i];
    const rule=t=>p.rules.find(r=>r.type===t);
    must(p.id===[29883552,29883558][i]&&p.enforcement==='active'&&p.bypass_actors.length===0&&
      p.conditions.ref_name.include.includes('refs/heads/'+ref)&&p.conditions.ref_name.exclude.length===0&&
      rule('deletion')&&rule('non_fast_forward'),'Branch protections changed');
    if(i===0){
      const checks=rule('required_status_checks')?.parameters;
      const pr=rule('pull_request')?.parameters;
      must(checks?.strict_required_status_checks_policy&&checks.required_status_checks.some(c=>
        c.context==='Windows verification'&&c.integration_id===15368)&&pr?.required_review_thread_resolution&&
        pr.allowed_merge_methods.includes('merge'),'Required PR/check protection missing');
    }
  }
}
export function release(args){
  if(!args.length||args.length===1&&args[0]==='plan')return request(['plan']);
  const [op,stage,approval,location,head,pr,mergedA,approvedA]=args;
  must(['record','push','open','merge','verify'].includes(op)&&['A','B'].includes(stage)&&
    approval==='--owner-authorized-'+stage+'-'+op,'Separate owner decision required');
  must(id(head)&&args.length===(stage==='A'?6:8)&&
    (stage==='A'||(id(mergedA)&&id(approvedA))),'Expected exact approved revisions');
  must(['verify','merge'].includes(op)?/^[1-9][0-9]*$/.test(pr)&&Number(pr)>1:pr==='-','Invalid PR or protected PR 1');
  for(const key of ['GIT_DIR','GIT_INDEX_FILE','GIT_WORK_TREE','GIT_OBJECT_DIRECTORY','GIT_ALTERNATE_OBJECT_DIRECTORIES','GH_REPO'])
    must(!process.env[key],'Use a clean terminal without repository overrides');
  const cwd=resolve(location);
  must(dirname(cwd)===dirname(project)&&/^Kwelq-15P-git-[A-Za-z0-9]{6}$/.test(basename(cwd))&&realpathSync.native(cwd)===cwd,'Use only the isolated bare repository');
  const run=(exe,cmd,input)=>execFileSync(exe,cmd,{cwd,input,encoding:'utf8',stdio:['pipe','pipe','pipe'],windowsHide:true,
    env:{...process.env,GH_HOST:'github.com',GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1',GIT_TERMINAL_PROMPT:'0',
      GIT_NO_LAZY_FETCH:'1',GIT_OPTIONAL_LOCKS:'0'},maxBuffer:4*1024*1024}).trim();
  const git=(...a)=>run('git',['--no-replace-objects','-c','core.hooksPath=NUL',...a]);
  const api=(path,method='GET',data)=>JSON.parse(run('gh',['api','--hostname','github.com','--method',method,
    'repos/'+repo+path,...(data?['--input','-']:[])],data?JSON.stringify(data):undefined));
  const branch=stage==='A'?plan.seed.branch:plan.sites.branch;
  const varName='KWELQ_REVIEW_'+stage;
  must(git('rev-parse','--is-bare-repository')==='true'&&git('rev-parse','refs/heads/'+branch)===head,'Local branch drift');
  request(['plan']);
  const record=JSON.parse(run(process.execPath,[join(project,'kwelq-visual/compare-15m.mjs'),stage,head,
    ...(stage==='B'?[mergedA,approvedA]:[])]));
  if(stage==='B')must(git('rev-parse','refs/heads/'+plan.seed.branch)===approvedA,'Wrong approved A head');
  gate(api(''),[29883552,29883558].map(n=>api('/rulesets/'+n)));
  const tip=api('/git/ref/heads/main').object.sha;
  must(id(tip)&&(op==='verify'||tip===record.base),'Main changed');
  if(op==='record'){
    run('gh',['variable','set',varName,'--repo',repo],JSON.stringify(record));
  }
  assert.deepEqual(JSON.parse(api('/actions/variables/'+varName).value),record);
  if(op==='record')return {confirmed:varName};
  const ref='refs/heads/'+branch;
  if(op==='push'){
    must(!git('ls-remote','--heads',url,ref),'Branch already exists');
    git('push','--no-follow-tags',url,head+':'+ref);
  }
  must(api('/git/ref/heads/'+branch).object.sha===head,'Remote head drift');
  if(op==='push')return {pushed:head,branch};
  if(op==='open'){
    const title=stage==='A'?'Administrator initialization and protected Windows checks':'Four isolated Kwelq informational sites';
    const result=api('/pulls','POST',{head:branch,base:'main',title,
      body:'SEC/PLT/CAT/SUP. Require current Windows verification. No deployment on merge. Keep the sites closed on failure and preserve the administrator correction.'});
    must(result.number>1&&result.head.sha===head&&result.base.sha===record.base,'PR drift');
    return {number:result.number,head};
  }
  const pull=api('/pulls/'+pr);
  must(pull.base.ref==='main'&&pull.head.repo.id===plan.repositoryId&&pull.head.ref===branch&&pull.head.sha===head,'Wrong PR');
  if(op==='verify'){
    must(pull.merged&&pull.merge_commit_sha===tip,'Merge missing or superseded');
    git('fetch','--no-tags','--no-write-fetch-head','--no-auto-maintenance','--no-recurse-submodules',url,tip);
    return request(['check-merge',cwd,stage,tip,head]);
  }
  must(!pull.draft&&pull.state==='open'&&pull.mergeable===true&&pull.mergeable_state==='clean'&&pull.base.sha===tip,'PR is not current and clean');
  const checks=JSON.parse(run('gh',['pr','checks',pr,'--repo',repo,'--required','--json','name,state,workflow,event']));
  must(checks.some(c=>c.name==='Windows verification'&&c.workflow==='CI'&&c.event==='pull_request'&&c.state==='SUCCESS'),'Current PR verification required');
  const runs=api('/commits/'+head+'/check-runs?per_page=100').check_runs;
  must(runs.some(c=>c.app.id===15368&&c.name==='Windows verification'&&c.conclusion==='success'),'Expected GitHub Actions check');
  must(api('/git/ref/heads/main').object.sha===tip,'Base drift');
  const result=api('/pulls/'+pr+'/merge','PUT',{merge_method:'merge',sha:head});
  must(result.merged===true&&id(result.sha),'Merge not confirmed');
  return {merged:result.sha};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{console.log(JSON.stringify(release(process.argv.slice(2))))}
  catch(e){
    console.error('Stopped. Confirm the last action before retrying.',e.constructor===Error&&e.status===undefined&&!e.cmd&&!e.message.includes('\n')?e.message:'Command or verification failed');
    process.exitCode=1;
  }
}

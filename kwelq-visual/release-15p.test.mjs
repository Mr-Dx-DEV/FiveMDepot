// All negative cases are local. No Git or provider writes.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import process from 'node:process';
import {project,plan,parts,pack} from './pack-15p.mjs';
import {request} from './commits-15p.mjs';
import {release,gate} from './github-15p.mjs';

test('plan derives both approved trees without updates',()=>{
  const r=release([]);
  assert.equal(r.write,false);
  assert.deepEqual(r.blobs,[2,71]);
  assert.equal(r.correction,plan.seed.resultTree);
  assert.equal(r.A,plan.workflow.resultTree);
  assert.equal(r.B,plan.sites.resultTree);
});
test('missing stage decisions and PR 1 fail before any write',()=>{
  for(const stage of ['A','B']){
    assert.throws(()=>request([stage,'']));
    for(const op of ['record','push','open','merge','verify'])
      assert.throws(()=>release([op,stage]),/Separate owner/);
  }
  assert.throws(()=>release(['merge','A','--owner-authorized-A-merge','unused','1'.repeat(40),'1']),/protected PR/);
});
test('reject public destination, missing scanning, bypass or altered check',()=>{
  const meta={id:plan.repositoryId,full_name:plan.repository,default_branch:'main',private:true,visibility:'private',
    security_and_analysis:{secret_scanning:{status:'enabled'},secret_scanning_push_protection:{status:'enabled'}}};
  const policies=['main','develop'].map((ref,i)=>({id:[29883552,29883558][i],enforcement:'active',
    bypass_actors:[],conditions:{ref_name:{include:['refs/heads/'+ref],exclude:[]}},
    rules:[{type:'deletion'},{type:'non_fast_forward'}]}));
  const check={context:'Windows verification',integration_id:15368};
  policies[0].rules.push({type:'pull_request',parameters:{required_review_thread_resolution:true,allowed_merge_methods:['merge']}},
    {type:'required_status_checks',parameters:{strict_required_status_checks_policy:true,required_status_checks:[check]}});
  gate(meta,policies);
  assert.throws(()=>gate({...meta,private:false,visibility:'public'},policies),/Public disclosure/);
  assert.throws(()=>gate({...meta,security_and_analysis:{}},policies),/Scanning/);
  policies[1].bypass_actors.push({});
  assert.throws(()=>gate(meta,policies),/protections/);
  policies[1].bypass_actors.pop();
  check.integration_id=1;
  assert.throws(()=>gate(meta,policies),/protection/);
});
test('standalone folders match pinned packages and reject altered copies',()=>{
  const result=pack(resolve('E:/Project/Kwelq-15P-loVpqP'));
  assert.equal(result.inventory,'dca7cd971f7ac109d935e07eb0f9d83c1192397baa64ad4b57f7956f46c540fb');
  for(const item of ['dist/index.js','wrangler.jsonc','dist/assets/unreviewed.txt','dist/assets/site.css']){
    const cwd=mkdtempSync(join(project,'.wrangler','15p-negative-'));
    const files=parts(plan.jobs[0]);
    files.set(item,'synthetic mismatch');
    for(const [name,bytes] of files){
      const path=join(cwd,name);
      mkdirSync(dirname(path),{recursive:true});
      writeFileSync(path,bytes,{flag:'wx'});
    }
    assert.throws(()=>execFileSync(process.execPath,['verify.mjs'],{cwd,stdio:'pipe',env:{SystemRoot:process.env.SystemRoot}}),
      e=>e.status===1&&/AssertionError/.test(e.stderr.toString()));
  }
});

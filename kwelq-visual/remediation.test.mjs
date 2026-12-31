/* global Headers, Request, Response */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import sharp from 'sharp';
import {screen,sha,safe} from '../apps/asset-policy.mjs';
import {verifyOutput} from '../apps/build.mjs';
import {authority} from '../ops/km041/authority.mjs';
import {seal,recover} from '../ops/km041/backup.mjs';
import {localMedia} from '../ops/km041/media.mjs';
import {syntheticInbox} from '../kwelq-admin/intake.mjs';

function scratch(){
  safe('.wrangler');
  return mkdtempSync('.wrangler/prompt15a-fixture-');
}

test('closed exports exclude operator, issuer, workflow and provider markers without echoing inputs',()=>{
  for(const name of ['DB_PASSWORD','DEFAULT_ADMIN','NEXTAUTH_SECRET','RESEND_API_KEY','GOOGLE_API_KEY',
    'GITHUB_TOKEN','CLOUDFLARE_API_TOKEN','AGENCY_NOTIFY_TO','BREVO_API_KEY','private_cv','private_notes',
    'agency_history','ownerSettings','OPENAI_API_KEY','api.openai.com','checkout.stripe.com','headless.tebex.io',
    'COMMERCE_ENABLED','INSERT INTO users','%PDF-1']){
    assert.throws(()=>screen(name+'=synthetic-only','fixture'),{message:'Private or unsupported content: fixture'});
  }
});
test('partial and stale output cannot be overwritten, matching output is repeatable',()=>{
  const path=scratch(),expected=new Map([['one','ok'],['two','new']]);
  writeFileSync(join(path,'one'),'old',{flag:'wx'});
  assert.throws(()=>verifyOutput(path,expected,true),/Incomplete/);
  assert.equal(existsSync(join(path,'two')),false);
  writeFileSync(join(path,'two'),'older',{flag:'wx'});
  assert.throws(()=>verifyOutput(path,expected,true),/mismatch/);
  assert.equal(readFileSync(join(path,'one'),'utf8'),'old');
  assert.equal(readFileSync(join(path,'two'),'utf8'),'older');
  const empty=scratch();
  verifyOutput(empty,expected,true);
  verifyOutput(empty,expected,true);
  verifyOutput(empty,expected);
});
test('existing private authority requires recent MFA, site scope and a live single-use decision',async()=>{
  const time=1800000000000;
  const audit=[],auth=authority({clock:()=>time,audit:event=>audit.push(event)});
  const user={subject:'synthetic-owner',mfaAt:time,role:'Owner',workspaces:['agency']};
  await assert.rejects(auth.issue(user));
  auth.enable();
  await assert.rejects(auth.issue({...user,mfaAt:time-300001}));
  const session=await auth.issue(user);
  const descriptor={path:'/api/command',method:'POST',op:'backup',site:'agency',query:'',mime:'application/json',hash:sha('{}')};
  const authorize=(site='agency',csrf=session.csrf)=>auth.binding.fetch('https://identity.invalid/authorize',{
    headers:new Headers({Cookie:session.cookie.split(';')[0],'X-Verified-Subject':user.subject,'X-CSRF':csrf,
      'X-Operation':JSON.stringify({...descriptor,site})})});
  assert.equal((await authorize('store')).status,403);
  assert.equal((await authorize('agency','')).status,403);
  const decision=await authorize();
  assert.equal(decision.status,204);
  let calls=0;
  const service=auth.service(()=>{calls++;return new Response(null,{status:204})});
  const execute=grant=>service.fetch(new Request('https://admin.kwelq.com/api/command',{method:'POST',body:'{}',
    headers:{'Content-Type':descriptor.mime,'X-Site':'agency','X-Decision':grant.headers.get('X-Decision'),'X-Verified-Subject':user.subject}}));
  assert.equal((await execute(decision)).status,204);
  assert.equal((await execute(decision)).status,403);
  const pending=await authorize();
  assert.equal(auth.revoke(session.id),true);
  assert.equal((await execute(pending)).status,403);
  assert.equal(calls,1);
  assert.ok(!JSON.stringify(audit).includes(session.csrf));
  auth.shutdown();
  await assert.rejects(auth.issue(user));
});
test('encrypted synthetic recovery preserves workspace privacy, expiry and media integrity',async t=>{
  const root=scratch(),base=join(root,'source'),restore=join(root,'recovered');
  mkdirSync(join(base,'d1','synthetic'),{recursive:true});
  const dbFile=join('d1','synthetic',sha('synthetic')+'.sqlite');
  const agency={site:'agency',role:'Owner',id:'test-owner'},store={...agency,site:'store'};
  const developer={site:'agency',role:'Developer',id:'test-developer'};
  let clock=1800000000000;
  const open=folder=>syntheticInbox({principals:[agency,store,developer],now:()=>clock,
    database:new DatabaseSync(join(folder,dbFile)),retentionDays:{pending:1}});
  const original=open(base);
  const link='https://example.invalid/rehearsal';
  const id=original.submit(developer,'application',{name:'TEST DATA Sample',email:'sample@example.invalid',
    skills:'TEST DATA CSS',experience:'TEST DATA fictional interface',introduction:'TEST DATA local only',
    specialization:'Web applications',availability:'Under 10 hours',rosterConsent:true,cv:link});
  original.note(agency,id,'TEST DATA local review');
  original.close();
  const pixel=await sharp({create:{width:4,height:4,channels:3,background:'#234567'}}).png().toBuffer();
  const media=localMedia(base);
  const files=[];
  for(const site of ['agency','store','docs','support'])files.push([site,(await media.put(site,pixel,'image/png')).id]);
  const key=randomBytes(32);
  try{
    const envelope=await seal(base,join(root,'snapshot.sqlite'),key);
    assert.equal(envelope.includes(link),false);
    assert.throws(()=>recover(envelope.subarray(0,-1),restore,key));
    assert.equal(existsSync(restore),false);
    const start=Date.now();
    recover(envelope,restore,key);
    assert.throws(()=>recover(envelope,restore,key));
    const recovered=localMedia(restore);
    for(const [site,asset] of files){
      assert.equal(sha(recovered.get(asset,site)[0]),sha(media.get(asset,site)[0]));
      assert.throws(()=>recovered.get(asset,site==='agency'?'store':'agency'));
    }
    const inbox=open(restore);
    try{
      assert.equal(inbox.readCV(agency,id),link);
      assert.equal(inbox.details(agency,id).notes.length,1);
      assert.throws(()=>inbox.readCV(store,id));
      clock+=86400000;
      assert.throws(()=>inbox.readCV(agency,id));
      assert.deepEqual(inbox.applications(agency),[]);
      t.diagnostic('Local restore and validation ms '+(Date.now()-start));
    }finally{inbox.close()}
  }finally{key.fill(0)}
});

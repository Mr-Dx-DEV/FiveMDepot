import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {lab,dispatch} from './recruitment-local.mjs';

const sample={action:'sample',topic:'TEST DATA Client',details:'TEST DATA fictional prototype'};
const scope={action:'scope',scope:'TEST DATA Frontend',timeline:'TEST DATA sample sprint',
  delivery:'TEST DATA preview',minor:12345,currency:'USD'};
const list={action:'list',q:'',status:''};
const application={name:'TEST DATA Developer',email:'sample@example.invalid',skills:'TEST DATA CSS',
  experience:'TEST DATA trial interface',introduction:'TEST DATA introduction',availability:'Under 10 hours',
  specialization:'Web applications',rosterConsent:true,cv:'https://example.invalid/private'};
function setup(t,opts={}){
  const state=lab({seed:false,...opts});
  t.after(state.inbox.close);
  return state;
}
test('all five queues reflect manual decisions without copying contact, notes, review or conversation text',t=>{
  const state=setup(t,{now:()=>Date.parse('2030-01-01T00:00Z')});
  const {inbox,projects,owners}=state,owner=owners.get('agency'),customer=state.customers.get('agency');
  const stats=()=>projects.overview(owner);
  const enquiry=inbox.submit(customer,'enquiry',{topic:sample.topic,details:sample.details,consent:true});
  const app=inbox.submit(state.developers.get('agency'),'application',application);
  inbox.note(owner,app,'TEST DATA private note');
  const review=inbox.submit(state.reviewers.get('agency'),'review',{text:'TEST DATA written feedback',score:3,
    consent:true,privacy:true,website:'',subject:'web',display:'TEST DATA Alias'});
  const body={topic:'TEST DATA support',message:'TEST DATA private discussion',consent:true};
  const ticket=inbox.support(customer,{...body,action:'ticket',category:'Existing project'});
  const meeting=inbox.support(customer,{...body,action:'meeting',name:'TEST DATA client',email:'sample@example.invalid',
    slot:{date:'2030-02-12',time:'16:00',zone:'Asia/Dhaka',minutes:30}});
  assert.equal(Object.keys(stats().cards).length,5);
  for(const card of Object.values(stats().cards))assert.deepEqual(card,{waiting:1,total:1});
  inbox.decide(owner,enquiry,'enquiry','declined');
  inbox.review(owner,app);assert.equal(stats().cards.application.waiting,1);
  inbox.decide(owner,app,'application','accepted');
  inbox.moderate(owner,review,{action:'approve',experienceChecked:true,privacyChecked:true});
  inbox.support(owner,{action:'reply',id:ticket.id,version:1,message:'TEST DATA private answer'});
  inbox.support(owner,{action:'confirm',id:meeting.id,version:1});
  for(const card of Object.values(stats().cards))assert.deepEqual(card,{waiting:0,total:1});
  assert.equal(stats().recent.length,8);
  assert.doesNotMatch(JSON.stringify(stats()),/TEST DATA|@|invalid|test-owner/);
  const other=projects.overview(owners.get('store'));
  assert.equal(other.recent.length,0);
  for(const card of Object.values(other.cards))assert.equal(card.total,0);
});
test('server rejects untrusted identities, invented workspaces, foreign projects and malformed commands',async t=>{
  const {owners,developers,customers,projects}=setup(t);
  const a=owners.get('agency'),s=owners.get('store');
  const {reference}=await projects.manage(a,sample);
  const other=await projects.manage(s,sample);
  for(const actor of [undefined,customers.get('agency'),developers.get('store'),{...a},{...s,site:'agency'}]){
    assert.throws(()=>projects.overview(actor));
    await assert.rejects(projects.manage(actor,list));
  }
  await assert.rejects(projects.manage(s,{action:'detail',reference}));
  await assert.rejects(projects.manage(a,{action:'detail',reference:other.reference}));
  for(const cmd of [{...list,site:'store'},{...sample,topic:'unmarked'},{...sample,email:'sample@example.invalid'},
    {action:'status',reference,version:1,status:'Completed'},{...scope,minor:1.5,reference,version:1},
    {action:'reply',reference,version:1,text:'TEST DATA message',confirm:false}]){
    await assert.rejects(projects.manage(a,cmd));
  }
  assert.equal((await projects.manage(a,{action:'detail',reference})).version,1);
});
test('Agency lifecycle and Store briefs persist across restart with scoped assignments, version checks and expiry',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'kwelq-owner-'));
  let time=Date.parse('2030-01-01T00:00Z');
  const open=()=>lab({seed:false,database:new DatabaseSync(join(dir,'synthetic.sqlite')),now:()=>time});
  let state=open();t.after(()=>state.inbox.close());
  const refs={},ids={};
  const run=(site,cmd)=>state.projects.manage(state.owners.get(site),cmd);
  for(const site of ['agency','store']){
    refs[site]=(await run(site,sample)).reference;
    ids[site]=state.inbox.submit(state.developers.get(site),'application',{...application,
      specialization:site==='agency'?'Web applications':'FiveM scripting'});
  }
  for(const site of ['agency','store']){
    const owner=state.owners.get(site),reference=refs[site],developer='developer-'+ids[site];
    const command=cmd=>run(site,{reference,...cmd});
    let data=await command({action:'detail'});
    const update=cmd=>command({...cmd,version:data.version});
    assert.equal(data.roster.length,0);
    data=await update({action:'status',status:'Accepted'});
    await assert.rejects(update({action:'assign',developer}));
    data=await update(scope);
    await assert.rejects(command({...scope,version:data.version-1}));
    await assert.rejects(update({action:'assign',developer}));
    state.inbox.decide(owner,ids[site],'application','accepted');
    await assert.rejects(update({action:'assign',developer:'developer-'+ids[site==='agency'?'store':'agency']}));
    if(site==='store')assert.throws(()=>dispatch(state.inbox,state.owners,{site,action:'assign',brief:Number(reference.slice(6)),
      id:ids[site],price:{minor:1,currency:'USD'}}));
    data=await update({action:'assign',developer});
    data=await update({...scope,minor:9900});
    data=await update({action:'reply',text:'TEST DATA local reply',confirm:true});
    if(site==='agency')data=await update({action:'note',text:'TEST DATA private note'});
    assert.equal(data.developer,developer);
    assert.equal(data.minor,9900);
    assert.equal(state.projects.overview(owner).cards.enquiry.waiting,0);
    assert.doesNotMatch(JSON.stringify(state.projects.overview(owner)),/TEST DATA|example\.invalid/);
    const found=await run(site,{...list,status:'Accepted',q:'prototype'});
    assert.equal(found.length,1);assert.equal(found[0].reference,reference);
    assert.equal((await run(site,{...list,status:'New'})).length,0);
  }
  state.inbox.close();state=open();
  for(const site of ['agency','store']){
    const item=await run(site,{action:'detail',reference:refs[site]});
    assert.equal(item.developer,'developer-'+ids[site]);
    assert.equal(item.scope,scope.scope);assert.equal(item.minor,9900);
    assert.ok(item.mail.some(m=>m.body==='TEST DATA local reply'&&m.state===(site==='agency'?'captured':'local')));
    assert.ok(item.history.some(h=>h.kind==='assign'));
    assert.throws(()=>state.inbox.readCV(state.owners.get(site),ids[site]));
  }
  assert.equal(state.inbox.plans(state.owners.get('store'))[0].minor,9900);
  const projectsFor=site=>state.projects.assignments(state.owners.get(site),ids.agency);
  assert.equal(projectsFor('agency')[0].minor,9900);
  assert.deepEqual(projectsFor('store'),[]);
  assert.throws(()=>state.projects.assignments(state.owners.get('agency'),ids.store));
  time+=8*86400000;
  assert.deepEqual(projectsFor('agency'),[]);
  assert.equal((await run('agency',list)).length,0);
  assert.equal(state.projects.overview(state.owners.get('agency')).cards.enquiry.total,0);
  await assert.rejects(run('agency',{action:'detail',reference:refs.agency}));
  assert.equal((await run('store',list)).length,1);
  time+=23*86400000;
  assert.equal((await run('store',list)).length,0);
  assert.equal(state.inbox.plans(state.owners.get('store')).length,0);
});
test('combined Agency intake counts both sources and honors removals',async t=>{
  const {projects,inbox,owners,customers}=setup(t,{seed:true});
  const owner=owners.get('agency');
  await projects.manage(owner,sample);
  assert.deepEqual(projects.overview(owner).cards.enquiry,{total:2,waiting:2});
  assert.equal((await projects.manage(owner,list)).length,2);
  inbox.withdraw(customers.get('agency'),inbox.queue(owner,'enquiry')[0].id,'enquiry');
  assert.equal(projects.overview(owner).cards.enquiry.total,1);
});

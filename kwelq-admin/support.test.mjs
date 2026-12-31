import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {appointment,supportDispatch} from './support.mjs';
import {syntheticInbox} from './intake.mjs';
import {roleNames} from './schema.mjs';

const actors=site=>Object.fromEntries(['Client','Other','Developer',...roleNames].map((role,i)=>
  [role,{id:'test-'+i,site,role:role==='Other'?'Client':role}]));
const agency=actors('agency'),store=actors('store');
const principals=[...Object.values(agency),...Object.values(store)];
const start=Date.parse('2030-01-01T00:00Z');
const slot={date:'2030-02-12',time:'16:00',zone:'Asia/Dhaka',minutes:30};
const ticket={action:'ticket',topic:'TEST DATA support',message:'TEST DATA fictional message',category:'Existing project',consent:true};
const meeting={action:'meeting',topic:'TEST DATA handover',message:'TEST DATA discussion details',consent:true,
  name:'TEST DATA client',email:'sample@example.invalid',slot};
function change({id,version},action,fields={}){return {id,version,action,...fields}}
const read=id=>({action:'read',id});
function setup(t,now=()=>start){
  const inbox=syntheticInbox({principals,now});t.after(inbox.close);return inbox;
}
test('wall-clock validation covers DST folds, gaps, leap dates, fractional offsets and invalid zones',()=>{
  const time=patch=>new Date(appointment({...slot,...patch},start).start).toISOString().slice(0,16);
  assert.equal(time({}),'2030-02-12T10:00');
  assert.equal(time({zone:'Asia/Kathmandu',time:'00:30'}),'2030-02-11T18:45');
  assert.equal(time({zone:'America/New_York',date:'2030-07-01'}),'2030-07-01T20:00');
  assert.equal(time({zone:'UTC',date:'2032-02-29'}),'2032-02-29T16:00');
  for(const patch of [{date:'2030-02-29'},{time:'24:00'},{zone:'No/Such_City'},{zone:'+01:30'},
    {zone:'America/New_York',date:'2030-03-10',time:'02:30'},
    {zone:'America/New_York',date:'2030-11-03',time:'01:30'},
    {date:'2030-01-01',zone:'UTC',time:'00:00'},{minutes:0},{minutes:1440},{start:1}])
    assert.throws(()=>time(patch));
});
test('ticket conversation, close and requester reopen with stale writes denied',t=>{
  const {support}=setup(t);
  const a=support(agency.Client,ticket);
  assert.equal(a.events[0].consent,true);
  const message='TEST DATA owner reply';
  const b=support(agency.Owner,change(a,'reply',{message}));
  assert.equal(b.state,'answered');
  assert.throws(()=>support(agency.Client,change(a,'close')));
  const c=support(agency.Client,change(b,'close'));
  assert.throws(()=>support(agency.Owner,change(c,'reply',{message})));
  const d=support(agency.Client,change(c,'reply',{message:'TEST DATA follow-up'}));
  assert.equal(d.state,'open');
  assert.deepEqual(d.events.map(e=>e.actor),['Client','Owner','Client','Client']);
  assert.equal(d.events[1].message,message);
  assert.equal(support(agency.Owner,{action:'list',kind:'ticket',search:'SUPPORT',status:'open'}).items.length,1);
  assert.equal(support(agency.Owner,{action:'list',kind:'ticket',status:'closed'}).items.length,0);
  assert.equal(support(agency.Owner,change(d,'close')).state,'closed');
  assert.throws(()=>support(agency.Owner,change(d,'confirm')));
});
test('deny unregistered, same-site peer, other workspace and non-owner staff access to tickets and meetings',t=>{
  const db=setup(t),{support}=db;
  for(const input of [ticket,meeting]){
    const record=support(agency.Client,input);
    for(const user of [undefined,{...agency.Owner},agency.Other,agency.Developer,store.Client,store.Owner,
      ...roleNames.slice(1).map(role=>agency[role])]){
      assert.throws(()=>support(user,read(record.id)));
      for(const cmd of [change(record,'reply',{message:ticket.message}),change(record,'close'),change(record,'confirm'),
        change(record,'propose',{slot}),change(record,'reject',{message:ticket.message})])assert.throws(()=>support(user,cmd));
      assert.throws(()=>db.history(user,record.id,input.action));
    }
    for(const user of [agency.Other,store.Client,store.Owner])assert.deepEqual(support(user,{action:'list',kind:input.action}).items,[]);
    assert.throws(()=>db.withdraw(agency.Client,record.id,input.action));
    assert.throws(()=>supportDispatch(db,new Map([['agency',agency.Client]]),{site:'store',command:read(record.id)}));
    assert.throws(()=>support(agency.Owner,{...read(record.id),role:'Owner'}));
    assert.throws(()=>support(agency.Client,change(record,'confirm')));
    assert.equal(support(agency.Client,read(record.id)).version,1);
  }
  const app=db.submit(agency.Client,'enquiry',{topic:ticket.topic,details:ticket.message,consent:true});
  assert.throws(()=>support(agency.Owner,read(app)));
});
test('server rejects invalid profiles, messages, foreign categories, unexpected fields and rapid retries',t=>{
  const {support}=setup(t);
  for(const patch of [{topic:'example'},{name:'Client'},{consent:false},{email:'sample@outside.invalid'},
    {message:'TEST DATA <script>'},{message:'TEST DATA '+'x'.repeat(1201)},{state:'confirmed'},{site:'store'},
    {url:'https://example.invalid'}, {slot:{...slot,zone:'unknown'}}])
    assert.throws(()=>support(agency.Client,{...meeting,...patch}));
  assert.throws(()=>support(store.Client,ticket));
  assert.throws(()=>support(agency.Owner,ticket));
  assert.throws(()=>support(agency.Client,{...ticket,category:'Other',message:'TEST DATA https://example.invalid'}));
  support(agency.Client,meeting);
  assert.throws(()=>support(agency.Client,meeting));
  const list=support(agency.Owner,{action:'list',kind:'meeting'});
  assert.doesNotMatch(JSON.stringify(list),/example.invalid|discussion details|test-0|TEST DATA client/);
});
test('overlaps rejected across sites and time zones after restart, adjacent appointments allowed',t=>{
  const file=join(mkdtempSync(join(tmpdir(),'kwelq-help-')),'synthetic.sqlite');
  const open=()=>syntheticInbox({principals,now:()=>start,database:new DatabaseSync(file)});
  const first=open();
  const a=first.support(agency.Client,meeting);
  const b=first.support(store.Client,{...meeting,slot:{...slot,time:'04:45',zone:'America/New_York'}});
  const c=first.support(store.Other,{...meeting,slot:{...slot,time:'10:30',zone:'UTC'}});
  const thread=first.support(agency.Client,ticket);
  const replied=first.support(agency.Owner,change(thread,'reply',{message:'TEST DATA manual response'}));
  const confirmed=first.support(agency.Owner,change(a,'confirm'));
  first.close();
  const db=open();t.after(db.close);
  const {support}=db;
  assert.deepEqual(support(agency.Client,read(a.id)),confirmed);
  assert.deepEqual(support(agency.Client,read(thread.id)),replied);
  assert.throws(()=>support(store.Owner,change(b,'confirm')),/Cannot confirm/);
  assert.equal(support(store.Client,read(b.id)).state,'pending');
  assert.equal(support(store.Owner,change(c,'confirm')).state,'confirmed');
  const proposal=support(store.Owner,change(b,'propose',{slot:{...slot,time:'18:00'}}));
  assert.equal(proposal.state,'proposed');
  assert.throws(()=>support(store.Owner,change(proposal,'confirm')));
  const agreed=support(store.Client,change(proposal,'agree'));
  assert.equal(agreed.state,'pending');
  const moved=support(store.Owner,change(agreed,'confirm'));
  assert.equal(moved.state,'confirmed');
  assert.deepEqual(moved.events.map(e=>e.action),['submitted','propose','agree','confirm']);
  assert.equal(moved.events[0].slot.zone,'America/New_York');
  assert.equal(moved.events[1].slot.zone,'Asia/Dhaka');
  assert.equal(db.history(store.Owner,b.id,'meeting').length,4);
});
test('manual rejection, confirmation release, elapsed proposals and expiry',t=>{
  let clock=start;
  const {support}=setup(t,()=>clock);
  const a=support(agency.Client,meeting),b=support(store.Client,meeting);
  const confirmed=support(agency.Owner,change(a,'confirm'));
  assert.throws(()=>support(store.Owner,change(b,'confirm')));
  const proposal=support(agency.Owner,change(confirmed,'propose',{slot:{...slot,time:'18:00'}}));
  assert.equal(support(store.Owner,change(b,'confirm')).state,'confirmed');
  const rejected=support(agency.Owner,change(proposal,'reject',{message:'TEST DATA proposed time declined'}));
  assert.equal(rejected.state,'rejected');
  assert.throws(()=>support(agency.Owner,change(rejected,'confirm')));
  const c=support(agency.Other,meeting);
  clock=c.slot.end;
  assert.throws(()=>support(agency.Owner,change(c,'confirm')),/passed/);
  clock+=31*86400000;
  assert.throws(()=>support(agency.Client,read(a.id)));
  assert.throws(()=>support(store.Owner,read(b.id)));
});

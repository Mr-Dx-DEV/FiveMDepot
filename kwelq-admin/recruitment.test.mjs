import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Buffer} from 'node:buffer';
import {syntheticInbox} from './intake.mjs';
import {roleNames} from './schema.mjs';
import {fictionalPDF} from './recruitment.mjs';
import {dispatch} from './recruitment-local.mjs';

const profile={name:'TEST DATA Lab',email:'sample-lab@example.invalid',skills:'TEST DATA CSS',
  experience:'TEST DATA sample dashboard\nBuilt a prototype.',introduction:'TEST DATA sample introduction',
  availability:'Under 10 hours',specialization:'Web applications',rosterConsent:true,
  portfolio:'https://example.invalid/project',github:'https://github.example.invalid/example'};
const file={name:'sample.pdf',type:'application/pdf',bytes:fictionalPDF()};
const cv='https://example.invalid/fictional-document';
const actors=site=>Object.fromEntries(['Client','Developer',...roleNames].map((role,i)=>[role,{site,role,id:'test-'+i}]));
const agency=actors('agency'),store=actors('store'),{Developer,Owner}=agency;
const principals=[...Object.values(agency),...Object.values(store)];
const owners=new Map([['agency',Owner]]);
const setup=(t,options={})=>{
  const inbox=syntheticInbox({principals,...options});
  t.after(inbox.close);return inbox;
};
test('private reads and expiry require active SQLite privacy controls',t=>{
  const database=new DatabaseSync(':memory:');
  const inbox=setup(t,{database});
  const id=inbox.submit(Developer,'application',{...profile,cv});
  for(const setting of ['foreign_keys','secure_delete']){
    database.exec('PRAGMA '+setting+'=OFF');
    assert.throws(()=>inbox.readCV(Owner,id),/Unavailable/);
    assert.throws(()=>inbox.purge(),/Unavailable/);
    database.exec('PRAGMA '+setting+'=ON');
  }
  assert.equal(inbox.readCV(Owner,id),cv);
});
test('server rejects missing, mixed, malformed or unmarked entries without reflecting values',t=>{
  const inbox=setup(t);
  const invalid=[
    {name:'Sample'},{name:'TEST DATA <b>'},{email:'sample@outside.invalid'},{email:'bad'},
    {skills:''},{experience:undefined},{introduction:'TEST DATA '+'a'.repeat(601)},
    {availability:'always'},{specialization:'FiveM scripting'},{rosterConsent:false},{rosterConsent:undefined},
    {score:4},{site:'store'},{role:'Owner'},{state:'accepted'},{portfolio:'javascript:void(0)'},
    {github:'https://example.invalid/test'},{cv:'https://example.invalid@other.invalid/cv'},
    {cv:'https://example.invalid/?cv'},{cv:'https://example.invalid/../cv'},{cv:'file:///sample.pdf'},
    {cv,document:file},{document:{...file,name:'../sample.pdf'}},{document:{...file,type:'text/html'}},
    {document:{...file,bytes:Buffer.alloc(0)}},{document:{...file,bytes:Buffer.alloc(2097153)}},
    {document:{...file,bytes:Buffer.concat([file.bytes,Buffer.from('/JavaScript')])}},
    {document:{...file,bytes:Buffer.from('%PDF-1.4\n%%EOF')}},{document:{...file,private:false}}
  ];
  for(const fields of invalid)assert.throws(()=>inbox.submit(Developer,'application',{...profile,...fields}),{message:'Invalid sample'});
  assert.deepEqual(inbox.applications(Owner),[]);
});
test('deny anonymous, impersonation, staff, other workspace and untrusted command fields',t=>{
  const inbox=setup(t);
  const key=inbox.submit(Developer,'application',{...profile,cv});
  for(const actor of [null,{...Owner},...Object.values(agency).filter(a=>a!==Owner),store.Owner]){
    if(actor!==store.Owner)assert.throws(()=>inbox.applications(actor));
    for(const action of [()=>inbox.details(actor,key),()=>inbox.readCV(actor,key),()=>inbox.review(actor,key),
      ()=>inbox.note(actor,key,'TEST DATA note'),()=>inbox.history(actor,key,'application'),
      ()=>inbox.decide(actor,key,'application','accepted'),()=>inbox.plan(actor,1,key,{minor:1,currency:'USD'})])
      assert.throws(action,/Unavailable/);
  }
  assert.deepEqual(inbox.applications(store.Owner),[]);
  for(const cmd of [{site:'store'},{id:String(key)},{action:'rank'},{role:'Owner'},{site:'agency',csrf:'unexpected'}])
    assert.throws(()=>dispatch(inbox,owners,{action:'cv',id:key,site:'agency',...cmd}));
  assert.equal(inbox.history(Owner,key,'application').length,1);
  assert.equal(inbox.details(Owner,key).notes.length,0);
});
test('private PDF, notes and review survive reopening isolated SQLite, then minimize on acceptance',t=>{
  const path=join(mkdtempSync(join(tmpdir(),'kq-sample-')),'fictional.sqlite');
  const first=syntheticInbox({principals,database:new DatabaseSync(path)});
  const key=first.submit(Developer,'application',{...profile,document:file});
  first.review(Owner,key);first.note(Owner,key,'TEST DATA private annotation');first.close();
  const database=new DatabaseSync(path),inbox=setup(t,{database});
  assert.throws(()=>inbox.submit(Developer,'application',profile));
  assert.throws(()=>inbox.review(Owner,key));
  assert.throws(()=>inbox.note(Owner,key,'unmarked'));
  assert.equal(inbox.applications(Owner,{search:'cSs',status:'reviewing'}).length,1);
  assert.equal(inbox.applications(Owner,{search:'private annotation'}).length,0);
  assert.equal(inbox.applications(Owner,{status:'pending'}).length,0);
  const detail=inbox.details(Owner,key);
  assert.equal(detail.notes[0].message,'TEST DATA private annotation');
  assert.equal(detail.cv,'PDF');
  assert.deepEqual(detail.fields,profile);
  assert.match(inbox.readCV(Owner,key),/Fictional CV/);
  const projections=[detail,inbox.queue(Owner,'application'),inbox.applications(Owner),inbox.history(Owner,key,'application')];
  assert.doesNotMatch(JSON.stringify(projections),/Fictional CV|%PDF|sample\.pdf/);
  assert.doesNotMatch(JSON.stringify(projections.slice(1)),/private annotation/);
  inbox.decide(Owner,key,'application','accepted');
  assert.throws(()=>inbox.decide(Owner,key,'application','declined'));
  assert.throws(()=>inbox.readCV(Owner,key));
  assert.throws(()=>inbox.note(Owner,key,'TEST DATA stale note'));
  assert.equal(database.prepare('SELECT count(*) n FROM private_cv').get().n,0);
  const minimized=inbox.details(Owner,key);
  assert.deepEqual(minimized.notes,[]);
  assert.equal(minimized.fields.email,undefined);
  assert.deepEqual(minimized.history.map(x=>x.event),['submitted','reviewing','private note','CV viewed','accepted']);
  inbox.withdraw(Developer,key,'application');
  assert.deepEqual(inbox.roster(Owner),[]);
});
test('CV link only returned on explicit owner request, removed at rejection with profile and notes',t=>{
  const inbox=setup(t),key=inbox.submit(Developer,'application',{...profile,cv});
  assert.equal(inbox.readCV(Owner,key),cv);
  assert.ok(!JSON.stringify([inbox.details(Owner,key),inbox.queue(Owner,'application'),inbox.applications(Owner)]).includes(cv));
  inbox.note(Owner,key,'TEST DATA private annotation');
  inbox.review(Owner,key);
  inbox.decide(Owner,key,'application','declined');
  assert.deepEqual(inbox.details(Owner,key).fields,{});
  assert.deepEqual(inbox.details(Owner,key).notes,[]);
  assert.throws(()=>inbox.readCV(Owner,key));
  assert.deepEqual(inbox.roster(Owner),[]);
});
test('bounded policy expires pending, reviewing, accepted and rejected records and cascades private data',t=>{
  for(const retentionDays of [{pending:0},{accepted:366},{declined:1.2},{keep:true}])
    assert.throws(()=>syntheticInbox({principals,retentionDays}));
  for(const state of ['pending','reviewing','accepted','declined']){
    let now=0;
    const database=new DatabaseSync(':memory:');
    const inbox=setup(t,{now:()=>now,database,retentionDays:{pending:1,accepted:1,declined:1}});
    const key=inbox.submit(Developer,'application',{...profile,document:file});
    inbox.note(Owner,key,'TEST DATA expires');
    if(state==='reviewing')inbox.review(Owner,key);
    if(['accepted','declined'].includes(state))inbox.decide(Owner,key,'application',state);
    now=86399999;assert.equal(inbox.details(Owner,key).state,state);
    now++;assert.throws(()=>inbox.details(Owner,key));
    assert.throws(()=>inbox.readCV(Owner,key));
    for(const table of ['inbox','private_cv','private_notes','audit'])assert.equal(database.prepare('SELECT count(*) n FROM '+table).get().n,0);
  }
});
test('storage failure rolls back entire submission and supports a clean retry',t=>{
  const database=new DatabaseSync(':memory:'),inbox=setup(t,{database});
  database.exec("CREATE TEMP TRIGGER full BEFORE INSERT ON private_cv WHEN typeof(new.content)='blob' BEGIN SELECT RAISE(ABORT,'Unavailable'); END");
  assert.throws(()=>inbox.submit(Developer,'application',{...profile,document:file}));
  assert.deepEqual(inbox.applications(Owner),[]);
  const key=inbox.submit(Developer,'application',{...profile,cv});
  assert.equal(inbox.readCV(Owner,key),cv);
});

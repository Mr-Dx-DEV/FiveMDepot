import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {syntheticInbox} from './intake.mjs';
import {roleNames} from './schema.mjs';
import {reviewDispatch,customerDispatch,reviewSubjects as subjects} from './review-session.mjs';
import {reviewList} from '../apps/review-panel.mjs';

const product=Object.keys(subjects.store)[0];
const draft={text:'TEST DATA feedback  with original\nspacing',score:1,consent:true,privacy:true,website:'',
  subject:'web',display:'TEST DATA Alias'};
const approve={action:'approve',experienceChecked:true,privacyChecked:true};
const hide={action:'hide',reason:'privacy'};
const reject={action:'reject',reason:'irrelevant'};
const day=86400000;
function setup(t){
  const actors=site=>Object.fromEntries([...roleNames,'Developer',...Array.from({length:10},(_,i)=>'c'+i)]
    .map((role,i)=>[role,Object.freeze({site,role:role.startsWith('c')?'Client':role,id:'test-'+i})]));
  const agency=actors('agency'),store=actors('store'),proof=new Set();
  const principal=[...Object.values(agency),...Object.values(store)];
  const evidence=(site,author,id,subject)=>[site,author,id,subject].join('|');
  let clock=1;
  const open=path=>syntheticInbox({principals:principal,subjects,now:()=>clock,database:new DatabaseSync(path),
    experience:(...args)=>proof.has(evidence(...args))});
  const inbox=open(':memory:');
  t.after(inbox.close);
  return {inbox,agency,store,open,proof,advance:ms=>clock+=ms,
    allow:(user,id,subject='web')=>proof.add(evidence(user.site,user.id,id,subject))};
}
test('strict synthetic validation covers both workspaces, contact details, markup, consent and authority',t=>{
  const {inbox,agency,store}=setup(t);
  assert.equal(Object.keys(subjects.agency).length,6);
  assert.equal(Object.keys(subjects.store).length,29);
  const contacts=['alias@example.invalid','１２３４５６７８９','(000) 000-0000','example.invalid','<img>','\u202e','aaaaaaaa'];
  for(const patch of [{display:''},{score:0},{score:6},{score:2.5},{score:'4'},{privacy:false},{consent:false},
    {subject:product},{subject:'toString'},{subject:''},{text:'TEST DATA short'},{website:'bot'},
    {verified:true},{eligible:true},{role:'Owner'},{state:'approved'},{author:'test-1'},{site:'store'},
    {email:'sample@example.invalid'},{display:'TEST DATA '+'n'.repeat(50)},{text:'TEST DATA '+'n'.repeat(800)},
    ...contacts.flatMap(value=>[{display:'TEST DATA '+value},{text:draft.text+' '+value}])]){
    assert.throws(()=>inbox.submit(agency.c0,'review',{...draft,...patch}));
  }
  assert.throws(()=>inbox.submit(store.c0,'review',draft));
  assert.throws(()=>customerDispatch(inbox,agency.c0,{action:'approve'}));
  assert.deepEqual(inbox.reviewList(agency.Owner),[]);
});
test('owner scope, no impersonation, evidence must match workspace, subject, review and actor',t=>{
  const {inbox,agency,store,allow}=setup(t);
  const id=inbox.submit(agency.c0,'review',draft);
  for(const actor of [undefined,{...agency.Owner},agency.c0,agency.Developer,store.Owner,...roleNames.slice(1).map(key=>agency[key])]){
    if(actor!==store.Owner)assert.throws(()=>inbox.reviewList(actor));
    for(const op of [()=>inbox.reviewDetails(actor,id),()=>inbox.history(actor,id,'review'),
      ()=>inbox.respond(actor,id,'TEST DATA answer'),()=>inbox.moderate(actor,id,reject),
      ()=>inbox.reviewNote(actor,id,'TEST DATA note')])assert.throws(op);
  }
  allow(store.c0,id);allow(agency.c0,id,'ai');allow(agency.c1,id);allow(agency.c0,id+1);
  assert.throws(()=>inbox.moderate(agency.Owner,id,approve));
  assert.throws(()=>inbox.moderate(agency.Owner,id,{action:'reject',reason:'negative'}));
  assert.throws(()=>inbox.respond(agency.Owner,id,'TEST DATA response'));
  assert.throws(()=>reviewDispatch(inbox,new Map([['store',agency.Owner]]),{action:'details',site:'store',id}));
  allow(agency.c0,id);
  assert.throws(()=>inbox.moderate(agency.Owner,id,{...approve,privacyChecked:false}));
  assert.throws(()=>inbox.moderate(agency.Owner,id,{...approve,experienceChecked:false}));
  assert.equal(inbox.reviewDetails(agency.Owner,id).history.length,1);
});
test('restart preserves moderation and duplicate limits, original wording, private notes and owner reply',t=>{
  const {open,agency:{Owner,c0,c1},allow,advance}=setup(t);
  const path=join(mkdtempSync(join(tmpdir(),'kq-review-')),'samples.sqlite');
  const first=open(path);
  const id=first.submit(c0,'review',draft);
  allow(c0,id);
  first.reviewNote(Owner,id,'TEST DATA private annotation');
  first.moderate(Owner,id,approve);
  for(const text of ['TEST DATA sample@example.invalid','TEST DATA 000-000-0000','TEST DATA <b>'])assert.throws(()=>first.respond(Owner,id,text));
  first.respond(Owner,id,'TEST DATA owner reply');
  first.close();
  const db=open(path);t.after(db.close);
  assert.throws(()=>db.submit(c0,'review',{...draft,subject:'cloud'}));
  advance(30000);
  assert.throws(()=>db.submit(c0,'review',{...draft,text:draft.text+' changed'}));
  assert.throws(()=>db.submit(c1,'review',{...draft,text:'TEST DATA FEEDBACK with ORIGINAL spacing'}));
  assert.throws(()=>db.respond(Owner,id,'TEST DATA duplicate'));
  const detail=db.reviewDetails(Owner,id);
  assert.equal(detail.notes[0].message,'TEST DATA private annotation');
  assert.equal(detail.response,'TEST DATA owner reply');
  const view=db.homepage('agency');
  assert.equal(view.items[0].text,draft.text);
  assert.equal(view.items[0].response,detail.response);
  assert.doesNotMatch(JSON.stringify(view),/private annotation|actor|author|history|verified|test-\d/);
  assert.doesNotMatch(reviewList(view),/badge|verified|private annotation/i);
  db.moderate(Owner,id,hide);
  assert.equal(db.homepage('agency').average,null);
  assert.throws(()=>db.moderate(Owner,id,hide));
  db.moderate(Owner,id,approve);
  assert.deepEqual(db.history(Owner,id,'review').map(e=>e.event),['submitted','private note','approved','owner response','hidden privacy','approved']);
  assert.deepEqual(db.homepage('agency'),view);
  db.withdraw(c0,id,'review');
  assert.throws(()=>db.reviewDetails(Owner,id));
  assert.equal(db.homepage('agency').total,0);
});
test('eligible ratings across pages, per topic and site, with hide, reject, withdrawal, loss of proof and expiry',t=>{
  const {inbox,agency,store,proof,allow,advance}=setup(t);
  const ids=[];
  for(const [i,score] of [1,2,3,4,5,1,5,1,2,3].entries()){
    const subject=i===6?'ai':'web',author=agency['c'+i];
    const id=inbox.submit(author,'review',{...draft,score,subject,text:draft.text+i});
    ids.push(id);allow(author,id,subject);
    if(i===7)continue;
    inbox.moderate(agency.Owner,id,i===8?reject:approve);
    if(i===9)inbox.moderate(agency.Owner,id,hide);
  }
  assert.throws(()=>inbox.moderate(agency.Owner,ids[8],approve));
  assert.equal(inbox.reviewList(agency.Owner,{status:'rejected'}).length,1);
  assert.equal(inbox.reviewList(agency.Owner,{status:'approved',search:'ALIAS',subject:'web',score:1}).length,2);
  const other=inbox.submit(store.c0,'review',{...draft,score:4,subject:product});
  allow(store.c0,other,product);inbox.moderate(store.Owner,other,approve);
  assert.equal(inbox.homepage('store').average,4);
  assert.throws(()=>inbox.homepage('store',{subject:'web'}));
  assert.equal(inbox.homepage('agency').average,21/7);
  const first=inbox.homepage('agency',{subject:'web'}),last=inbox.homepage('agency',{subject:'web',page:2});
  assert.equal(first.items.length,5);assert.equal(last.items.length,1);
  assert.deepEqual(first.counts,[2,1,1,1,1]);assert.deepEqual(last.counts,first.counts);
  assert.equal(last.average,16/6);assert.equal(first.total,6);
  assert.match(reviewList(first),/2.67 \/ 5/);
  inbox.withdraw(agency.c0,ids[0],'review');
  assert.equal(inbox.homepage('agency',{subject:'web'}).average,3);
  proof.clear();assert.equal(inbox.homepage('agency').average,null);
  assert.equal(inbox.homepage('store').total,0);
  advance(30*day);
  assert.deepEqual(inbox.reviewList(agency.Owner),[]);
});
test('projection escapes every card field and fails closed on unapproved rows or inconsistent totals',()=>{
  const card={title:'<i>',display:'<b>',text:'<script>',response:'<a>',score:2,eligible:true,state:'approved'};
  const view={items:[card],total:1,average:2,counts:[0,1,0,0,0]};
  assert.doesNotMatch(reviewList(view),/<(i|b|script|a)>/);
  assert.throws(()=>reviewList({...view,items:[{...card,eligible:false}]}));
  for(const state of ['pending','hidden','rejected',undefined])assert.throws(()=>reviewList({...view,items:[{...card,state}]}));
  assert.throws(()=>reviewList({...view,average:3}));
  assert.throws(()=>reviewList({...view,counts:[1,0,0,0,0]}));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {syntheticInbox} from '../kwelq-admin/intake.mjs';
import {roleNames} from '../kwelq-admin/schema.mjs';
import {reviewPanel} from '../apps/review-panel.mjs';

const enquiry={topic:'TEST DATA app',details:'TEST DATA unfinished synthetic app',consent:true};
const application={name:'TEST DATA A',email:'sample@example.invalid',skills:'TEST DATA Lua',
  experience:'TEST DATA synthetic project',introduction:'TEST DATA sample introduction',
  specialization:'Web applications',availability:'Under 10 hours',rosterConsent:true};
const profile=site=>({...application,specialization:site==='store'?'FiveM scripting':'Web applications'});
const review={subject:'sample',display:'TEST DATA alias',privacy:true,text:'TEST DATA critical feedback for moderation',score:1,website:'',consent:true};
const price={minor:12345,currency:'BDT'};
function setup(t){
  let time=100000;
  const actors=site=>Object.fromEntries(['Client','Developer',...roleNames,'Other'].map((role,i)=>
    [role,{id:'test-'+i,role:role==='Other'?'Client':role,site}]));
  const agency=actors('agency'),store=actors('store'),proof=new Set();
  const inbox=syntheticInbox({principals:[...Object.values(agency),...Object.values(store)],
    subjects:{agency:{sample:'TEST DATA service'},store:{sample:'TEST DATA product'}},
    now:()=>time,experience:(site,author,key)=>proof.has([site,author,key].join('/'))});
  t.after(inbox.close);
  return {inbox,agency,store,proof,advance:(days=1)=>time+=days*86400000};
}
for(const site of ['agency','store']){
  test(site+' enquiry to owner to authenticated requester only',t=>{
    const f=setup(t),{inbox}=f,{Owner,Client,Other}=f[site],foreign=f[site==='agency'?'store':'agency'];
    const key=inbox.submit(Client,'enquiry',enquiry);
    assert.deepEqual(inbox.queue(Owner,'enquiry')[0].fields,enquiry);
    assert.deepEqual(inbox.queue(foreign.Owner,'enquiry'),[]);
    assert.equal(inbox.readReply(Client,key),null);
    assert.throws(()=>inbox.reply(foreign.Owner,key,'TEST DATA private reply'));
    for(const user of [undefined,{...Owner},Client,...roleNames.slice(1).map(r=>f[site][r])]){
      assert.throws(()=>inbox.queue(user,'enquiry'));
      assert.throws(()=>inbox.reply(user,key,'TEST DATA private reply'));
    }
    inbox.reply(Owner,key,'TEST DATA private reply');
    assert.equal(inbox.readReply(Client,key),'TEST DATA private reply');
    assert.throws(()=>inbox.readReply(Other,key));
    assert.throws(()=>inbox.readReply(foreign.Client,key));
    assert.throws(()=>inbox.reply(Owner,key,'TEST DATA duplicate'));
    assert.deepEqual(inbox.history(Owner,key,'enquiry').map(v=>v.event),['submitted','personal reply']);
    assert.throws(()=>inbox.submit(Client,'enquiry',enquiry));
    inbox.withdraw(Client,key,'enquiry');
    assert.throws(()=>inbox.submit(Client,'enquiry',enquiry));
    assert.throws(()=>inbox.readReply(Client,key));
  });
  test(site+' owner-only roster, separate brief consent and draft assignment',t=>{
    const f=setup(t),{inbox}=f,{Owner,Client,Developer}=f[site],foreign=f[site==='agency'?'store':'agency'];
    const brief=inbox.submit(Client,'enquiry',enquiry);
    const dev=inbox.submit(Developer,'application',{...profile(site),cv:'https://example.invalid/test'});
    const outsider=inbox.submit(foreign.Developer,'application',profile(foreign.Developer.site));
    inbox.decide(foreign.Owner,outsider,'application','accepted');
    assert.equal(inbox.roster(Owner).length,0);
    assert.throws(()=>inbox.decide(Developer,dev,'application','accepted'));
    assert.throws(()=>inbox.decide(foreign.Owner,dev,'application','accepted'));
    assert.throws(()=>inbox.plan(Owner,brief,dev,price));
    inbox.decide(Owner,dev,'application','accepted');
    assert.throws(()=>inbox.plan(Owner,brief,dev,price));
    assert.equal(inbox.roster(Owner)[0].cv,undefined);
    assert.throws(()=>inbox.roster(Client));
    inbox.decide(Owner,brief,'enquiry','accepted');
    assert.throws(()=>inbox.plan(Owner,brief,outsider,price));
    for(const invalid of [{minor:1.5,currency:'USD'},{...price,minor:-1},{...price,currency:'ZZZ'},{...price,send:true}])
      assert.throws(()=>inbox.plan(Owner,brief,dev,invalid));
    inbox.plan(Owner,brief,dev,price);
    assert.deepEqual({...inbox.plans(Owner)[0]},{brief,developer:dev,...price});
    assert.throws(()=>inbox.plan(Owner,brief,dev,price));
    assert.deepEqual(inbox.plans(foreign.Owner),[]);
    assert.throws(()=>inbox.plans(Developer));
    assert.throws(()=>inbox.readReply(Developer,brief));
    f.advance(30);
    assert.deepEqual(inbox.plans(Owner),[]);
    assert.equal(inbox.roster(Owner).length,1);
    f.advance(60);
    assert.deepEqual(inbox.roster(Owner),[]);
  });
  test(site+' reviews require evidence, consent, owner moderation and private projection',t=>{
    const f=setup(t),{inbox,proof}=f,{Owner,Client,Reviewer,Other}=f[site];
    const key=inbox.submit(Client,'review',review);
    const approve={action:'approve',experienceChecked:true,privacyChecked:true};
    assert.equal(inbox.homepage(site).items.length,0);
    assert.throws(()=>inbox.moderate(Owner,key,approve));
    proof.add([site,Client.id,key].join('/'));
    assert.throws(()=>inbox.moderate(Reviewer,key,approve));
    assert.throws(()=>inbox.moderate(Owner,key,{action:'reject',reason:'negative'}));
    inbox.moderate(Owner,key,approve);
    const html=reviewPanel(inbox.homepage(site));
    assert.ok(html.includes(review.text));
    assert.ok(!html.includes(Client.id));
    assert.equal(inbox.homepage(site==='store'?'agency':'store').items.length,0);
    const second=inbox.submit(Other,'review',{...review,score:5,text:'TEST DATA positive feedback for moderation'});
    proof.add([site,Other.id,second].join('/'));
    inbox.moderate(Owner,second,approve);
    assert.equal(inbox.homepage(site).items.length,2);
    inbox.withdraw(Other,second,'review');
    assert.equal(inbox.homepage(site).items.length,1);
    proof.clear();
    assert.equal(inbox.homepage(site).items.length,0);
    inbox.moderate(Owner,key,{action:'remove',reason:'privacy'});
    assert.throws(()=>inbox.moderate(Owner,key,approve));
    assert.equal(inbox.history(Owner,key,'review').at(-1).event,'removed privacy');
    f.advance(30);
    assert.deepEqual(inbox.queue(Owner,'review'),[]);
  });
}
test('deny uploads, unsupported links, extra fields, role injection and private review text',t=>{
  const {inbox,agency:{Owner,Developer,Client},advance}=setup(t);
  for(const fields of [{cv:'http://example.invalid/test'},{cv:'https://example.invalid/test?q=x'},
    {cv:'https://outside.invalid/file'},{document:'test.pdf'},{rank:1},{role:'Owner'},{rosterConsent:false}])
    assert.throws(()=>inbox.submit(Developer,'application',{...application,...fields}));
  for(const fields of [{consent:false},{text:'TEST DATA private@example.invalid'},{score:6},{website:'test'}])
    assert.throws(()=>inbox.submit(Client,'review',{...review,...fields}));
  assert.throws(()=>inbox.submit(Client,'application',application));
  assert.throws(()=>inbox.submit(Developer,'enquiry',enquiry));
  assert.throws(()=>inbox.submit(Client,'enquiry',{...enquiry,site:'store'}));
  const key=inbox.submit(Developer,'application',application);
  inbox.decide(Owner,key,'application','declined');
  assert.deepEqual(inbox.queue(Owner,'application')[0].fields,{});
  advance(7);
  assert.equal(inbox.purge(),1);
});
test('1,029 synthetic reviews render five per page and escape text',()=>{
  const items=Array.from({length:1029},(_,i)=>({text:'TEST DATA <b>'+i+'</b>',eligible:true,state:'approved',score:2,display:'TEST DATA alias',title:'TEST DATA service'}));
  for(let i=0;i<206;i++){
    const html=reviewPanel({items:items.slice(i*5,i*5+5),page:i+1,pages:206,total:1029,average:2,counts:[0,1029,0,0,0]});
    assert.equal((html.match(/<blockquote>/g)||[]).length,i===205?4:5);
    assert.ok(!html.includes('<b>'));
    assert.equal(html.includes('Next →'),i!==205);
  }
  assert.throws(()=>reviewPanel({items:[{verified:false,text:'TEST DATA not verified'}]}));
});

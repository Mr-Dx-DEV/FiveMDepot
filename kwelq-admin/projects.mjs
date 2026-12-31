// Private rehearsal only. Both sources use the same isolated SQLite connection.
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {enquiryStorage,moduleFor} from './enquiry-local.mjs';
import {sample,validated} from './recruitment.mjs';

const pending={
  enquiry:['pending','New','Under Review','Awaiting Information'],
  application:['pending','reviewing'],review:['pending'],ticket:['open'],meeting:['pending']
};
const stages={pending:'New',accepted:'Accepted',declined:'Declined'};
// Only fixed labels leave the audit tables for the overview. Free text stays in detail.
const events=new Map(Object.entries({
  submitted:'Submitted',scope:'Project plan updated',assign:'Assignment updated',status:'Status changed',
  note:'Private note added',reply:'Local reply recorded',retry:'Retry requested',accepted:'Accepted',
  declined:'Declined',reviewing:'Review started',approved:'Approved',hidden:'Hidden',rejected:'Rejected',
  'CV viewed':'Private CV viewed','private note':'Private note added','personal reply':'Local reply recorded',
  'draft assignment':'Assignment drafted','owner response':'Owner response added',
  'reply answered':'Owner replied','reply open':'Customer replied','close closed':'Conversation closed',
  'confirm confirmed':'Meeting confirmed','reject rejected':'Meeting rejected',
  'agree pending':'New proposal accepted by requester','propose proposed':'New time proposed'
}));
function activity({kind,event,at}){
  const action=event.split(' ')[0];
  return {kind,at,event:events.get(event)??events.get(action)??'Record updated'};
}
const filter=z.strictObject({action:z.literal('list'),q:z.string().trim().max(100),status:z.string().max(24)});
const trial=z.strictObject({action:z.literal('sample'),topic:sample(11,80),details:sample(20,1200)});
const project=z.string().regex(/^brief-[1-9]\d*$/);
const update={reference:project,version:z.int().positive()};
const briefCommand=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('detail'),reference:project}),
  z.strictObject({action:z.literal('status'),...update,status:z.enum(['Accepted','Declined'])}),
  z.strictObject({action:z.literal('scope'),...update,scope:sample(11,2000),timeline:sample(11,140),delivery:sample(11,800),
    minor:z.int().positive().max(999999999),currency:z.enum(['USD','EUR','BDT'])}),
  z.strictObject({action:z.literal('assign'),...update,developer:z.string().regex(/^developer-[1-9]\d*$/)}),
  z.strictObject({action:z.literal('reply'),...update,text:sample(12,1200),confirm:z.literal(true)})
]);
function allow(ok){if(!ok)throw Error('Unavailable')}
const iso=t=>new Date(t).toISOString();
let modules;
function load(){
  return modules??=Promise.all([moduleFor('worker/src/lib/agency-inbox.ts'),moduleFor('worker/src/domain/enquiries.ts')]);
}

export function projectStore({inbox,database,customers,now}){
  const db=enquiryStorage(database),sql=q=>database.prepare(q);
  const roster=owner=>inbox.roster(owner).map(({id,name})=>({key:'developer-'+id,name}));
  function overview(owner){
    const site=inbox.ownerSite(owner);
    const cards=Object.fromEntries(Object.keys(pending).map(key=>[key,{total:0,waiting:0}]));
    function count({kind,state,n}){
      cards[kind].total+=n;
      if(pending[kind].includes(state))cards[kind].waiting+=n;
    }
    sql('SELECT kind,state,count(*) n FROM inbox WHERE site=? GROUP BY kind,state').all(site).forEach(count);
    const recent=sql(`SELECT i.kind,a.event,a.at FROM audit a JOIN inbox i ON i.id=a.item
      WHERE i.site=? ORDER BY a.at DESC,a.rowid DESC LIMIT 8`).all(site);
    if(site==='agency'){
      const at=iso(now());
      sql("SELECT 'enquiry' kind,status state,count(*) n FROM agency_enquiries WHERE expires>? GROUP BY status").all(at).forEach(count);
      const history=sql(`SELECT h.kind event,h.created FROM agency_history h JOIN agency_enquiries a USING(reference)
        WHERE a.expires>? UNION ALL SELECT 'submitted',created FROM agency_enquiries WHERE expires>?
        ORDER BY created DESC LIMIT 8`).all(at,at);
      for(const {event,created} of history)recent.push({kind:'enquiry',event,at:Date.parse(created)});
    }
    return {cards,recent:recent.sort((a,b)=>b.at-a.at).slice(0,8).map(activity)};
  }
  function assignments(owner,id){
    if(inbox.ownerSite(owner)!=='agency')return [];
    const developer='developer-'+validated(z.int().positive(),id);
    allow(roster(owner).some(entry=>entry.key===developer));
    return sql(`SELECT reference,status,minor,currency FROM agency_enquiries
      WHERE developer=? AND expires>? ORDER BY updated DESC`).all(developer,iso(now()));
  }

  function list(site,cmd){
    const {q,status}=validated(filter,cmd);
    const items=sql(`SELECT i.id,i.payload,i.state,max(a.at) updated FROM inbox i JOIN audit a ON a.item=i.id
      WHERE site=? AND kind='enquiry' GROUP BY i.id`).all(site).map(r=>{
      const {topic,details}=JSON.parse(r.payload);
      return {name:topic,details,status:stages[r.state],updated:iso(r.updated),reference:'brief-'+r.id};
    }).filter(r=>(!status||status===r.status)&&[r.name,r.details,r.reference].some(v=>v.toLowerCase().includes(q.toLowerCase())))
      .map(({name,status,updated,reference})=>({name,status,updated,reference}));
    if(site==='agency')items.push(...sql(`SELECT reference,name,status,updated FROM agency_enquiries
      WHERE expires>? AND (?='' OR status=?) AND instr(lower(reference||' '||name||' '||email||' '||brief),lower(?))>0`)
      .all(iso(now()),status,status,q));
    return items.sort((a,b)=>b.updated.localeCompare(a.updated));
  }
  function brief(owner,cmd){
    const key=Number(cmd.reference.slice(6));
    const history=inbox.history(owner,key,'enquiry');
    const item=inbox.queue(owner,'enquiry').find(b=>b.id===key);
    const terms=sql('SELECT * FROM brief_terms WHERE brief=?').get(key);
    const draft=inbox.plans(owner).find(p=>p.brief===key);
    if(cmd.action==='detail'){
      return {reference:cmd.reference,version:history.length,name:item.fields.topic,brief:{description:item.fields.details},
        status:stages[item.state],next:item.state==='pending'?['Accepted','Declined']:[],
        ...terms,minor:draft?.minor??terms?.minor,currency:draft?.currency??terms?.currency,
        developer:draft?'developer-'+draft.developer:null,roster:roster(owner),
        history:history.map(r=>({kind:r.event,created:iso(r.at)})),mail:item.reply?[{body:item.reply,state:'local'}]:[]};
    }
    allow(history.length===cmd.version);
    if(cmd.action==='status')inbox.decide(owner,key,'enquiry',cmd.status==='Accepted'?'accepted':'declined');
    else if(cmd.action==='reply')inbox.reply(owner,key,cmd.text);
    else{
      allow(item.state!=='declined');
      const record=id=>db.prepare('INSERT INTO audit VALUES(?,?,?,?)').bind(id,owner.id,cmd.action,now());
      if(cmd.action==='scope'){
        db.batch([
          db.prepare(`INSERT INTO brief_terms VALUES(?,?,?,?,?,?) ON CONFLICT(brief) DO UPDATE SET
            scope=excluded.scope,timeline=excluded.timeline,delivery=excluded.delivery,minor=excluded.minor,currency=excluded.currency`)
            .bind(key,cmd.scope,cmd.timeline,cmd.delivery,cmd.minor,cmd.currency),
          db.prepare('UPDATE plans SET minor=?,currency=? WHERE brief=?').bind(cmd.minor,cmd.currency,key),record(key)
        ]);
      }else{
        allow(terms&&item.state==='accepted'&&roster(owner).some(r=>r.key===cmd.developer));
        const id=Number(cmd.developer.slice(10));
        db.batch([db.prepare(`INSERT INTO plans VALUES(?,?,?,?) ON CONFLICT(brief) DO UPDATE SET developer=excluded.developer`)
          .bind(key,id,terms.minor,terms.currency),record(key),record(id),...(draft&&draft.developer!==id?[record(draft.developer)]:[])]);
      }
    }
    return brief(owner,{action:'detail',reference:cmd.reference});
  }
  async function manage(owner,cmd){
    const site=inbox.ownerSite(owner);
    if(cmd.action==='list')return list(site,cmd);
    if(cmd.reference?.startsWith('brief-'))return brief(owner,validated(briefCommand,cmd));
    if(cmd.action==='sample'&&site==='store'){
      const {topic,details}=validated(trial,cmd);
      const id=inbox.submit(customers.get(site),'enquiry',{topic,details,consent:true});
      return {reference:'brief-'+id};
    }
    allow(site==='agency');
    const [{agencyInbox},{submission,ownerCommand}]=await load();
    const repo=agencyInbox({db,now,retentionDays:7,roster:async()=>roster(owner).map(d=>d.key),
      transport:{mode:'capture',send:async()=>({state:'captured'})}});
    if(cmd.action==='sample'){
      const {topic,details}=validated(trial,cmd);
      return repo.submit(validated(submission,{name:topic,description:details,email:'sample@example.invalid',requestId:randomUUID(),privacy:true}));
    }
    const command=validated(ownerCommand,cmd);
    allow(command.action!=='list'&&command.action!=='retry');
    for(const field of ['scope','timeline','delivery','text'])if(field in command)allow(command[field].startsWith('TEST DATA '));
    const data=await repo.manage(owner.id,command);
    return {...data,roster:roster(owner)};
  }
  return {overview,manage,assignments};
}

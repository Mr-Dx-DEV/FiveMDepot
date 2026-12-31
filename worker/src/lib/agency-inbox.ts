import { EnquiryError, next, type Stage, type Command, type Submission } from '../domain/enquiries';
import { dispatch, type Transport } from './agency-mail';

export type Options={
  db:D1Database; transport:Transport; retentionDays:number; acknowledge?:boolean;
  now?:()=>number;
  // Only a trusted, current list of accepted agency developer identifiers.
  roster?:()=>Promise<string[]>;
};
type Item={reference:string;version:number;name:string;email:string;brief:string;status:Stage;
  created:string;updated:string;expires:string;scope:string|null;minor:number|null;currency:string|null;
  timeline:string|null;delivery:string|null;developer:string|null};
const iso=(t:number)=>new Date(t).toISOString();
const uuid=()=>crypto.randomUUID();
const conflict=()=>new EnquiryError(409,'CONFLICT');
const unavailable=()=>new EnquiryError(503,'UNAVAILABLE');
const select='SELECT reference,version,name,email,brief,status,created,updated,expires,scope,minor,currency,timeline,delivery,developer FROM agency_enquiries WHERE reference=? AND expires>?';
export function agencyInbox(options:Options){
  const {db,transport,retentionDays,now=Date.now}=options;
  if(!db||!transport||!Number.isInteger(retentionDays)||retentionDays<1||retentionDays>365)throw unavailable();
  const sql=(q:string,...args:(string|number|null)[])=>db.prepare(q).bind(...args);
  async function send(id:string){
    // A storage failure after commit must never report a failed intake.
    // Queued rows are recoverable. A stuck sending row needs reconciliation.
    try {await dispatch(db,transport,id,iso(now()))}catch { /* Leave the durable state visible in the inbox. */ }
  }
  async function get(ref:string){
    const item=await sql(select,ref,iso(now())).first<Item>();
    if(!item)throw conflict();
    return item;
  }
  async function detail(ref:string){
    const item=await get(ref);
    const [events,mail,roster]=await Promise.all([
      sql('SELECT kind,detail,created FROM agency_history WHERE reference=? ORDER BY rowid',ref).all(),
      sql('SELECT id,kind,body,state,attempts,updated FROM agency_outbox WHERE reference=? ORDER BY rowid',ref).all(),
      options.roster?.()??Promise.resolve([])
    ]);
    return {...item,brief:JSON.parse(item.brief) as unknown,history:events.results,mail:mail.results,roster,next:next[item.status]};
  }

  async function submit(input:Submission){
    const {requestId,name,email,description,company,category,timeline,budget,links}=input;
    const brief=JSON.stringify({description,company,category,timeline,budget,links});
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([name,email,brief])));
    const fingerprint=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
    const time=now(),at=iso(time),ref='KQ-'+uuid();
    const create=sql(`INSERT INTO agency_enquiries
      (reference,request_id,fingerprint,email,name,brief,privacy_version,status,last_action,created,updated,expires)
      SELECT ?,?,?,?,?,?,'agency-v1','New',?,?,?,?
      WHERE NOT EXISTS(SELECT 1 FROM agency_enquiries WHERE fingerprint=? AND created>?)
      AND (SELECT count(*) FROM agency_enquiries WHERE email=? AND created>?)<5
      AND (SELECT count(*) FROM agency_enquiries WHERE created>?)<60
      ON CONFLICT(request_id) DO NOTHING`,ref,requestId,fingerprint,email,name,brief,ref,at,at,
      iso(time+retentionDays*86400000),fingerprint,iso(time-600000),email,iso(time-3600000),iso(time-60000));
    const notice=uuid(),ack=uuid();
    const queue=(id:string,kind:string,body:string)=>sql(`INSERT INTO agency_outbox(id,reference,kind,body,state,updated)
      SELECT ?,reference,?,?,'queued',? FROM agency_enquiries WHERE reference=?`,id,kind,body,at,ref);
    const results=await db.batch([create,queue(notice,'notice','New enquiry '+ref+'. Open the private agency inbox to review it.'),
      ...(options.acknowledge?[queue(ack,'ack','We received your enquiry '+ref+'. This does not confirm a project or price.')]:[])]);
    if(results[0]?.meta.changes!==1){
      const prior=await sql('SELECT reference,fingerprint FROM agency_enquiries WHERE request_id=? AND expires>?',requestId,at)
        .first<{reference:string;fingerprint:string}>();
      if(prior?.fingerprint===fingerprint)return {reference:prior.reference,replayed:true};
      if(prior)throw conflict();
      throw new EnquiryError(429,'DUPLICATE_OR_LIMIT');
    }
    await send(notice);
    if(options.acknowledge)await send(ack);
    return {reference:ref,replayed:false};
  }
  async function manage(actor:string,c:Command){
    const at=iso(now());
    if(c.action==='list'){
      const status=c.status??'';
      const rows=await sql(`SELECT reference,name,status,updated FROM agency_enquiries
        WHERE expires>? AND (?='' OR status=?) AND instr(lower(reference||' '||name||' '||email||' '||brief),lower(?))>0
        ORDER BY updated DESC,reference LIMIT 26 OFFSET ?`,at,status,status,c.q,c.offset).all();
      return {items:rows.results.slice(0,25),more:rows.results.length>25};
    }
    if(c.action==='detail')return detail(c.reference);
    const item=await get(c.reference);
    if(item.version!==c.version)throw conflict();
    const action=uuid(),args:(string|number|null)[]=[];
    const statements:D1PreparedStatement[]=[];
    let update='',description='',deliveryId='';
    if(item.status==='Archived'&&c.action!=='note'&&c.action!=='retry')throw conflict();
    switch(c.action){
      case 'status':
        if(!next[item.status].includes(c.status))throw conflict();
        update=',status=?';args.push(c.status);description=c.status;break;
      case 'scope':
        if(['Declined','Completed'].includes(item.status))throw conflict();
        update=',scope=?,minor=?,currency=?,timeline=?,delivery=?';
        args.push(c.scope,c.minor,c.currency,c.timeline,c.delivery);
        description='Private project plan updated';break;
      case 'assign':
        if(!['Accepted','In Progress'].includes(item.status)||!item.scope||
          !(await options.roster?.())?.includes(c.developer)) throw conflict();
        update=',developer=?';args.push(c.developer);description=c.developer;break;
      case 'note':description=c.text;break;
      case 'reply':
        deliveryId=action;description='Reply composed';
        statements.push(sql(`INSERT INTO agency_outbox(id,reference,kind,body,state,updated)
          SELECT ?,reference,'reply',?,'queued',? FROM agency_enquiries WHERE reference=? AND last_action=?`,
          action,c.text,at,c.reference,action));break;
      case 'retry': {
        const allowed=await sql(`SELECT id FROM agency_outbox WHERE reference=? AND id=? AND state IN ('failed','queued') AND attempts<3`,c.reference,c.message).first();
        if(!allowed)throw conflict();
        deliveryId=c.message;description='Delivery retry requested';
        statements.push(sql(`UPDATE agency_outbox SET state='queued',updated=? WHERE id=? AND reference=?
          AND state IN ('failed','queued') AND attempts<3 AND EXISTS
          (SELECT 1 FROM agency_enquiries WHERE reference=? AND last_action=?)`,at,c.message,c.reference,c.reference,action));
        break;
      }
    }
    // last_action ties all history and outbox inserts to the winning version.
    const result=await db.batch([
      sql('UPDATE agency_enquiries SET version=version+1,updated=?,last_action=?'+update+
        ' WHERE reference=? AND version=? AND expires>?',at,action,...args,c.reference,c.version,at),
      sql(`INSERT INTO agency_history(event,reference,actor,kind,detail,created)
        SELECT ?,reference,?,?,?,? FROM agency_enquiries WHERE reference=? AND last_action=?`,
        action,actor,c.action,description,at,c.reference,action),...statements
    ]);
    if(result[0]?.meta.changes!==1)throw conflict();
    if(deliveryId)await send(deliveryId);
    return detail(c.reference);
  }
  return {submit,manage};
}

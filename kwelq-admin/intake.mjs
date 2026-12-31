// Offline integration lab only. No listener, real accounts or external delivery.
// A trusted harness supplies synthetic principals separately from untrusted form fields.
import {DatabaseSync} from 'node:sqlite';
import {application,sample,retention,validated,privateText,filters} from './recruitment.mjs';
import {z} from 'zod';
import {roleNames} from './schema.mjs';
import {reviews} from './reviews.mjs';
import {support} from './support.mjs';

const day=86400000;
const context=z.enum(['agency','store']);
const id=z.int().positive();
const schemas={
  enquiry:z.strictObject({topic:sample(11,80),details:sample(20,1200),consent:z.literal(true)}),
  application,
  review:reviews
};
const cost=z.strictObject({minor:z.int().positive().max(999999999),currency:z.enum(['USD','EUR','BDT'])});
function requireAccess(ok){if(!ok)throw Error('Unavailable')}

export function syntheticInbox({principals,now=Date.now,experience,subjects,database,retentionDays={}}){
  const policy=validated(retention,retentionDays);
  // Object identity belongs to the harness. No role, subject or site comes from an intake body.
  const identities=new Map();
  for(const principal of principals){
    const user=z.strictObject({id:z.string().regex(/^test-[a-z0-9-]{1,32}$/),
      site:context,role:z.enum(['Client','Developer',...roleNames])}).parse(principal);
    requireAccess(![...identities.values()].some(v=>v.site===user.site&&v.id===user.id));
    identities.set(principal,user);
  }
  const cooldown=new WeakMap();
  const db=database??new DatabaseSync(':memory:');
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS inbox(
      id INTEGER PRIMARY KEY AUTOINCREMENT, site TEXT NOT NULL, kind TEXT NOT NULL,
      author TEXT NOT NULL, payload TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending',
      reply TEXT, created INTEGER NOT NULL, expires INTEGER NOT NULL
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS one_application ON inbox(site,author) WHERE kind='application';
    CREATE TABLE IF NOT EXISTS private_cv(
      item INTEGER PRIMARY KEY REFERENCES inbox(id) ON DELETE CASCADE,
      content ANY NOT NULL CHECK(typeof(content) IN ('blob','text'))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS private_notes(
      item INTEGER REFERENCES inbox(id) ON DELETE CASCADE,
      actor TEXT NOT NULL, message TEXT NOT NULL, at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS queue ON inbox(site,kind,state);
    CREATE TABLE IF NOT EXISTS plans(
      brief INTEGER PRIMARY KEY REFERENCES inbox(id) ON DELETE CASCADE,
      developer INTEGER NOT NULL REFERENCES inbox(id) ON DELETE CASCADE,
      minor INTEGER NOT NULL, currency TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS brief_terms(
      brief INTEGER PRIMARY KEY REFERENCES inbox(id) ON DELETE CASCADE,
      scope TEXT NOT NULL,timeline TEXT NOT NULL,delivery TEXT NOT NULL,minor INTEGER NOT NULL,currency TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS audit(
      item INTEGER REFERENCES inbox(id) ON DELETE CASCADE,
      actor TEXT NOT NULL, event TEXT NOT NULL, at INTEGER NOT NULL
    ) STRICT;`);
  const sql=q=>db.prepare(q);
  // A restored or shared connection must preserve cascading deletion and secure erasure.
  const purge=()=>{
    const at=now();
    requireAccess(Number.isSafeInteger(at)&&sql('PRAGMA foreign_keys').get().foreign_keys===1&&
      sql('PRAGMA secure_delete').get().secure_delete===1);
    return sql('DELETE FROM inbox WHERE expires<=?').run(at).changes;
  };
  function access(principal,...roles){
    const who=identities.get(principal);
    requireAccess(who&&roles.includes(who.role));
    purge();
    return who;
  }
  function row(who,key,kind){
    const item=sql('SELECT * FROM inbox WHERE site=? AND id=?').get(who.site,validated(id,key));
    requireAccess(item&&item.kind===kind);
    return item;
  }
  function record(who,key,event){
    sql('INSERT INTO audit VALUES(?,?,?,?)').run(key,who.id,event,now());
  }
  function write(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const result=fn();db.exec('COMMIT');return result}
    catch(e){db.exec('ROLLBACK');throw e}
  }
  function state(who,item,next,event=next){
    sql('UPDATE inbox SET state=? WHERE id=?').run(next,item.id);
    record(who,item.id,event);
  }
  const feedback=reviews({subjects,experience,access,row,sql,write,record,state,purge,now});
  return {
    ...feedback.methods,
    ownerSite:principal=>access(principal,'Owner').site,
    support:support({access,sql,now,write,record}),
    close:()=>db.close(),purge,
    submit(principal,kind,input){
      const who=access(principal,kind==='application'?'Developer':'Client');
      requireAccess(Object.hasOwn(schemas,kind));
      const profile=kind==='application'?application(who.site,input):null;
      const payload=profile?profile.fields:kind==='review'?feedback.parse(who.site,input):schemas[kind].parse(input);
      requireAccess((cooldown.get(principal)??0)<=now());
      const submitted=write(()=>{
        const recent=sql('SELECT created FROM inbox WHERE site=? AND author=? AND kind=?').all(who.site,who.id,kind);
        requireAccess(recent.length<10&&!recent.some(r=>now()-r.created<30000||kind==='application'));
        if(kind==='review')feedback.checkDuplicate(who,payload);
        const key=sql('INSERT INTO inbox(site,kind,author,payload,created,expires) VALUES(?,?,?,?,?,?)')
          .run(who.site,kind,who.id,JSON.stringify(payload),now(),now()+(profile?policy.pending:30)*day).lastInsertRowid;
        if(profile?.attachment)sql('INSERT INTO private_cv VALUES(?,?)').run(key,profile.attachment);
        record(who,key,'submitted');
        return key;
      });
      cooldown.set(principal,now()+30000);
      return submitted;
    },
    queue(principal,kind){
      const who=access(principal,'Owner');
      requireAccess(Object.hasOwn(schemas,kind));
      return sql('SELECT id,state,payload,reply FROM inbox WHERE site=? AND kind=? ORDER BY id').all(who.site,kind)
        .map(({payload,...item})=>({...item,fields:JSON.parse(payload)}));
    },
    applications(principal,options={}){
      const who=access(principal,'Owner'),{search,status}=validated(filters,options);
      const rows=sql(`SELECT id,state,created,expires,payload FROM inbox
        WHERE site=? AND kind='application' AND (?='all' OR state=?) ORDER BY id DESC`).all(who.site,status,status);
      return rows.flatMap(({payload,...row})=>{
        const {name,skills,email,specialization}=JSON.parse(payload);
        if(![String(row.id),name,skills,email,specialization].some(v=>v?.toLowerCase().includes(search.toLowerCase())))return [];
        return [{...row,name,specialization}];
      });
    },
    details(principal,key){
      const who=access(principal,'Owner');
      const {payload,state,created,expires}=row(who,key,'application');
      const cv=sql('SELECT typeof(content) AS type FROM private_cv WHERE item=?').get(key);
      return {id:key,state,created,expires,fields:JSON.parse(payload),cv:cv?(cv.type==='blob'?'PDF':'link'):null,
        notes:sql('SELECT * FROM private_notes WHERE item=? ORDER BY rowid').all(key),
        history:sql('SELECT actor,event,at FROM audit WHERE item=? ORDER BY rowid').all(key),
        drafts:sql('SELECT brief,minor,currency FROM plans WHERE developer=?').all(key)};
    },
    readCV(principal,key){
      const who=access(principal,'Owner');
      return write(()=>{
        requireAccess(['pending','reviewing'].includes(row(who,key,'application').state));
        const text=privateText(sql('SELECT content FROM private_cv WHERE item=?').get(key)?.content);
        record(who,key,'CV viewed');
        return text;
      });
    },
    note(principal,key,message){
      const who=access(principal,'Owner');
      write(()=>{
        requireAccess(['pending','reviewing'].includes(row(who,key,'application').state));
        sql('INSERT INTO private_notes VALUES(?,?,?,?)').run(key,who.id,validated(sample(12,800),message),now());
        record(who,key,'private note');
      });
    },
    review(principal,key){
      const who=access(principal,'Owner');
      write(()=>{
        const item=row(who,key,'application');
        requireAccess(item.state==='pending');
        state(who,item,'reviewing');
      });
    },
    reply(principal,key,message){
      const who=access(principal,'Owner'),item=row(who,key,'enquiry');
      requireAccess(!item.reply);
      write(()=>{
        sql('UPDATE inbox SET reply=? WHERE id=?').run(sample(12,1200).parse(message),key);
        record(who,key,'personal reply');
      });
    },
    readReply(principal,key){
      const who=access(principal,'Client'),item=row(who,key,'enquiry');
      requireAccess(item.author===who.id);
      return item.reply;
    },
    decide(principal,key,kind,result){
      const who=access(principal,'Owner');
      const next=validated(z.enum(['accepted','declined']),result);
      requireAccess(['enquiry','application'].includes(kind));
      write(()=>{
        const item=row(who,key,kind);
        requireAccess(item.state==='pending'||(kind==='application'&&item.state==='reviewing'));
        state(who,item,next);
        if(kind==='application'){
          // No CV retained after a decision. Keep only opted-in roster facts.
          sql('DELETE FROM private_cv WHERE item=?').run(key);
          sql('DELETE FROM private_notes WHERE item=?').run(key);
          const {name,skills,experience,specialization,availability}=JSON.parse(item.payload);
          sql('UPDATE inbox SET payload=?,expires=? WHERE id=?').run(
            next==='accepted'?JSON.stringify({name,skills,experience,specialization,availability}):'{}',now()+policy[next]*day,key);
        }
      });
    },
    roster(principal){
      const who=access(principal,'Owner');
      return sql("SELECT id,payload FROM inbox WHERE site=? AND kind='application' AND state='accepted' ORDER BY id")
        .all(who.site).map(r=>({id:r.id,...JSON.parse(r.payload)}));
    },
    scopedBriefs(principal){
      const who=access(principal,'Owner');
      return sql('SELECT brief FROM brief_terms JOIN inbox ON inbox.id=brief WHERE site=?').all(who.site).map(r=>r.brief);
    },
    plan(principal,brief,developer,price){
      const who=access(principal,'Owner');
      const {minor,currency}=validated(cost,price);
      write(()=>{
        requireAccess(row(who,brief,'enquiry').state==='accepted'&&row(who,developer,'application').state==='accepted');
        requireAccess(!sql('SELECT 1 FROM plans WHERE brief=?').get(brief));
        requireAccess(!sql('SELECT 1 FROM brief_terms WHERE brief=?').get(brief));
        sql('INSERT INTO plans VALUES(?,?,?,?)').run(brief,developer,minor,currency);
        record(who,brief,'draft assignment');
        record(who,developer,'draft assignment');
      });
    },
    plans(principal){
      const who=access(principal,'Owner');
      return sql('SELECT brief,developer,minor,currency FROM plans JOIN inbox ON inbox.id=brief WHERE site=?').all(who.site);
    },
    history(principal,key,kind){
      const who=access(principal,'Owner');
      row(who,key,kind);
      return sql('SELECT actor,event,at FROM audit WHERE item=? ORDER BY rowid').all(key);
    },
    withdraw(principal,key,kind){
      const who=access(principal,'Client','Developer');
      requireAccess(Object.hasOwn(schemas,kind));
      const item=row(who,key,kind);
      requireAccess(item.author===who.id);
      sql('DELETE FROM inbox WHERE id=?').run(key);
    }
  };
}

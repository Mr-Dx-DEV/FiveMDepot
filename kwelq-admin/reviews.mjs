// Bound to the synthetic inbox only. Subjects and eligibility come from the host, never a client claim.
import {z} from 'zod';
import {validateDraft,validatePublicText,normalizedText,reviewPage,moderate} from '../apps/feedback.ts';
import {validated,sample} from './recruitment.mjs';

const marked=(min,max)=>z.string().min(min).max(max).startsWith('TEST DATA ');
const topic=z.string().min(1).max(200);
const score=z.int().min(1).max(5);
const draft=z.strictObject({display:marked(11,50),text:marked(20,800),subject:topic,score,
  consent:z.literal(true),privacy:z.literal(true),website:z.literal('')});
const reason=z.enum(['spam','abuse','privacy','irrelevant','unverified','duplicate']);
const decision=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('approve'),experienceChecked:z.literal(true),privacyChecked:z.literal(true)}),
  z.strictObject({action:z.enum(['reject','hide','remove']),reason})
]);
const query=z.strictObject({search:z.string().max(120).default(''),subject:topic.optional(),
  status:z.enum(['all','pending','approved','rejected','hidden']).default('all'),score:score.optional()});
const publicQuery=z.strictObject({subject:topic.optional(),page:z.int().positive().default(1)});
function allow(ok){if(!ok)throw Error('Unavailable')}

export function reviews({subjects,experience,access,row,sql,write,record,state,purge,now}){
  const catalog=new Map(['agency','store'].map(site=>[site,new Map(Object.entries(subjects?.[site]??{}))]));
  function title(site,subject){
    const name=catalog.get(site)?.get(subject);
    allow(name);return name;
  }
  function parse(site,input){
    const data=validated(draft,input);
    title(site,data.subject);
    validatePublicText(data.display,11,50);
    const {text,score,consent}=validateDraft(data);
    return {display:data.display,text,score,consent,privacy:true,subject:data.subject};
  }
  function checkDuplicate(who,data){
    const same=sql("SELECT author,payload FROM inbox WHERE site=? AND kind='review' AND json_extract(payload,'$.subject')=?")
      .all(who.site,data.subject);
    allow(!same.some(r=>r.author===who.id||normalizedText(JSON.parse(r.payload).text)===normalizedText(data.text)));
  }
  function eligible(item,fields){
    if(!catalog.get(item.site)?.has(fields.subject)||fields.privacy!==true||fields.consent!==true)return false;
    return experience?.(item.site,item.author,item.id,fields.subject)===true;
  }
  function summary(item){
    const fields=JSON.parse(item.payload);
    return {id:item.id,state:item.state,created:item.created,score:fields.score,display:fields.display,
      subject:fields.subject,title:title(item.site,fields.subject)};
  }
  const methods={
    reviewList(principal,input={}){
      const who=access(principal,'Owner'),opts=validated(query,input);
      if(opts.subject)title(who.site,opts.subject);
      const results=sql("SELECT * FROM inbox WHERE site=? AND kind='review' ORDER BY id DESC").all(who.site);
      return results.flatMap(item=>{
        const fields=JSON.parse(item.payload);
        if(opts.status!=='all'&&opts.status!==item.state||opts.subject&&fields.subject!==opts.subject||
          opts.score&&opts.score!==fields.score)return [];
        const data=summary(item);
        return [data.title,fields.text,fields.display,String(item.id)].some(v=>normalizedText(v).includes(normalizedText(opts.search)))?[data]:[];
      });
    },
    reviewDetails(principal,key){
      const who=access(principal,'Owner'),item=row(who,key,'review'),fields=JSON.parse(item.payload);
      return {...summary(item),text:fields.text,response:item.reply,eligible:eligible(item,fields),
        notes:sql('SELECT message,actor,at FROM private_notes WHERE item=? ORDER BY rowid').all(key),
        history:sql('SELECT actor,event,at FROM audit WHERE item=? ORDER BY rowid').all(key)};
    },
    reviewNote(principal,key,message){
      const who=access(principal,'Owner');
      write(()=>{
        row(who,key,'review');
        sql('INSERT INTO private_notes VALUES(?,?,?,?)').run(key,who.id,validated(sample(12,800),message),now());
        record(who,key,'private note');
      });
    },
    respond(principal,key,message){
      const who=access(principal,'Owner');
      const text=validatePublicText(validated(marked(12,800),message),12,800);
      write(()=>{
        const item=row(who,key,'review');
        allow(item.state==='approved'&&!item.reply&&eligible(item,JSON.parse(item.payload)));
        sql('UPDATE inbox SET reply=? WHERE id=?').run(text,key);
        record(who,key,'owner response');
      });
    },
    moderate(principal,key,input){
      const who=access(principal,'Owner'),d=validated(decision,input);
      write(()=>{
        const item=row(who,key,'review');
        if(d.action==='approve')allow(eligible(item,JSON.parse(item.payload)));
        const next={approve:'approved',reject:'rejected',hide:'hidden',remove:'removed'}[d.action];
        moderate(item,next);
        state(who,item,next,d.reason?next+' '+d.reason:next);
      });
    },
    homepage(site,pageOrQuery=1){
      allow(catalog.has(site));
      purge();
      const opts=validated(publicQuery,typeof pageOrQuery==='number'?{page:pageOrQuery}:pageOrQuery);
      if(opts.subject)title(site,opts.subject);
      const records=sql("SELECT * FROM inbox WHERE site=? AND kind='review' AND state='approved'").all(site);
      const cards=new Map(),rows=[];
      for(const item of records){
        const fields=JSON.parse(item.payload);
        if(opts.subject&&fields.subject!==opts.subject||!eligible(item,fields))continue;
        const id=String(item.id);
        cards.set(id,{state:item.state,display:fields.display,title:title(site,fields.subject),response:item.reply});
        rows.push({id,text:fields.text,score:fields.score,subject:opts.subject??site,source:site,
          author:item.author,submitted:item.created,consent:fields.consent,state:item.state});
      }
      const {page,pages,total,average,counts,items}=reviewPage(rows,{subject:opts.subject??site,page:opts.page});
      return {page,pages,total,average,counts,items:items.map(({id,text,score})=>({
        ...cards.get(id),text,score,eligible:true
      }))};
    }
  };
  return {methods,parse,checkDuplicate};
}

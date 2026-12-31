// Synthetic tickets and meetings reuse the inbox, transaction boundary and trusted site identity.
import {z} from 'zod';
import {validated} from './recruitment.mjs';

const day=86400000;
const id=z.int().positive();
const kind=z.enum(['ticket','meeting']);
const text=max=>z.string().min(12).max(max).startsWith('TEST DATA ')
  .refine(v=>!/[<>\p{Cf}\p{Cc}]|@|https?:|www\./iu.test(v.replaceAll('\n','')));
const categories={
  agency:['Existing project','Technical issue','Project scope','Other'],
  store:['Setup','Compatibility','Delivery','Order guidance','Other']
};
const proposal=z.strictObject({
  date:z.string().regex(/^\d{4}-\d\d-\d\d$/),time:z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  zone:z.string().max(80).regex(/^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){1,2})$/),
  minutes:z.union([z.literal(15),z.literal(30),z.literal(60)])
});
const common={topic:text(100),message:text(1200),consent:z.literal(true)};
const change={id,version:id};
const action=z.discriminatedUnion('action',[
  z.strictObject({action:z.literal('list'),kind,search:z.string().max(100).default(''),
    status:z.enum(['all','open','answered','closed','pending','proposed','confirmed','rejected']).default('all')}),
  z.strictObject({action:z.literal('read'),id}),
  z.strictObject({action:z.literal('ticket'),...common,category:z.string().max(40)}),
  z.strictObject({action:z.literal('meeting'),...common,name:text(70),email:z.email().max(160).regex(/^sample[-a-z0-9]*@example\.invalid$/),slot:proposal}),
  z.strictObject({action:z.literal('reply'),...change,message:text(1200)}),
  z.strictObject({action:z.literal('close'),...change}),
  z.strictObject({action:z.literal('confirm'),...change}),
  z.strictObject({action:z.literal('reject'),...change,message:text(1200)}),
  z.strictObject({action:z.literal('propose'),...change,slot:proposal}),
  z.strictObject({action:z.literal('agree'),...change})
]);

function allow(ok){if(!ok)throw Error('Unavailable')}
class ScheduleError extends Error {}
// Work from the requested wall clock, never the server's local zone. Test offsets on
// both sides of the date and round-trip candidates to reject DST gaps and folds.
export function appointment(input,now){
  const slot=validated(proposal,input);
  const stamp=slot.date+'T'+slot.time;
  const wall=Date.parse(stamp+':00Z');
  if(!Number.isFinite(wall)||new Date(wall).toISOString().slice(0,16)!==stamp)
    throw new ScheduleError('Choose a valid calendar date.');
  let formatter;
  try{
    formatter=new Intl.DateTimeFormat('en-GB',{timeZone:slot.zone,year:'numeric',month:'2-digit',day:'2-digit',
      hourCycle:'h23',hour:'2-digit',minute:'2-digit'});
  }catch{throw new ScheduleError('Choose a recognized time zone.')}
  function local(instant){
    const fields=Object.fromEntries(formatter.formatToParts(instant).map(p=>[p.type,Number(p.value)]));
    return Date.UTC(fields.year,fields.month-1,fields.day,fields.hour,fields.minute);
  }
  const offsets=new Set([-day*2,0,day*2].map(delta=>local(wall+delta)-(wall+delta)));
  const matches=[...offsets].map(offset=>wall-offset).filter(t=>local(t)===wall);
  if(matches.length!==1)throw new ScheduleError('This local time is skipped or repeated. Choose a different time.');
  const start=matches[0];
  if(start<=now)throw new ScheduleError('Choose a future date and time.');
  return {...slot,start,end:start+slot.minutes*60000};
}
export function support({access,sql,now,write,record}){
  function get(who,key){
    const item=sql("SELECT * FROM inbox WHERE id=? AND site=? AND kind IN ('ticket','meeting')").get(key,who.site);
    allow(item&&(who.role==='Owner'||item.author===who.id));
    return {...item,data:JSON.parse(item.payload)};
  }
  function view(item){
    const {id,kind,state,created,data}=item;
    return {id,kind,state,created,version:data.events.length,...data};
  }
  function expiry(data,at){return Math.max(at,data.slot?.end??0)+30*day}
  function create(who,cmd,at){
    allow(who.role==='Client');
    const meeting=cmd.action==='meeting';
    allow(meeting||categories[who.site].includes(cmd.category));
    const recent=sql('SELECT created FROM inbox WHERE site=? AND kind=? AND author=?').all(who.site,cmd.action,who.id);
    allow(recent.length<20&&!recent.some(item=>at-item.created<30000));
    const data={topic:cmd.topic,...(meeting?{name:cmd.name,email:cmd.email,slot:appointment(cmd.slot,at)}:{category:cmd.category})};
    const state=meeting?'pending':'open';
    data.events=[{actor:'Client',action:'submitted',at,state,consent:cmd.consent,message:cmd.message,slot:data.slot}];
    const key=sql('INSERT INTO inbox(site,kind,author,payload,state,created,expires) VALUES(?,?,?,?,?,?,?)')
      .run(who.site,cmd.action,who.id,JSON.stringify(data),state,at,expiry(data,at)).lastInsertRowid;
    record(who,key,'submitted');
    return view(get(who,key));
  }
  function update(who,cmd,at){
    const item=get(who,cmd.id),data=item.data,owner=who.role==='Owner',meeting=item.kind==='meeting';
    allow(data.events.length===cmd.version&&data.events.length<200);
    let next=item.state,slot;
    switch(cmd.action){
      case 'reply':
        allow(next!=='rejected'&&!(owner&&next==='closed'));
        if(!meeting)next=owner?'answered':'open';
        break;
      case 'close':
        allow(!meeting&&next!=='closed');next='closed';break;
      case 'confirm':{
        allow(owner&&meeting&&next==='pending');
        slot=data.slot;
        if(slot.start<=at)throw new ScheduleError('That proposal has passed. Propose another time.');
        // One owner calendar across both sites. Disclose no details of a conflicting request.
        const conflict=sql(`SELECT 1 FROM inbox WHERE kind='meeting' AND state='confirmed'
          AND json_extract(payload,'$.slot.start') < ? AND json_extract(payload,'$.slot.end') > ? LIMIT 1`).get(slot.end,slot.start);
        if(conflict)throw new ScheduleError('Cannot confirm this time. Propose a different time.');
        next='confirmed';break;
      }
      case 'reject':
        allow(owner&&meeting&&['pending','proposed'].includes(next));next='rejected';break;
      case 'propose':
        allow(owner&&meeting&&next!=='rejected');
        if(next==='confirmed')allow(data.slot.start>at);
        slot=appointment(cmd.slot,at);
        allow(slot.start!==data.slot.start||slot.minutes!==data.slot.minutes);
        data.slot=slot;next='proposed';break;
      case 'agree':
        allow(!owner&&meeting&&next==='proposed'&&data.slot.start>at);
        next='pending';break;
      default:throw Error('Unavailable');
    }
    data.events.push({actor:who.role,action:cmd.action,at,state:next,message:cmd.message,slot});
    sql('UPDATE inbox SET payload=?,state=?,expires=? WHERE id=?').run(JSON.stringify(data),next,expiry(data,at),cmd.id);
    record(who,cmd.id,cmd.action+' '+next);
    return view(get(who,cmd.id));
  }
  return (principal,input)=>{
    const who=access(principal,'Owner','Client');
    const cmd=validated(action,input);
    if(cmd.action==='read')return view(get(who,cmd.id));
    if(cmd.action==='list'){
      const rows=sql(`SELECT id,created,state,payload FROM inbox WHERE site=? AND kind=?
        AND (?='Owner' OR author=?) AND (?='all' OR state=?) ORDER BY id DESC`)
        .all(who.site,cmd.kind,who.role,who.id,cmd.status,cmd.status);
      return {categories:[...categories[who.site]],items:rows.flatMap(({payload,...item})=>{
        const {topic,category}=JSON.parse(payload);
        if(![topic,category,String(item.id)].some(v=>v?.toLowerCase().includes(cmd.search.trim().toLowerCase())))return [];
        return [{...item,topic,category}];
      })};
    }
    return write(()=>['ticket','meeting'].includes(cmd.action)?create(who,cmd,now()):update(who,cmd,now()));
  };
}

export function supportDispatch(inbox,principals,request){
  const {site,command}=validated(z.strictObject({site:z.enum(['agency','store']),command:z.unknown()}),request);
  const principal=principals.get(site);
  allow(principal?.site===site);
  try{return inbox.support(principal,command)}
  catch(error){
    if(error instanceof ScheduleError)return {problem:error.message};
    throw error;
  }
}

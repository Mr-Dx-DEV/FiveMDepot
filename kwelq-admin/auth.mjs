import {randomBytes,randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {z} from 'zod';
import {sites,roleNames} from './schema.mjs';
import {digest} from '../kwelq-selection/owner.mjs';
import {audit} from './db.mjs';
import {check} from './engine.mjs';
const token=()=>randomBytes(32).toString('hex');
export const cookie='__Host-kwelq_local';
export function sessions(db,root,clock=Date.now){
 const keys=new Map(),sessions=new Map(),limits=new Map();
 const issue=(role,scope)=>{
  const raw=token();keys.set(digest(raw),{role,sites:scope,expires:clock()+600000});return raw;
 };
 function ownerKey(){
  for(const [k,v] of keys)if(v.role==='Owner')keys.delete(k);
  const key=issue('Owner',Object.keys(sites));
  keys.get(digest(key)).expires=clock()+86400000;
  writeFileSync(root+'owner.key',key,{mode:0o600});
 }
 ownerKey();
 function allow(key,max=120){
  const tick=Math.floor(clock()/60000);
  const slot=limits.get(key);if(!slot||slot.tick!==tick){limits.set(key,{tick,n:1});return true}
  return ++slot.n<=max;
 }
 function get(headers){
  const raw=(headers.cookie||'').split(';').map(i=>i.trim()).find(k=>k.startsWith(cookie+'='))?.slice(cookie.length+1);
  if(!raw)return;
  const k=digest(raw),s=sessions.get(k);
  if(s&&clock()<s.expires&&clock()-s.last<1800000){s.last=clock();return s}
  sessions.delete(k);
 }
 async function login(input){
  const grant=digest(z.strictObject({key:z.string().regex(/^[0-9a-f]{64}$/)}).parse(input).key);
  const key=keys.get(grant);
  if(!key||key.expires<=clock()){
   await audit(db,'global','Session','Denied login').run();check(false,'Invalid or expired local access file.');
  }
  keys.delete(grant);if(key.role==='Owner')ownerKey();
  const raw=token(),session={...key,id:randomUUID(),csrf:token(),last:clock(),expires:clock()+4*3600000};
  await audit(db,'global',key.role,'Sign in',session.id).run();sessions.set(digest(raw),session);
  return cookie+'='+raw+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=14400';
 }
 async function account(s,q){
  if(q.op==='logout'){for(const [k,v] of sessions)if(v===s)sessions.delete(k);
   await audit(db,'global',s.role,'Sign out',s.id).run();return {ok:true}}
  check(s.role==='Owner'&&q.confirm===true);
  if(q.op==='grant'){
   const {role,site}=z.strictObject({op:z.literal('grant'),role:z.enum(roleNames.slice(1)),site:z.enum(Object.keys(sites)),confirm:z.literal(true)}).parse(q);
   check(!['Store Manager','Support Agent','Documentation Editor'].includes(role)||({'Store Manager':'store','Support Agent':'support','Documentation Editor':'docs'})[role]===site,'Select the matching workspace.');
   await audit(db,'global','Owner','Issue one-time access',site+' · '+role).run();
   return {grant:issue(role,[site])};
  }
  check(q.op==='revoke');const sid=z.uuid().parse(q.id);
  check([...sessions.values()].some(v=>v.id===sid)&&sid!==s.id);
  for(const [k,v] of sessions)if(v.id===sid)sessions.delete(k);
  await audit(db,'global','Owner','Revoke',sid).run();return {ok:true};
 }
 return {login,get,account,allow,list:()=>[...sessions.values()].filter(v=>clock()<v.expires&&clock()-v.last<1800000).map(({role,sites,id,expires})=>({role,sites,id,expires}))};
}
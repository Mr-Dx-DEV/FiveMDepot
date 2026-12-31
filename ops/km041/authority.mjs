/* global crypto, Response, TextEncoder, URL */
// Private service contract for isolated tests. No HTTP login or operator-key fallback.
// For a hosted service, replace both Maps and the synchronous audit sink with
// transactional, expiring state and separately protected append-only logging.
const sites=['agency','store','docs','support'];
const access=new Map([
 ['Owner',sites],['Administrator',sites],['Read-only Auditor',sites],['Reviewer',sites],
 ['Content Editor',sites],['Support Agent',['support']],['Store Manager',['store']],['Documentation Editor',['docs']]
]);
const kinds=new Map([
 ['Content Editor',['Article','Section','FAQ','Page','Hero','Media','Service','Portfolio','Banner','Button']],
 ['Documentation Editor',['Article','Installation','Troubleshooting','FAQ','Category','Page','Section','Media']],
 ['Support Agent',['Ticket','Saved reply','FAQ','Knowledge base','Media']],
 ['Store Manager',['Product','Resource','Category','Game','Collection','Media','Banner','FAQ']],
 ['Reviewer',['Review','Testimonial','Feedback']]
]);
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const key=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
const equal=(a,b)=>{
 if(!a||!b||a.length!==64||b.length!==64)return false;
 let diff=0;for(let i=0;i<64;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
};
function permits(s,d){
 if(d.method==='GET'||d.method==='HEAD'){
  if(d.type==='client'||d.path==='/session')return true;
  if(!s.sites.includes(d.site))return false;
  return d.path==='/api/view'||d.type==='file'||d.path==='/api/community'&&s.role==='Owner';
 }
 if(!s.sites.includes(d.site)||s.role==='Read-only Auditor')return false;
 const elevated=['Owner','Administrator'].includes(s.role);
 if(d.path==='/api/account')return s.role==='Owner'&&d.op==='revoke';
 if(d.path==='/api/upload')return elevated||!!kinds.get(s.role)?.includes('Media');
 if(d.path!=='/api/command')return elevated&&(s.role==='Owner'||['/api/layout','/api/preview','/api/look'].includes(d.path));
 if(['backup','simulate','export','import'].includes(d.op))return s.role==='Owner';
 if(!['save','scratch','clear','history','rollback','batch'].includes(d.op))return false;
 return elevated||d.op!=='batch'&&!!kinds.get(s.role)?.includes(d.kind);
}
export function authority({clock=Date.now,audit,limit=120}){
 if(typeof audit!=='function'||!Number.isSafeInteger(limit)||limit<1)throw Error('Explicit policy required');
 const sessions=new Map(),grants=new Map();
 let locked=true,epoch=0;
 const log=(action,status,s)=>audit(Object.freeze({time:clock(),action,status,role:s?.role||'none',session:s?.id||'none'}));
 const active=s=>!locked&&s&&s.epoch===epoch&&clock()<s.expires&&clock()>=s.last&&clock()-s.last<1800000;
 const deny=(s,status=403)=>{log('authorize',status,s);return new Response(null,{status})};
 const binding={async fetch(url,{headers:h}){
  if(url!=='https://identity.invalid/authorize'||locked)return deny();
  const raw=h.get('Cookie')?.match(/^__Host-kq_admin=([a-f0-9]{64})$/)?.[1];
  if(!raw)return deny();
  const hash=await key(raw),s=sessions.get(hash);
  if(!active(s)||s.subject!==h.get('X-Verified-Subject'))return deny(s);
  const bucket=Math.floor(clock()/60000);
  if(bucket!==s.bucket){s.bucket=bucket;s.calls=0}
  if(++s.calls>limit)return deny(s,429);
  const descriptor=JSON.parse(h.get('X-Operation'));
  if(!permits(s,descriptor))return deny(s);
  if(descriptor.method==='POST'&&!equal(h.get('X-CSRF'),s.csrf))return deny(s);
  for(const [k,g] of grants)if(g.until<=clock())grants.delete(k);
  if(grants.size>=4096)return deny(s,429);
  const once=token();
  log(descriptor.method==='POST'?'authorize-write':'authorize-read',204,s);
  s.last=clock();
  if(descriptor.type!=='client')grants.set(once,{hash,descriptor,until:clock()+5000});
  return new Response(null,{status:204,headers:{'X-MFA':'1','X-Session-Active':'1','X-Decision':once}});
 }};
 return {
  binding,
  // Private control plane only. Access verification and MFA attestation are prerequisites.
  enable(){log('enable',204);locked=false},
  shutdown(){locked=true;epoch++;sessions.clear();grants.clear();log('shutdown',204)},
  async issue({subject,mfaAt,role,workspaces}){
   const now=clock(),generation=epoch;
   if(locked||!access.has(role)||typeof subject!=='string'||!subject.trim()||!Array.isArray(workspaces)||!workspaces.length||
    !workspaces.every(x=>access.get(role).includes(x))||!Number.isSafeInteger(mfaAt)||mfaAt>now||now-mfaAt>300000)throw Error('Identity rejected');
   for(const [k,s] of sessions)if(!active(s))sessions.delete(k);
   const raw=token(),hash=await key(raw);
   if(locked||generation!==epoch||sessions.size>=2048)throw Error('Unavailable');
   const s={id:crypto.randomUUID(),subject,epoch,role,sites:[...new Set(workspaces)],last:now,expires:now+14400000,csrf:token(),calls:0};
   log('issue',201,s);sessions.set(hash,s);
   return {id:s.id,csrf:s.csrf,cookie:'__Host-kq_admin='+raw+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=14400'};
  },
  revoke(id){
   for(const [hash,s] of sessions)if(s.id===id){sessions.delete(hash);log('revoke',204,s);return true}
   return false;
  },
  // Bound service must also validate object ownership and business schemas in the transaction.
  service(execute){return {async fetch(request){
   const grant=request.headers.get('X-Decision'),g=grants.get(grant);grants.delete(grant);
   if(!g||g.until<=clock())return deny();
   const s=sessions.get(g.hash),d=g.descriptor,url=new URL(request.url);
   const body=new Uint8Array(await request.arrayBuffer());
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',body)),x=>x.toString(16).padStart(2,'0')).join('');
   if(!active(s)||s.subject!==request.headers.get('X-Verified-Subject')||!permits(s,d)||url.origin!=='https://admin.kwelq.com'||
    url.pathname!==d.path||url.search!==d.query||request.method!==d.method||digest!==d.hash||request.headers.get('X-Site')!==d.site||
    (request.headers.get('Content-Type')||'')!==d.mime)return deny(s);
   log('execute',200,s);
   const result=await execute({id:s.id,role:s.role,sites:[...s.sites],csrf:s.csrf},d,body);
   log('result',result.status,s);return result;
  }}}
 };
}

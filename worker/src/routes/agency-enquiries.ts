import {Hono} from 'hono';
import {EnquiryError,ownerCommand,submission} from '../domain/enquiries';
import {agencyInbox,type Options} from '../lib/agency-inbox';

type Session={role:string;sites:string[];id:string;csrf:string;issuedAt:number;mfaAt:number;
  lastSeenAt:number;expiresAt:number;revoked:boolean};
// Resolver metadata only. Apply the existing KM04.1 owner windows in milliseconds.
function activeOwner(s:Session|null|undefined,now:number):s is Session{
  return !!s&&s.role==='Owner'&&Array.isArray(s.sites)&&s.sites.includes('agency')&&
    typeof s.id==='string'&&!!s.id.trim()&&typeof s.csrf==='string'&&!!s.csrf.trim()&&s.revoked===false&&
    [s.issuedAt,s.mfaAt,s.lastSeenAt,s.expiresAt].every(Number.isSafeInteger)&&
    s.mfaAt>0&&s.mfaAt<=s.issuedAt&&s.issuedAt-s.mfaAt<=300000&&
    s.issuedAt<=s.lastSeenAt&&s.lastSeenAt<=now&&now-s.lastSeenAt<1800000&&
    now<s.expiresAt&&s.expiresAt-s.issuedAt<=14400000;
}
type Boundary={
  origin:string;
  allow:(req:Request)=>Promise<boolean>;
  session?:(req:Request)=>Promise<Session|null>;
  // Production must explicitly supply its own reviewed readiness check.
  ready:()=>boolean;
  synthetic?:boolean;
};
const failure=(code:string,status:number)=>Response.json({error:{code,message:({
  INVALID:'Check your entries and try again.',CONFLICT:'Record changed or action unavailable. Refresh before retrying.',
  DUPLICATE_OR_LIMIT:'A similar request was received or the limit was reached. Please wait before retrying.'
} as Record<string,string>)[code]??'Request unavailable.'}},{status});
async function read(req:Request){
  const invalid=()=>new EnquiryError(400,'INVALID');
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json'||req.headers.has('content-encoding')||
    Number(req.headers.get('content-length'))>24576||!req.body)throw invalid();
  const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  let size=0,body='';
  try {
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>24576){void reader.cancel();throw invalid()}
      body+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(body+decoder.decode()) as unknown;
  } catch {throw invalid()}
}

// Mount each router only on its own trusted origin. No host, role, site,
// recipient, CSRF value or delivery mode is derived from a JSON field.
export function enquiries(options:Options,boundary:Boundary,side:'agency'|'owner'){
  const app=new Hono();
  app.use('*',async(c,next)=>{
    await next();
    c.header('Cache-Control','private, no-store');
    c.header('X-Content-Type-Options','nosniff');
    c.header('Referrer-Policy','no-referrer');
    c.header('Content-Security-Policy',"default-src 'none'; frame-ancestors 'none'");
  });
  app.onError(e=>e instanceof EnquiryError?failure(e.code,e.status):failure('UNAVAILABLE',503));
  app.notFound(()=>failure('UNAVAILABLE',404));
  app.post(side==='agency'?'/enquiries':'/api/enquiries',async c=>{
    const req=c.req.raw,u=new URL(req.url);
    if(u.origin!==boundary.origin||u.search||req.headers.get('origin')!==boundary.origin||
      req.headers.get('sec-fetch-site')!=='same-origin')return failure('DENIED',403);
    // A configuration change alone must never activate real intake or mail.
    const local=side==='owner'?u.origin==='https://owner.invalid':
      u.protocol==='http:'&&u.hostname==='127.0.0.1';
    if(!local||boundary.synthetic!==true||boundary.ready?.()!==true||!options.db||options.transport?.mode!=='capture')
      return failure('UNAVAILABLE',503);
    if(!await boundary.allow(req))return failure('DUPLICATE_OR_LIMIT',429);
    const repo=agencyInbox(options);
    if(side==='owner'){
      const owner=await boundary.session?.(req);
      if(!activeOwner(owner,Date.now())||
        req.headers.get('x-csrf')!==owner.csrf)return failure('DENIED',403);
      const parsed=ownerCommand.safeParse(await read(req));
      if(!parsed.success)return failure('INVALID',400);
      return c.json({data:await repo.manage(owner.id,parsed.data)});
    }
    // Anonymous and credential-free. Block simple cross-origin form requests.
    if(req.headers.get('x-kwelq-form')!=='agency-v1'||req.headers.has('authorization'))return failure('DENIED',403);
    const parsed=submission.safeParse(await read(req));
    if(!parsed.success)return failure('INVALID',400);
    const input=parsed.data;
    if(!input.name.startsWith('Test ')||!input.email.endsWith('@example.invalid')||
      !input.description.startsWith('Sample ')||input.links.some(v=>new URL(v).hostname!=='example.invalid'))
      return failure('SAMPLE_ONLY',400);
    const data=await repo.submit(input);
    return c.json({data},data.replayed?200:201);
  });
  return app;
}

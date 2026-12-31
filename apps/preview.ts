import { z } from 'zod';
import { headers, type Bindings } from './site';
import { previewOrigin } from './hosts.mjs';
import { route } from './route';

// No defaults. Pin the approved application's issuer, AUD and current public
// signing keys in a separately reviewed configuration. Stale keys fail closed.
const trust=z.strictObject({
  issuer:z.string().regex(/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/),
  audience:z.string().trim().min(1),
  // Local review window in Unix seconds. Refresh from the team endpoint.
  reviewedAt:z.int().positive(),
  validUntil:z.int().positive(),
  keys:z.array(z.strictObject({
    kid:z.string().trim().min(1),kty:z.literal('RSA'),alg:z.literal('RS256'),
    n:z.string().regex(/^[A-Za-z0-9_-]+$/),e:z.string().regex(/^[A-Za-z0-9_-]+$/)
  })).min(1),
});
const decode=(input:string)=>Uint8Array.from(atob(input.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const parse=(input:string):unknown=>JSON.parse(new TextDecoder().decode(decode(input)));
async function allowed(req:Request,config:unknown) {
  const token=req.headers.get('Cf-Access-Jwt-Assertion');
  if(!token || token.length>16384 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return false;
  const {issuer,audience,keys,reviewedAt,validUntil}=trust.parse(config);
  const now=Math.floor(Date.now()/1000);
  if(reviewedAt>now || validUntil<=now || validUntil-reviewedAt>86400) return false;
  if(new Set(keys.map(k=>k.kid)).size!==keys.length) return false;
  const [head,body,sig]=token.split('.') as [string,string,string];
  const header=z.object({kid:z.string(),alg:z.literal('RS256')}).parse(parse(head));
  const jwk=keys.find(k=>k.kid===header.kid);
  if(!jwk) return false;
  const alg='RSASSA-PKCS1-v1_5';
  const key=await crypto.subtle.importKey('jwk',jwk,{name:alg,hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify(alg,key,decode(sig),new TextEncoder().encode(head+'.'+body))) return false;
  // Same subject and maximum assertion lifetime as the reviewed KM04.1 profile.
  const claims=z.object({iss:z.literal(issuer),aud:z.array(z.string()),exp:z.int(),iat:z.int().positive(),
    nbf:z.int().optional(),type:z.literal('app'),sub:z.string().regex(/^[A-Za-z0-9._:@-]{1,180}$/)}).parse(parse(body));
  return claims.aud.includes(audience)&&claims.exp>now&&claims.iat<=now&&
    claims.exp-claims.iat<=86400&&(claims.nbf??0)<=now;
}
export default {
  async fetch(req:Request,env:Bindings & {ACCESS_TRUST?:unknown}){
    if(new URL(req.url).origin!==previewOrigin || !await allowed(req,env.ACCESS_TRUST).catch(()=>false))
      return new Response(null,{status:403,headers});
    return route(req,env);
  }
};

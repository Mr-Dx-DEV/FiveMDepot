// Offline owner handoff only. No automatic discovery, mutation or public upload.
import {z} from 'zod';
import {validateDraft,reviewPage} from '../apps/feedback.ts';
import type {Review} from '../apps/feedback.ts';
const opaque=z.string().regex(/^[a-zA-Z0-9_-]{4,80}$/);
const row=z.strictObject({
 id:opaque,subject:z.string().regex(/^(agency|store|docs|support)(\/[a-z0-9-]{2,80})?$/),
 source:opaque,consentRef:opaque,authorityRef:opaque,author:opaque,submitted:z.string().datetime(),
 score:z.number().int().min(1).max(5),text:z.string(),consent:z.literal(true),origin:z.literal('owner-authorized')
});
export function stageHistory(input:unknown){
 const seen=new Set<string>();
 return z.array(row).max(5000).parse(input).map(r=>{
   const draft=validateDraft({...r,website:''});
   const body=draft.text.toLowerCase();
   if(seen.has(r.id)||seen.has(body)||/synthetic|demo[\s_-]*fixture|test[\s_-]*identity/i.test(JSON.stringify(r)))throw Error('Reject duplicate or simulated entry');
   seen.add(r.id);seen.add(body);
   return {...r,...draft,submitted:Date.parse(r.submitted)};
 });
}
export function publicFeedback(input:ReturnType<typeof stageHistory>,authorized:ReadonlySet<string>,query:Parameters<typeof reviewPage>[1],proof:Parameters<typeof reviewPage>[2]=new Map()){
 const rows:Review[]=input.filter(r=>r.origin==='owner-authorized'&&r.consent&&!/synthetic|demo[\s_-]*fixture/i.test(JSON.stringify(r))&&
   authorized.has(JSON.stringify([r.id,r.subject,r.source,r.author,r.consentRef,r.authorityRef,r.submitted,r.score,r.text])))
   .map(r=>({...r,state:'approved'}));
 return reviewPage(rows,query,proof);
}
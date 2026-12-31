/** Supplemental MP33 controls for interrupted writes, claims, coverage and local-only import. */
import { beforeEach, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { applyFindings, confirmRun, runCheck, takeSnapshot } from '../../src/lib/commerce-recovery';
import { settleRegister } from '../../src/lib/decision-register';
import { webhookTebexRoutes } from '../../src/routes/webhooks-tebex';
import { mockEnv, one, register } from './support/commerce-data';
import { REASON } from './support/commerce-fixtures';
import { backup, emptyDatabase, restoreTo } from './support/database-copy';
import { count, db, migrate, registerDb } from './support/identity-fixtures';
import { customerCall, report, type Event } from './support/recovery-fixtures';
import { recoveryLab, usable, type Lab } from './support/recovery-lab';

const E2 = 'synthetic-epoch-2';
const PEOPLE = ['Synthetic Person A', 'Synthetic Person B'] as const;
let lab: Lab;

beforeEach(async () => {
  await emptyDatabase();
  for (const name of ['entries', 'copies', 'd1_migrations']) await registerDb.prepare(`DROP TABLE IF EXISTS ${name}`).run();
  await migrate();
  lab = await recoveryLab();
});

const epochOf = () => one<{ data_epoch: string }>('SELECT data_epoch FROM commerce_state').then((r) => r!.data_epoch);
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
async function webhook(event: Event, epoch?: string) {
  const body = JSON.stringify({ id: event.eventId, type: event.type, date: event.date, subject: event.subject });
  const bytes = new TextEncoder().encode(body);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(mockEnv.TEBEX_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(hex(await crypto.subtle.digest('SHA-256', bytes)))));
  const app = createApp({ register: (a) => a.route('/api/webhooks', webhookTebexRoutes()) });
  return (await app.fetch(new Request('http://localhost/api/webhooks/tebex', { method: 'POST', body, headers: { 'cf-connecting-ip': '18.209.80.3', 'x-signature': signature } }),
    { ...mockEnv, ...(epoch ? { COMMERCE_DATA_EPOCH: epoch } : {}) })).status;
}
/** The whole check by one person. */
async function checked(epoch: string, by: string = PEOPLE[0]) {
  const input = await lab.outside(epoch);
  const snapshot = await takeSnapshot(db);
  const result = await runCheck(snapshot, input);
  return { result, applied: await applyFindings(db, result, by, new Date()), repeat: () => runCheck(structuredClone(snapshot), structuredClone(input)) };
}
async function approved(epoch: string) {
  const run = await checked(epoch);
  await confirmRun(db, run.applied.runId, (await run.repeat()).fingerprint, PEOPLE[1], new Date());
  await lab.signInAgain();
  await lab.confirm('recovery.open', `${run.applied.runId}:${run.result.fingerprint}`);
  return { ...run, open: (env?: object) => lab.call('POST', '/admin/recovery/open', { runId: run.applied.runId, reason: REASON }, { epoch, env }) };
}
import { readEntries,registered,finish } from '../../src/lib/decision-register';
import { applyImport } from '../../src/lib/product-import';
import sample from '../../fixtures/products.synthetic.json';
it('detects when both stores and both copies predate a witnessed final revocation',async()=>{
 const s=await lab.sold();await lab.tell(s,'payment.completed');const copy=await backup();const entries=await readEntries(registerDb);
 await lab.revoke(s);await restoreTo(copy);await lab.close(E2);
 const i=await lab.outside(E2);expect(i.meta.closure!.lastSeq).toBeGreaterThan(entries.length);i.register=entries;
 for(const c of i.copies)c.throughSeq=entries.length;
 const r=await runCheck(await takeSnapshot(db),i);expect(r.report.blockers.map(b=>b.code)).toContain('register_lost_tail');
 const a=await applyFindings(db,r,PEOPLE[0],new Date());await expect(confirmRun(db,a.runId,r.fingerprint,PEOPLE[1],new Date())).rejects.toThrow();
 expect(await epochOf()).toBe('closed');
});
it('rejects a late event on this specific approval and keeps commerce closed',async()=>{
 const s=await lab.sold();await lab.tell(s,'payment.completed');await lab.close(E2);
 const r=await approved(E2);expect(await webhook(report(s,'payment.dispute.opened'),E2)).toBe(503);
 expect((await r.open()).status).toBe(409);expect(await epochOf()).toBe('closed');
});
it('requires the claim and provider link before an owner may link a sale',async()=>{
 const s=await lab.sold();await lab.tell(s,'payment.completed',{custom:null});
 const claim=await customerCall(s,'POST','/account/cases',{transactionId:s.tx,statement:'Synthetic missing payment report'},new Date().toISOString());
 expect(claim.status).toBe(201);
 const id=(await one<{id:string}>('select id from recovery_cases where reference=?',claim.body.data.reference))!.id;
 const path='/admin/cases/'+id;const evidence=(await lab.call('GET',path)).body.data.version;
 await lab.confirm('case.link',id+':'+s.userId);
 const res=await lab.call('POST',path+'/link',{userId:s.userId,evidence,reason:REASON});expect(res.status).toBe(422);expect((await s.order())!.user_id).toBeNull();expect(await usable(s)).toBe(0)
});
it('rejects nonlocal product list targets before any write',async()=>{
 const n=await count('products');for(const environment of ['preview','production','previews','']){
 await expect(applyImport(db,sample,{environment,owner:lab.owner.uid,mediaExists:()=>true},new Date())).rejects.toThrow(/local development only/)
 }expect(await count('products')).toBe(n);
});
it('reconciles missing intent, receipt and outcome replies and an interrupted main transaction',async()=>{
 for(const point of ['no-intent','intent-reply','main-refused','main-reply','before-outcome','outcome-reply','final-reply']){
 const operation=crypto.randomUUID(), d={operation,action:'synthetic.change',refs:{},actor:null,at:new Date().toISOString()};
 let n=0;
 const reg={...register(),db:{prepare:(sql:string)=>{
 if(!sql.startsWith('INSERT INTO entries'))return registerDb.prepare(sql);
 const step=++n;
 const lost=step===1&&['no-intent','intent-reply'].includes(point)||step===3&&['before-outcome','outcome-reply'].includes(point);
 if(!lost)return registerDb.prepare(sql);
 return {bind:(...args:unknown[])=>({first:async()=>{if(point.endsWith('reply'))await registerDb.prepare(sql).bind(...args).first();throw new Error('synthetic');}})};
 }} as unknown as D1Database};
 await registered(db,reg,d,async(receipt)=>{
 if(point==='main-refused')throw new Error('synthetic');
 await db.batch([receipt]);if(point==='main-reply')throw new Error('synthetic')
 }).then(()=>{if(point==='final-reply')throw new Error('synthetic')}).catch(()=>undefined);
 if(await count('commerce_receipts','operation=?',operation)===0)await registered(db,register(),d,(receipt)=>db.batch([receipt]));
 await settleRegister(db,register(),new Date());expect(await finish(db,register(),operation)).toBe(true);await settleRegister(db,register(),new Date());
 expect((await readEntries(registerDb)).filter(x=>x.operation===operation).map(x=>x.phase)).toEqual(['intent','committed']);
 expect(await count('commerce_receipts',"operation=? AND state='final'",operation)).toBe(1)
 }
});

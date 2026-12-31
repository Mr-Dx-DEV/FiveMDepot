/** Permanent MP33 outcomes, with MP34A receipt, replay and isolation assertions. */
import { sendOrderNotices } from '../../src/identity/notices';
import { remind } from '../../src/lib/commerce-cases';
import { runtime, log } from './support/recovery-fixtures';
import { beforeEach, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { applyFindings, confirmRun, runCheck, takeSnapshot } from '../../src/lib/commerce-recovery';
import { webhookTebexRoutes } from '../../src/routes/webhooks-tebex';
import { mockEnv, one, register } from './support/commerce-data';
import { REASON } from './support/commerce-fixtures';
import { backup, emptyDatabase, restoreTo } from './support/database-copy';
import { count, db, migrate, registerDb } from './support/identity-fixtures';
import { customerCall, deliver, report, templates, type Event, type Sale } from './support/recovery-fixtures';
import { codesOf, recoveryLab, usable, type Lab } from './support/recovery-lab';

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
async function reopen(epoch: string) {
  const run = await approved(epoch);
  const res = await run.open();
  expect(res, JSON.stringify(res.body)).toMatchObject({ status: 200, body: { data: { epoch, open: true } } });
  return run;
}
const paidSale=async()=>{const s=await lab.sold();await lab.tell(s,'payment.completed');return s}
const buyerAccess=async(s: Sale)=>(await customerCall(s,'GET','/account/products/'+s.slug+'/access',undefined,undefined,E2)).status;
const claimFor=async(who: Sale,s: Sale)=>customerCall(who,'POST','/account/cases',{transactionId:s.tx,statement:'Synthetic missing purchase'},new Date().toISOString());
for(const event of ['payment.refunded','payment.dispute.lost','payment.dispute.opened']){
 it('keeps an externally confirmed '+event+' closed at case resolution',async()=>{
 const s=await paidSale();const valid=await paidSale();const copy=await backup();
 if(event.endsWith('lost'))await lab.tell(s,'payment.dispute.opened',{},'2026-12-03T10:00:00Z');
 await lab.tell(s,event,{},'2026-12-05T10:00:00Z');
 await restoreTo(copy);await lab.close(E2);await reopen(E2);
 const codes=await codesOf(s);
 expect(codes).toContain('event_missing');
 expect(await buyerAccess(s)).toBe(403);
 const id=(await one<{id:string}>('SELECT id FROM recovery_cases WHERE transaction_id=?',s.tx))!.id;
 const path='/admin/cases/'+id;
 const version=(await lab.call('GET',path,undefined,{epoch:E2})).body.data.version;
 await lab.confirm('case.settle',id+':released');
 const res=await lab.call('POST',path+'/settle',{outcome:'released',reason:REASON,evidence:version},{epoch:E2});
 const result={codes,settle:res.status,access:await buyerAccess(s),usable:await usable(s),shown:(await customerCall(s,'GET','/account/orders',undefined,undefined,E2)).body.data[0].status};
 console.log('MP33',event,JSON.stringify(result));expect(result).toMatchObject({settle:422,access:403,usable:0,shown:'on_hold'});
 expect(await count('commerce_receipts',"action='case.settle'")).toBe(0);
 expect(await buyerAccess(valid)).toBe(200);
 for (const e of lab.events.slice(2)) {
   expect(await webhook(e,E2)).toBe(200);
   expect(await webhook(e,E2)).toBe(200);
 }
 expect(await buyerAccess(s)).toBe(403);
 expect(await usable(valid)).toBe(1);
 expect(await count('email_outbox', "user_id = ? AND template IN ('order_confirmation','order_restored') AND status = 'pending'",s.userId)).toBe(0);
 });
}
it('preserves a submitted claim through loss of the source',async()=>{
 const s=await lab.sold();const copy=await backup();
 const c=await claimFor(s,s);expect(c.status).toBe(201);expect(await count('case_claims')).toBe(1);
 const original = (await customerCall(s,'GET','/account/cases')).body.data;
 expect((await claimFor(s,s)).body.data.reference).toBe(c.body.data.reference);
 await restoreTo(copy);await lab.close(E2);const run=await reopen(E2);
 expect(await count('case_claims')).toBe(2);
 expect(await remind(db,new Date(Date.now()+16*86400000))).toMatchObject({overdue:1});
 const cases=(await customerCall(s,'GET','/account/cases',undefined,undefined,E2)).body.data;
 console.log('MP33 claim',JSON.stringify([run.result.report.findings.map(f=>f.code),cases.length]));
 expect(cases).toEqual(original);
 expect(cases.some((r:{reference:string})=>r.reference===c.body.data.reference)).toBe(true);
});
it('reconciles a pending confirmation when there are no other findings',async()=>{
 await paidSale();
 expect(await count('email_outbox',"template='order_confirmation' AND status='pending'")).toBe(1);
 await lab.close(E2);const run=await reopen(E2);
 const mails=templates(await deliver());
 const result=[run.result.report.findings.length,await count('recovery_cases'),await count('email_outbox',"template='order_confirmation' AND status='failed'"),mails.length];
 console.log('MP33 mail',JSON.stringify(result));expect(result).toEqual([1,1,1,0]);
});
it('rejects a dispute win dated earlier than the opening in the outside record',async()=>{
 const s=await paidSale();await lab.tell(s,'payment.dispute.opened',{},'2026-12-03T10:00:00Z');await lab.tell(s,'payment.dispute.won',{},'2026-12-04T10:00:00Z');
 await deliver();await lab.close(E2);const input=await lab.outside(E2);const snap=await takeSnapshot(db);
 const control=await runCheck(snap,input);expect(control.report.findings).toEqual([]);expect(control.report.blockers).toEqual([]);
 input.provider!.events.find(e=>e.type==='payment.dispute.won')!.date='2026-12-02T11:00:00Z';
 const {report:r}=await runCheck(snap,input);console.log('MP33 dates',r.findings.length,r.blockers.length);expect(r.findings.length+r.blockers.length).toBeGreaterThan(0)
});
it('detects duplicate provider event IDs with a matching raw count',async()=>{
 await paidSale();await deliver();await lab.close(E2);const input=await lab.outside(E2);const snap=await takeSnapshot(db);
 input.provider!.events.push(structuredClone(input.provider!.events[0]!));input.provider!.eventTotal++;
 const {report:r}=await runCheck(snap,input);console.log('MP33 duplicates',r.findings.length,r.blockers.length);expect(r.blockers.length).toBeGreaterThan(0)
});
it('keeps conflicting claims isolated until resolution',async()=>{
 const s=await paidSale(),other=await lab.sold();expect((await claimFor(s,s)).status).toBe(201);expect((await claimFor(other,s)).status).toBe(201);
 expect(await usable(s)).toBe(0);
 await lab.close(E2);const result=await checked(E2);
 console.log('MP33 conflicting claims',result.result.report.blockers.length,result.result.report.findings.length,await usable(s));
 expect(result.result.report.blockers.length+result.result.report.findings.length).toBeGreaterThan(0)
});
it('checks epoch reuse against an earlier completed reopening even when no subsequent sales occurred',async()=>{
 await paidSale();const copy=await backup();await lab.close(E2);await reopen(E2);await restoreTo(copy);await lab.signInAgain();await lab.close(E2);
 const r=await runCheck(await takeSnapshot(db),await lab.outside(E2));if(!r.report.blockers.length)await reopen(E2);console.log('MP33 epoch',r.report.blockers.length,await epochOf());expect(await epochOf()).toBe('closed')
});
import { publishConsentDocumentStatement } from '../../src/lib/consent-store';
import { basketStore, liveEnv, stubTebex, product, buyer } from './support/commerce-data';
import { customer, ORIGIN, writeHeaders } from './support/commerce-fixtures';
import { commerceRoutes } from '../../src/routes/store-commerce';
it('requires current legal text again on continuing a checkout',async()=>{
 const userId=await buyer(); const item=await product();const store=basketStore();store.state.prices[item.packageId]=9.99;
 const stub=stubTebex(store.answers);
 try{
 const app=createApp({register:(a)=>a.route('/api/v2',commerceRoutes(async()=>customer(userId)))});
 const post=async(path:string,body:object)=>app.fetch(new Request(ORIGIN+'/api/v2/store/checkout'+path,{method:'POST',headers:await writeHeaders(),body:JSON.stringify(body)}),{...liveEnv,SITE_ORIGIN:ORIGIN});
 const cart={items:[{productSlug:item.slug}]};const started=await post('',cart);expect(started.status).toBe(201);
 const {data:{orderRef}}=await started.json<{data:{orderRef:string}}>();
 store.state.username='synthetic-player';
 expect((await post('/'+orderRef+'/continue',{})).status).toBe(200);
 const status=async()=> (await (await app.fetch(new Request(ORIGIN+'/api/v2/store/checkout/status/'+orderRef),{...liveEnv,SITE_ORIGIN:ORIGIN})).json<{data:{checkoutUrl:string|null}}>()).data.checkoutUrl;
 expect(await status()).toBe(store.state.checkout);
 const now=new Date();
 await publishConsentDocumentStatement(db,{document:'terms',version:'missing-text',contentSha256:'0'.repeat(64),effectiveAt:now},now).run();
 store.state.username='synthetic-player';
 expect(await status()).toBeNull();
 const fresh=await post('',cart);expect(fresh.status).toBe(503);
 const next=await post('/'+orderRef+'/continue',{});const url=!!(await next.json<{data?:{checkoutUrl:string}}>()).data?.checkoutUrl;
 console.log('MP33 legal',fresh.status,next.status,url);expect([next.status,url]).toEqual([503,false]);
 }finally{stub.restore()}
});
it('holds a checkout if its payment is missing from the restored copy',async()=>{
 const s=await lab.sold();await db.prepare("UPDATE checkouts SET checkout_url='https://pay.tebex.io/synthetic' WHERE id=?").bind(s.checkoutId).run();
 const copy=await backup();await lab.tell(s,'payment.completed');await restoreTo(copy);await lab.close(E2);await reopen(E2);expect(await codesOf(s)).toContain('order_missing');
 const info=await customerCall(s,'GET','/store/checkout/status/'+s.orderRef,undefined,undefined,E2);
 const continued=await customerCall(s,'POST','/store/checkout/'+s.orderRef+'/continue',{},undefined,E2);
 const observed=[!!info.body.data?.checkoutUrl,continued.status,!!continued.body.data?.checkoutUrl];console.log('MP33 resume',JSON.stringify(observed));expect(observed).toEqual([false,409,false])
});
it('keeps a separately paid line of the same product usable when the first order is paused',async()=>{
 const s=await paidSale();const other=await lab.sold({userId:s.userId});await lab.tell(other,'payment.completed');
 const secondTx='tbx-'+crypto.randomUUID();const secondRef=crypto.randomUUID();const id=crypto.randomUUID();
 const {registered}=await import('../../src/lib/decision-register');
 const lines=JSON.parse((await one<{lines:string}>('select lines from checkouts where id=?',s.checkoutId))!.lines);
 await registered(db,register(),{operation:id,action:'checkout',actor:s.userId,refs:{checkout:id,ref:secondRef,user:s.userId,lines}},receipt=>db.batch([receipt,db.prepare("INSERT INTO checkouts(id,order_ref,user_id,basket_ident,fingerprint,lines,status,expires_at,updated_at) VALUES (?,?,?,?,?,?,'redirected','2099-01-01T00:00:00.000Z','2026-12-16T00:00:00.000Z')").bind(id,secondRef,s.userId,'other-basket',id,JSON.stringify(lines))]));
 await s.event('payment.completed',{transaction_id:secondTx,custom:{order_ref:secondRef}});
 expect(await usable(s)).toBe(2);
 await lab.pause(s);expect(await usable(s)).toBe(1);expect(await usable(other)).toBe(1);
 expect((await customerCall(s,'GET','/account/products/'+s.slug+'/access')).status).toBe(200);
});
it('keeps original amounts of each completion line in the comparison',async()=>{
 await paidSale();await deliver();await lab.close(E2);const input=await lab.outside(E2);const snapshot=await takeSnapshot(db);
 const row=snapshot.completions[0]!;const original=JSON.parse(String(row.completion));
 expect(original.lines[0].paid.minor).toBe(999);original.lines[0].paid.minor=1;row.completion=JSON.stringify(original);
 const r=(await runCheck(snapshot,input)).report;console.log('MP33 completion',r.blockers.length,r.findings.length);expect(r.findings.length+r.blockers.length).toBeGreaterThan(0)
});
it('checks five historical inconsistencies together with independent controls',async()=>{
 const {paid,second,denied,revoked,asked,accepted,won,partly}=await lab.history();
 const copy=await backup();
 const id=async(s:Sale)=>lab.idOf(s);
 const grant= (s:Sale)=>copy.entitlements!.find(e=>e.user_id===s.userId&&e.product_id===s.productId)!;
 copy.entitlements=copy.entitlements!.filter(e=>e!==grant(revoked)&&e!==grant(second));
 const deniedId=await id(denied);copy.refund_requests=copy.refund_requests!.filter(r=>r.order_id!==deniedId);
 const paidId=await id(paid);copy.orders!.find(o=>o.id===paidId)!.total_minor=1;
 const askedId=await id(asked);const mail=copy.email_outbox!.find(m=>String(m.dedupe_key).includes(askedId))!;mail.user_id=won.userId;
 const acceptedId=await id(accepted);await restoreTo(copy);expect((await db.prepare('pragma foreign_key_check').all()).results).toEqual([]);
 await lab.close(E2);await reopen(E2);
 expect(await codesOf(revoked)).toContain('revocation_missing');
 expect(await codesOf(denied)).toContain('refund_decision_missing');
 expect((await customerCall(denied,'POST','/account/orders/'+deniedId+'/refund',{reason:'Synthetic repeat request'},undefined,E2)).status).toBe(409);
 expect(await codesOf(paid)).toContain('amount_differs');
 expect((await customerCall(paid,'GET','/account/orders/'+paidId,undefined,undefined,E2)).body.data).toMatchObject({total:null,status:'on_hold'});
 expect(await codesOf(second)).toContain('access_missing');
 expect(await codesOf(asked)).toContain('mail_recipient_differs');
 for(const s of [paid,second,revoked,denied,asked])expect(await buyerAccess(s)).toBe(403);
 expect(await buyerAccess(won)).toBe(200);expect(await buyerAccess(partly)).toBe(200);
 for(const status of ['refunded','charged_back']){
 const reply=await lab.call('PATCH','/admin/orders/'+acceptedId+'/status',{reason:REASON,status,evidence:'synthetic'},{epoch:E2});
 expect(reply.status).toBe(422)
 }
 expect(await count('email_outbox',"user_id=? AND template in ('order_refunded','order_charged_back')",accepted.userId)).toBe(0);
});
it('keeps conflicting original revocation dates and withholds access',async()=>{
 const s=await paidSale();await lab.revoke(s);
 const copy=await backup();const e=copy.entitlements![0]!;const before=String(e.revoked_at);const changed=new Date(Date.parse(before)+1).toISOString();e.revoked_at=changed;
 await restoreTo(copy);await lab.close(E2);const r=await reopen(E2);const f=r.result.report.findings.find(f=>f.code==='revocation_time_differs')!;
 expect(f.detail).toContain(before);expect(f.detail).toContain(changed);expect(await buyerAccess(s)).toBe(403);
});
it('can restore a missing grant with intact payment, buyer and line evidence',async()=>{
 const s=await paidSale(); const copy=await backup();copy.entitlements=[];await restoreTo(copy);await lab.close(E2);await reopen(E2);
 expect(await buyerAccess(s)).toBe(403);
 const id=(await one<{id:string}>('SELECT id FROM recovery_cases WHERE transaction_id=?',s.tx))!.id;
 const path='/admin/cases/'+id;
 const version=(await lab.call('GET',path,undefined,{epoch:E2})).body.data.version;
 await lab.staff('case.settle',id+':released','POST',path+'/settle',{outcome:'released',evidence:version},{epoch:E2});
 expect(await buyerAccess(s)).toBe(200);expect(await usable(s)).toBe(1);
});
it('requires a refused financial event at or before cutoff to be accounted for',async()=>{
 const s=await paidSale();await deliver();await lab.close(E2);
 expect(await webhook(report(s,'payment.refunded',{},'2026-12-05T10:00:00Z'),E2)).toBe(503);
 expect(await count('refused_events')).toBe(1);
 const snap=await takeSnapshot(db);const input=await lab.outside(E2);
 expect(String(snap.refused[0]!.received_at)<=input.meta.cutoff).toBe(true);
 const r=(await runCheck(snap,input)).report;
 let access=403;
 if(!r.blockers.length){await reopen(E2);access=await buyerAccess(s)}
 console.log('MP33 cutoff',r.blockers.length,r.findings.length,access);expect(access).toBe(403);
});
it('requires changed evidence at an already held payment to be resolved before lifting its hold',async()=>{
 const s=await paidSale();const snap=await backup();const oid=await lab.idOf(s);
 snap.order_lines!.find(l=>l.order_id===oid)!.paid_minor=1;
 await restoreTo(snap);await lab.close(E2);await reopen(E2);expect(await codesOf(s)).toContain('amount_differs');
 const id=(await one<{id:string}>('SELECT id FROM recovery_cases WHERE transaction_id=?',s.tx))!.id;
 const path='/admin/cases/'+id;const version=(await lab.call('GET',path,undefined,{epoch:E2})).body.data.version;
 await lab.confirm('case.settle',id+':released');
 const res=await lab.call('POST',path+'/settle',{outcome:'released',reason:REASON,evidence:version},{epoch:E2});
 console.log('MP33 line amount',res.status,await buyerAccess(s));expect(await buyerAccess(s)).toBe(403);
});

it('refuses changes to the approved cases even if backdated', async () => {
  await paidSale();
  await lab.close(E2);
  const run = await approved(E2);
  await db.prepare(`INSERT INTO case_items (id, case_id, code, entity, entity_id, detail, source, created_at)
    SELECT ?, id, 'event_missing', 'event', 'late', '', 'check', '2026-01-01T00:00:00.000Z' FROM recovery_cases`).bind(crypto.randomUUID()).run();
  expect((await run.open()).status).toBe(409);
  expect(await epochOf()).toBe('closed');
});

it('preserves one independently recorded delivery and a follow-up through two restores', async () => {
  const sale = await paidSale();
  const copy = await backup();
  const { rt, mailer } = await runtime();
  expect(await sendOrderNotices(rt, log, 10, register())).toBe(1);
  const [delivery] = mailer.drain();
  expect(delivery?.template).toBe('order-confirmation');
  for (const epoch of [E2, 'third-epoch']) {
    await restoreTo(copy);
    await lab.signInAgain();
    await lab.close(epoch);
    const run = await reopen(epoch);
    expect(run.result.report.findings.some((f) => f.code === 'mail_followup' && f.entityId === delivery!.idempotencyKey)).toBe(true);
    expect(await deliver()).toEqual([]);
    expect(await usable(sale)).toBe(1);
    expect(await count('recovery_cases', "status = 'open'")).toBe(1);
  }
});

it('holds only the competing payment until the other claim is closed and the owner proves release', async () => {
  const sale = await paidSale();
  const other = await paidSale();
  const claim = await claimFor(other, sale);
  expect(claim.status).toBe(201);
  expect([await usable(sale), await usable(other)]).toEqual([0, 1]);
  const id = async (subject: string) => (await one<{ id: string }>('SELECT id FROM recovery_cases WHERE subject = ?', subject))!.id;
  const conflict = await id(`conflict:${sale.tx}`);
  const settle = async (caseId: string, outcome: string) => {
    const path = '/admin/cases/' + caseId;
    const version = (await lab.call('GET', path)).body.data.version;
    await lab.confirm('case.settle', caseId + ':' + outcome);
    return lab.call('POST', path + '/settle', { outcome, reason: REASON, evidence: version });
  };
  expect((await settle(conflict, 'released')).status).toBe(422);
  expect((await settle(await id(`claim:${other.userId}:${sale.tx}`), 'closed')).status).toBe(200);
  expect((await settle(conflict, 'released')).status).toBe(200);
  expect([await usable(sale), await usable(other)]).toEqual([1, 1]);
  expect((await sale.order())!.user_id).toBe(sale.userId);
});

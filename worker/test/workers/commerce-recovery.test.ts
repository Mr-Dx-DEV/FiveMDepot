/** A loss and the way back: closed, compared, held, checked by a second person and opened by the owner. */
import { beforeEach, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { applyFindings, closeForRecovery, confirmRun, openStore, runCheck, takeSnapshot } from '../../src/lib/commerce-recovery';
import { settleRegister } from '../../src/lib/decision-register';
import { webhookTebexRoutes } from '../../src/routes/webhooks-tebex';
import { mockEnv, one, register } from './support/commerce-data';
import { REASON } from './support/commerce-fixtures';
import { backup, emptyDatabase, restoreTo, type Copy } from './support/database-copy';
import { count, db, migrate, registerDb } from './support/identity-fixtures';
import { customerCall, deliver, report, send, templates, type Event, type Sale } from './support/recovery-fixtures';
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
/** A copy from before these rows were written. */
const without = (copy: Copy, table: string, gone: (row: Record<string, unknown>) => boolean): Copy => ({ ...copy, [table]: copy[table]!.filter((r) => !gone(r)) });

it('brings a store back without guessing: what was lost stays closed, everything else works at once', async () => {
  const paid = await lab.sold(); await lab.tell(paid, 'payment.completed');
  const revoked = await lab.sold(); await lab.tell(revoked, 'payment.completed');
  const denied = await lab.sold(); await lab.tell(denied, 'payment.completed');
  const request = await lab.ask(denied);
  const refunded = await lab.sold(); await lab.tell(refunded, 'payment.completed');
  const late = await lab.sold({ userId: paid.userId });
  const copy = without(without(await backup(), 'checkouts', (c) => c.id === late.checkoutId), 'commerce_receipts', (r) => r.operation === late.checkoutId);
  // All of this is in no backup.
  await lab.revoke(revoked); const revokedAt = (await one<{ revoked_at: string }>('SELECT revoked_at FROM entitlements WHERE user_id = ?', revoked.userId))!.revoked_at;
  await lab.decide(request, 'denied');
  await lab.tell(late, 'payment.completed');
  await lab.tell(refunded, 'payment.refunded', {}, '2026-12-05T10:00:00Z');
  await deliver();
  await restoreTo(copy);
  expect([await usable(revoked), await usable(refunded)]).toEqual([1, 1]); // why the store may not simply go on

  // Closed for everybody, also for events, which Tebex sends again.
  await expect(closeForRecovery(db, E2)).rejects.toThrow('Set COMMERCE_DATA_EPOCH');
  await lab.close(E2);
  await lab.close(E2);
  expect(await webhook(lab.events[0]!, E2)).toBe(503);
  for (const path of ['/account/orders', '/account/cases', `/account/products/${paid.slug}/access`]) expect((await customerCall(paid, 'GET', path, undefined, undefined, E2)).status).toBe(503);
  // A Worker that still has the old epoch is refused too, and shows that not all traffic has moved.
  expect((await customerCall(paid, 'GET', '/account/orders')).status).toBe(503);
  expect((await runCheck(await takeSnapshot(db), await lab.outside(E2))).report.blockers.map((b) => b.code)).toContain('epoch_not_in_use');
  await lab.close(E2);
  expect((await lab.call('POST', '/admin/recovery/open', { runId: crypto.randomUUID(), reason: REASON }, { epoch: E2 })).status).toBe(409);
  expect((await lab.call('GET', '/admin/recovery', undefined, { epoch: E2 })).body.data).toMatchObject({ open: false, run: null });

  const run = await checked(E2);
  expect(run.result.report.blockers).toEqual([]);
  // Every old session is over, the old mail stays unsent, and the same report again changes nothing.
  expect([await count('sessions', 'revoked_at IS NULL'), await count('email_outbox', `status = 'pending' AND template <> 'order_case'`)]).toEqual([0, 0]);
  const rows = async () => JSON.stringify(await Promise.all(['recovery_cases', 'case_items', 'commerce_holds', 'access_bars', 'recovery_runs'].map((n) => db.prepare(`SELECT * FROM ${n}`).all().then((r) => r.results))));
  const first = await rows();
  expect(await applyFindings(db, run.result, PEOPLE[0], new Date())).toEqual(run.applied);
  expect(await rows()).toBe(first);
  expect(await codesOf(paid)).toEqual(['mail_quarantined']);
  expect(await codesOf(revoked)).toEqual(expect.arrayContaining(['revocation_missing', 'audit_missing', 'receipt_missing']));
  expect(await codesOf(denied)).toEqual(expect.arrayContaining(['refund_decision_missing', 'audit_missing']));
  expect(await codesOf(refunded)).toEqual(expect.arrayContaining(['event_missing', 'outcome_differs']));
  expect(await codesOf(late)).toEqual(expect.arrayContaining(['order_missing', 'checkout_missing']));
  expect(await one('SELECT product_id, revoked_at FROM access_bars')).toEqual({ product_id: revoked.productId, revoked_at: revokedAt });

  // The second person: not the first one again, not another result.
  const { runId } = run.applied;
  await expect(confirmRun(db, runId, run.result.fingerprint, ' synthetic person A', new Date())).rejects.toThrow('another person');
  await expect(confirmRun(db, runId, 'f'.repeat(64), PEOPLE[1], new Date())).rejects.toThrow('another one');
  await lab.signInAgain();
  expect((await lab.call('POST', '/admin/recovery/open', { runId, reason: REASON }, { epoch: E2 })).body.error.message).toMatch(/second person/);
  await confirmRun(db, runId, (await run.repeat()).fingerprint, PEOPLE[1], new Date());
  expect((await lab.call('POST', '/admin/recovery/open', { runId, reason: REASON }, { epoch: E2 })).status).toBe(403); // no passkey
  await expect(db.prepare(`UPDATE commerce_state SET data_epoch = ?`).bind(E2).run()).rejects.toThrow('commerce_opening');
  await lab.staff('recovery.open', `${runId}:${run.result.fingerprint}`, 'POST', '/admin/recovery/open', { runId }, { epoch: E2 });
  expect(await epochOf()).toBe(E2);
  expect(await count('activity_log', `action = 'recovery.open' AND entity_id = ?`, runId)).toBe(1);

  // Another purchase of the same person and everybody else go on as before.
  expect([await usable(paid), await usable(revoked), await usable(denied), await usable(refunded), await usable(late)]).toEqual([1, 0, 0, 0, 0]);
  // Tebex sends everything again, some of it twice.
  for (const e of [...lab.events, ...lab.events]) expect(await webhook(e, E2)).toBe(200);
  expect([await usable(paid), await usable(revoked), await usable(denied), await usable(refunded), await usable(late)]).toEqual([1, 0, 0, 0, 0]);
  expect((await late.order())).toMatchObject({ status: 'review', user_id: null });
  expect((await refunded.order())!.status).toBe('refunded');
  expect(await count('orders', 'transaction_id = ?', late.tx)).toBe(1);
  // Everybody sees the true state of their own order, and the case they can refer to.
  const seen = async (s: Sale) => (await customerCall(s, 'GET', '/account/orders', undefined, undefined, E2)).body.data.filter((o: any) => o.transactionId === s.tx || o.id).map((o: any) => o.status);
  expect([await seen(paid), await seen(revoked), await seen(refunded)]).toEqual([['paid'], ['on_hold'], ['refunded']]);
  expect((await customerCall(revoked, 'GET', '/account/cases', undefined, undefined, E2)).body.data).toEqual([expect.objectContaining({ status: 'open' })]);
  // No mail about what is unknown. The buyer hears that the order is being checked.
  const mail = templates(await deliver());
  expect(mail.every((m) => m === 'order-case' || m === 'order-refunded')).toBe(true);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});

it('a decided request cannot be asked again, and a dispute win does not bring back revoked access', async () => {
  const denied = await lab.sold(); await lab.tell(denied, 'payment.completed');
  const revoked = await lab.sold(); await lab.tell(revoked, 'payment.completed');
  const copy = await backup();
  await lab.decide(await lab.ask(denied), 'denied');
  await lab.revoke(revoked);
  await restoreTo(copy);
  await lab.close(E2);
  await reopen(E2);
  expect(await codesOf(denied)).toEqual(expect.arrayContaining(['refund_request_missing', 'refund_decision_missing']));
  const order = await lab.idOf(denied);
  const ask = () => customerCall(denied, 'POST', `/account/orders/${order}/refund`, { reason: 'Synthetic second request' }, undefined, E2);
  expect(await ask()).toMatchObject({ status: 409 });
  expect(await count('refund_requests', 'order_id = ?', order)).toBe(0);

  for (const [type, date] of [['payment.dispute.opened', '2026-12-06T10:00:00Z'], ['payment.dispute.won', '2026-12-07T10:00:00Z']] as const) await send(report(revoked, type, {}, date));
  expect(await usable(revoked)).toBe(0);
  const id = (await one<{ id: string }>('SELECT id FROM entitlements WHERE user_id = ?', revoked.userId))!.id;
  await expect(db.prepare(`UPDATE entitlements SET status = 'active' WHERE id = ?`).bind(id).run()).rejects.toThrow('commerce_held');
  // Releasing the case is refused while its revocation is on record. Closing it leaves the access closed.
  const caseId = (await one<{ id: string }>(`SELECT id FROM recovery_cases WHERE transaction_id = ?`, revoked.tx))!.id;
  const version = async () => (await lab.call('GET', `/admin/cases/${caseId}`, undefined, { epoch: E2 })).body.data.version as string;
  await lab.staff('case.settle', `${caseId}:closed`, 'POST', `/admin/cases/${caseId}/settle`, { outcome: 'closed', evidence: await version() }, { epoch: E2 });
  expect(await usable(revoked)).toBe(0);
  await expect(db.prepare(`UPDATE commerce_holds SET released_at = ? WHERE case_id = ?`).bind(new Date().toISOString(), caseId).run()).rejects.toThrow('commerce_held');
});

it('the same old copy restored twice ends in the same closed state, under a new epoch each time', async () => {
  const revoked = await lab.sold(); await lab.tell(revoked, 'payment.completed');
  const paid = await lab.sold(); await lab.tell(paid, 'payment.completed');
  const copy = await backup();
  await lab.revoke(revoked);
  for (const epoch of [E2, 'synthetic-epoch-3']) {
    await restoreTo(copy);
    await lab.signInAgain();
    await lab.close(epoch);
    await reopen(epoch);
    expect([await usable(paid), await usable(revoked)]).toEqual([1, 0]);
    expect(await codesOf(revoked)).toContain('revocation_missing');
    expect(await codesOf(paid)).toEqual(['mail_quarantined']);
  }
  // An epoch that decisions were made in cannot be used for another recovery.
  await restoreTo(copy);
  await lab.signInAgain();
  await lab.close('initial').catch((e: unknown) => expect(String(e)).toMatch(/./));
  expect(await epochOf()).toBe('initial');
});

it('lost accounts and blocks: the outside proof closes them again, and nobody is opened by it', async () => {
  const s = await lab.sold(); await lab.tell(s, 'payment.completed');
  await lab.close(E2);
  const input = await lab.outside(E2);
  input.accounts!.states.push({ user: s.userId, state: 'banned' }, { user: lab.owner.uid, state: 'active' });
  await applyFindings(db, await runCheck(await takeSnapshot(db), input), PEOPLE[0], new Date());
  expect(await one('SELECT status FROM users WHERE id = ?', s.userId)).toEqual({ status: 'banned' });
  expect(await usable(s)).toBe(0);
});

it('reasons to stay closed are recorded and can never be approved', async () => {
  const s = await lab.sold(); await lab.tell(s, 'payment.completed');
  await lab.close(E2);
  const input = await lab.outside(E2);
  input.provider = null;
  const result = await runCheck(await takeSnapshot(db), input);
  const { runId } = await applyFindings(db, result, PEOPLE[0], new Date());
  await expect(confirmRun(db, runId, result.fingerprint, PEOPLE[1], new Date())).rejects.toThrow('reasons to stay closed');
  await expect(db.prepare(`UPDATE recovery_runs SET state = 'confirmed', second_fingerprint = fingerprint, second_by = 'Synthetic Person B', second_at = created_at`).run()).rejects.toThrow();
  await lab.signInAgain();
  expect((await lab.call('GET', '/admin/recovery', undefined, { epoch: E2 })).body.data).toMatchObject({ open: false, problem: 'The comparison has reasons to stay closed' });
  expect(await epochOf()).toBe('closed');
  // A complete new comparison replaces it.
  await reopen(E2);
  expect((await db.prepare('SELECT state FROM recovery_runs ORDER BY created_at').all<{ state: string }>()).results.map((r) => r.state)).toEqual(['stale', 'opened']);
});

it('an event or a decision that arrives while opening makes the comparison stale', async () => {
  const s = await lab.sold(); await lab.tell(s, 'payment.completed');
  await lab.close(E2);
  const run = await approved(E2);
  const refused = report(s, 'payment.refunded');
  expect(await webhook(refused, E2)).toBe(503);
  expect(await run.open()).toMatchObject({ status: 409, body: { error: { message: expect.stringMatching(/new events/) } } });
  expect([await epochOf(), await count('recovery_runs', `state = 'stale'`)]).toEqual(['closed', 1]);
  // The confirmation was not used up by a refusal, but it names the old report.
  lab.events.push(refused);
  const again = await approved(E2);
  // Now the event comes after the approval is registered, at the last moment.
  const late = { ...register(E2), db: new Proxy(registerDb, { get: (target, name) => name !== 'prepare' ? Reflect.get(target, name) as unknown : (sql: string) => {
    if (sql.startsWith('INSERT INTO entries')) late_.calls += 1;
    return target.prepare(sql);
  } }) };
  const late_ = { calls: 0 };
  const confirm = async () => {
    const row = (await one<{ operation: string }>(`SELECT operation FROM staff_confirmations WHERE action = 'recovery.open' AND target LIKE ?`, `${again.applied.runId}%`))!;
    return { operation: row.operation, statements: [db.prepare('UPDATE staff_confirmations SET used_at = issued_at WHERE operation = ?').bind(row.operation),
      db.prepare(`INSERT INTO refused_events (event_id, type, received_at) VALUES ('evt-late', 'payment.refunded', '2999-01-01T00:00:00.000Z')`)] };
  };
  expect(await openStore(db, late, again.applied.runId, lab.owner.uid, REASON, confirm)).toMatchObject({ ok: false, problem: expect.stringMatching(/Something changed while opening/) });
  expect(await epochOf()).toBe('closed');
  expect(late_.calls).toBeGreaterThan(0);
});

it('a register that fails during opening leaves the store closed, and the same call finishes it', async () => {
  const s = await lab.sold(); await lab.tell(s, 'payment.completed');
  await lab.close(E2);
  const run = await approved(E2);
  // Before the approval nothing happens at all. The passkey confirmation stays usable.
  const down = { REGISTER: { prepare: () => { throw new Error('synthetic outage'); } } };
  expect((await run.open(down)).status).toBe(503);
  expect([await epochOf(), await count('recovery_runs', `state = 'confirmed'`), await count('staff_confirmations', `action = 'recovery.open' AND used_at IS NULL`)]).toEqual(['closed', 1, 1]);
  // After it: approved, not open. The outcome is missing in the register.
  let writes = 0;
  const half = { REGISTER: { prepare: (sql: string) => { if (sql.startsWith('INSERT INTO entries') && ++writes > 2) throw new Error('synthetic outage'); return registerDb.prepare(sql); } } };
  expect((await run.open(half)).status).toBe(503);
  expect([await epochOf(), await count('recovery_runs', `state = 'approved'`)]).toEqual(['closed', 1]);
  expect((await run.open()).body.data).toEqual({ epoch: E2, open: true });
  expect((await run.open()).body.data).toEqual({ epoch: E2, open: true });
  expect(await registerDb.prepare(`SELECT COUNT(*) AS n FROM entries WHERE action = 'recovery.open'`).first('n')).toBe(2);
  expect(await settleRegister(db, register(E2), new Date(Date.now() + 3_600_000))).toEqual({ finished: 0, cancelled: 0 });
});

it('two people who claim one payment at the same time get a case each and nothing else', async () => {
  const s: Sale = await lab.sold(); const other = await lab.sold();
  await s.event('payment.completed', { custom: null });
  const claim = (who: Sale) => customerCall(who, 'POST', '/account/cases', { transactionId: s.tx, statement: 'Synthetic: this is my order' });
  const answers = await Promise.all([claim(s), claim(other), claim(s), claim(other)]);
  expect(answers.map((a) => a.status)).toEqual([201, 201, 201, 201]);
  expect(answers.every((a) => a.body.data.signInAgain)).toBe(true); // nobody proved a recent sign-in
  expect(new Set(answers.map((a) => a.body.data.reference)).size).toBe(2);
  expect(await count('case_claims')).toBe(4);
  expect([(await s.order())!.user_id, await count('entitlements', 'user_id IN (?, ?)', s.userId, other.userId)]).toEqual([null, 0]);
  // Neither learns anything about the payment or about the other one.
  const mine = (await customerCall(other, 'GET', '/account/cases')).body.data;
  expect(mine).toEqual([expect.objectContaining({ status: 'open', orderId: null, transactionId: s.tx })]);
});

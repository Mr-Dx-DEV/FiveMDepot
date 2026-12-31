/** The decision register: every place where the two databases can be cut apart, and what is never allowed then. */
import { beforeAll, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { finish, fingerprintOf, readEntries, registerAccounts, registered, registerStatus, settleRegister, type Register } from '../../src/lib/decision-register';
import { commerceRoutes } from '../../src/routes/store-commerce';
import { mockEnv, one, register, sale } from './support/commerce-data';
import { customer, evidenceOf, ORIGIN, REASON, writeHeaders } from './support/commerce-fixtures';
import { count, db, registerDb } from './support/identity-fixtures';
import { customerCall } from './support/recovery-fixtures';
import { recoveryLab, usable, type Lab } from './support/recovery-lab';

let lab: Lab;
beforeAll(async () => { lab = await recoveryLab(); });

const LATER = () => new Date(Date.now() + 3_600_000);
const isWrite = (sql: string) => sql.startsWith('INSERT INTO entries');
/** A register that fails at the writes `when` picks. `after`: the write arrives, only its answer is lost. */
function cut(when: (write: number) => boolean, after = false): D1Database {
  let writes = 0;
  return { prepare: (sql: string) => {
    if (!isWrite(sql) || !when(++writes)) return registerDb.prepare(sql);
    const fail = { bind: (...args: unknown[]) => ({ first: async () => { if (after) await registerDb.prepare(sql).bind(...args).first(); throw new Error('synthetic outage'); } }) };
    return fail;
  } } as unknown as D1Database;
}
const down = cut(() => true);
const entriesOf = async (operation: string) => (await readEntries(registerDb)).filter((e) => e.operation === operation).map((e) => e.phase);
const receiptOf = (operation: string) => one<{ state: string; seq: number | null }>('SELECT state, seq FROM commerce_receipts WHERE operation = ?', operation);
async function reviewed() {
  const s = await lab.sold();
  await lab.tell(s, 'payment.completed', { status: { id: 19 } });
  return { s, id: await lab.idOf(s) };
}

it('without the register nobody can pay, ask for a refund or open access, and nothing is half done', async () => {
  const s = await sale(); await s.event('payment.completed');
  const fresh = await sale();
  const before = [await count('checkouts'), await count('refund_requests'), await count('commerce_receipts'), (await readEntries(registerDb)).length];
  const env = { ...mockEnv, REGISTER: down };
  const post = async (path: string, body: object, over: object = env) => {
    const app = createApp({ register: (a) => a.route('/api/v2', commerceRoutes(async () => customer(s.userId))) });
    const res = await app.fetch(new Request(`${ORIGIN}/api/v2${path}`, { method: 'POST', headers: await writeHeaders(), body: JSON.stringify(body) }), { SITE_ORIGIN: ORIGIN, ...over });
    return { status: res.status, body: await res.json<any>() };
  };
  const order = (await s.order())!.id;
  const basket = { items: [{ productSlug: fresh.slug, quantity: 1 }] };
  expect(await post('/store/checkout', basket)).toMatchObject({ status: 503, body: { error: { message: expect.stringMatching(/nothing was changed/) } } });
  expect((await post(`/account/orders/${order}/refund`, { reason: 'Synthetic refund reason' })).status).toBe(503);
  const claims = await count('case_claims');
  const claim = { transactionId: s.tx, statement: 'Synthetic customer statement' };
  expect((await post('/account/cases', claim)).status).toBe(503);
  expect(await count('case_claims')).toBe(claims);
  // Without any register binding commerce does not answer at all.
  expect((await post('/store/checkout', basket, { ...mockEnv, REGISTER: undefined })).status).toBe(503);
  expect([await count('checkouts'), await count('refund_requests'), await count('commerce_receipts'), (await readEntries(registerDb)).length]).toEqual(before);
  // The outage ends, the same click works.
  expect((await post('/account/cases', claim, mockEnv)).status).toBe(201);
  expect(await count('case_claims')).toBe(claims + 1);
  expect(JSON.stringify(await readEntries(registerDb))).not.toContain(claim.statement);
  expect((await post('/store/checkout', basket, mockEnv)).status).toBe(201);
  expect((await post(`/account/orders/${order}/refund`, { reason: 'Synthetic refund reason' }, mockEnv)).status).toBe(201);

  const { id } = await reviewed();
  await lab.confirm('order.status', `${id}:paid`);
  const accept = async (over?: object) => lab.call('PATCH', `/admin/orders/${id}/status`, { status: 'paid', reason: REASON, evidence: await evidenceOf(id) }, { env: over });
  expect((await accept({ REGISTER: down })).status).toBe(503);
  expect(await one('SELECT status FROM orders WHERE id = ?', id)).toEqual({ status: 'review' });
  expect((await accept()).body.data).toMatchObject({ recorded: true }); // the same passkey confirmation
});

it('what only takes access away works without the register and is entered as soon as it is back', async () => {
  const [a, b] = [await lab.sold(), await lab.sold()];
  for (const s of [a, b]) await lab.tell(s, 'payment.completed');
  const id = await lab.idOf(a);
  await lab.confirm('order.pause', id);
  expect((await lab.call('POST', `/admin/orders/${id}/pause`, { reason: REASON }, { env: { REGISTER: down } })).body.data).toEqual({ id, held: true, recorded: false });
  const grant = (await one<{ id: string }>('SELECT id FROM entitlements WHERE user_id = ?', b.userId))!.id;
  await lab.confirm('entitlement.revoke', grant);
  expect((await lab.call('DELETE', `/admin/entitlements/${grant}`, { reason: REASON }, { env: { REGISTER: down } })).status).toBe(200);
  expect([await usable(a), await usable(b), await count('commerce_receipts', 'seq IS NULL')]).toEqual([0, 0, 2]);
  expect((await settleRegister(db, register(), new Date())).finished).toBe(2);
  expect(await count('commerce_receipts', `state <> 'final'`)).toBe(0);
  const entry = (await readEntries(registerDb)).find((e) => e.action === 'entitlement.revoke' && e.phase === 'committed' && e.refs.includes(grant))!;
  expect(entry.effective_at).toBe((await one<{ revoked_at: string }>('SELECT revoked_at FROM entitlements WHERE id = ?', grant))!.revoked_at);
});

it('an accepted order stays held until the register has the outcome', async () => {
  const { s, id } = await reviewed();
  await lab.confirm('order.status', `${id}:paid`);
  const res = await lab.call('PATCH', `/admin/orders/${id}/status`, { status: 'paid', reason: REASON, evidence: await evidenceOf(id) }, { env: { REGISTER: cut((n) => n === 2) } });
  expect(res.body.data).toMatchObject({ recorded: false });
  expect([(await s.order())!.status, await usable(s), (await customerCall(s, 'GET', `/account/orders/${id}`)).body.data.status]).toEqual(['paid', 0, 'on_hold']);
  expect((await settleRegister(db, register(), new Date())).finished).toBe(1);
  expect([await usable(s), (await customerCall(s, 'GET', `/account/orders/${id}`)).body.data.status]).toEqual([1, 'paid']);
});

it('ends the same whatever answer gets lost, and never twice', async () => {
  const change = (receipt: D1PreparedStatement, lose: boolean) => async () => { await db.batch([receipt]); if (lose) throw new Error('answer lost'); };
  const cases: [string, (n: number) => boolean, boolean, boolean][] = [
    ['the answer to the intent', (n) => n === 1, true, false], ['the answer to the change', () => false, false, true],
    ['the outcome', (n) => n === 2, false, false], ['the answer to the outcome', (n) => n === 2, true, false],
  ];
  for (const [name, when, after, lose] of cases) {
    const operation = crypto.randomUUID();
    const decision = { operation, action: 'synthetic.change', refs: { name }, actor: null, at: new Date().toISOString() };
    const reg: Register = { ...register(), db: cut(when, after) };
    await registered(db, reg, decision, (receipt) => change(receipt, lose)()).catch(() => undefined);
    // The same attempt again, then the job, twice. One receipt and one pair of entries remain.
    await registered(db, register(), decision, (receipt) => change(receipt, false)()).catch((e: unknown) => expect(String(e)).toMatch(/UNIQUE/));
    await settleRegister(db, register(), LATER());
    await settleRegister(db, register(), LATER());
    expect([name, await entriesOf(operation), (await receiptOf(operation))!.state]).toEqual([name, ['intent', 'committed'], 'final']);
    expect(await finish(db, register(), operation)).toBe(true);
  }
});

it('an intent without a change is cancelled only after the late change was made impossible', async () => {
  const operation = crypto.randomUUID();
  const target = await lab.sold();
  let late: () => Promise<unknown> = async () => undefined;
  // The request hangs between its intent and its commit.
  await expect(registered(db, register(), { operation, action: 'synthetic.change', refs: {}, actor: null }, async (receipt) => {
    late = () => db.batch([receipt, db.prepare('UPDATE checkouts SET fingerprint = ? WHERE id = ?').bind('late', target.checkoutId)]);
    throw new Error('hangs');
  })).rejects.toThrow('hangs');
  // Young intents are left alone: the request may still be running.
  expect((await settleRegister(db, register(), new Date())).cancelled).toBe(0);
  expect(await entriesOf(operation)).toEqual(['intent']);
  // If barring it works but the register fails right after, the next run finishes the job.
  await expect(settleRegister(db, { ...register(), db: cut(() => true) }, LATER())).rejects.toThrow('synthetic outage');
  expect(await receiptOf(operation)).toMatchObject({ state: 'barred' });
  expect((await settleRegister(db, register(), LATER())).cancelled).toBe(1);
  await expect(late()).rejects.toThrow('UNIQUE');
  expect(await count('checkouts', `fingerprint = 'late'`)).toBe(0);
  expect(await entriesOf(operation)).toEqual(['intent', 'cancelled']);
  // What another epoch left open is a question for the comparison, so the job does not touch it.
  await registered(db, register(), { operation: crypto.randomUUID(), action: 'synthetic.change', refs: {}, actor: null }, async () => { throw new Error('hangs'); }).catch(() => undefined);
  expect((await settleRegister(db, register('synthetic-epoch-9'), LATER())).cancelled).toBe(0);
});

it('numbers have no gap under load, entries cannot change and hold no personal text', async () => {
  const results = await Promise.allSettled(Array.from({ length: 12 }, () => registered(db, register(), { operation: crypto.randomUUID(), action: 'synthetic.change', refs: {}, actor: null }, (receipt) => receipt.run())));
  expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
  await settleRegister(db, register(), LATER());
  const entries = await readEntries(registerDb);
  expect(entries.map((e) => e.seq)).toEqual(entries.map((_, i) => i + 1));
  for (const sql of [`UPDATE entries SET refs = '{}' WHERE seq = 1`, 'DELETE FROM entries WHERE seq = 1']) await expect(registerDb.prepare(sql).run()).rejects.toThrow('register_fixed');
  expect(JSON.stringify(entries)).not.toMatch(/@|Synthetic (refund|test|product)/);
  await expect(registered(db, register(), { operation: entries[0]!.operation, action: 'another.action', refs: {}, actor: null }, async () => undefined)).rejects.toMatchObject({ status: 503 });
});

it('asks for new copies after a week and counts a copy only when two people hold it', async () => {
  const entries = await readEntries(registerDb);
  const last = entries.at(-1)!.seq;
  const add = async (holder: string) => registerDb.prepare('INSERT INTO copies (through_seq, fingerprint, holder, confirmed_at) VALUES (?, ?, ?, ?)').bind(last, await fingerprintOf(entries), holder, new Date().toISOString()).run();
  const week = new Date(Date.now() + 8 * 86_400_000);
  expect(await registerStatus(register(), week)).toEqual({ lastSeq: last, copiedSeq: 0, copyDue: true });
  await add('Synthetic Person A');
  expect((await registerStatus(register(), week)).copyDue).toBe(true);
  await add('Synthetic Person B');
  expect(await registerStatus(register(), week)).toEqual({ lastSeq: last, copiedSeq: last, copyDue: false });
  expect(await fingerprintOf(entries.slice(0, -1))).not.toBe(await fingerprintOf(entries));
});

it('account changes reach the register once, also the way back', async () => {
  const { userId } = await sale();
  const states = async () => (await readEntries(registerDb)).filter((e) => e.action === 'account.state' && e.phase === 'committed' && e.refs.includes(userId)).map((e) => (JSON.parse(e.refs) as { state: string }).state);
  for (const status of ['suspended', 'active', 'banned']) {
    await db.prepare('UPDATE users SET status = ? WHERE id = ?').bind(status, userId).run();
    await registerAccounts(db, register());
    expect(await registerAccounts(db, register())).toBe(0);
  }
  expect(await states()).toEqual(['suspended', 'active', 'banned']);
});

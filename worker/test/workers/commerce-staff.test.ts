/** Staff commerce writes through the real staff session, Access check and passkey proof. */
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import type { IdentityRuntime } from '../../src/identity/runtime';
import { createCommerceSessionResolver } from '../../src/lib/commerce-auth';
import { BINDING_COOKIE, SESSION_COOKIE } from '../../src/lib/session-cookie';
import { DENIAL_LIMITS } from '../../src/lib/staff-gate';
import { commerceRoutes } from '../../src/routes/store-commerce';
import { liveEnv, mockEnv, one, product, sale, stubTebex } from './support/commerce-data';
import { evidenceOf, REASON } from './support/commerce-fixtures';
import { caseStatements } from '../../src/lib/commerce-cases';
import { count, db, registerDb } from './support/identity-fixtures';
import { customerCall, lookup } from './support/recovery-fixtures';
import { staffHarness } from './support/staff-harness';

const ORIGIN = 'https://staff.example.invalid';
let t: Awaited<ReturnType<typeof staffHarness>>;
let owner: Awaited<ReturnType<typeof t.owner>>;
let browser: Awaited<ReturnType<typeof t.active>>;

beforeAll(async () => {
  t = await staffHarness();
  owner = await t.owner();
  browser = await t.active(owner);
});

const app = () => {
  const runtime = { environment: 'development', origin: ORIGIN, db, keys: t.h.keys, clock: t.h.now } as unknown as IdentityRuntime;
  return createApp({ register: (a) => a.route('/api/v2', commerceRoutes(createCommerceSessionResolver(() => runtime, () => runtime,
    () => ({ environment: 'development', access: t.access.policy })))) });
};
async function call(method: string, path: string, body?: object, over: { headers?: Record<string, string | null>; env?: object; jar?: typeof browser.jar } = {}) {
  t.h.tick(1);
  const jar = over.jar ?? browser.jar;
  const headers = new Headers({
    'content-type': 'application/json', origin: ORIGIN, 'x-csrf-token': jar.csrf, 'cf-connecting-ip': '203.0.113.9',
    'cf-access-jwt-assertion': await t.access.assertion(t.h.now().getTime()),
    cookie: `${SESSION_COOKIE}=${jar.token}; ${BINDING_COOKIE}=${jar.browser}`,
  });
  for (const [name, value] of Object.entries(over.headers ?? {})) if (value === null) headers.delete(name); else headers.set(name, value);
  const res = await app().fetch(new Request(`${ORIGIN}/api/v2${path}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) }),
    { ...mockEnv, ...over.env });
  return { status: res.status, body: await res.json<any>() };
}
/** The page's ceremony: a passkey proof for this action and target becomes one confirmation. */
async function confirm(action: string, target: string) {
  const done = await browser.ok(await browser.signed(action, owner.first, target));
  expect(done).toMatchObject({ confirmed: true });
  return done;
}
const audits = (action: string, id: string) => count('activity_log', 'action = ? AND entity_id = ?', action, id);

/** An order that waits for staff: Tebex reported a state this site does not know. */
async function reviewed() {
  const s = await sale();
  await s.event('payment.completed', { status: { id: 19 } });
  const order = (await s.order())!;
  expect(order.status).toBe('review');
  return { ...s, id: order.id };
}
const accept = async (id: string, over: object = {}) => call('PATCH', `/admin/orders/${id}/status`, { status: 'paid', reason: REASON, evidence: await evidenceOf(id), ...over });

describe('C-5: confirmation of a staff change', () => {
  it('one proof allows exactly one change of exactly that target, with its audit row', async () => {
    const s = await reviewed(); const other = await reviewed();
    expect((await accept(s.id)).body.error.type).toBe('reauthentication_required');
    await confirm('order.status', `${s.id}:paid`);
    // Another order is refused, and so is another decision on the same one. The proof stays unused.
    expect((await accept(other.id)).status).toBe(403);
    expect((await accept(s.id, { status: 'refunded' })).status).toBe(422);
    expect(await s.access()).toEqual([]);

    expect((await accept(s.id)).body.data).toEqual({ id: s.id, status: 'paid', recorded: true });
    expect([(await s.order())!.status, await s.access(), await other.access()]).toEqual(['paid', ['active'], []]);
    expect(await audits('commerce.order.status_change', s.id)).toBe(1);
    const details = await one<{ details: string }>(`SELECT details FROM activity_log WHERE action = 'commerce.order.status_change' AND entity_id = ?`, s.id);
    const { confirmation, receipt } = JSON.parse(details!.details) as { confirmation: string; receipt: number };
    expect(await count('staff_confirmations', 'operation = ? AND used_at IS NOT NULL', confirmation)).toBe(1);
    expect(await count('email_outbox', `dedupe_key = ?`, `order_confirmation:${s.id}`)).toBe(1);
    // The register, a second database, holds the same decision with its outcome.
    const entries = (await registerDb.prepare('SELECT seq, phase, action FROM entries WHERE operation = ? ORDER BY seq').bind(confirmation).all()).results;
    expect(entries).toEqual([{ seq: receipt, phase: 'intent', action: 'order.status' }, { seq: receipt + 1, phase: 'committed', action: 'order.status' }]);
  });

  it('refuses an owner with a passkey when unresolved evidence is hidden behind review', async () => {
    const s = await sale();
    await s.event('payment.completed');
    await s.event('payment.dispute.opened', {}, '2026-12-01T00:00:00Z');
    await s.event('payment.refunded', { price: { amount: '3.00', currency: 'USD' } });
    const id = (await s.order())!.id;
    const path = `/admin/orders/${id}`;
    const accept = async () => call('PATCH', path + '/status', { status: 'paid', reason: REASON, evidence: await evidenceOf(id) });
    await confirm('order.status', `${id}:paid`);
    expect((await accept()).status).toBe(422);
    // Reproduce the older mixed label. Even an otherwise acceptable review is blocked.
    await db.prepare("UPDATE orders SET status = 'review' WHERE id = ?").bind(id).run();
    expect((await call('GET', path)).body.data.disputeOpen).toBe(true);
    expect((await accept()).status).toBe(422);
    expect(await audits('commerce.order.status_change', id)).toBe(0);
    expect(await s.access()).toEqual(['suspended']);
    await s.event('payment.dispute.won', {}, '2026-12-02T00:00:00Z');
    expect((await call('GET', path)).body.data.disputeOpen).toBe(false);
    expect(await s.access()).toEqual(['suspended']);
    // The confirmation from before the win was given for another situation.
    expect([(await accept()).status, await s.access()]).toEqual([409, ['suspended']]);
    await confirm('order.status', `${id}:paid`);
    expect((await accept()).status).toBe(200);
    expect(await s.access()).toEqual(['active']);
    expect(await audits('commerce.order.status_change', id)).toBe(1);
  });

  it('rechecks dispute evidence inside the same transaction as passkey use and audit', async () => {
    const s = await sale();
    await s.event('payment.completed', { status: { id: 19 } });
    const id = (await s.order())!.id;
    const accept = async () => call('PATCH', `/admin/orders/${id}/status`, { status: 'paid', reason: REASON, evidence: await evidenceOf(id) });
    await confirm('order.status', `${id}:paid`);
    // Introduce a hold after validation, at proof consumption. The entire batch must roll back.
    await db.prepare(`CREATE TRIGGER test_hold AFTER UPDATE OF used_at ON staff_confirmations
      BEGIN UPDATE order_evidence SET undated_open = 1; END`).run();
    try {
      expect((await accept()).status).toBe(409);
      expect(await audits('commerce.order.status_change', id)).toBe(0);
      expect(await s.access()).toEqual([]);
    } finally {
      await db.prepare('DROP TRIGGER test_hold').run();
    }
    expect((await accept()).status).toBe(200);
  });

  it('a refund that arrives after the passkey confirmation needs a fresh look and a fresh confirmation', async () => {
    const s = await sale();
    await s.event('payment.completed');
    const refund = (minor: string) => s.event('payment.refunded', { price: { amount: minor, currency: 'USD' }, price_paid: { amount: minor, currency: 'USD' } });
    await refund('1.41');
    const id = (await s.order())!.id;
    const path = `/admin/orders/${id}`;
    const seen = async () => (await call('GET', path)).body.data.evidence as string;
    const accept = (evidence?: string) => call('PATCH', path + '/status', { status: 'paid', reason: REASON, ...(evidence === undefined ? {} : { evidence }) });
    const first = await seen();
    await confirm('order.status', `${id}:paid`);
    await refund('2.72');
    // The old page, the old confirmation with the new page, and the same without naming a page.
    for (const evidence of [first, await seen(), undefined]) expect((await accept(evidence)).status).toBe(409);
    expect([await s.access(), await audits('commerce.order.status_change', id)]).toEqual([['suspended'], 0]);
    await confirm('order.status', `${id}:paid`);
    expect((await accept(first)).status).toBe(409);
    expect((await accept(await seen())).status).toBe(200);
    expect([await s.access(), await audits('commerce.order.status_change', id)]).toEqual([['active'], 1]);
  });

  it.each(['a refund before the passkey', 'a refund after the passkey', 'a refund while it is saved', 'a new issue before the passkey', 'a new issue after the passkey',
    'no evidence named', 'an empty answer', 'a confirmation without evidence', 'the same refund again'])('the reviewed, the confirmed and the saved evidence are one: %s', async (what) => {
    const s = await sale();
    await s.event('payment.completed');
    const usd = (amount: string) => ({ price: { amount, currency: 'USD' }, price_paid: { amount, currency: 'USD' } });
    await s.event('payment.refunded', usd('1.37'));
    await db.prepare(`UPDATE email_outbox SET status = 'failed' WHERE status = 'pending'`).run();
    const id = (await s.order())!.id;
    const path = `/admin/orders/${id}`;
    const seen = async () => (await call('GET', path)).body.data.evidence as string;
    const save = (evidence?: string | null) => call('PATCH', path + '/status', { status: 'paid', reason: REASON, ...(evidence === undefined ? {} : { evidence }) });
    const change = () => (what.startsWith('a new issue') ? s.event('payment.dispute.closed') : s.event('payment.refunded', usd('3.02')));
    const facts = async () => [await s.access(), (await s.order())!.status, await audits('commerce.order.status_change', id),
      await count('email_outbox', `user_id = ? AND status = 'pending' AND template IN ('order_confirmation', 'order_restored')`, s.userId)];
    const opened = [['active'], 'paid', 1, 1];
    const page = await seen();
    if (what.endsWith('before the passkey') || what === 'no evidence named') await change();
    await confirm('order.status', `${id}:paid`);
    if (what.endsWith('after the passkey')) await change();
    if (what === 'the same refund again') {
      // Nothing new to see: the review, the passkey and the decision still belong together, once.
      await lookup(s, { ...usd('1.37'), status: { id: 2 } });
      expect([(await save(page)).status, await facts()]).toEqual([200, opened]);
      expect([(await save(page)).status, await facts()]).toEqual([409, opened]);
      return;
    }
    const { operation } = (await one<{ operation: string }>('SELECT operation FROM staff_confirmations WHERE target = ?', `${id}:paid`))!;
    if (what === 'a confirmation without evidence') await db.prepare('DELETE FROM decision_evidence WHERE operation = ?').bind(operation).run();
    if (what === 'a refund while it is saved') {
      await db.prepare(`CREATE TRIGGER test_arrival AFTER UPDATE OF used_at ON staff_confirmations
        BEGIN UPDATE order_evidence SET revision = revision + 1 WHERE order_id = substr(NEW.target, 1, 36); END`).run();
    }
    try {
      expect((await save(what === 'no evidence named' ? undefined : what === 'an empty answer' ? '' : page)).status).toBe(409);
    } finally { await db.prepare('DROP TRIGGER IF EXISTS test_arrival').run(); }
    expect((await save(null)).status).toBe(422);
    expect([await facts(), await count('staff_confirmations', 'operation = ? AND used_at IS NULL', operation)]).toEqual([[['suspended'], 'review', 0, 0], 1]);

    // One fresh look with one fresh confirmation settles it.
    await confirm('order.status', `${id}:paid`);
    expect([(await save(await seen())).status, await facts()]).toEqual([200, opened]);
  });

  it.each(['refunded', 'charged_back'])('nobody can close an order as %s. Only a report of Tebex does that', async (status) => {
    const s = await sale();
    await s.event('payment.completed');
    const id = (await s.order())!.id;
    expect((await accept(id, { status })).status).toBe(422);
    await expect(db.prepare('UPDATE orders SET status = ? WHERE id = ?').bind(status, id).run()).rejects.toThrow('order_provider_evidence');
    expect([(await s.order())!.status, await s.access(), await audits('commerce.order.status_change', id)]).toEqual(['paid', ['active'], 0]);
    expect(await count('email_outbox', `user_id = ? AND template IN ('order_refunded', 'order_charged_back')`, s.userId)).toBe(0);
  });

  it('a pause closes access at once, says that it is no refund and opens the case that can end it', async () => {
    const s = await sale();
    await s.event('payment.completed');
    const id = (await s.order())!.id;
    const pause = () => call('POST', `/admin/orders/${id}/pause`, { reason: REASON });
    expect((await pause()).status).toBe(403);
    await confirm('order.pause', id);
    expect((await pause()).body.data).toEqual({ id, held: true, recorded: true });
    expect([(await s.order())!.status, await s.access()]).toEqual(['paid', ['suspended']]);
    const page = (await call('GET', `/admin/orders/${id}`)).body.data;
    expect(page).toMatchObject({ shown: 'on_hold', held: true, cases: [{ status: 'open' }] });
    expect(await count('email_outbox', `user_id = ? AND template = 'order_case'`, s.userId)).toBe(1);
    expect(await count('email_outbox', `user_id = ? AND template IN ('order_refunded', 'order_charged_back')`, s.userId)).toBe(0);

    const caseId = page.cases[0].id as string;
    const settle = async (outcome: string) => call('POST', `/admin/cases/${caseId}/settle`, { outcome, evidence: (await call('GET', `/admin/cases/${caseId}`)).body.data.version, reason: REASON });
    await confirm('case.settle', `${caseId}:released`);
    expect((await settle('closed')).status).toBe(403);
    expect((await settle('released')).body.data).toMatchObject({ status: 'settled', outcome: 'released', recorded: true });
    expect([(await s.order())!.status, await s.access()]).toEqual(['paid', ['active']]);
    expect((await settle('released')).status).toBe(409);
  });

  it('a decision on a refund request and its audit row carry one person and one time', async () => {
    const s = await sale();
    await s.event('payment.completed');
    const id = crypto.randomUUID();
    await db.prepare(`INSERT INTO refund_requests (id, order_id, user_id, reason) VALUES (?, ?, ?, 'Synthetic request')`).bind(id, (await s.order())!.id, s.userId).run();
    await confirm('refund.decide', `${id}:denied`);
    expect((await call('PATCH', `/admin/refund-requests/${id}/decide`, { decision: 'denied', reason: REASON })).status).toBe(200);
    const row = await one('SELECT decided_by AS person, decided_at AS at, status FROM refund_requests WHERE id = ?', id);
    expect(row).toEqual({ person: owner.uid, at: expect.any(String), status: 'denied' });
    expect(await one(`SELECT user_id AS person, created_at AS at, details ->> 'decision' AS status FROM activity_log WHERE action = 'commerce.refund.decision' AND entity_id = ?`, id)).toEqual(row);
  });

  it('a used confirmation cannot be replayed and two requests at once apply once', async () => {
    const s = await reviewed();
    await confirm('order.status', `${s.id}:paid`);
    const both = (await Promise.all([accept(s.id), accept(s.id)])).map((r) => r.status).sort();
    expect(both[0]).toBe(200);
    expect(both[1]).toBeGreaterThanOrEqual(403);
    expect([await s.access(), await audits('commerce.order.status_change', s.id)]).toEqual([['active'], 1]);
    const { id } = (await one<{ id: string }>('SELECT id FROM entitlements WHERE user_id = ?', s.userId))!;
    await confirm('entitlement.revoke', id);
    expect((await call('DELETE', `/admin/entitlements/${id}`, { reason: REASON })).status).toBe(200);
    expect((await call('DELETE', `/admin/entitlements/${id}`, { reason: REASON })).status).toBeGreaterThanOrEqual(403);
    expect(await s.access()).toEqual(['revoked']);
  });

  it('an expired confirmation is refused, and an invalid request does not use one up', async () => {
    const s = await reviewed();
    await confirm('order.status', `${s.id}:paid`);
    expect((await accept(s.id, { reason: 'short' })).status).toBe(422);
    t.h.tick(5 * 60_000);
    expect((await accept(s.id)).status).toBe(403);
    expect((await s.order())!.status).toBe('review');
  });

  it('nothing is saved when the audit row cannot be written', async () => {
    const s = await reviewed();
    await confirm('order.status', `${s.id}:paid`);
    await db.prepare(`CREATE TRIGGER no_audit BEFORE INSERT ON activity_log WHEN NEW.action = 'commerce.order.status_change'
      BEGIN SELECT RAISE(ABORT, 'synthetic_outage'); END`).run();
    expect((await accept(s.id)).status).toBe(500);
    await db.prepare('DROP TRIGGER no_audit').run();
    expect([(await s.order())!.status, await s.access()]).toEqual(['review', []]);
    // The confirmation was rolled back with the change, so the same one still works.
    expect((await accept(s.id)).status).toBe(200);
  });

  it('the database refuses a confirmation after the owner lost the role', async () => {
    const s = await reviewed();
    await confirm('order.status', `${s.id}:paid`);
    const { operation } = (await one<{ operation: string }>('SELECT operation FROM staff_confirmations WHERE used_at IS NULL ORDER BY issued_at DESC LIMIT 1'))!;
    await expect(db.prepare(`UPDATE staff_confirmations SET target = 'other' WHERE operation = ?`).bind(operation).run()).rejects.toThrow('staff_confirmation');
    await expect(db.batch([
      db.prepare('UPDATE users SET security_version = security_version + 1 WHERE id = ?').bind(owner.uid),
      db.prepare('UPDATE staff_confirmations SET used_at = ? WHERE operation = ?').bind(t.h.now().toISOString(), operation),
    ])).rejects.toThrow('staff_confirmation');
    // And without the receipt of the register it refuses everyone.
    await expect(db.prepare('UPDATE staff_confirmations SET used_at = ? WHERE operation = ?').bind(t.h.now().toISOString(), operation).run()).rejects.toThrow('staff_confirmation');
  });
});

describe('C-5: who may use the staff routes', () => {
  it.each([
    ['without the Access assertion', { 'cf-access-jwt-assertion': null }, 403],
    ['without a session', { cookie: '' }, 403],
    ['without the CSRF token', { 'x-csrf-token': null }, 419],
    ['from another site', { origin: 'https://evil.example' }, 403],
  ])('%s', async (_name, headers, status) => {
    const s = await reviewed();
    const before = await count('activity_log');
    expect((await call('PATCH', `/admin/orders/${s.id}/status`, { status: 'paid', reason: REASON }, { headers })).status).toBe(status);
    expect((await s.order())!.status).toBe('review');
    expect(await count('activity_log')).toBe(before + 1);
  });

  it('a customer session of the owner is no staff session', async () => {
    const customer = await t.login((await t.h.customer()).email);
    expect((await call('GET', '/admin/orders', undefined, { jar: customer.jar })).status).toBe(403);
  });
});

describe('H-3: refused requests cannot use up the database', () => {
  it('stops writing at the limit, marks the last row and keeps the owner signed in', async () => {
    const headers = { cookie: '', 'cf-connecting-ip': '198.51.100.7' };
    const before = await count('activity_log');
    const statuses: number[] = [];
    for (let i = 0; i < DENIAL_LIMITS.subject + 5; i++) statuses.push((await call('GET', '/admin/orders', undefined, { headers })).status);
    expect(statuses.filter((s) => s === 403)).toHaveLength(DENIAL_LIMITS.subject);
    expect(statuses.slice(-5)).toEqual([429, 429, 429, 429, 429]);
    expect(await count('activity_log')).toBe(before + DENIAL_LIMITS.subject);
    expect(await count('activity_log', `json_extract(details, '$.limited') = 1`)).toBe(1);
    expect((await call('GET', '/admin/orders')).status).toBe(200);
  });
});

describe('Products, packages and issues', () => {
  it('a product goes on sale only with recorded rights and a free, active package', async () => {
    const p = await product({ mapped: false });
    await db.prepare(`UPDATE products SET status = 'draft', rights_status = 'unverified' WHERE id = ?`).bind(p.productId).run();
    const map = { packageId: p.packageId, reason: REASON };
    expect((await call('PUT', `/admin/products/${p.productId}/package`, map)).status).toBe(422);
    const rights = { basis: 'own_work', reference: 'Synthetic licence record', delivery: 'tebex' };
    expect((await call('PUT', `/admin/products/${p.productId}/rights`, rights)).status).toBe(403);
    await confirm('rights.verify', `${p.productId}:own_work:tebex`);
    expect((await call('PUT', `/admin/products/${p.productId}/rights`, rights)).status).toBe(200);
    const used = await product();
    expect((await call('PUT', `/admin/products/${p.productId}/package`, { ...map, packageId: used.packageId })).status).toBe(422);
    await confirm('package.map', `${p.productId}:${p.packageId}`);
    expect((await call('PUT', `/admin/products/${p.productId}/package`, map)).status).toBe(200);
    const listed = (await call('GET', '/admin/products')).body.data.find((r: any) => r.id === p.productId);
    expect(listed).toMatchObject({ packageId: p.packageId, rightsStatus: 'verified', delivery: 'tebex' });
    // Nobody can be given a product by hand. There is no such route any more.
    expect((await call('POST', '/admin/entitlements', { userId: owner.uid, productId: p.productId, reason: REASON })).status).toBe(404);
    await confirm('package.map', `${p.productId}:`);
    expect((await call('PUT', `/admin/products/${p.productId}/package`, { packageId: null, reason: REASON })).status).toBe(200);
    expect(await count('product_packages', 'product_id = ?', p.productId)).toBe(0);
  });

  it('a product page is shown only with recorded rights, by its own confirmation, and can be hidden again', async () => {
    const p = await product({ mapped: false });
    await db.prepare(`UPDATE products SET status = 'draft', rights_status = 'unverified', published_at = NULL WHERE id = ?`).bind(p.productId).run();
    await db.prepare('DELETE FROM product_rights WHERE product_id = ?').bind(p.productId).run();
    const path = `/admin/products/${p.productId}/status`;
    const set = (status: string) => call('PUT', path, { status, reason: REASON });
    const state = () => one<{ status: string; published_at: string | null }>('SELECT status, published_at FROM products WHERE id = ?', p.productId);
    expect((await set('published')).status).toBe(422);
    await confirm('rights.verify', `${p.productId}:own_work:tebex`);
    await call('PUT', `/admin/products/${p.productId}/rights`, { basis: 'own_work', reference: 'Synthetic licence record', delivery: 'tebex' });
    expect((await set('published')).status).toBe(403);
    await confirm('product.status', `${p.productId}:draft`);
    expect((await set('published')).status).toBe(403); // a proof for hiding does not publish
    expect((await state())!.status).toBe('draft');
    await confirm('product.status', `${p.productId}:published`);
    expect((await set('published')).status).toBe(200);
    const shown = await state();
    expect(shown).toMatchObject({ status: 'published', published_at: expect.any(String) });
    expect((await set('published')).status).toBe(409);
    expect((await set('archived')).status).toBe(422);
    await confirm('product.status', `${p.productId}:draft`);
    expect((await set('draft')).status).toBe(200);
    expect(await state()).toEqual({ status: 'draft', published_at: shown!.published_at });
    expect(await count('activity_log', `action = 'commerce.product.status' AND entity_id = ?`, p.productId)).toBe(2);
  });

  it('a payment without a buyer goes only to the account that claims it and that the register names', async () => {
    const s = await sale(); const stranger = await sale();
    // Tebex first reports it without the reference, later a lookup names the checkout.
    await s.event('payment.completed', { custom: null });
    const { id } = (await s.order())!;
    expect((await s.order())).toMatchObject({ status: 'review', user_id: null });
    expect((await call('POST', `/admin/orders/${id}/buyer`, { userId: s.userId, reason: REASON })).status).toBe(404);
    expect((await accept(id)).status).toBe(422); // held by its case
    const claim = async (userId: string, proofAt?: string) => (await customerCall({ userId }, 'POST', '/account/cases',
      { transactionId: s.tx, statement: 'Synthetic: I paid for this order' }, proofAt)).body.data;
    const cases = async () => (await call('GET', '/admin/cases')).body.data.filter((c: any) => c.transactionId === s.tx) as any[];
    const detail = async (caseId: string) => (await call('GET', `/admin/cases/${caseId}`)).body.data;
    const link = async (caseId: string, userId: string) => call('POST', `/admin/cases/${caseId}/link`, { userId, evidence: (await detail(caseId)).version, reason: REASON });
    const settle = async (caseId: string, outcome: string) => {
      await confirm('case.settle', `${caseId}:${outcome}`);
      return call('POST', `/admin/cases/${caseId}/settle`, { outcome, evidence: (await detail(caseId)).version, reason: REASON });
    };
    const theirs = await claim(stranger.userId, new Date().toISOString());
    const mine = await claim(s.userId, new Date().toISOString());
    expect(Object.keys(theirs)).toEqual(Object.keys(mine)); // both hear the same
    const byReference = async (reference: string) => (await cases()).find((c) => c.reference === reference)!.id as string;
    const [theirCase, myCase] = [await byReference(theirs.reference), await byReference(mine.reference)];
    const problem = async (caseId: string, userId: string) => (await link(caseId, userId)).body.error.message as string;
    expect(await problem(myCase, s.userId)).toMatch(/Another account claims/);
    expect((await settle(theirCase, 'closed')).status).toBe(200);
    expect(await problem(myCase, stranger.userId)).toMatch(/has not claimed/);
    expect(await problem(myCase, s.userId)).toMatch(/names one checkout/);
    expect(await count('orders', 'id = ? AND user_id IS NULL', id)).toBe(1);

    // A later signed report that names the checkout does not decide it alone either.
    await s.event('payment.completed');
    expect((await s.order())!.user_id).toBeNull();
    expect((await settle((await cases()).find((c) => c.id !== myCase)!.id, 'released')).body.error.message).toMatch(/Nobody is proved/);
  });

  it('a lost order comes back to its buyer step by step, and only after every proof', async () => {
    const s = await sale();
    const id = crypto.randomUUID();
    // The state after a loss: the checkout is gone too, so the payment comes back held and without a buyer.
    await db.prepare('DELETE FROM checkouts WHERE id = ?').bind(s.checkoutId).run();
    await db.batch(caseStatements(db, { subject: `payment:${s.tx}`, transactionId: s.tx, nextAction: 'Synthetic case', source: 'check', actor: 'operator', hold: true,
      items: [{ code: 'order_missing', entity: 'payment', entityId: s.tx, detail: id }] }, new Date().toISOString()));
    await s.event('payment.completed');
    const order = (await s.order())!;
    expect(order).toMatchObject({ status: 'review', user_id: null });
    await customerCall({ userId: s.userId }, 'POST', '/account/cases', { transactionId: s.tx, statement: 'Synthetic: I paid for this order' }, new Date().toISOString());
    const cases = (await call('GET', '/admin/cases')).body.data.filter((c: any) => c.transactionId === s.tx) as any[];
    const mine = cases.find((c) => c.claimed)!.id as string; const payment = cases.find((c) => !c.claimed)!.id as string;
    const version = async (caseId: string) => (await call('GET', `/admin/cases/${caseId}`)).body.data.version as string;
    await confirm('case.link', `${mine}:${s.userId}`);
    expect((await call('POST', `/admin/cases/${mine}/link`, { userId: s.userId, evidence: await version(mine), reason: REASON })).body.data).toEqual({ id: mine, orderId: order.id, recorded: true });
    expect([(await s.order())!.user_id, await s.access()]).toEqual([s.userId, []]);
    expect((await accept(order.id)).status).toBe(422);
    for (const caseId of [mine, payment]) {
      await confirm('case.settle', `${caseId}:released`);
      expect((await call('POST', `/admin/cases/${caseId}/settle`, { outcome: 'released', evidence: await version(caseId), reason: REASON })).status).toBe(200);
    }
    expect(await s.access()).toEqual([]);
    await confirm('order.status', `${order.id}:paid`);
    expect((await accept(order.id)).status).toBe(200);
    expect(await s.access()).toEqual(['active']);
  });

  it('settles an issue once and keeps it settled', async () => {
    const s = await reviewed();
    const issue = (await call('GET', `/admin/orders/${s.id}`)).body.data.issues[0];
    expect((await call('GET', '/admin/issues')).body.data.map((i: any) => i.id)).toContain(issue.id);
    await confirm('issue.resolve', issue.id);
    expect((await call('POST', `/admin/issues/${issue.id}/resolve`, { reason: REASON })).status).toBe(200);
    expect((await call('POST', `/admin/issues/${issue.id}/resolve`, { reason: REASON })).status).toBe(409);
    await expect(db.prepare(`UPDATE commerce_issues SET status = 'open' WHERE id = ?`).bind(issue.id).run()).rejects.toThrow('commerce_issue_closed');
  });

  it('looks a payment up in Tebex and applies it like its webhook', async () => {
    const s = await sale();
    const tebex = stubTebex({ [`GET /api/payments/${s.tx}`]: () => s.subject() });
    try {
      await confirm('order.reconcile', s.tx);
      const res = await call('POST', '/admin/orders/reconcile', { transactionId: s.tx, reason: REASON }, { env: liveEnv });
      expect(res.body.data).toMatchObject({ result: 'updated', order: { status: 'paid' } });
      expect(tebex.calls).toEqual([{ method: 'GET', path: `/api/payments/${s.tx}?type=txn_id`, auth: 'Basic ' + btoa('project-1:synthetic-private-key'), body: null }]);
    } finally {
      tebex.restore();
    }
    expect(await s.access()).toEqual(['active']);
    expect(await audits('commerce.order.reconcile', s.tx)).toBe(1);
  });

  it('decides a refund request once and leaves the money to Tebex', async () => {
    const s = await sale(); await s.event('payment.completed');
    const id = crypto.randomUUID();
    await db.prepare(`INSERT INTO refund_requests (id, order_id, user_id, reason) VALUES (?, ?, ?, 'Synthetic request')`).bind(id, (await s.order())!.id, s.userId).run();
    await confirm('refund.decide', `${id}:denied`);
    expect((await call('PATCH', `/admin/refund-requests/${id}/decide`, { decision: 'approved', reason: REASON })).status).toBe(403);
    expect((await call('PATCH', `/admin/refund-requests/${id}/decide`, { decision: 'denied', reason: REASON })).status).toBe(200);
    expect((await call('PATCH', `/admin/refund-requests/${id}/decide`, { decision: 'approved', reason: REASON })).status).toBe(409);
    expect((await s.order())!.status).toBe('paid');
  });
});

/** A small store with a history, run by the real staff routes, passkeys and register, and its way through a loss. */
import { expect } from 'vitest';
import { createApp } from '../../../src/app';
import type { RecoveryInput } from '../../../src/domain/recovery-check';
import type { IdentityRuntime } from '../../../src/identity/runtime';
import { createCommerceSessionResolver } from '../../../src/lib/commerce-auth';
import { closeForRecovery } from '../../../src/lib/commerce-recovery';
import { readEntries, registerAccounts, registered } from '../../../src/lib/decision-register';
import { BINDING_COOKIE, SESSION_COOKIE } from '../../../src/lib/session-cookie';
import { commerceRoutes } from '../../../src/routes/store-commerce';
import { mockEnv, one, register, sale } from './commerce-data';
import { evidenceOf, REASON } from './commerce-fixtures';
import { count, db, registerDb } from './identity-fixtures';
import { customerCall, report, send, type Event, type Sale } from './recovery-fixtures';
import { staffHarness } from './staff-harness';

const ORIGIN = 'https://staff.example.invalid';
export const STORE = 'development:mock';

export async function recoveryLab() {
  const t = await staffHarness();
  const owner = await t.owner();
  let browser = await t.active(owner);
  const app = () => {
    const runtime = { environment: 'development', origin: ORIGIN, db, keys: t.h.keys, clock: t.h.now } as unknown as IdentityRuntime;
    return createApp({ register: (a) => a.route('/api/v2', commerceRoutes(createCommerceSessionResolver(() => runtime, () => runtime,
      () => ({ environment: 'development', access: t.access.policy })))) });
  };
  /** One request of the owner. `epoch`: what the deployed Worker uses. */
  async function call(method: string, path: string, body?: object, over: { epoch?: string; env?: object } = {}) {
    t.h.tick(1);
    const { jar } = browser;
    const res = await app().fetch(new Request(`${ORIGIN}/api/v2${path}`, {
      method, ...(body ? { body: JSON.stringify(body) } : {}),
      headers: {
        'content-type': 'application/json', origin: ORIGIN, 'x-csrf-token': jar.csrf, 'cf-connecting-ip': '203.0.113.9',
        'cf-access-jwt-assertion': await t.access.assertion(t.h.now().getTime()), cookie: `${SESSION_COOKIE}=${jar.token}; ${BINDING_COOKIE}=${jar.browser}`,
      },
    }), { ...mockEnv, ...(over.epoch ? { COMMERCE_DATA_EPOCH: over.epoch } : {}), ...over.env });
    return { status: res.status, body: await res.json<any>() };
  }
  async function confirm(action: string, target: string) {
    expect(await browser.ok(await browser.signed(action, owner.first, target))).toMatchObject({ confirmed: true });
  }
  async function staff(action: string, target: string, method: string, path: string, body: object, over?: Parameters<typeof call>[3]) {
    await confirm(action, target);
    const res = await call(method, path, { reason: REASON, ...body }, over);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    return res.body.data;
  }
  /** Sessions end in a recovery, so the owner signs in again with both factors. */
  const signInAgain = async () => { t.h.tick(60_000); browser = await t.active(owner); };

  const events: Event[] = [];
  const sales: Sale[] = [];
  /** Mapped through the real route, so the register knows the product of every sale. */
  async function sold(options: Parameters<typeof sale>[0] = {}) {
    const s = await sale(options);
    const operation = crypto.randomUUID();
    await registered(db, register(), { operation, action: 'package.map', actor: owner.uid, refs: { product: s.productId, from: null, package: s.packageId } }, (receipt, seq, at) => db.batch([
      receipt, db.prepare(`INSERT INTO activity_log (id, user_id, actor_type, action, entity_type, entity_id, details, created_at) VALUES (?, ?, 'admin', 'commerce.package.map', 'product', ?, ?, ?)`)
        .bind(crypto.randomUUID(), owner.uid, s.productId, JSON.stringify({ confirmation: operation, receipt: seq }), at)]));
    sales.push(s);
    return s;
  }
  async function tell(s: Sale, type: string, over: object = {}, date?: string) {
    const event = report(s, type, over, date);
    events.push(event);
    await send(event);
    return event;
  }
  const idOf = async (s: Sale) => (await s.order())!.id;
  async function ask(s: Sale) {
    const res = await customerCall(s, 'POST', `/account/orders/${await idOf(s)}/refund`, { reason: 'Synthetic refund reason' });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return (await one<{ id: string }>('SELECT id FROM refund_requests WHERE order_id = ?', await idOf(s)))!.id;
  }
  const decide = (request: string, decision: string) => staff('refund.decide', `${request}:${decision}`, 'PATCH', `/admin/refund-requests/${request}/decide`, { decision });
  const revoke = async (s: Sale) => {
    const id = (await one<{ id: string }>('SELECT id FROM entitlements WHERE user_id = ? AND product_id = ?', s.userId, s.productId))!.id;
    return staff('entitlement.revoke', id, 'DELETE', `/admin/entitlements/${id}`, {});
  };
  const pause = async (s: Sale) => staff('order.pause', await idOf(s), 'POST', `/admin/orders/${await idOf(s)}/pause`, {});
  const accept = async (s: Sale) => staff('order.status', `${await idOf(s)}:paid`, 'PATCH', `/admin/orders/${await idOf(s)}/status`, { status: 'paid', evidence: await evidenceOf(await idOf(s)) });

  /** The payment list of Tebex: the last state of every payment it was asked about. */
  const payments = () => {
    const last = new Map<string, unknown>();
    const STATE: Record<string, number> = { 'payment.completed': 1, 'payment.refunded': 2, 'payment.dispute.opened': 3, 'payment.dispute.lost': 3, 'payment.dispute.won': 1 };
    for (const e of events) {
      const s = sales.find((x) => (e.subject as { transaction_id: string }).transaction_id === x.tx)!;
      const part = e.type === 'payment.refunded' && (e.subject as { price: { amount: string } }).price.amount !== (s.subject().price).amount;
      last.set(s.tx, s.subject({ status: { id: part ? 1 : STATE[e.type] ?? 1 } }));
    }
    return [...last.values()];
  };
  /** Everything from outside the database, complete and honest. */
  async function outside(epoch: string, cutoff = new Date().toISOString()): Promise<RecoveryInput> {
    const entries = await readEntries(registerDb);
    const last = entries.at(-1)?.seq ?? 0;
    const list = payments();
    return {
      meta: { store: STORE, environment: 'development', revision: 'synthetic', epoch, cutoff, wayBack: 'Synthetic restore of a copy', rollback: 'Synthetic copy of the closed database',
        closure: { at: cutoff, lastSeq: last, witness: 'Synthetic witness' } },
      register: entries,
      copies: ['Synthetic Person A', 'Synthetic Person B'].map((holder) => ({ holder, throughSeq: last, matches: true })),
      provider: { from: '2020-01-01T00:00:00.000Z', to: cutoff, pages: [list.length], pageCount: 1, total: list.length, payments: list,
        events: events.map((e) => ({ id: e.eventId, type: e.type, date: typeof e.date === 'string' ? e.date : null, subject: e.subject })), eventTotal: events.length },
      accounts: { through: cutoff, source: 'Synthetic list', states: [], owners: [owner.uid] },
    };
  }
  /** A Worker with the new epoch is deployed, refuses this database, and commerce is closed in it. */
  async function close(epoch: string) {
    expect((await call('GET', '/admin/orders', undefined, { epoch })).status).toBe(503);
    await closeForRecovery(db, epoch);
  }

  /** One sale of each kind. Everything goes through the routes and events a real store would use. */
  async function history() {
    const paid = await sold(); await tell(paid, 'payment.completed');
    const second = await sold({ userId: paid.userId }); await tell(second, 'payment.completed');
    const asked = await sold(); await tell(asked, 'payment.completed');
    const requests = { asked: await ask(asked), denied: '', approved: '' };
    const denied = await sold(); await tell(denied, 'payment.completed');
    requests.denied = await ask(denied); await decide(requests.denied, 'denied');
    const refunded = await sold(); await tell(refunded, 'payment.completed');
    requests.approved = await ask(refunded); await decide(requests.approved, 'approved');
    await tell(refunded, 'payment.refunded', {}, '2026-12-05T10:00:00Z');
    const revoked = await sold(); await tell(revoked, 'payment.completed'); await revoke(revoked);
    const lost = await sold(); await tell(lost, 'payment.completed');
    await tell(lost, 'payment.dispute.opened', {}, '2026-12-03T10:00:00Z'); await tell(lost, 'payment.dispute.lost', {}, '2026-12-04T10:00:00Z');
    const won = await sold(); await tell(won, 'payment.completed');
    await tell(won, 'payment.dispute.opened', {}, '2026-12-03T10:00:00Z'); await tell(won, 'payment.dispute.won', {}, '2026-12-04T10:00:00Z');
    const accepted = await sold(); await tell(accepted, 'payment.completed', { price: { amount: '9.99', currency: 'USD' } });
    const partly = await sold(); await tell(partly, 'payment.completed');
    await tell(partly, 'payment.refunded', { price: { amount: '3.00', currency: 'USD' }, price_paid: { amount: '3.00', currency: 'USD' } }, '2026-12-05T10:00:00Z');
    await accept(partly);
    const paused = await sold(); await tell(paused, 'payment.completed'); await pause(paused);
    const blocked = (await sold()).userId;
    await db.prepare(`UPDATE users SET status = 'suspended' WHERE id = ?`).bind(blocked).run();
    await registerAccounts(db, register());
    return { paid, second, asked, denied, refunded, revoked, lost, won, accepted, partly, paused, blocked, requests };
  }
  return { t, owner, call, confirm, staff, signInAgain, sold, tell, ask, decide, revoke, pause, accept, idOf, outside, close, history, events, sales };
}
export type Lab = Awaited<ReturnType<typeof recoveryLab>>;
export const codesOf = async (s: Sale) => (await db.prepare(`SELECT DISTINCT i.code FROM case_items i JOIN recovery_cases c ON c.id = i.case_id WHERE c.transaction_id = ? AND c.status = 'open' ORDER BY 1`)
  .bind(s.tx).all<{ code: string }>()).results.map((r) => r.code);
export const usable = (s: Sale) => count('usable_access', 'user_id = ? AND product_id = ?', s.userId, s.productId);

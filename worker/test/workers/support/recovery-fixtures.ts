/** One sale through a loss: reports of Tebex, the older copy, lookups, staff and mail. */
import { expect } from 'vitest';
import { createApp } from '../../../src/app';
import { sendOrderNotices } from '../../../src/identity/notices';
import type { IdentityRuntime } from '../../../src/identity/runtime';
import { parseCommerceConfig } from '../../../src/lib/commerce-config';
import { reconcilePayment } from '../../../src/lib/commerce-reconcile';
import { recordPaymentEvent } from '../../../src/lib/commerce-store';
import { createLogger } from '../../../src/lib/logger';
import { createCaptureMailer, type MailMessage, type MockScript } from '../../../src/lib/mailer';
import { createTebexClient } from '../../../src/lib/tebex-headless';
import { commerceRoutes } from '../../../src/routes/store-commerce';
import { liveEnv, mockEnv, one, stubTebex, usd, type sale } from './commerce-data';
import { customer, evidenceOf, ORIGIN, owner, REASON, writeHeaders } from './commerce-fixtures';
import { db, testKeys } from './identity-fixtures';

export type Sale = Awaited<ReturnType<typeof sale>>;
export type Event = Parameters<typeof recordPaymentEvent>[1];
export const DAY = { paid: '2026-12-02T10:00:00Z', opened: '2026-12-03T10:00:00Z', won: '2026-12-04T10:00:00Z' };

/** One report of Tebex with a fixed ID and date, so a replay is the identical event. */
export const report = (s: Sale, type: string, over: object = {}, date = DAY.paid): Event =>
  ({ eventId: `evt-${crypto.randomUUID()}`, type, payloadHash: 'a'.repeat(64), subject: s.subject(over), date });
export const send = async (...events: Event[]) => { for (const e of events) await recordPaymentEvent(db, e); };

/** Leaves what a backup from before these payments holds: the accounts and their checkouts. */
export async function forget(s: Sale, ...events: Event[]) {
  const id = (await s.order())!.id;
  const lines = `(SELECT id FROM order_lines WHERE order_id = ?1)`;
  await db.batch([
    db.prepare(`DELETE FROM entitlements WHERE order_line_id IN ${lines}`).bind(id),
    ...['refund_requests', 'order_lines', 'order_disputes', 'order_evidence', 'commerce_issues'].map((t) => db.prepare(`DELETE FROM ${t} WHERE order_id = ?`).bind(id)),
    db.prepare(`DELETE FROM mail_deliveries WHERE id IN (SELECT id FROM email_outbox WHERE substr(dedupe_key, length(template) + 2, 36) = ?)`).bind(id),
    db.prepare(`DELETE FROM email_outbox WHERE substr(dedupe_key, length(template) + 2, 36) = ?`).bind(id),
    db.prepare(`DELETE FROM commerce_checks WHERE ref = ?`).bind(id),
    db.prepare('DELETE FROM orders WHERE id = ?').bind(id),
    db.prepare(`DELETE FROM webhook_events WHERE event_id IN (SELECT value FROM json_each(?1)) OR substr(event_id, 1, length(?2)) = ?2`)
      .bind(JSON.stringify(events.map((e) => e.eventId)), `reconcile:${s.tx}:`),
    db.prepare(`UPDATE checkouts SET status = 'redirected' WHERE id = ?`).bind(s.checkoutId),
  ]);
  expect(await s.order()).toBeNull();
}

export async function lookup(s: Sale, over: object = {}) {
  const tebex = stubTebex({ 'GET /api/payments/': () => s.subject(over) });
  try { return await reconcilePayment(db, createTebexClient(parseCommerceConfig(liveEnv)!), s.tx); } finally { tebex.restore(); }
}

export const openIssues = async (s: Sale) => (await db.prepare(`SELECT kind FROM commerce_issues WHERE transaction_id = ? AND status = 'open' ORDER BY kind`)
  .bind(s.tx).all<{ kind: string }>()).results.map((r) => r.kind);
export const status = async (s: Sale) => (await s.order())!.status;
export const access = async (s: Sale) => (await db.prepare('SELECT id, status FROM entitlements WHERE user_id = ? AND product_id = ? ORDER BY id')
  .bind(s.userId, s.productId).all<{ id: string; status: string }>()).results;

export const log = createLogger({ level: 'error', base: {} });
export const rule = { windowSeconds: 86_400, cap: 1000 };
export const keys = testKeys();
export async function runtime(script?: () => MockScript, limits: object = {}) {
  const mailer = createCaptureMailer({ origin: ORIGIN, ...(script ? { script } : {}) });
  const rt = { db, keys: await keys, environment: 'development', clock: () => new Date(), mailer, limits: { mail: [rule], emailTarget: [rule], ...limits } } as unknown as IdentityRuntime;
  return { rt, mailer };
}
/** Runs the mail job three times, as the scheduler would. */
export async function deliver(script?: () => MockScript): Promise<MailMessage[]> {
  const { rt, mailer } = await runtime(script);
  for (let i = 0; i < 3; i += 1) await sendOrderNotices(rt, log);
  return mailer.drain();
}
export const templates = (mail: MailMessage[]) => mail.map((m) => m.template);

export async function accept(s: Sale) {
  const { id } = (await s.order())!;
  return call('owner', 'PATCH', `/admin/orders/${id}/status`, { status: 'paid', reason: REASON, evidence: await evidenceOf(id) });
}
export const mayDownload = async (s: Sale) => {
  const app = createApp({ register: (a) => a.route('/api/v2', commerceRoutes(async () => customer(s.userId))) });
  return (await app.fetch(new Request(`${ORIGIN}/api/v2/account/products/${s.slug}/access`), mockEnv)).status;
};

export const PART = { price: usd(300), price_paid: usd(300) };
const asUser = (session: Parameters<typeof commerceRoutes>[0]) => createApp({ register: (a) => a.route('/api/v2', commerceRoutes(session)) });
/** One request as the owner, or as a customer. `during` runs after the state was read and the action was confirmed, before it is saved. */
export async function call(as: 'owner' | Sale, method: string, path: string, body?: object, during?: () => Promise<unknown>) {
  const session = as === 'owner' ? owner(crypto.randomUUID()) : customer(as.userId);
  if (as === 'owner') session.userId = (await one<{ id: string }>(`SELECT id FROM users WHERE status = 'active' LIMIT 1`))!.id;
  const confirm = session.confirmStaffAction;
  if (during) session.confirmStaffAction = async (...args) => { const done = await confirm!(...args); await during(); return done; };
  const res = await asUser(async () => session).fetch(new Request(`${ORIGIN}/api/v2${path}`, {
    method, headers: await writeHeaders(), ...(body ? { body: JSON.stringify(body) } : {}),
  }), { ...mockEnv, SITE_ORIGIN: ORIGIN });
  return { status: res.status, body: await res.json<any>() };
}

/** One request of a customer who signed in at `proofAt`, to a Worker with this epoch. */
export async function customerCall(who: { userId: string }, method: string, path: string, body?: object, proofAt?: string, epoch?: string) {
  const res = await asUser(async () => customer(who.userId, proofAt)).fetch(new Request(`${ORIGIN}/api/v2${path}`, {
    method, headers: await writeHeaders(), ...(body ? { body: JSON.stringify(body) } : {}),
  }), { ...mockEnv, SITE_ORIGIN: ORIGIN, ...(epoch ? { COMMERCE_DATA_EPOCH: epoch } : {}) });
  return { status: res.status, body: await res.json<any>() };
}

/**
 * Asks Tebex what it knows and feeds the answer through the same guarded writer as the webhooks.
 * It repairs what a lost webhook leaves behind: an order without its refund, a paid basket without
 * an order. Nothing here grants access on its own judgement, and nothing here writes to Tebex.
 *
 * Payment status IDs: https://docs.tebex.io/developers/webhooks/overview
 */
import { paymentFacts, PAYMENT_STATUS, paymentSubject } from '../domain/payment-check';
import { issueStatement, recordPaymentEvent } from './commerce-store';
import type { TebexClient } from './tebex-headless';

/** The site event that says the same as a payment status. Every other status changes nothing. */
const EVENT_OF_STATUS: Readonly<Record<number, string>> = {
  [PAYMENT_STATUS.complete]: 'payment.completed',
  [PAYMENT_STATUS.refund]: 'payment.refunded',
  // "Chargeback" covers open and lost disputes. Access stops now; a person or a webhook decides the end.
  [PAYMENT_STATUS.chargeback]: 'payment.dispute.opened',
  [PAYMENT_STATUS.declined]: 'payment.declined',
};

export type ReconcileResult = 'updated' | 'unchanged' | 'pending' | 'not_found' | 'needs_review';

async function sha256Hex(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const readOrder = (db: D1Database, transactionId: string) =>
  db.prepare('SELECT id, status, last_event_at AS at FROM orders WHERE transaction_id = ?').bind(transactionId)
    .first<{ id: string; status: string; at: string }>();

/** What the answer says that matters here. */
function facts(subject: unknown) {
  const payment = paymentSubject.safeParse(subject);
  return payment.success ? paymentFacts(payment.data) : 'unreadable';
}

/**
 * Reads one payment and applies it. The same answer about the same state of the order is one event,
 * so repeating is safe. A refund answer is one event whatever the state: a dispute in between does not
 * make it new.
 *
 * Tebex does not document what a payment shows after a dispute was won or after a partial refund. So
 * an old answer may return on an order that is already settled. Such an answer never takes the access
 * away again, and a new signed event still applies. The writer decides that, together with the state it
 * changes (commerce-store.ts), so nothing can come in between.
 */
export async function reconcilePayment(
  db: D1Database, tebex: TebexClient, transactionId: string, clock: () => Date = () => new Date(),
): Promise<ReconcileResult> {
  const payment = await tebex.findPayment(transactionId);
  const before = await readOrder(db, transactionId);
  const note = (text: string) => issueStatement(db, 'reconcile_mismatch', transactionId, before?.id ?? null, text).run();
  if (!payment) {
    if (before) await note('Tebex does not know this payment');
    return 'not_found';
  }
  if (payment.status === PAYMENT_STATUS.pending) {
    if (!before) return 'pending';
    await note('Tebex reports a pending payment for an existing order');
    return 'needs_review';
  }
  const evidence = facts(payment.subject);
  if (evidence === 'unreadable') {
    await note('Tebex returned unreadable payment evidence');
    return 'needs_review';
  }
  const type = EVENT_OF_STATUS[payment.status];
  if (!type) {
    await note(payment.status === PAYMENT_STATUS.refundPending ? 'A refund is in progress at Tebex' : `Unknown payment status ${payment.status}`);
    return 'needs_review';
  }
  const payloadHash = await sha256Hex(JSON.stringify([type === 'payment.refunded' ? null : before, evidence]));
  const eventId = `reconcile:${transactionId}:${payment.status}:${payloadHash.slice(0, 32)}`;
  await recordPaymentEvent(db, {
    eventId, type, payloadHash, subject: payment.subject, lookup: true,
    // The lookup observes a chargeback at this instant. Only a strictly later signed win can settle it.
    ...(type === 'payment.dispute.opened' ? { date: clock().toISOString() } : {}),
  }, clock);
  const after = await readOrder(db, transactionId);
  if (type === 'payment.completed' && after && ['disputed', 'refunded', 'charged_back'].includes(after.status)) {
    // Perhaps the dispute was won. Only Tebex's own dispute event reopens access.
    await note(`Tebex reports this payment as complete, here it is ${after.status}`);
    return 'needs_review';
  }
  if (type === 'payment.declined' && after && ['paid', 'disputed'].includes(after.status)) {
    await note(`Tebex reports this payment as declined, here it is ${after.status}`);
    return 'needs_review';
  }
  if (type === 'payment.refunded' && after && !['refunded', 'charged_back'].includes(after.status)) return 'needs_review';
  if (type === 'payment.dispute.opened' && after && ['paid', 'review'].includes(after.status)) return 'needs_review';
  if (await db.prepare(`SELECT 1 FROM commerce_issues WHERE transaction_id = ? AND status = 'open' AND kind IN ('payment_changed', 'refund_unclear', 'validation_mismatch', 'unmatched_payment')`)
    .bind(transactionId).first()) return 'needs_review';
  if (payment.status === PAYMENT_STATUS.chargeback && before?.status !== 'charged_back') await note('Tebex reports a chargeback. Check whether the dispute is open or lost');
  return after?.status === before?.status ? 'unchanged' : 'updated';
}

const checkedStatement = (db: D1Database, kind: 'order' | 'checkout', ref: string, at: string, result: string) => db.prepare(
  `INSERT INTO commerce_checks (kind, ref, checked_at, result) VALUES (?, ?, ?, ?)
   ON CONFLICT (kind, ref) DO UPDATE SET checked_at = excluded.checked_at, result = excluded.result`,
).bind(kind, ref, at, result);

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (now: Date, ms: number) => new Date(now.getTime() - ms).toISOString();

export interface ReconcileReport { orders: number; checkouts: number; failed: number }

/**
 * One small page per run, the longest unchecked first. Open questions (review, disputed) come back
 * every 6 hours, paid orders every 7 days for 180 days, which covers late refunds and chargebacks.
 */
export async function reconcileOrders(db: D1Database, tebex: TebexClient, now: Date, limit: number): Promise<ReconcileReport> {
  const { results } = await db.prepare(
    `SELECT o.transaction_id AS tx FROM orders o LEFT JOIN commerce_checks c ON c.kind = 'order' AND c.ref = o.id
     WHERE (o.status IN ('review', 'disputed') AND COALESCE(c.checked_at, '') < ?1)
        OR (o.status = 'paid' AND o.created_at > ?3 AND COALESCE(c.checked_at, o.created_at) < ?2)
     ORDER BY COALESCE(c.checked_at, ''), o.created_at LIMIT ?4`,
  ).bind(ago(now, 6 * HOUR), ago(now, 7 * DAY), ago(now, 180 * DAY), limit).all<{ tx: string }>();
  let failed = 0;
  for (const { tx } of results) {
    let result: string;
    try {
      result = await reconcilePayment(db, tebex, tx, () => now);
    } catch {
      // The provider's error text stays out of the database. The order is asked about again later.
      result = 'failed';
      failed += 1;
    }
    const order = await readOrder(db, tx);
    if (order) await checkedStatement(db, 'order', order.id, now.toISOString(), result).run();
  }
  return { orders: results.length, checkouts: 0, failed };
}

/**
 * Baskets that ran out without an order, or with a declined attempt only. A paid one means the
 * webhook is missing: it becomes an issue with what a person needs to find the payment. An unpaid one
 * is closed. A later webhook still settles a closed checkout.
 */
export async function reconcileCheckouts(db: D1Database, tebex: TebexClient, now: Date, limit: number): Promise<ReconcileReport> {
  const at = now.toISOString();
  await db.prepare(`UPDATE checkouts SET status = 'expired', updated_at = ?1 WHERE expires_at <= ?1 AND (status = 'open'
    OR (status = 'redirected' AND expires_at <= ?2))`).bind(at, ago(now, 7 * DAY)).run();
  const { results } = await db.prepare(
    `SELECT h.id, h.order_ref AS orderRef, h.basket_ident AS basket FROM checkouts h
     LEFT JOIN commerce_checks c ON c.kind = 'checkout' AND c.ref = h.id
     WHERE h.status = 'redirected' AND h.expires_at <= ?1 AND h.basket_ident IS NOT NULL
       AND COALESCE(c.checked_at, '') < ?2 AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.checkout_id = h.id AND o.status <> 'declined')
     ORDER BY COALESCE(c.checked_at, ''), h.expires_at LIMIT ?3`,
  ).bind(at, ago(now, 6 * HOUR), limit).all<{ id: string; orderRef: string; basket: string }>();
  let failed = 0;
  for (const row of results) {
    try {
      const { complete } = await tebex.getBasket(row.basket);
      await db.batch([
        checkedStatement(db, 'checkout', row.id, at, complete ? 'paid_without_order' : 'unpaid'),
        complete
          ? issueStatement(db, 'payment_missing', null, null, `Basket ${row.basket} is paid, but no payment event arrived. Order reference ${row.orderRef}`)
          : db.prepare(`UPDATE checkouts SET status = 'expired', updated_at = ? WHERE id = ? AND status = 'redirected'`).bind(at, row.id),
      ]);
    } catch {
      failed += 1;
      await checkedStatement(db, 'checkout', row.id, at, 'failed').run();
    }
  }
  return { orders: 0, checkouts: results.length, failed };
}

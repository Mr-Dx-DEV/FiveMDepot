/**
 * The only writer of order state from payment evidence (PHASE5_COMMERCE_ARCHITECTURE §6 and §8).
 *
 * Each event is one db.batch(): event row, order transition, lines, entitlements, outbox and issues
 * commit together or not at all. State is read first, so the batch repeats every precondition with
 * commerce_assert. If another event got there first, the batch aborts and is planned again.
 *
 * Tebex promises no order of events. The same events must therefore end in the same state however
 * they arrive: closed orders stay closed, and the dates of dispute events decide which one is newer.
 */
import { isTerminal, nextStatus, type OrderStatus, type PaymentEvidence } from '../domain/orders';
import { caseStatements } from './commerce-cases';
import { samePayment, orderRefOf, paidAmount, paymentFacts, type PaymentFacts, parseQuote, paymentIssues, paymentSubject, type PaymentSubject } from '../domain/payment-check';

const EVIDENCE = {
  'payment.completed': 'completed',
  'payment.declined': 'declined',
  'payment.refunded': 'refunded',
  'payment.dispute.opened': 'dispute_opened',
  'payment.dispute.won': 'dispute_won',
  'payment.dispute.lost': 'dispute_lost',
  // No documented outcome. Recorded for a person to check, changes nothing.
  'payment.dispute.closed': 'dispute_closed',
} as const;

export interface SignedEvent {
  eventId: string;
  type: string;
  /** SHA-256 hex of the raw body. */
  payloadHash: string;
  subject: unknown;
  /** When Tebex made the event. An ambiguous date cannot establish a later win. */
  date?: unknown;
  /** The answer to our own question (commerce-reconcile.ts), not a new event of Tebex. */
  lookup?: boolean;
}
export type EventResult = 'processed' | 'ignored' | 'duplicate' | 'conflict';

interface OrderRow {
  id: string; status: OrderStatus; user_id: string | null; checkout_id: string | null; currency: string; total_minor: number;
  last_op: string; lines: number; grants: number; revision: number | null; completion: string | null;
  pending_refunds: string | null; refund_hold: number | null; counted_refunds: string | null; accepted_refunds: string | null; undated_open: number | null; opened_at: string | null; won_at: string | null;
}
interface Attribution { checkoutId: string; userId: string; lines: string; userActive: number; otherPayments: number }

const MAX_ATTEMPTS = 5;
/** The database refused the batch because state changed after it was read. Nothing was written. */
export const isRace = (error: unknown) =>
  /commerce_state_changed|staff_confirmation|UNIQUE constraint failed|order_status_terminal|order_attribution_fixed|entitlement_order_state|commerce_issue_closed|commerce_held/.test(String(error));

/** Open issue for a person. At most one open issue per kind, transaction and note. */
export function issueStatement(
  db: D1Database, kind: string, transactionId: string | null, orderId: string | null, note: string,
): D1PreparedStatement {
  return db.prepare(
    `INSERT INTO commerce_issues (id, kind, order_id, transaction_id, status, note)
     SELECT ?1, ?2, ?3, ?4, 'open', ?5
     WHERE NOT EXISTS (SELECT 1 FROM commerce_issues WHERE kind = ?2 AND transaction_id IS ?4 AND status = 'open' AND note = ?5)`,
  ).bind(crypto.randomUUID(), kind, orderId, transactionId, note.slice(0, 2000));
}

/**
 * Queues the email about the status an order just got, whichever evidence or decision caused it.
 * A confirmation, a refund and a chargeback are told once per order, the others once per change.
 * `reopened`: the buyer had these products before. sendOrderNotices reads the order ID from the key
 * and checks the facts again before it sends anything.
 */
export function orderNoticeStatement(
  db: D1Database, order: { id: string; userId: string; status: Exclude<OrderStatus, 'declined'>; reopened: boolean }, at: string,
): D1PreparedStatement {
  const template = {
    paid: order.reopened ? 'order_restored' : 'order_confirmation', review: 'order_review', disputed: 'order_disputed',
    refunded: 'order_refunded', charged_back: 'order_charged_back',
  }[order.status];
  const once = ['order_confirmation', 'order_refunded', 'order_charged_back'].includes(template);
  return db.prepare(
    `INSERT INTO email_outbox (id, dedupe_key, template, user_id, status) VALUES (?, ?, ?, ?, 'pending')
     ON CONFLICT (dedupe_key) DO NOTHING`,
  ).bind(crypto.randomUUID(), `${template}:${order.id}${once ? '' : `:${at}:${crypto.randomUUID()}`}`, template, order.userId);
}

/**
 * What an owner sees of the evidence of order `o`, as one value: it differs after every payment event
 * and every new issue, case or change of the buyer's account. None of them is ever deleted.
 */
export const EVIDENCE_VERSION = '(SELECT v.version FROM order_evidence_version v WHERE v.order_id = o.id)';

/** Aborts the batch it is part of unless the predicate holds. The predicate is always a constant. */
export function assertStatement(db: D1Database, predicate: string, ...args: unknown[]): D1PreparedStatement {
  return db.prepare(`INSERT INTO commerce_assert (ok) SELECT 0 WHERE NOT (${predicate})`).bind(...args);
}

export async function recordPaymentEvent(db: D1Database, event: SignedEvent, clock: () => Date = () => new Date()): Promise<EventResult> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await recordOnce(db, event, clock().toISOString());
    } catch (error) {
      if (isRace(error) && attempt < MAX_ATTEMPTS) continue;
      await markFailed(db, event, error);
      throw error;
    }
  }
}

async function recordOnce(db: D1Database, event: SignedEvent, now: string): Promise<EventResult> {
  const known = await db
    .prepare(`SELECT status, payload_hash FROM webhook_events WHERE provider = 'tebex' AND event_id = ?`)
    .bind(event.eventId).first<{ status: string; payload_hash: string }>();
  if (known && known.payload_hash !== event.payloadHash) {
    // The same event ID with other content. Never act on it, tell a person.
    await issueStatement(db, 'event_payload_conflict', null, null, `Event ${event.eventId} arrived again with different content`).run();
    return 'conflict';
  }
  const kind = (EVIDENCE as Record<string, (typeof EVIDENCE)[keyof typeof EVIDENCE]>)[event.type];
  if (known?.status === 'processed' || known?.status === 'ignored') return 'duplicate';

  const outcome = kind ? 'processed' : 'ignored';
  const effects = kind ? await plan(db, event, kind, now) : [];
  await db.batch([
    ...(known
      ? [
          assertStatement(db,
            `EXISTS (SELECT 1 FROM webhook_events WHERE provider = 'tebex' AND event_id = ? AND status = ?)`,
            event.eventId, known.status),
          db.prepare(
            `UPDATE webhook_events SET status = ?, attempts = attempts + 1, processed_at = ?, last_error = NULL
             WHERE provider = 'tebex' AND event_id = ?`,
          ).bind(outcome, now, event.eventId),
        ]
      : [
          db.prepare(
            `INSERT INTO webhook_events (id, provider, event_id, event_type, payload_hash, status, attempts, processed_at)
             VALUES (?, 'tebex', ?, ?, ?, ?, 1, ?)`,
          ).bind(crypto.randomUUID(), event.eventId, event.type, event.payloadHash, outcome, now),
        ]),
    ...effects,
  ]);
  return outcome;
}

/** Records that processing failed, without the payload. The provider sends the event again. */
async function markFailed(db: D1Database, event: SignedEvent, error: unknown): Promise<void> {
  const reason = String(error instanceof Error ? error.message : error).slice(0, 500);
  await db.prepare(
    `INSERT INTO webhook_events (id, provider, event_id, event_type, payload_hash, status, attempts, last_error)
     VALUES (?, 'tebex', ?, ?, ?, 'failed', 1, ?)
     ON CONFLICT (provider, event_id) DO UPDATE SET status = 'failed', attempts = attempts + 1, last_error = excluded.last_error
       WHERE webhook_events.status IN ('received', 'failed')`,
  ).bind(crypto.randomUUID(), event.eventId, event.type, event.payloadHash, reason).run();
}

/** Every line has its access record, so there is something complete to open again. */
const hasAccessRecord = (order: OrderRow | null) => !!order && order.grants > 0 && order.grants >= order.lines;

/** The date of an event in this site's form, never in the future. Null when it has none. */
function eventDate(value: unknown, now: string): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) return null;
  const at = time.toISOString();
  // Reject calendar rollover (e.g. February 30), invalid clock values and future dates.
  const local = new Date(value.slice(0, 19) + 'Z');
  if (!Number.isFinite(local.getTime()) || local.toISOString().slice(0, 19) !== value.slice(0, 19)) return null;
  return at <= now ? at : null;
}

const newest = (a: string | null, b: string | null) => ((a ?? '') > (b ?? '') ? a : b);

/** In counted_refunds: a refund was weighed before 0027, so its amounts are not known. */
const UNKNOWN_REFUND = 'unknown';

async function plan(
  db: D1Database, event: SignedEvent, kind: (typeof EVIDENCE)[keyof typeof EVIDENCE], now: string,
): Promise<D1PreparedStatement[]> {
  const parsed = paymentSubject.safeParse(event.subject);
  if (!parsed.success) {
    // Signed but not understood. Sending it again would not help, so it needs a person.
    return [issueStatement(db, 'event_unreadable', null, null, `${event.type} ${event.eventId}: unreadable payment details`)];
  }
  // First of all: what Tebex said is kept, whatever follows from it (0030). The database accepts a refund
  // or a chargeback of an order only with this row.
  return [evidenceStatement(db, event, parsed.data, now), ...await effectsOf(db, event, kind, parsed.data, now)];
}

function evidenceStatement(db: D1Database, event: SignedEvent, subject: PaymentSubject, now: string): D1PreparedStatement {
  const paid = paidAmount(subject);
  return db.prepare(
    `INSERT INTO payment_evidence (event_id, transaction_id, type, source, price_minor, price_currency, paid_minor, paid_currency, order_ref, occurred_at, created_at, facts)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (event_id) DO NOTHING`,
  ).bind(event.eventId, subject.transaction_id, event.type, event.lookup ? 'lookup' : 'event', subject.price.minor, subject.price.currency,
    paid.minor, paid.currency, orderRefOf(subject), eventDate(event.date, now), now, JSON.stringify(paymentFacts(subject)));
}

async function effectsOf(
  db: D1Database, event: SignedEvent, kind: (typeof EVIDENCE)[keyof typeof EVIDENCE], subject: PaymentSubject, now: string,
): Promise<D1PreparedStatement[]> {
  const tx = subject.transaction_id;
  // A case keeps this payment closed (0030). Evidence can still close it further, never open it.
  const holds = (await db.prepare('SELECT COUNT(*) AS n, COUNT(released_at) AS released FROM commerce_holds WHERE transaction_id = ?')
    .bind(tx).first<{ n: number; released: number }>())!;
  const onHold = holds.n > holds.released;
  const order = await db.prepare(
    `SELECT o.id, o.status, o.user_id, o.checkout_id, o.currency, o.total_minor, o.last_op, d.opened_at, d.won_at,
       e.revision, e.completion, e.pending_refunds, e.refund_hold, e.counted_refunds, e.accepted_refunds, e.undated_open,
       (SELECT COUNT(*) FROM order_lines l WHERE l.order_id = o.id) AS lines,
       (SELECT COUNT(*) FROM entitlements e JOIN order_lines l ON l.id = e.order_line_id WHERE l.order_id = o.id) AS grants
     FROM orders o LEFT JOIN order_disputes d ON d.order_id = o.id LEFT JOIN order_evidence e ON e.order_id = o.id WHERE o.transaction_id = ?`,
  ).bind(tx).first<OrderRow>();

  if (kind === 'dispute_closed') {
    return [issueStatement(db, 'dispute_closed', tx, order?.id ?? null, 'Dispute closed without a documented outcome. Check the payment in Tebex')];
  }

  // A completion with no usable lines is still a completion. Never replace its evidence.
  const facts = paymentFacts(subject);
  const completed = !!order && (order.completion !== null || order.lines > 0 || order.last_op === 'payment.completed');
  if (kind === 'completed' && completed) {
    const same = order.completion
      ? samePayment(JSON.parse(order.completion) as PaymentFacts, facts)
      : await matchesLegacyPayment(db, order, subject);
    if (!same) {
      return [issueStatement(db, 'payment_changed', tx, order.id,
        'Tebex reports different payment evidence for this transaction. Check the original order')];
    }
    return [];
  }

  const from = order?.status ?? null;
  const terminal = from !== null && isTerminal(from);
  if (kind === 'dispute_won' && from === 'charged_back') {
    return [issueStatement(db, 'dispute_conflict', tx, order!.id, 'Tebex reports this dispute as won, but the order is closed as charged back. Check the payment in Tebex')];
  }
  if (terminal && kind !== 'completed') return [];

  // A refund cannot be classified against a decline, a dispute amount or itself.
  // Keep each distinct pair until the completion supplies both original amounts.
  const comparable = completed || kind === 'completed';
  const refundKey = JSON.stringify([facts.price, facts.paid]);
  const original: PaymentFacts | null = order?.completion ? JSON.parse(order.completion) : null;
  const recorded = original ?? (kind === 'completed' ? facts : null);
  const amount = { minor: order?.total_minor, currency: order?.currency };
  const full = JSON.stringify([recorded?.price ?? amount, recorded?.paid ?? amount]);
  const counted: string[] = JSON.parse(order?.counted_refunds ?? '[]');
  const accepted: string[] = JSON.parse(order?.accepted_refunds ?? '[]');
  // A lookup of amounts that were weighed before is old news. Once a person accepted a refund of this
  // order, that stands through a dispute and a later hold: Tebex does not document what a
  // lookup shows after a partial refund, so the full amount is then a question and never the end.
  if (event.lookup && kind === 'refunded') {
    if (counted.includes(refundKey)) return [];
    if (accepted.length > 0 && (refundKey === full || accepted.includes(UNKNOWN_REFUND))) {
      return [issueStatement(db, 'reconcile_mismatch', tx, order!.id,
        'Tebex reports a refund, but a person accepted this order after an unclear refund. Check whether more was refunded')];
    }
  }
  const date = eventDate(event.date, now);
  const opening = kind === 'dispute_opened';
  const win = kind === 'dispute_won';
  const opened = newest(order?.opened_at ?? null, opening ? date : null);
  const won = newest(order?.won_at ?? null, win ? date : null);
  // The same for a dispute. After a dated win an old chargeback answer may still come, and nobody could
  // settle the dispute it would open. A signed event opens a new one.
  if (event.lookup && opening && order?.won_at && order.won_at > (order.opened_at ?? '') && !order.undated_open && from !== 'disputed') {
    return [issueStatement(db, 'reconcile_mismatch', tx, order.id,
      'Tebex reports a chargeback, but a dispute of this order was won. Check whether this is a new one')];
  }
  const undated = !!order?.undated_open || (opening && !date) || (from === 'disputed' && !order?.opened_at);
  const unresolved = undated || !!(opened && (!won || won <= opened));
  const orderRef = orderRefOf(subject);
  // An order that a case kept without a buyer gets one only with the proof of that case (0030).
  const found = orderRef && !(holds.n > 0 && order && order.user_id === null)
    ? await db.prepare(
        `SELECT c.id AS checkoutId, c.user_id AS userId, c.lines,
           (u.status = 'active' AND NOT EXISTS (SELECT 1 FROM deletion_requests d WHERE d.user_id = u.id AND d.cancelled_at IS NULL)) AS userActive,
           (SELECT COUNT(*) FROM orders o WHERE o.checkout_id = c.id AND o.transaction_id <> ? AND o.status <> 'declined') AS otherPayments
         FROM checkouts c JOIN users u ON u.id = c.user_id WHERE c.order_ref = ?`,
      ).bind(tx, orderRef).first<Attribution>()
    : null;

  const quote = found ? parseQuote(found.lines) : null;
  const problems: string[] = [];
  if (kind === 'completed') {
    if (!orderRef) problems.push('no_order_ref');
    else if (!found) problems.push('unknown_order_ref');
    else {
      problems.push(...paymentIssues(subject, quote));
      if (found.otherPayments > 0) problems.push('checkout_already_paid');
      if (!found.userActive) problems.push('account_unavailable');
      if ((order?.checkout_id && order.checkout_id !== found.checkoutId) || (order?.user_id && order.user_id !== found.userId)) {
        problems.push('checkout_changed');
      }
    }
  }
  const pending: string[] = JSON.parse(order?.pending_refunds ?? '[]');
  if (kind === 'refunded' && !pending.includes(refundKey)) pending.push(refundKey);
  const refunded = comparable && pending.includes(full);
  const unclear = comparable && pending.some((r) => r !== full);
  const held = !!order?.refund_hold || unclear;
  const evidence: PaymentEvidence =
    kind === 'completed' ? { kind, valid: problems.length === 0 && !held && !onHold, first: !completed }
    : kind === 'refunded' ? { kind, clear: refunded }
    : kind === 'dispute_won' ? { kind, settled: hasAccessRecord(order) && !held && !onHold }
    : { kind };
  let to = nextStatus(from, evidence);
  if (!terminal && kind !== 'dispute_lost') {
    if (refunded) to = 'refunded';
    else if (unresolved) to = 'disputed';
    else if (opening) to = null; // older than a recorded win
    else if (held) to = 'review';
  }
  if (to === from) to = null;
  const orderId = order?.id ?? crypto.randomUUID();
  const statements: D1PreparedStatement[] = [
    assertStatement(db, '(SELECT COUNT(*) FROM commerce_holds WHERE transaction_id = ? AND released_at IS NULL) = ?', tx, holds.n - holds.released),
  ];
  if (order) {
    statements.push(
      assertStatement(db, `EXISTS (SELECT 1 FROM orders o LEFT JOIN order_evidence e ON e.order_id = o.id
        LEFT JOIN order_disputes d ON d.order_id = o.id
        WHERE o.id = ? AND o.status = ? AND o.user_id IS ? AND e.revision IS ?
          AND d.opened_at IS ? AND d.won_at IS ?
          AND (SELECT COUNT(*) FROM order_lines l WHERE l.order_id = o.id) = ?)`,
        order.id, order.status, order.user_id, order.revision, order.opened_at, order.won_at, order.lines),
    );
  }
  if (!to && kind !== 'completed' && !opening && !win && kind !== 'refunded') return [];
  const status = to ?? from!;
  if (kind === 'completed' && found) {
    statements.push(
      assertStatement(db, `(SELECT COUNT(*) FROM orders o WHERE o.checkout_id = ? AND o.transaction_id <> ? AND o.status <> 'declined') = ?
        AND EXISTS (SELECT 1 FROM users u WHERE u.id = ?
          AND (u.status = 'active' AND NOT EXISTS (SELECT 1 FROM deletion_requests d WHERE d.user_id = u.id AND d.cancelled_at IS NULL)) = ?)`,
        found.checkoutId, tx, found.otherPayments, found.userId, found.userActive),
    );
  }
  if (to || kind === 'completed') {
    statements.push(...orderStatements(db, { order, orderId, status, subject, found, type: event.type, completed: kind === 'completed', now }));
  }
  if (opening || win) statements.push(disputeStatement(db, orderId, opened, won));
  statements.push(db.prepare(
    `INSERT INTO order_evidence (order_id, revision, completion, pending_refunds, counted_refunds, refund_hold, undated_open)
     VALUES (?, 1, ?, ?, ?, ?, ?) ON CONFLICT (order_id) DO UPDATE SET revision = revision + 1,
       completion = COALESCE(completion, excluded.completion), pending_refunds = excluded.pending_refunds, counted_refunds = excluded.counted_refunds,
       refund_hold = excluded.refund_hold, undated_open = excluded.undated_open`,
  ).bind(orderId, kind === 'completed' ? JSON.stringify(facts) : null, comparable ? '[]' : JSON.stringify(pending),
    JSON.stringify(comparable ? [...new Set([...counted, ...pending])] : counted),
    Number(held && !isTerminal(status)), Number(undated)));
  if ((win || opening) && (undated || (opened && won === opened) || (win && !date))) {
    statements.push(issueStatement(db, 'dispute_chronology', tx, orderId,
      'Check missing or tied dispute dates with Tebex before treating a dispute as settled'));
  }

  if (kind === 'completed') {
    const lines = lineRows(subject, quote);
    for (const line of lines) {
      statements.push(db.prepare(
        `INSERT INTO order_lines (id, order_id, package_id, product_id, title_snap, paid_minor, quantity) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(line.id, orderId, line.packageId, line.productId, line.title, line.paidMinor, line.quantity));
    }
    // A disputed order that now proves valid is recorded as suspended, so only a win opens it.
    const grant = problems.length > 0 ? null : status === 'paid' ? 'active' : status === 'disputed' ? 'suspended' : null;
    if (grant && found) {
      for (const line of lines) {
        statements.push(db.prepare(
          `INSERT INTO entitlements (id, user_id, product_id, order_line_id, source, status, granted_at)
           VALUES (?, ?, ?, ?, 'tebex_purchase', ?, ?)`,
        ).bind(crypto.randomUUID(), found.userId, line.productId, line.id, grant, now));
      }
      statements.push(db.prepare(`UPDATE checkouts SET status = 'completed', updated_at = ? WHERE id = ?`).bind(now, found.checkoutId));
    }
  }

  // Only a new order or a completion can name the buyer. Someone who becomes known late still hears the outcome.
  const buyer = order?.user_id ?? (order === null || kind === 'completed' ? found?.userId : null) ?? null;
  const learned = order !== null && order.user_id === null;
  // A placeholder for a win or refund is silent until we know the payment outcome.
  const actionable = status !== 'review' || comparable;
  if (buyer && status !== 'declined' && actionable && (to !== null || learned || (status === 'review' && kind === 'completed'))) {
    statements.push(orderNoticeStatement(db, { id: orderId, userId: buyer, status, reopened: (order?.grants ?? 0) > 0 }, now));
  }
  const ofOrder = 'order_line_id IN (SELECT id FROM order_lines WHERE order_id = ?)';
  if (status === 'refunded' || status === 'charged_back') {
    statements.push(db.prepare(
      `UPDATE entitlements SET status = 'revoked', revoked_at = ? WHERE ${ofOrder} AND status IN ('active', 'suspended')`,
    ).bind(now, orderId));
  } else if (status === 'disputed' || status === 'review') {
    statements.push(db.prepare(`UPDATE entitlements SET status = 'suspended' WHERE ${ofOrder} AND status = 'active'`).bind(orderId));
  } else if (win && to === 'paid') {
    statements.push(db.prepare(`UPDATE entitlements SET status = 'active' WHERE ${ofOrder} AND status = 'suspended'`).bind(orderId));
  }

  if (unclear) statements.push(issueStatement(db, 'refund_unclear', tx, orderId,
    'Refund amounts differ from the completed payment. Verify with Tebex before deciding this order'));
  if (problems.length > 0) {
    statements.push(issueStatement(db, found ? 'validation_mismatch' : 'unmatched_payment', tx, orderId, problems.join('; ')));
  } else if (!order && kind !== 'completed' && kind !== 'declined') {
    statements.push(issueStatement(db, 'payment_not_seen_before', tx, orderId, `${event.type} arrived before any completed payment`));
  } else if (kind === 'dispute_won' && status === 'review') {
    statements.push(issueStatement(db, 'dispute_won_unverified', tx, orderId,
      held ? 'Dispute won, but a refund of this order is still unclear'
        : onHold ? 'Dispute won, but a case still holds this order' : 'Dispute won, but no valid completed payment is recorded'));
  }
  if (kind === 'completed' && !buyer) {
    // Someone paid and nobody is known to own it. The case keeps it closed and gives the buyer a way to it.
    statements.push(...caseStatements(db, {
      subject: `payment:${tx}`, transactionId: tx, source: 'system', actor: 'system', hold: true, nextAction: 'Find out who made this payment',
      items: [{ code: 'buyer_unknown', entity: 'order', entityId: orderId, detail: 'This payment names no checkout of a known account' }],
    }, now));
  }
  return statements;
}

// Pre-0024 payments have no second total or line currency snapshot. Compare every retained
// fact and validate against the original quote without filling gaps from the latest report.
async function matchesLegacyPayment(db: D1Database, order: OrderRow, subject: PaymentSubject) {
  const checkout = await db.prepare('SELECT order_ref, lines FROM checkouts WHERE id = ?').bind(order.checkout_id)
    .first<{ order_ref: string; lines: string }>();
  const amount = paidAmount(subject);
  if (!checkout || checkout.order_ref !== orderRefOf(subject) || amount.minor !== order.total_minor
    || amount.currency !== order.currency || paymentIssues(subject, parseQuote(checkout.lines)).length) return false;
  const { results } = await db.prepare('SELECT package_id, quantity, paid_minor FROM order_lines WHERE order_id = ?')
    .bind(order.id).all<{ package_id: string; quantity: number; paid_minor: number }>();
  return results.length === subject.products.length && results.every((l) => subject.products.some((p) =>
    p.id === l.package_id && p.quantity === l.quantity && (!p.paid_price || p.paid_price.minor === l.paid_minor)));
}

const disputeStatement = (db: D1Database, orderId: string, openedAt: string | null, wonAt: string | null) => db.prepare(
  `INSERT INTO order_disputes (order_id, opened_at, won_at) VALUES (?, ?, ?)
   ON CONFLICT (order_id) DO UPDATE SET opened_at = excluded.opened_at, won_at = excluded.won_at`,
).bind(orderId, openedAt, wonAt);

function orderStatements(db: D1Database, p: {
  order: OrderRow | null; orderId: string; status: OrderStatus; subject: PaymentSubject;
  found: Attribution | null; type: string; completed: boolean; now: string;
}): D1PreparedStatement[] {
  const { order, orderId, status, subject, found, type, completed, now } = p;
  const amount = paidAmount(subject);
  // Order amounts have one currency. Tebex may report fees in another one, which is not stored.
  const inCurrency = (m?: { minor: number; currency: string } | null) => (m && m.currency === amount.currency ? m.minor : 0);
  const money = [amount.currency, amount.minor, inCurrency(subject.fees?.tax), inCurrency(subject.fees?.gateway)];
  if (!order) {
    return [db.prepare(
      `INSERT INTO orders (id, transaction_id, checkout_id, user_id, status, currency, total_minor, tax_minor, gateway_fee_minor, last_event_at, last_op)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(orderId, subject.transaction_id, found?.checkoutId ?? null, found?.userId ?? null, status, ...money, now, type)];
  }
  if (!completed) {
    return [db.prepare(`UPDATE orders SET status = ?, last_event_at = ?, last_op = ? WHERE id = ?`).bind(status, now, type, orderId)];
  }
  return [db.prepare(
    `UPDATE orders SET status = ?, checkout_id = COALESCE(checkout_id, ?), user_id = COALESCE(user_id, ?),
       currency = ?, total_minor = ?, tax_minor = ?, gateway_fee_minor = ?, last_event_at = ?, last_op = ? WHERE id = ?`,
  ).bind(status, found?.checkoutId ?? null, found?.userId ?? null, ...money, now, type, orderId)];
}

/**
 * One row per package. The product is the one in the quote of the checkout, because that is what was sold.
 * Without a quote it stays open: what the package means today proves nothing about this sale.
 */
function lineRows(subject: PaymentSubject, quote: ReturnType<typeof parseQuote>) {
  const rows = new Map<string, { id: string; packageId: string; productId: string | null; title: string; paidMinor: number; quantity: number }>();
  for (const line of subject.products) {
    if (rows.has(line.id)) continue;
    const productId = quote?.find((q) => q.packageId === line.id)?.productId;
    rows.set(line.id, {
      id: crypto.randomUUID(),
      packageId: line.id,
      productId: productId ?? null,
      title: (line.name?.trim() || line.id).slice(0, 255),
      // As reported by Tebex. Sales are one unit per product, so line and unit amounts are the same.
      paidMinor: (line.paid_price ?? line.base_price)?.minor ?? 0,
      quantity: line.quantity,
    });
  }
  return [...rows.values()];
}

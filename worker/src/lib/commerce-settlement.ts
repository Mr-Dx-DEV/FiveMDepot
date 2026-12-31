/**
 * What may follow from a case (MP32A contract D, E, G). Reads only. The statements it returns belong in the
 * transaction of the confirmed decision. A missing proof is a `problem`, never a guess.
 */
import { parseQuote, PAYMENT_STATUS, paymentIssues, type PaymentFacts, type PaymentSubject, type QuotedLine } from '../domain/payment-check';
import { RESTRICTIVE } from '../domain/recovery-check';
import { ID_OF_H, LOST_REFUND_CODES } from './commerce-cases';
import { committedBy, type Register } from './decision-register';

const problem = (text: string) => ({ ok: false as const, problem: text });
/** How recently the person had signed in when they made the claim. */
const FRESH_PROOF_MS = 15 * 60_000;

interface RegisteredCheckout { seq: number; id: string; ref: string; user: string; lines: QuotedLine[]; at: string }
/** The one checkout of this reference that the register holds. Null: none, or more than one answer. */
export async function registeredCheckout(register: Register, ref: string): Promise<RegisteredCheckout | null> {
  const entries = await committedBy(register, 'checkout', 'ref', ref);
  if (entries.length !== 1) return null;
  const entry = entries[0]!;
  const refs = JSON.parse(entry.refs) as { checkout: string; ref: string; user: string; lines: unknown };
  const lines = parseQuote(JSON.stringify(refs.lines));
  return lines ? { seq: entry.seq, id: refs.checkout, ref: refs.ref, user: refs.user, lines, at: entry.effective_at } : null;
}

/** The recorded completion in the form the payment check reads. */
const asSubject = (tx: string, f: PaymentFacts): PaymentSubject => ({
  transaction_id: tx, status: { id: f.status }, price: f.price, price_paid: f.paid, fees: { tax: f.tax, gateway: f.gateway },
  recurring_payment_reference: f.recurring ? 'recorded' : null, coupons: Array(f.coupons).fill(null), gift_cards: Array(f.cards).fill(null), custom: null,
  products: f.lines.map((l) => ({ id: l.id, name: null, quantity: l.quantity, base_price: l.base, paid_price: l.paid, custom: null })),
});

const activeAccount = (db: D1Database, userId: string) => db.prepare(`SELECT 1 AS ok FROM users u WHERE u.id = ? AND u.status = 'active'
  AND NOT EXISTS (SELECT 1 FROM deletion_requests d WHERE d.user_id = u.id AND d.cancelled_at IS NULL)`).bind(userId).first();

/**
 * Gives an order its buyer. All of these have to agree on one account: the claim of a person who had just
 * signed in, the payment as Tebex reported it, and the checkout as the register recorded it before anybody
 * paid. A transaction ID, an email address or an opinion is never enough.
 */
export async function linkPlan(db: D1Database, register: Register, p: { caseId: string; transactionId: string | null; userId: string }, at: string) {
  if (!p.transactionId) return problem('This case names no payment');
  const tx = p.transactionId;
  const claims = await db.prepare(`SELECT m.case_id, m.user_id, m.proof_at, m.created_at FROM case_claims m JOIN recovery_cases c ON c.id = m.case_id
    WHERE c.transaction_id = ? AND c.status = 'open' ORDER BY m.created_at DESC`).bind(tx)
    .all<{ case_id: string; user_id: string; proof_at: string; created_at: string }>();
  const claim = claims.results.find((m) => m.case_id === p.caseId && m.user_id === p.userId);
  if (!claim) return problem('This account has not claimed the payment in this case');
  if (claims.results.some((m) => m.user_id !== p.userId)) return problem('Another account claims the same payment. Settle that claim first');
  const age = Date.parse(claim.created_at) - Date.parse(claim.proof_at);
  if (!Number.isFinite(age) || age < 0 || age > FRESH_PROOF_MS) {
    return problem('The claim was not made right after a sign-in. Ask the customer to sign in again and repeat it');
  }
  if (!await activeAccount(db, p.userId)) return problem('This account is blocked or is being deleted');
  const order = await db.prepare(`SELECT o.id, o.user_id, o.checkout_id, e.completion FROM orders o LEFT JOIN order_evidence e ON e.order_id = o.id WHERE o.transaction_id = ?`)
    .bind(tx).first<{ id: string; user_id: string | null; checkout_id: string | null; completion: string | null }>();
  if (!order) return problem('There is no order of this payment yet. Read the payment from Tebex first');
  if (order.user_id) return problem('This order has a buyer. It is never moved to another account');
  const reported = await db.prepare(`SELECT event_id, order_ref FROM payment_evidence WHERE transaction_id = ? AND type = 'payment.completed' AND source IN ('event', 'lookup')
    ORDER BY created_at DESC`).bind(tx).all<{ event_id: string; order_ref: string | null }>();
  const refs = new Set(reported.results.map((r) => r.order_ref));
  const ref = [...refs][0];
  if (!order.completion || refs.size !== 1 || !ref) return problem('Tebex has not reported a completed payment that names one checkout of this site');
  const checkout = await registeredCheckout(register, ref);
  if (!checkout) return problem('The decision register does not hold the checkout of this payment. The customer needs a solution through Tebex');
  if (checkout.user !== p.userId) return problem('The checkout of this payment belongs to another account');
  const local = await db.prepare('SELECT id, user_id, lines FROM checkouts WHERE order_ref = ? OR id = ?').bind(ref, checkout.id).first<{ id: string; user_id: string; lines: string }>();
  if (local && (local.id !== checkout.id || local.user_id !== checkout.user || JSON.stringify(parseQuote(local.lines)) !== JSON.stringify(checkout.lines))) {
    return problem('The checkout in the database differs from the one in the register');
  }
  const proof = (await committedBy(register, 'case.claim', 'case', p.caseId)).some((entry) => {
    const refs = JSON.parse(entry.refs) as { user: string; proof: string; transaction: string };
    return entry.actor === p.userId && entry.effective_at === claim.created_at && refs.proof === claim.proof_at
      && refs.user === p.userId && refs.transaction === tx;
  });
  if (!proof) return problem('The register does not prove the time and account of this claim');
  const issues = paymentIssues(asSubject(tx, JSON.parse(order.completion) as PaymentFacts), checkout.lines);
  if (issues.length) return problem(`The payment does not match the checkout: ${issues.join('; ')}`);
  return {
    ok: true as const, orderId: order.id, checkoutId: checkout.id, registerSeq: checkout.seq,
    statements: (operation: string) => [
      ...(local ? [] : [db.prepare(`INSERT INTO checkouts (id, order_ref, user_id, fingerprint, lines, status, created_at, expires_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'completed', ?, ?, ?)`).bind(checkout.id, ref, checkout.user, `register:${checkout.seq}`, JSON.stringify(checkout.lines), checkout.at, at, at)]),
      db.prepare('INSERT INTO case_links (order_id, case_id, user_id, checkout_id, evidence_id, register_seq, operation, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(order.id, p.caseId, p.userId, checkout.id, reported.results[0]!.event_id, checkout.seq, operation, at),
      db.prepare(`UPDATE orders SET user_id = ?, checkout_id = ?, last_event_at = ?, last_op = 'case_link' WHERE id = ?`).bind(p.userId, checkout.id, at, order.id),
      db.prepare('UPDATE order_evidence SET revision = revision + 1 WHERE order_id = ?').bind(order.id),
      db.prepare(`UPDATE order_lines SET product_id = (SELECT j.value ->> 'productId' FROM json_each(?1) j WHERE j.value ->> 'packageId' = order_lines.package_id)
        WHERE order_id = ?2 AND product_id IS NULL`).bind(JSON.stringify(checkout.lines), order.id),
      db.prepare(`UPDATE recovery_cases SET user_id = ? WHERE transaction_id = ? AND status = 'open' AND user_id IS NULL`).bind(p.userId, tx),
    ],
  };
}

// ── What discharges a reason ──────────────────────────────────────────────────
//
// One table for every way a purchase can be held. A case is released only when each of its reasons is
// discharged by what the database records now, read against the facts that were reviewed when the case was
// opened. A reason that is not in this table cannot be released at all: deny by default.

interface Item { code: string; entity: string; entity_id: string; facts: string | null }
interface Held { id: string; status: string; user_id: string | null; transaction_id: string; completion: string | null }
type Rule = (db: D1Database, item: Item, facts: Record<string, unknown>, order: Held) => Promise<boolean> | boolean;

/** The order states that fit a status of Tebex (as in domain/recovery-check.ts). */
const FITS: Readonly<Record<number, string[]>> = {
  [PAYMENT_STATUS.complete]: ['paid', 'review'], [PAYMENT_STATUS.refund]: ['refunded'], [PAYMENT_STATUS.chargeback]: ['disputed', 'charged_back'],
  [PAYMENT_STATUS.declined]: ['declined'],
};
const noStatus = (f: unknown) => JSON.stringify({ ...(f as object), status: 0 });
/** The completion recorded now is the payment that Tebex listed when the case was opened. */
const sameAsListed: Rule = (_db, _item, facts, order) => {
  const listed = facts.payment as PaymentFacts | null | undefined;
  if (facts.oversized || listed === null) return false;
  if (listed === undefined) return true;
  return !!order.completion && noStatus(JSON.parse(order.completion)) === noStatus(listed);
};
/** Covered by the proof of the whole purchase below, which every release runs. */
const proved: Rule = () => true;
/** Needs an answer from Tebex or a reviewed correction. The case can only be closed with that answer. */
const never: Rule = () => false;

const RULES: Readonly<Record<string, Rule>> = {
  // What Tebex said and the database did not know. Its record has to be here now, unchanged.
  event_missing: async (db, item, facts, order) => {
    const e = facts.event as { id: string; type: string; date: string | null } | undefined;
    const p = facts.payment as PaymentFacts | null;
    if (!e?.date || !p || item.entity_id !== e.id) return false;
    return !!await db.prepare(`SELECT 1 FROM payment_evidence p JOIN webhook_events w ON w.provider = 'tebex' AND w.event_id = p.event_id
      WHERE p.event_id = ? AND p.transaction_id = ? AND p.type = ? AND p.source = 'event' AND p.occurred_at = ?
      AND w.event_type = p.type AND w.status = 'processed' AND p.facts = ? AND p.order_ref IS ?
      AND p.price_minor = ? AND p.price_currency = ? AND p.paid_minor = ? AND p.paid_currency = ?`)
      .bind(e.id, order.transaction_id, e.type, e.date, JSON.stringify(p), p.ref, p.price.minor, p.price.currency, p.paid.minor, p.paid.currency).first();
  },
  // The order shows now what Tebex showed. A refund or a charge-back therefore never opens anything.
  outcome_differs: (db, item, facts, order) => {
    const listed = facts.payment as PaymentFacts | null | undefined;
    if (!listed || sameAsListed(db, item, facts, order) !== true) return false;
    if ((FITS[listed.status] ?? []).includes(order.status)) return true;
    if (listed.status !== PAYMENT_STATUS.chargeback || !['paid', 'review'].includes(order.status)) return false;
    return db.prepare(`SELECT 1 FROM order_disputes d JOIN payment_evidence p ON p.transaction_id = ? AND p.type = 'payment.dispute.won'
      AND p.source = 'event' AND p.occurred_at = d.won_at JOIN webhook_events w ON w.provider = 'tebex' AND w.event_id = p.event_id
      WHERE d.order_id = ? AND d.won_at > d.opened_at AND w.status = 'processed'`).bind(order.transaction_id, order.id).first().then(Boolean);
  },
  order_missing: (db, item, facts, order) => facts.payment === undefined
    ? sameAsListed(db, item, facts, order) : RULES.outcome_differs!(db, item, facts, order),
  checkout_paid: (db, item, facts, order) => RULES.outcome_differs!(db, item, facts, order), completion_differs: sameAsListed, amount_differs: sameAsListed, lines_differ: sameAsListed,
  buyer_differs: sameAsListed,
  event_differs: never, event_unknown: never, event_chronology: never, payment_unknown: never, checkout_shared: never, refund_unclear: never,
  restore_buyer_restricted: never,
  // A decision that may have taken effect in what was lost: if it took something away, that stays.
  decision_unfinished: (_db, _item, facts) => typeof facts.action === 'string' && !RESTRICTIVE.has(facts.action),
  receipt_missing: (_db, _item, facts) => typeof facts.action === 'string' && (!RESTRICTIVE.has(facts.action)
    || (facts.action === 'order.pause' && facts.releasedPause === true)),
  receipt_contradicts: (_db, _item, facts) => typeof facts.action === 'string' && !RESTRICTIVE.has(facts.action),
  receipt_unregistered: (_db, _item, facts) => typeof facts.action === 'string' && !RESTRICTIVE.has(facts.action),
  issue_decision_missing: async (db, item) => !!await db.prepare(`SELECT 1 AS ok FROM commerce_issues WHERE id = ? AND status = 'resolved'`).bind(item.entity_id).first(),
  claim_competing: async (db, _item, _facts, order) => !await db.prepare(`SELECT 1 AS ok FROM case_claims m JOIN recovery_cases c ON c.id = m.case_id
    WHERE c.transaction_id = ? AND c.status = 'open' AND m.user_id IS NOT ?`).bind(order.transaction_id, order.user_id).first(),
  // Re-proved below: buyer, products, amounts, lines, register, refund decisions, revocations (as bars) and access.
  access_missing: proved, access_differs: proved, access_orphan: proved, checkout_missing: proved, checkout_differs: proved, checkout_unregistered: proved,
  completion_missing: proved, buyer_unknown: proved, outcome_unproved: proved, closed_without_tebex: proved, restore_unfinished: proved,
  refund_request_missing: proved, refund_request_differs: proved, refund_decision_missing: proved, refund_decision_differs: proved,
  refund_request_unregistered: proved, refund_decision_unproved: proved, refund_approved: proved,
  revocation_missing: proved, revocation_time_differs: proved, revocation_unproved: proved, audit_missing: proved, audit_differs: proved, audit_unregistered: proved,
  pause_missing: proved, paused_by_staff: proved, acceptance_missing: proved, link_missing: proved, settlement_missing: proved, release_unregistered: proved,
  customer_claim: proved, claim_missing: proved, claim_unregistered: proved,
  // Mail never opens access. Its follow-up is the case itself.
  mail_followup: proved, mail_recipient_differs: proved, mail_uncertain: proved, mail_untrue: proved, mail_unassigned: proved, mail_quarantined: proved, mail_missing: proved, mail_failed: proved,
};

/** The reasons of a case that what is recorded now does not discharge. Empty: each one is. */
export async function openReasons(db: D1Database, caseId: string, order: Held): Promise<string[]> {
  const { results } = await db.prepare('SELECT code, entity, entity_id, facts FROM case_items WHERE case_id = ? ORDER BY code, entity_id').bind(caseId).all<Item>();
  const open = new Set<string>();
  for (const item of results) {
    const rule = RULES[item.code];
    let facts: Record<string, unknown>;
    try { facts = item.facts ? JSON.parse(item.facts) as Record<string, unknown> : {}; } catch { open.add(item.code); continue; }
    if (!rule || !await rule(db, item, facts, order)) open.add(item.code);
  }
  return [...open];
}

/**
 * Ends the hold of a case. Every reason of the case has to be discharged, and every part of the purchase has
 * to be proved again: who bought, what was bought, what was paid and that nothing was taken back. Lines whose
 * access had ended stay closed.
 */
export async function releasePlan(db: D1Database, register: Register, p: { caseId: string; transactionId: string | null }, at: string) {
  const { caseId, transactionId: tx } = p;
  const none = { ok: true as const, orderId: null, opens: false, statements: (): D1PreparedStatement[] => [] };
  const hold = await db.prepare('SELECT 1 AS ok FROM commerce_holds WHERE case_id = ? AND released_at IS NULL').bind(caseId).first();
  const items = (await db.prepare('SELECT code FROM case_items WHERE case_id = ?').bind(caseId).all<{ code: string }>()).results;
  if (!items.length) return problem('There is no recorded evidence for this case');
  if (!hold || !tx) {
    const linked = await db.prepare('SELECT 1 AS ok FROM case_links WHERE case_id = ?').bind(caseId).first();
    return linked ? none : problem('This case holds nothing that could be released. Close it with your answer');
  }
  const order = await db.prepare(
    `SELECT o.id, o.user_id, o.status, o.transaction_id, o.total_minor, o.currency, o.tax_minor, o.gateway_fee_minor, o.checkout_id, c.lines, c.user_id AS buyer, c.order_ref, e.completion, e.refund_hold, e.pending_refunds, e.undated_open,
       d.opened_at, d.won_at, (SELECT p.outcome FROM provider_outcome p WHERE p.transaction_id = o.transaction_id LIMIT 1) AS outcome,
       (SELECT COUNT(*) FROM commerce_holds h WHERE h.transaction_id = o.transaction_id AND h.released_at IS NULL AND h.case_id <> ?) AS others
     FROM orders o LEFT JOIN checkouts c ON c.id = o.checkout_id LEFT JOIN order_evidence e ON e.order_id = o.id LEFT JOIN order_disputes d ON d.order_id = o.id
     WHERE o.transaction_id = ?`,
  ).bind(caseId, tx).first<{
    id: string; user_id: string | null; status: string; transaction_id: string; total_minor: number; currency: string; tax_minor: number; gateway_fee_minor: number; checkout_id: string; lines: string; buyer: string; order_ref: string | null; completion: string | null;
    refund_hold: number | null; pending_refunds: string | null; undated_open: number | null; opened_at: string | null; won_at: string | null; outcome: string | null; others: number;
  }>();
  if (!order) return problem('There is no order of this payment yet. Read the payment from Tebex first');
  // First the reasons themselves, against the facts that were reviewed when they were found.
  const reasons = await openReasons(db, caseId, order);
  if (reasons.length) {
    return problem(`The records do not settle these reasons yet: ${reasons.join(', ')}. Get the missing record from Tebex or close the case with a solution through Tebex`);
  }
  const release = db.prepare('UPDATE commerce_holds SET released_at = ? WHERE case_id = ? AND transaction_id = ?').bind(at, caseId, tx);
  if (order.outcome) {
    // Tebex ended this payment. Nothing opens, so the only question is whether both say the same.
    return order.outcome === order.status ? { ...none, orderId: order.id, statements: () => [release] }
      : problem('Tebex ended this payment another way than this order shows. Read the payment from Tebex first');
  }
  if (order.status === 'refunded' || order.status === 'charged_back') return problem('Tebex has not reported the end that this order shows. Close the case with a solution through Tebex');
  if (!order.user_id) return problem('Nobody is proved to have bought this order');
  if (!await activeAccount(db, order.user_id)) return problem('The account of the buyer is blocked or is being deleted');

  if (await db.prepare(`SELECT 1 FROM payment_evidence p LEFT JOIN webhook_events w ON w.provider = 'tebex' AND w.event_id = p.event_id
    WHERE p.transaction_id = ? AND p.source = 'event' AND (w.status IS NOT 'processed' OR p.type IS NOT w.event_type
      OR (p.type = 'payment.completed' AND p.facts IS NOT ?))`).bind(tx, order.completion).first()) {
    return problem('The original payment events have not been verified');
  }
  const proof = await db.prepare(`SELECT COUNT(DISTINCT paid_minor || paid_currency || price_minor || price_currency) AS amounts,
      SUM(paid_minor = ?2 AND paid_currency = ?3 AND source IN ('event', 'lookup')) AS same,
      COUNT(DISTINCT CASE WHEN source IN ('event', 'lookup') THEN COALESCE(order_ref, '-') END) AS refs,
      MAX(CASE WHEN source IN ('event', 'lookup') THEN COALESCE(order_ref, '-') END) AS ref
    FROM payment_evidence WHERE transaction_id = ?1 AND type = 'payment.completed'`).bind(tx, order.total_minor, order.currency)
    .first<{ amounts: number; same: number | null; refs: number; ref: string | null }>();
  if (proof!.amounts !== 1 || !proof!.same) return problem('The amount of this order is not proved by one payment report of Tebex. Read the payment from Tebex first');
  if (proof!.refs !== 1 || proof!.ref !== order.order_ref) return problem('Tebex does not name the checkout of this order. The customer needs a solution through Tebex');
  // The completion as recorded, line by line: each line of the order is exactly what Tebex reported.
  let completion: PaymentFacts | null = null;
  try { completion = order.completion ? JSON.parse(order.completion) as PaymentFacts : null; } catch { /* below */ }
  const evidence = await db.prepare(`SELECT price_minor, price_currency FROM payment_evidence WHERE transaction_id = ? AND type = 'payment.completed' LIMIT 1`).bind(tx)
    .first<{ price_minor: number; price_currency: string }>();
  if (!completion || completion.paid.minor !== order.total_minor || completion.paid.currency !== order.currency
    || completion.price.minor !== evidence?.price_minor || completion.price.currency !== evidence.price_currency) {
    return problem('The recorded completion does not prove the amount of this order. Read the payment from Tebex first');
  }
  const component = (m: PaymentFacts['tax']) => m?.currency === order.currency ? m.minor : 0;
  if (order.buyer !== order.user_id || completion.ref !== order.order_ref || component(completion.tax) !== order.tax_minor
    || component(completion.gateway) !== order.gateway_fee_minor || !completion.lines.every((line) => line.quantity === 1 && line.paid?.currency === order.currency)) {
    return problem('The checkout, fees or paid lines do not match the completion');
  }
  // Partial refunds and disputes that are not settled keep the order closed, whatever the order says.
  if (order.refund_hold || order.undated_open || (order.pending_refunds ?? '[]') !== '[]') return problem('A refund of this order is not clear yet. Check it in Tebex first');
  if (order.status === 'paid' && order.opened_at && (!order.won_at || order.won_at <= order.opened_at)) return problem('A dispute of this order is not settled. Wait for Tebex');
  if (await db.prepare(`SELECT 1 AS ok FROM case_claims m JOIN recovery_cases c ON c.id = m.case_id WHERE c.transaction_id = ? AND c.status = 'open' AND m.user_id IS NOT ?`)
    .bind(tx, order.user_id).first()) return problem('Another account claims this payment. Settle that claim first');

  const decisions = await committedBy(register, 'refund.decide', 'transaction', tx);
  const approved = decisions.some((e) => (JSON.parse(e.refs) as { decision?: string }).decision === 'approved')
    || await db.prepare(`SELECT 1 AS ok FROM refund_requests WHERE order_id = ? AND status = 'approved'`).bind(order.id).first();
  if (approved) return problem('A refund of this order was approved. It stays closed until Tebex reports the refund');

  const lines = (await db.prepare('SELECT id, package_id, product_id, quantity, paid_minor FROM order_lines WHERE order_id = ?').bind(order.id)
    .all<{ id: string; package_id: string; product_id: string | null; quantity: number; paid_minor: number }>()).results;
  if (lines.length === 0 || lines.some((l) => !l.product_id)) return problem('The products of this order are not known');
  const reported = [...new Map(completion.lines.map((l) => [l.id, `${l.id} x${l.quantity} ${(l.paid ?? l.base)?.minor ?? 0}`])).values()].sort();
  const recorded = lines.map((l) => `${l.package_id} x${l.quantity} ${l.paid_minor}`).sort();
  if (JSON.stringify(reported) !== JSON.stringify(recorded)) return problem('The lines of this order differ from the payment that Tebex reported. A reviewed correction is needed first');
  {
    const sold = order.order_ref ? await registeredCheckout(register, order.order_ref) : null;
    const acceptance = (await committedBy(register, 'order.status', 'transaction', tx)).find((entry) => {
      const refs = JSON.parse(entry.refs) as { order: string; user: string; completion: unknown };
      return refs.order === order.id && refs.user === order.user_id && JSON.stringify(refs.completion) === order.completion;
    });
    const accepted = acceptance && await db.prepare(`SELECT 1 FROM commerce_receipts r JOIN activity_log a ON a.details ->> 'confirmation' = r.operation
      WHERE r.operation = ? AND r.state = 'final' AND a.action = 'commerce.order.status_change' AND a.entity_id = ? AND a.user_id = ?`)
      .bind(acceptance.operation, order.id, acceptance.actor).first();
    const same = sold && sold.id === order.checkout_id && sold.user === order.user_id
      && JSON.stringify(parseQuote(order.lines)) === JSON.stringify(sold.lines)
      && paymentIssues(asSubject(tx, completion), sold.lines).every((issue) => accepted && /^(amount_mismatch:|paid_price_mismatch:|line_total_mismatch$)/.test(issue))
      && sold.lines.length === lines.length
      && sold.lines.every((q) => lines.some((l) => l.package_id === q.packageId && l.product_id === q.productId && l.quantity === q.quantity));
    if (!same) return problem('The decision register does not confirm the buyer and the products of this order. The customer needs a solution through Tebex');
  }

  if (await db.prepare(`SELECT 1 FROM entitlements e JOIN order_lines l ON l.id = e.order_line_id WHERE l.order_id = ?
      AND (e.user_id IS NOT ? OR e.product_id IS NOT l.product_id OR e.source <> 'tebex_purchase')`).bind(order.id, order.user_id).first()) {
    return problem('An access record does not match the buyer and line');
  }
  const revoked = (await committedBy(register, 'entitlement.revoke', 'transaction', tx)).map((e) => ({ product: (JSON.parse(e.refs) as { product: string }).product, at: e.effective_at }));
  const bars = revoked.map((r) => db.prepare(`INSERT INTO access_bars (transaction_id, product_id, revoked_at, case_id, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`)
    .bind(tx, r.product, r.at, caseId, at));
  const opens = order.status === 'paid' && order.others === 0;
  return {
    ok: true as const, orderId: order.id, opens,
    statements: () => [
      release, ...bars,
      ...(opens ? [
        db.prepare(`UPDATE entitlements SET status = 'active' WHERE status = 'suspended' AND user_id = ?1 AND EXISTS (SELECT 1 FROM order_lines l
          WHERE l.id = entitlements.order_line_id AND l.order_id = ?2 AND l.product_id = entitlements.product_id)
          AND NOT EXISTS (SELECT 1 FROM access_bars b WHERE b.transaction_id = ?3 AND b.product_id = entitlements.product_id)`).bind(order.user_id, order.id, tx),
        // A lost access record comes back only if nothing says that this access had ended.
        db.prepare(`INSERT INTO entitlements (id, user_id, product_id, order_line_id, source, status, granted_at)
          SELECT ${ID_OF_H}, ?1, l.product_id, l.id, 'tebex_purchase', 'active', ?4 FROM (SELECT hex(randomblob(16)) AS h, * FROM order_lines) l WHERE l.order_id = ?2
            AND NOT EXISTS (SELECT 1 FROM entitlements e WHERE e.order_line_id = l.id)
            AND NOT EXISTS (SELECT 1 FROM access_bars b WHERE b.transaction_id = ?3 AND b.product_id = l.product_id)
            AND NOT EXISTS (SELECT 1 FROM activity_log a WHERE a.action = 'commerce.entitlement.revoke' AND a.details ->> 'targetUserId' = ?1
              AND a.details ->> 'productId' = l.product_id AND NOT EXISTS (SELECT 1 FROM entitlements x WHERE x.id = a.entity_id))`)
          .bind(order.user_id, order.id, tx, at),
      ] : []),
    ],
  };
}

/** The case that says a refund request or its decision got lost. A new request must not pass over it. */
export const lostRefund = (db: D1Database, transactionId: string) => db.prepare(
  `SELECT c.reference FROM recovery_cases c JOIN case_items i ON i.case_id = c.id WHERE c.transaction_id = ?1
     AND i.code IN (SELECT value FROM json_each(?2)) LIMIT 1`,
).bind(transactionId, JSON.stringify(LOST_REFUND_CODES)).first<string>('reference');

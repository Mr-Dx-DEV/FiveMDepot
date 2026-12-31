/**
 * When a checkout may lead to a payment page (MP33 row 4). One rule for starting, resuming, continuing and
 * polling a checkout, so no route can hand out a new or a stored payment link that another route refuses.
 * The database repeats the hold part of it (0030 checkouts_held_redirect).
 */
import { legalComplete } from './legal-store';

export type Blocked = 'held' | 'paid' | 'legal';

/**
 * Why this checkout may not lead to a payment page now. Null: it may.
 *
 * held  a case holds a payment of this checkout, also one whose order the database does not have
 * paid  Tebex already reported a payment for it, so a second payment would be a second charge
 * legal the terms, the refund policy or the contact page in force cannot be read
 */
export async function paymentBlocked(db: D1Database, checkout: { id: string; order_ref: string }, environment: string, now = new Date()): Promise<Blocked | null> {
  const row = await db.prepare(
    `SELECT
       NOT EXISTS (SELECT 1 FROM checkouts c JOIN commerce_receipts r ON r.operation = c.id AND r.action = 'checkout' AND r.state = 'final'
         WHERE c.id = ?1 AND c.order_ref = ?2 AND c.status IN ('open','redirected') AND c.expires_at > ?3
           AND c.user_id = r.refs ->> 'user' AND c.order_ref = r.refs ->> 'ref' AND json(c.lines) = json_extract(r.refs, '$.lines'))
       OR EXISTS (SELECT 1 FROM case_items i JOIN commerce_holds h ON h.case_id = i.case_id AND h.released_at IS NULL WHERE i.entity = 'checkout' AND i.entity_id IN (?1, ?2))
       OR EXISTS (SELECT 1 FROM orders o JOIN commerce_holds h ON h.transaction_id = o.transaction_id AND h.released_at IS NULL WHERE o.checkout_id = ?1)
       OR EXISTS (SELECT 1 FROM payment_evidence p JOIN commerce_holds h ON h.transaction_id = p.transaction_id AND h.released_at IS NULL WHERE p.order_ref = ?2) AS held,
       EXISTS (SELECT 1 FROM orders o WHERE o.checkout_id = ?1 AND o.status <> 'declined')
       OR EXISTS (SELECT 1 FROM payment_evidence p WHERE p.order_ref = ?2 AND p.type = 'payment.completed') AS paid`,
  ).bind(checkout.id, checkout.order_ref, now.toISOString()).first<{ held: number; paid: number }>();
  if (row?.held) return 'held';
  if (row?.paid) return 'paid';
  if (!await legalComplete(db, now, environment)) return 'legal';
  return null;
}

/**
 * Products of this account whose earlier checkout a case holds. Selling them again could charge twice for
 * a purchase that the restored database lost. Other products stay on sale.
 */
export async function heldProducts(db: D1Database, userId: string, productIds: string[]): Promise<string[]> {
  const { results } = await db.prepare(
    `SELECT DISTINCT j.value ->> 'productId' AS product FROM checkouts c, json_each(c.lines) j
     WHERE c.user_id = ?1 AND j.value ->> 'productId' IN (SELECT value FROM json_each(?2))
       AND EXISTS (SELECT 1 FROM case_items i JOIN commerce_holds h ON h.case_id = i.case_id AND h.released_at IS NULL
         WHERE (i.entity = 'checkout' AND i.entity_id IN (c.id, c.order_ref))
           OR EXISTS (SELECT 1 FROM orders o WHERE o.transaction_id = h.transaction_id AND o.checkout_id = c.id)
           OR EXISTS (SELECT 1 FROM payment_evidence p WHERE p.transaction_id = h.transaction_id AND p.order_ref = c.order_ref))
     UNION SELECT j.value FROM case_items i JOIN commerce_holds h ON h.case_id = i.case_id AND h.released_at IS NULL,
       json_each(i.facts, '$.products') j WHERE i.code = 'checkout_missing' AND i.facts ->> 'user' = ?1
       AND j.value IN (SELECT value FROM json_each(?2))`,
  ).bind(userId, JSON.stringify(productIds)).all<{ product: string }>();
  return results.map((r) => r.product);
}

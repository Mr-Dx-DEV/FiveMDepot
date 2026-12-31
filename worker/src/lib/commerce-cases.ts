/**
 * Cases: what a person has to settle (MP32A contract D, tables in migration 0030).
 *
 * The same subject has one open case, so a second report adds its reasons there and opens nothing. Two
 * accounts are never combined: a claim of a customer is a case of its own. The database keeps the
 * purchase of a case closed (commerce_holds) and never deletes or reopens one.
 */

/**
 * A new row ID made by the database, for statements that insert from a query. `h` is a column with
 * hex(randomblob(16)) of the row source, because SQLite computes an uncorrelated subquery only once.
 */
export const ID_OF_H = `lower(substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-4' || substr(h, 14, 3) || '-8' || substr(h, 18, 3) || '-' || substr(h, 21, 12))`;

export interface CaseItem {
  code: string; entity: string; entityId: string; detail: string;
  /** What the outside witness said, IDs, dates, statuses and amounts only. A settlement has to meet it. */
  facts?: Record<string, unknown> | null;
}
export interface CaseReport {
  /** What the case is about, for example payment:<transaction>. */
  subject: string;
  transactionId?: string | null;
  /** Only an account whose ownership is already established by its own checkout. */
  userId?: string | null;
  nextAction: string;
  items: CaseItem[];
  source: 'check' | 'customer' | 'staff' | 'system';
  /** 'system', 'operator' or an account ID. */
  actor: string;
  /** Keeps every access through this payment closed. */
  hold: boolean;
  /** Only create this hold when an open claimant differs from the known buyer or another claimant. */
  competingOnly?: boolean;
  /** A case that existed before a restore keeps its reference and its dates (a recovered customer claim). */
  id?: string;
  reference?: string;
  openedAt?: string;
}

const DAY = 86_400_000;
/** Two working days. Provisional until the owner has approved the support times. */
export function respondBy(now: Date): Date {
  const at = new Date(now);
  for (let days = 0; days < 2;) {
    at.setTime(at.getTime() + DAY);
    if (at.getUTCDay() !== 0 && at.getUTCDay() !== 6) days += 1;
  }
  return at;
}
export const resolveBy = (now: Date) => new Date(now.getTime() + 14 * DAY);

export const newReference = () =>
  'RC-' + Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();

/**
 * Opens the case or adds to the open one. Repeating changes nothing. A reason that a person already
 * settled as closed does not come back: its hold is still in place.
 */
export function caseStatements(db: D1Database, report: CaseReport, at: string): D1PreparedStatement[] {
  const opened = report.openedAt ?? at;
  const now = new Date(opened);
  const items = JSON.stringify(report.items.map((i) => ({ ...i, detail: i.detail.slice(0, 2000), facts: i.facts ? JSON.stringify(i.facts) : null })));
  const conflict = report.competingOnly ? `AND EXISTS (SELECT 1 FROM case_claims m JOIN recovery_cases k ON k.id = m.case_id
    WHERE k.transaction_id = ?4 AND k.status = 'open' AND (EXISTS (SELECT 1 FROM orders o WHERE o.transaction_id = ?4 AND o.user_id <> m.user_id)
      OR EXISTS (SELECT 1 FROM case_claims x JOIN recovery_cases y ON y.id = x.case_id
        WHERE y.transaction_id = ?4 AND y.status = 'open' AND x.user_id <> m.user_id)))` : '';
  const open = `(SELECT id FROM recovery_cases WHERE subject = ?1 AND status = 'open')`;
  return [
    db.prepare(
      `INSERT INTO recovery_cases (id, reference, subject, transaction_id, user_id, next_action, respond_by, resolve_by, opened_at)
       SELECT ?2, ?3, ?1, ?4, ?5, ?6, ?7, ?8, ?9 WHERE ${open} IS NULL ${conflict} AND EXISTS (SELECT 1 FROM json_each(?10) j WHERE NOT EXISTS (
         SELECT 1 FROM case_items i JOIN recovery_cases c ON c.id = i.case_id AND c.subject = ?1 AND c.outcome = 'closed'
         WHERE i.code = j.value ->> 'code' AND i.entity = j.value ->> 'entity' AND i.entity_id = j.value ->> 'entityId' AND i.detail = j.value ->> 'detail' AND i.facts IS (j.value ->> 'facts')))`,
    ).bind(report.subject, report.id ?? crypto.randomUUID(), report.reference ?? newReference(), report.transactionId ?? null, report.userId ?? null, report.nextAction,
      respondBy(now).toISOString(), resolveBy(now).toISOString(), opened, items),
    db.prepare(
      `INSERT INTO case_items (id, case_id, code, entity, entity_id, detail, source, created_at, facts)
       SELECT ${ID_OF_H},
         case_id, item ->> 'code', item ->> 'entity', item ->> 'entityId', item ->> 'detail', ?3, ?4, item ->> 'facts'
       FROM (SELECT hex(randomblob(16)) AS h, ${open} AS case_id, j.value AS item FROM json_each(?2) j)
       WHERE case_id IS NOT NULL ON CONFLICT DO NOTHING`,
    ).bind(report.subject, items, report.source, at),
    db.prepare(
      `INSERT INTO case_events (id, case_id, kind, actor, created_at) SELECT ?2, c.id, 'opened', ?3, ?4 FROM recovery_cases c
       WHERE c.subject = ?1 AND c.status = 'open' AND NOT EXISTS (SELECT 1 FROM case_events e WHERE e.case_id = c.id)`,
    ).bind(report.subject, crypto.randomUUID(), report.actor, at),
    ...(report.hold && report.transactionId ? [
      db.prepare(`INSERT INTO commerce_holds (case_id, transaction_id, created_at) SELECT c.id, ?2, ?3 FROM recovery_cases c
        WHERE c.subject = ?1 AND c.status = 'open' ON CONFLICT DO NOTHING`).bind(report.subject, report.transactionId, at),
      // The buyer sees the case in the account anyway. The email is one more way, sent once per case.
      db.prepare(`INSERT INTO email_outbox (id, dedupe_key, template, user_id, status)
        SELECT ?2, 'order_case:' || o.id || ':' || c.reference, 'order_case', o.user_id, 'pending'
        FROM recovery_cases c JOIN orders o ON o.transaction_id = c.transaction_id AND o.user_id = c.user_id
        WHERE c.subject = ?1 AND c.status = 'open' ON CONFLICT (dedupe_key) DO NOTHING`).bind(report.subject, crypto.randomUUID()),
    ] : []),
  ];
}

export function caseEvent(db: D1Database, caseId: string, kind: 'claim' | 'linked' | 'settled', actor: string, note: string, at: string) {
  return db.prepare('INSERT INTO case_events (id, case_id, kind, actor, note, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), caseId, kind, actor, note.slice(0, 1000), at);
}

/** Codes that say a decision about a refund existed. A new request must not pass over it. */
export const LOST_REFUND_CODES = ['refund_request_missing', 'refund_decision_missing', 'refund_decision_differs'];

/**
 * The job. A case or an approved refund that waits too long comes back to the owner as an issue, once.
 * Nothing expires and nothing is decided here.
 */
export async function remind(db: D1Database, now: Date): Promise<{ overdue: number; refunds: number }> {
  const at = now.toISOString();
  const cases = await db.prepare(
    `SELECT id, reference, transaction_id AS tx FROM recovery_cases c WHERE status = 'open'
       AND ((respond_by < ?1 AND NOT EXISTS (SELECT 1 FROM case_events e WHERE e.case_id = c.id AND e.kind = 'overdue'))
         OR (resolve_by < ?1 AND NOT EXISTS (SELECT 1 FROM case_events e WHERE e.case_id = c.id AND e.kind = 'overdue' AND e.created_at > c.resolve_by)))
     ORDER BY respond_by LIMIT 20`,
  ).bind(at).all<{ id: string; reference: string; tx: string | null }>();
  for (const c of cases.results) {
    await db.batch([
      db.prepare(`INSERT INTO case_events (id, case_id, kind, actor, created_at) VALUES (?, ?, 'overdue', 'system', ?)`).bind(crypto.randomUUID(), c.id, at),
      db.prepare(`INSERT INTO commerce_issues (id, kind, transaction_id, status, note) SELECT ?, 'case_overdue', ?, 'open', ?
        WHERE NOT EXISTS (SELECT 1 FROM commerce_issues WHERE kind = 'case_overdue' AND status = 'open' AND note = ?3)`)
        .bind(crypto.randomUUID(), c.tx, `Case ${c.reference} is past its target date. The customer still waits for an answer`),
    ]);
  }
  const refunds = await db.prepare(
    `INSERT INTO commerce_issues (id, kind, order_id, transaction_id, status, note)
     SELECT ${ID_OF_H},
       'refund_unconfirmed', order_id, tx, 'open', 'This refund was approved, but Tebex has not reported it. Make the refund in Tebex, or check it there'
     FROM (SELECT hex(randomblob(16)) AS h, o.id AS order_id, o.transaction_id AS tx FROM refund_requests r JOIN orders o ON o.id = r.order_id
       WHERE r.status = 'approved' AND r.decided_at < ? AND NOT EXISTS (SELECT 1 FROM provider_outcome p WHERE p.transaction_id = o.transaction_id)
         AND NOT EXISTS (SELECT 1 FROM commerce_issues i WHERE i.order_id = o.id AND i.kind = 'refund_unconfirmed') LIMIT 20)`,
  ).bind(new Date(now.getTime() - 7 * DAY).toISOString()).run();
  return { overdue: cases.results.length, refunds: refunds.meta.changes };
}

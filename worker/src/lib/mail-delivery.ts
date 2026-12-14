import { iso } from '../domain/identity-policy';
import type { MailOutcome, MailTemplate } from './mailer';

// Phase 4F delivery records and reconciliation (capture only). One row per logical send, keyed by
// the proof or notice id. No address, link, token or body. The server never resends: a user's own
// resend is a new operation with a new row. State moves forward only (migration 0010 enforces it).

export type MailClass = 'routine' | 'recovery' | 'critical';
export type DeliveryState = 'held' | 'pending' | 'accepted' | 'rejected' | 'suppressed' | 'delayed' | 'unknown';
export type ReportedState = Exclude<DeliveryState, 'held' | 'pending'>;

/** An attempt still 'pending' after this long can no longer report (the send timeout is 10 s). */
export const PENDING_STALE_MS = 60_000;

const FROM: Readonly<Record<ReportedState, readonly DeliveryState[]>> = {
  accepted: ['pending', 'unknown', 'delayed'],
  rejected: ['held', 'pending', 'unknown', 'delayed', 'accepted'],
  suppressed: ['pending', 'unknown', 'delayed', 'accepted'],
  delayed: ['pending', 'unknown'],
  unknown: ['pending'],
};

export const stateOfOutcome = (outcome: MailOutcome): ReportedState =>
  outcome === 'sent' || outcome === 'duplicate' ? 'accepted' : outcome;

export function deliveryStatement(
  db: D1Database,
  input: { id: string; template: MailTemplate; mailClass: MailClass; userId?: string | null; state?: 'pending' | 'held' },
  now: Date,
) {
  const at = iso(now);
  return db
    .prepare('INSERT INTO mail_deliveries (id, template, class, user_id, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(input.id, input.template, input.mailClass, input.userId ?? null, input.state ?? 'pending', at, at);
}

/** Apply a transport report. Repeated, late or backwards reports change nothing and return false. */
export async function recordDelivery(db: D1Database, id: string, state: ReportedState, now: Date): Promise<boolean> {
  const from = FROM[state];
  const at = iso(now);
  const res = await db
    .prepare(`UPDATE mail_deliveries SET state = ?, updated_at = max(updated_at, ?) WHERE id = ? AND state IN (${from.map(() => '?').join(', ')})`)
    .bind(state, at, id, ...from)
    .run();
  return res.meta.changes === 1;
}

/** Reconcile before a new operation: attempts that never reported become 'unknown', never resent. */
export async function settleStaleDeliveries(db: D1Database, now: Date): Promise<number> {
  const res = await db
    .prepare("UPDATE mail_deliveries SET state = 'unknown', updated_at = max(updated_at, ?) WHERE state = 'pending' AND created_at <= ?")
    .bind(iso(now), iso(now.getTime() - PENDING_STALE_MS))
    .run();
  return res.meta.changes;
}

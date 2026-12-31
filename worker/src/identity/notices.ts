import { registered, type Register } from '../lib/decision-register';
import { loginAlertsEnabled } from '../lib/account-store';
import { assertOne, classifyDbError } from '../lib/atomic-guard';
import type { Logger } from '../lib/logger';
import { deliveryStatement, recordDelivery, settleStaleDeliveries, stateOfOutcome, type MailClass } from '../lib/mail-delivery';
import { deliver, ORDER_NOTICES, type MailMessage, type NoticeTemplate, type OrderTemplate } from '../lib/mailer';
import { reservationStatements, type Reservation } from '../lib/rate-limit';
import { recipientAllowed, type AuthLimits, type IdentityRuntime } from './runtime';

// Phase 4F notification policy (capture only). Notices carry no link and share the mail budget:
// combined plus routine aggregate, never the recovery reserve. Ordinary and critical mail each
// have their own ceiling inside the aggregate, counted apart. A critical notice refused by budget
// is held (never attempted) and sent once later; real delivery first needs a reliable scheduler
// for that. A routine login notice refused by budget is dropped.
//
// Phase 4G: login notices honour the customer's opt-out (default on); critical notices ignore it.
// A deletion notice is linked to its request. Before any attempt, immediate or held, it is
// re-checked: a "scheduled" notice only while that request is still open, a "cancelled" notice only
// while no newer request exists. Stale notices are never sent (held ones become 'rejected'), and the
// dates in the message come from the request itself, not from when capacity became available.
//
// 4G review: the reads above can be overtaken by a concurrent cancellation, re-request, suspension,
// purge or opt-out. Every claim (immediate, held or flushed) therefore carries eligibilityGuard in
// the same batch, which re-checks recipient, opt-out and freshness at commit and aborts the claim,
// with its budget, when anything changed. A lost claim is never attempted.
//
// 4G review round 1: a deletion notice exists only for a deletion request. Every deletion notice is
// linked to its request (enforced by the Notice type at every call site); an unlinked deletion row
// (for example one held before 0012) is rejected before any budget or delivery, and the claim guard
// refuses a deletion template without a request. No association is ever inferred from the user.

/** Login and order notices are routine; everything else is mandatory and critical. */
export const noticeClass = (template: NoticeTemplate): Exclude<MailClass, 'recovery'> =>
  (template === 'new-sign-in' || (ORDER_NOTICES as readonly string[]).includes(template) ? 'routine' : 'critical');

/** Combined, routine aggregate and own-category reservations for one send. */
export function routineReservations(limits: AuthLimits, category: 'ordinary' | 'critical'): Reservation[] {
  const scope = (subject: string, rules: AuthLimits['mail'] = []) =>
    rules.map((l): Reservation => ({ dimension: 'global_cost', subject, windowSeconds: l.windowSeconds, cap: l.cap }));
  return [
    ...scope('all', limits.mail),
    ...scope('routine', limits.routineMail),
    ...scope(category, category === 'critical' ? limits.criticalMail : limits.ordinaryMail),
  ];
}

/** Claimant recovery: per address, combined and the recovery reserve. Never a routine scope. */
export function recoveryReservations(limits: AuthLimits, email: string): Reservation[] {
  const scope = (dimension: Reservation['dimension'], subject: string, rules: AuthLimits['mail'] = []) =>
    rules.map((l): Reservation => ({ dimension, subject, windowSeconds: l.windowSeconds, cap: l.cap }));
  return [
    ...scope('email_target', email, limits.recovery?.target),
    ...scope('global_cost', 'all', limits.mail),
    ...scope('global_cost', 'recovery', limits.recovery?.global),
  ];
}

export type DeletionTemplate = 'deletion-scheduled' | 'deletion-cancelled';
export const isDeletionTemplate = (template: string): template is DeletionTemplate =>
  template === 'deletion-scheduled' || template === 'deletion-cancelled';

/** A login notice, or a deletion notice that always names the deletion request it reports. */
type Notice =
  | { template: 'new-sign-in'; userId: string; method?: NonNullable<MailMessage['notice']>['method'] }
  | { template: DeletionTemplate; userId: string; deletionRequestId: string };

type NoticeDates = { at: string; purgeAfter?: string };

/** Freshness of a linked deletion notice and the request's own dates, or null when stale. */
export async function deletionNoticeDates(db: D1Database, requestId: string, userId: string, template: NoticeTemplate): Promise<NoticeDates | null> {
  if (template !== 'deletion-scheduled' && template !== 'deletion-cancelled') return null;
  const row = await db
    .prepare(`SELECT d.requested_at AS requestedAt, d.purge_after AS purgeAfter, d.cancelled_at AS cancelledAt, d.purged_at AS purgedAt,
        EXISTS (SELECT 1 FROM deletion_requests n WHERE n.user_id = d.user_id AND n.id <> d.id
          AND n.requested_at >= COALESCE(d.cancelled_at, d.requested_at)) AS superseded
      FROM deletion_requests d JOIN users u ON u.id = d.user_id WHERE d.id = ? AND d.user_id = ? AND u.status = 'active'`)
    .bind(requestId, userId)
    .first<{ requestedAt: string; purgeAfter: string; cancelledAt: string | null; purgedAt: string | null; superseded: number }>();
  if (!row || row.purgedAt) return null;
  if (template === 'deletion-scheduled') return row.cancelledAt ? null : { at: row.requestedAt, purgeAfter: row.purgeAfter };
  return row.cancelledAt && !row.superseded ? { at: row.cancelledAt } : null;
}

/**
 * Claim-time eligibility: aborts the batch (the NOT NULL anchor of atomic-guard) unless the account
 * is still active with this verified address, a login notice is still wanted, a deletion notice
 * names a request (and only a deletion notice does), and that request is still the same open
 * (scheduled) or latest (cancelled) request of this account at the same instant.
 */
export function eligibilityGuard(db: D1Database, n: { userId: string; to: string; template: NoticeTemplate; requestId?: string | null; at?: string }) {
  return db
    .prepare(`INSERT INTO auth_operations (target_id, id, kind, target_type, created_at)
      SELECT NULL, '00000000-0000-0000-0000-000000000000', 'user.transition', 'user', '2000-01-01T00:00:00.000Z'
      WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = ?1 AND u.status = 'active' AND u.email_verified_at IS NOT NULL AND u.email = ?2
        AND (?3 <> 'new-sign-in' OR NOT EXISTS (SELECT 1 FROM notification_preferences p WHERE p.user_id = u.id AND p.login_alerts = 0))
        AND (?3 IN ('deletion-scheduled', 'deletion-cancelled')) = (?4 IS NOT NULL)
        AND (?4 IS NULL OR EXISTS (SELECT 1 FROM deletion_requests d WHERE d.id = ?4 AND d.user_id = u.id AND d.purged_at IS NULL AND (
          (?3 = 'deletion-scheduled' AND d.cancelled_at IS NULL AND d.requested_at = ?5)
          OR (?3 = 'deletion-cancelled' AND d.cancelled_at = ?5 AND NOT EXISTS (SELECT 1 FROM deletion_requests r
            WHERE r.user_id = d.user_id AND r.id <> d.id AND r.requested_at >= d.cancelled_at))))))`)
    .bind(n.userId, n.to, n.template, n.requestId ?? null, n.at ?? null);
}

/** True when a claim batch failed only because eligibilityGuard (or a lost claim) aborted it. */
const lostClaim = (error: unknown) => classifyDbError(error).reason === 'lost';

function linkStatement(db: D1Database, deliveryId: string, requestId: string, template: NoticeTemplate) {
  return db.prepare('INSERT INTO deletion_notices (delivery_id, request_id, kind) VALUES (?, ?, ?)')
    .bind(deliveryId, requestId, template === 'deletion-scheduled' ? 'scheduled' : 'cancelled');
}

async function recipient(rt: Pick<IdentityRuntime, 'db' | 'recipients'>, userId: string): Promise<string | null> {
  const email = await rt.db.prepare("SELECT email FROM users WHERE id = ? AND status = 'active' AND email_verified_at IS NOT NULL")
    .bind(userId).first<string>('email');
  return email && recipientAllowed(rt, email) ? email : null;
}

/** Commit the budget with its claim statements, or report that a cap refused it. */
async function spend(rt: IdentityRuntime, mailClass: 'routine' | 'critical', claim: D1PreparedStatement[], now: Date, to?: string): Promise<boolean> {
  // Login notices also carry the per-address caps (counted apart from proof mail, so a notice
  // never delays a sign-in link). Without them one account could drain the shared routine budget.
  const reservations: Reservation[] = [
    ...(mailClass === 'routine' && to
      ? rt.limits.emailTarget.map((l): Reservation => ({ dimension: 'email_target', subject: to, windowSeconds: l.windowSeconds, cap: l.cap }))
      : []),
    ...routineReservations(rt.limits, mailClass === 'critical' ? 'critical' : 'ordinary'),
  ];
  const budget = await reservationStatements(rt.db, rt.keys.rateLimit, { environment: rt.environment, action: 'auth.notice', reservations }, now);
  try {
    await rt.db.batch([...budget, ...claim]);
    return true;
  } catch (error) {
    if (error instanceof Error && /CHECK constraint failed: rate_limit_cap/.test(error.message)) return false;
    throw error;
  }
}

async function attempt(rt: IdentityRuntime, log: Logger, id: string, to: string, template: NoticeTemplate, notice: NonNullable<MailMessage['notice']>) {
  const outcome = await deliver(rt.mailer, { to, template, notice, idempotencyKey: id });
  await recordDelivery(rt.db, id, stateOfOutcome(outcome), rt.clock());
  log.info('auth.mail', { template, outcome });
  return stateOfOutcome(outcome);
}

/** Held critical notices, oldest first, while capacity lasts. Each is claimed and sent once. */
export async function flushHeldNotices(rt: IdentityRuntime, log: Logger, limit = 10): Promise<number> {
  const { results } = await rt.db
    .prepare(`SELECT m.id, m.template, m.user_id AS userId, m.created_at AS createdAt, n.request_id AS requestId
      FROM mail_deliveries m LEFT JOIN deletion_notices n ON n.delivery_id = m.id WHERE m.state = 'held' ORDER BY m.created_at LIMIT ?`)
    .bind(limit)
    .all<{ id: string; template: NoticeTemplate; userId: string; createdAt: string; requestId: string | null }>();
  let sent = 0;
  for (const row of results) {
    if (isDeletionTemplate(row.template) !== (row.requestId !== null)) {
      // An unlinked deletion notice (or a link on another template) is never sent: closed before any budget.
      await recordDelivery(rt.db, row.id, 'rejected', rt.clock());
      log.info('auth.notice_skipped', { template: row.template, reason: 'unlinked' });
      continue;
    }
    const to = await recipient(rt, row.userId);
    const dates: NoticeDates | null = row.requestId ? await deletionNoticeDates(rt.db, row.requestId, row.userId, row.template) : { at: row.createdAt };
    if (!to || !dates) {
      await recordDelivery(rt.db, row.id, 'rejected', rt.clock());
      if (!dates) log.info('auth.notice_skipped', { template: row.template, reason: 'stale' });
      continue;
    }
    const now = rt.clock();
    const claim = rt.db.prepare("UPDATE mail_deliveries SET state = 'pending', updated_at = max(updated_at, ?) WHERE id = ? AND state = 'held'")
      .bind(now.toISOString(), row.id);
    const eligible = eligibilityGuard(rt.db, { userId: row.userId, to, template: row.template, requestId: row.requestId, at: dates.at });
    // A concurrent flush that lost the claim, or a change since the reads above, rolls the claim and
    // its budget back. The row stays held and the next flush re-reads (and then rejects) it.
    try {
      if (!(await spend(rt, 'critical', [claim, assertOne(rt.db), eligible], now))) break;
    } catch (error) {
      if (lostClaim(error)) log.info('auth.notice_skipped', { template: row.template, reason: 'claim_lost' });
      continue;
    }
    await attempt(rt, log, row.id, to, row.template, dates);
    sent++;
  }
  return sent;
}

/**
 * Order emails queued by the payment writer (email_outbox), the oldest of each buyer first, so one
 * address at its limit never fills the page. An email whose order has moved on is dropped. The claim turns the row to
 * 'sent' and opens its mail_deliveries record in one batch, before the attempt, so an email whose
 * outcome is unknown is never sent twice. Without budget the rows simply wait for the next run.
 *
 * An email says only what the order shows at that moment (view order_standing, 0030): a refund or a
 * chargeback that Tebex reported, and nothing "open" while a case holds the order. An order whose approval
 * is not in the register yet waits.
 */
export async function sendOrderNotices(rt: IdentityRuntime, log: Logger, limit = 10, register?: Register): Promise<number> {
  if (!rt.limits.mail.length) return 0;
  const { results } = await rt.db
    .prepare(`SELECT e.id, e.dedupe_key AS noticeKey, o.transaction_id AS tx, replace(e.template, '_', '-') AS template, e.user_id AS userId, o.id AS orderId, o.last_event_at AS at,
        (SELECT s.shown FROM order_standing s WHERE s.order_id = o.id) AS shown
      FROM email_outbox e LEFT JOIN orders o ON o.id = substr(e.dedupe_key, length(e.template) + 2, 36) AND o.user_id = e.user_id
        AND ((e.template = 'order_case' AND EXISTS (SELECT 1 FROM recovery_cases c WHERE c.transaction_id = o.transaction_id
          AND c.user_id = o.user_id AND e.dedupe_key = 'order_case:' || o.id || ':' || c.reference || CASE WHEN c.status = 'settled' THEN ':settled' ELSE '' END)) OR (SELECT s.shown FROM order_standing s WHERE s.order_id = o.id) = CASE e.template WHEN 'order_confirmation' THEN 'paid' WHEN 'order_restored' THEN 'paid' WHEN 'order_review' THEN 'review'
          WHEN 'order_disputed' THEN 'disputed' WHEN 'order_refunded' THEN 'refunded' WHEN 'order_charged_back' THEN 'charged_back' END)
      WHERE e.status = 'pending' AND e.template GLOB 'order_*' AND NOT EXISTS (SELECT 1 FROM commerce_receipts r
        WHERE r.opens = substr(e.dedupe_key, length(e.template) + 2, 36) AND r.state = 'pending')
      ORDER BY row_number() OVER (PARTITION BY e.user_id ORDER BY e.created_at), e.created_at LIMIT ?`)
    .bind(limit)
    .all<{ id: string; noticeKey: string; tx: string; template: OrderTemplate; userId: string; orderId: string | null; at: string; shown: string | null }>();
  let sent = 0;
  for (const row of results) {
    const to = row.orderId ? await recipient(rt, row.userId) : null;
    const at = row.orderId ? new Date(row.at).toISOString() : '';
    if (!to) {
      // The order moved on (a refund before the confirmation) or the account is closed.
      await rt.db.prepare("UPDATE email_outbox SET status = 'failed' WHERE id = ? AND status = 'pending'").bind(row.id).run();
      log.info('auth.notice_skipped', { template: row.template, reason: 'stale' });
      continue;
    }
    const now = rt.clock();
    try {
      if (!(await spend(rt, 'routine', [
        rt.db.prepare(`UPDATE email_outbox SET status = 'sent', attempts = attempts + 1
          WHERE id = ?1 AND status = 'pending' AND EXISTS (
            SELECT 1 FROM orders o JOIN order_standing s ON s.order_id = o.id WHERE o.id = ?2 AND o.user_id = ?3 AND o.last_event_at = ?4
              AND (email_outbox.template = 'order_case' OR s.shown = ?5))`)
          .bind(row.id, row.orderId, row.userId, row.at, row.shown),
        assertOne(rt.db),
        deliveryStatement(rt.db, { id: row.id, template: row.template, mailClass: 'routine', userId: row.userId }, now),
        eligibilityGuard(rt.db, { userId: row.userId, to, template: row.template }),
      ], now, to))) continue; // this address or the whole budget is at its cap: the others still get their turn
    } catch (error) {
      if (!lostClaim(error)) throw error;
      log.info('auth.notice_skipped', { template: row.template, reason: 'claim_lost' });
      continue;
    }
    // A delivery claim is never proof of delivery. Scheduled sends have an independent
    // record before the external attempt, and a separate result with the same notice ID.
    const record = async (action: string, state?: string) => {
      if (!register) return true; // isolated capture tests
      const { final } = await registered(rt.db, register, {
        operation: action === 'notice.attempt' ? row.id : crypto.randomUUID(), action, actor: null,
        refs: { notice: row.id, key: row.noticeKey, transaction: row.tx, order: row.orderId, user: row.userId, state },
      }, (receipt) => rt.db.batch([receipt]));
      return final;
    };
    if (!await record('notice.attempt')) continue;
    if (register && (!await rt.db.prepare(`SELECT 1 FROM orders o JOIN order_standing s ON o.id = s.order_id
        JOIN commerce_state cs ON cs.data_epoch = ? WHERE o.id = ? AND o.user_id = ? AND o.last_event_at = ? AND s.shown = ?`)
      .bind(register.epoch, row.orderId, row.userId, row.at, row.shown).first() || to !== await recipient(rt, row.userId))) continue;
    const state = await attempt(rt, log, row.id, to, row.template, { at, order: row.orderId! });
    await record('notice.result', state);
    sent++;
  }
  return sent;
}

/** Send one notice after the change it reports has committed. Never retried. */
export async function sendNotice(rt: IdentityRuntime, log: Logger, notice: Notice): Promise<void> {
  if (!rt.limits.mail.length) return;
  await settleStaleDeliveries(rt.db, rt.clock());
  await flushHeldNotices(rt, log);
  const to = await recipient(rt, notice.userId);
  if (!to) return;
  if (notice.template === 'new-sign-in' && !(await loginAlertsEnabled(rt.db, notice.userId))) {
    log.info('auth.notice_skipped', { template: notice.template, reason: 'opted_out' });
    return;
  }
  const raw: unknown = 'deletionRequestId' in notice ? notice.deletionRequestId : undefined;
  const requestId = typeof raw === 'string' && raw ? raw : undefined;
  if (isDeletionTemplate(notice.template) && !requestId) {
    // Defence in depth for untyped callers: never infer the request from the user.
    log.info('auth.notice_skipped', { template: notice.template, reason: 'unlinked' });
    return;
  }
  const linked = requestId ? await deletionNoticeDates(rt.db, requestId, notice.userId, notice.template) : null;
  if (requestId && !linked) {
    log.info('auth.notice_skipped', { template: notice.template, reason: 'stale' });
    return;
  }
  const now = rt.clock();
  const id = crypto.randomUUID();
  const mailClass = noticeClass(notice.template);
  const record = { id, template: notice.template, mailClass, userId: notice.userId };
  const link = requestId ? [linkStatement(rt.db, id, requestId, notice.template)] : [];
  const eligible = () => eligibilityGuard(rt.db, { userId: notice.userId, to, template: notice.template, requestId: requestId ?? null, at: linked?.at });
  const stale = () => log.info('auth.notice_skipped', { template: notice.template, reason: 'stale' });
  try {
    if (!(await spend(rt, mailClass, [deliveryStatement(rt.db, record, now), ...link, eligible()], now, to))) {
      if (mailClass === 'critical') await rt.db.batch([deliveryStatement(rt.db, { ...record, state: 'held' }, now), ...link, eligible()]);
      log.warn('auth.notice_deferred', { template: notice.template, held: mailClass === 'critical' });
      return;
    }
  } catch (error) {
    if (!lostClaim(error)) throw error;
    stale();
    return;
  }
  await attempt(rt, log, id, to, notice.template, linked ?? {
    at: now.toISOString(), ...(notice.template === 'new-sign-in' && notice.method ? { method: notice.method } : {}),
  });
}

import { assertOne } from '../lib/atomic-guard';
import type { Logger } from '../lib/logger';
import { deliveryStatement, recordDelivery, settleStaleDeliveries, stateOfOutcome, type MailClass } from '../lib/mail-delivery';
import { deliver, type MailMessage, type NoticeTemplate } from '../lib/mailer';
import { reservationStatements, type Reservation } from '../lib/rate-limit';
import type { AuthLimits, IdentityRuntime } from './runtime';

// Phase 4F notification policy (capture only). Notices carry no link and share the mail budget:
// combined plus routine aggregate, never the recovery reserve. Ordinary and critical mail each
// have their own ceiling inside the aggregate, counted apart. A critical notice refused by budget
// is held (never attempted) and sent once later; real delivery first needs a reliable scheduler
// for that. A routine login notice refused by budget is dropped. Opt-out for login notices needs
// the 4G preference table; until then they are on.

/** Login notices are routine; everything else is mandatory and critical. */
export const noticeClass = (template: NoticeTemplate): Exclude<MailClass, 'recovery'> => (template === 'new-sign-in' ? 'routine' : 'critical');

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

interface Notice {
  template: NoticeTemplate;
  userId: string;
  method?: NonNullable<MailMessage['notice']>['method'];
  purgeAfter?: string;
}

async function recipient(db: D1Database, userId: string): Promise<string | null> {
  const email = await db.prepare("SELECT email FROM users WHERE id = ? AND status = 'active' AND email_verified_at IS NOT NULL")
    .bind(userId).first<string>('email');
  return email?.endsWith('@example.invalid') ? email : null;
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
}

/** Held critical notices, oldest first, while capacity lasts. Each is claimed and sent once. */
export async function flushHeldNotices(rt: IdentityRuntime, log: Logger, limit = 10): Promise<number> {
  const { results } = await rt.db
    .prepare("SELECT id, template, user_id AS userId, created_at AS createdAt FROM mail_deliveries WHERE state = 'held' ORDER BY created_at LIMIT ?")
    .bind(limit)
    .all<{ id: string; template: NoticeTemplate; userId: string; createdAt: string }>();
  let sent = 0;
  for (const row of results) {
    const to = await recipient(rt.db, row.userId);
    if (!to) {
      await recordDelivery(rt.db, row.id, 'rejected', rt.clock());
      continue;
    }
    const now = rt.clock();
    const claim = rt.db.prepare("UPDATE mail_deliveries SET state = 'pending', updated_at = max(updated_at, ?) WHERE id = ? AND state = 'held'")
      .bind(now.toISOString(), row.id);
    // A concurrent flush that lost the claim rolls its budget back with the failed assertion.
    try {
      if (!(await spend(rt, 'critical', [claim, assertOne(rt.db)], now))) break;
    } catch {
      continue;
    }
    await attempt(rt, log, row.id, to, row.template, { at: row.createdAt });
    sent++;
  }
  return sent;
}

/** Send one notice after the change it reports has committed. Never retried. */
export async function sendNotice(rt: IdentityRuntime, log: Logger, notice: Notice): Promise<void> {
  if (!rt.limits.mail.length) return;
  await settleStaleDeliveries(rt.db, rt.clock());
  await flushHeldNotices(rt, log);
  const to = await recipient(rt.db, notice.userId);
  if (!to) return;
  const now = rt.clock();
  const id = crypto.randomUUID();
  const mailClass = noticeClass(notice.template);
  const record = { id, template: notice.template, mailClass, userId: notice.userId };
  if (!(await spend(rt, mailClass, [deliveryStatement(rt.db, record, now)], now, to))) {
    if (mailClass === 'critical') await deliveryStatement(rt.db, { ...record, state: 'held' }, now).run();
    log.warn('auth.notice_deferred', { template: notice.template, held: mailClass === 'critical' });
    return;
  }
  await attempt(rt, log, id, to, notice.template, {
    at: now.toISOString(), ...(notice.method ? { method: notice.method } : {}), ...(notice.purgeAfter ? { purgeAfter: notice.purgeAfter } : {}),
  });
}

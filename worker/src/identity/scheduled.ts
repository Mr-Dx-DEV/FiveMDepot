import { countDueDeletions, countExpiredIdentityRecords, type DeletionCounts, type PurgeCounts } from '../lib/identity-retention';
import { settleStaleDeliveries } from '../lib/mail-delivery';
import type { Logger } from '../lib/logger';
import { flushHeldNotices } from './notices';
import type { IdentityRuntime } from './runtime';

// Scheduled work for the hosted identity runtime (Phase 14). Nothing registers a Cron Trigger:
// wrangler.jsonc has none and the deployed Worker does not export `scheduled`. A reviewed wiring
// step will call this from a handler once the owner provisions a trigger.
//
// Safety properties, each covered by tests:
//  * critical notices only, bounded per run, oldest first, spent against the approved critical
//    budget and never the recovery reserve (flushHeldNotices -> spend);
//  * a concurrent run cannot double send: every notice is claimed by a single guarded UPDATE that
//    a second runner loses, rolling its budget back;
//  * a send whose outcome is unknown stays 'unknown' and is never retried;
//  * deletion and retention are COUNT-ONLY. This module imports no destructive purge function, so
//    permanent deletion cannot be scheduled from here until the owner separately approves it.

const MAX_CRITICAL_PER_RUN = 25;

export interface ScheduledReport {
  mode: 'count-only';
  staleSettled: number;
  criticalSent: number;
  retention: PurgeCounts;
  deletions: DeletionCounts;
}

export async function runIdentityScheduled(rt: IdentityRuntime, log: Logger, options: { criticalLimit?: number } = {}): Promise<ScheduledReport> {
  const limit = Math.min(Math.max(Math.trunc(options.criticalLimit ?? 10), 1), MAX_CRITICAL_PER_RUN);
  const now = rt.clock();
  const staleSettled = await settleStaleDeliveries(rt.db, now);
  const criticalSent = rt.limits.mail.length ? await flushHeldNotices(rt, log, limit) : 0;
  const retention = await countExpiredIdentityRecords(rt.db, now);
  const deletions = await countDueDeletions(rt.db, now);
  // Counts only, never a user, address or token.
  log.info('identity.scheduled', { mode: 'count-only', staleSettled, criticalSent, ...retention, deletionsDue: deletions.due, deletionsHeld: deletions.heldDue });
  return { mode: 'count-only', staleSettled, criticalSent, retention, deletions };
}

/** Keeps commerce closed on a restored database until it was compared and opened (C-14, lib/commerce-recovery.ts). */
import { ApiError } from './errors';

/**
 * `expected` is COMMERCE_DATA_EPOCH. The operator raises it before a restore, so a database that was
 * rolled back reports the older epoch and every commerce route, download check and webhook answers
 * 503. Tebex then sends its events again later. Closing the database does the same whatever the
 * configuration says. A refused epoch is noted once: without that proof that the new epoch is deployed,
 * the database cannot be closed for a recovery (closeForRecovery).
 */
export async function requireReconciledData(db: D1Database, expected: string): Promise<void> {
  const state = await db.prepare('SELECT data_epoch, refused_epoch FROM commerce_state WHERE singleton = 1')
    .first<{ data_epoch: string; refused_epoch: string | null }>();
  const open = !!state && state.data_epoch === expected && expected !== 'closed';
  const refused = open ? null : expected;
  if (state && state.refused_epoch !== refused) {
    await db.prepare('UPDATE commerce_state SET refused_epoch = ?1 WHERE singleton = 1 AND data_epoch = ?2').bind(refused, state.data_epoch).run();
  }
  if (!open) throw new ApiError(503, 'commerce_unavailable', 'Commerce is not currently available');
}

/**
 * Work that began before the database was closed. The database refuses it (0025-0027, 0030). That is a 503 like any other closed request, so the sender tries again.
 */
export async function untilClosed<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (String(error).includes('commerce_closed')) throw new ApiError(503, 'commerce_unavailable', 'Commerce is not currently available');
    throw error;
  }
}

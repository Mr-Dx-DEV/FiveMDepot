import { iso, RETENTION } from '../domain/identity-policy';

// R9 foundation: bounded purge of expired identity records under the provisional OD-14 periods.
// NOT scheduled (no Cron Trigger) and never run against hosted data in Phase 4C. Accounts,
// consent and the admin audit trail are not purged here: deletion (OD-12) and legal retention
// still need approval. Expiry is enforced on every read, so purge is housekeeping only.

const DAY = 86_400_000;

export interface PurgeCounts {
  sessions: number;
  authTokens: number;
  operations: number;
  securityEvents: number;
  rateLimits: number;
  oauthTransactions: number;
  oauthOperations: number;
  proofRequests: number;
  mailDeliveries: number;
}

interface Step {
  key: keyof PurgeCounts;
  table: string;
  cols: string;
  /** SELECT of the rows to remove. The one place a predicate lives, shared by purge and count. */
  inner: string;
  binds: unknown[];
}

function plan(now: Date, limit: number): Step[] {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('purge limit must be 1-1000');
  const t = now.getTime();
  const ended = iso(t - RETENTION.endedSessionsDays * DAY);
  const spent = iso(t - RETENTION.spentTokenDays * DAY);
  const ops = iso(t - RETENTION.operationsDays * DAY);
  const events = iso(t - RETENTION.securityEventsDays * DAY);
  const oauthDone = iso(t - RETENTION.oauthTransactionHours * 3_600_000);
  // Skip linked sessions to prevent unbounded cascades. Ledger ages are minimums.
  return [
    { key: 'sessions', table: 'sessions', cols: 'id', binds: [ended, ended, ended, limit], inner:
      `SELECT id FROM sessions
           WHERE (revoked_at < ? OR idle_expires_at < ? OR absolute_expires_at < ?)
             AND NOT EXISTS (SELECT 1 FROM auth_tokens WHERE session_id = sessions.id) LIMIT ?` },
    { key: 'authTokens', table: 'auth_tokens', cols: 'id', binds: [spent, spent, spent, limit], inner:
      `SELECT id FROM auth_tokens
           WHERE (consumed_at IS NOT NULL AND consumed_at < ?) OR (superseded_at IS NOT NULL AND superseded_at < ?)
             OR expires_at < ? LIMIT ?` },
    { key: 'operations', table: 'auth_operations', cols: 'id', binds: [ops, limit], inner:
      `SELECT o.id FROM auth_operations o WHERE o.created_at < ?
        AND NOT EXISTS (SELECT 1 FROM users WHERE last_op = o.id)
        AND NOT EXISTS (SELECT 1 FROM sessions WHERE revoked_op = o.id)
        AND NOT EXISTS (SELECT 1 FROM auth_tokens WHERE consumed_op = o.id)
        AND NOT EXISTS (SELECT 1 FROM consent_records WHERE operation_id = o.id)
        AND NOT EXISTS (SELECT 1 FROM security_events WHERE operation_id = o.id)
        AND NOT EXISTS (SELECT 1 FROM deletion_requests WHERE request_op = o.id OR cancel_op = o.id OR purge_op = o.id)
      LIMIT ?` },
    { key: 'securityEvents', table: 'security_events', cols: 'id', binds: [events, limit], inner:
      'SELECT id FROM security_events WHERE created_at < ? LIMIT ?' },
    { key: 'rateLimits', table: 'rate_limit_counters', cols: 'bucket, window_start', binds: [iso(t), limit], inner:
      'SELECT bucket, window_start FROM rate_limit_counters WHERE expires_at <= ? LIMIT ?' },
    // Phase 4E: unclaimed round trips leave at expiry (their sealed secrets with them); finished,
    // failed or abandoned ones after the reconciliation window; a pending signup only after its
    // pending window. No provider token or raw state was ever stored.
    { key: 'oauthTransactions', table: 'oauth_transactions', cols: 'id', binds: [iso(t), oauthDone, oauthDone, limit], inner:
      `SELECT id FROM oauth_transactions
           WHERE (claimed_at IS NULL AND expires_at <= ?)
              OR (expires_at < ? AND (outcome IS NULL OR outcome <> 'pending_signup'))
              OR (outcome = 'pending_signup' AND pending_expires_at < ?) LIMIT ?` },
    { key: 'oauthOperations', table: 'oauth_operations', cols: 'id', binds: [oauthDone, limit], inner:
      `SELECT o.id FROM oauth_operations o WHERE o.created_at < ?
           AND NOT EXISTS (SELECT 1 FROM oauth_transactions WHERE completed_op = o.id OR adopted_op = o.id)
           AND NOT EXISTS (SELECT 1 FROM oauth_identities WHERE creation_op = o.id) LIMIT ?` },
    // Phase 4E review C2: request digests are useless after their proof window ends.
    { key: 'proofRequests', table: 'proof_requests', cols: 'id', binds: [iso(t), limit], inner:
      'SELECT id FROM proof_requests WHERE expires_at <= ? LIMIT ?' },
    // Phase 4F: delivery records live as long as spent proof metadata. A held (never attempted)
    // critical notice stays until it is sent or its recipient is no longer eligible.
    { key: 'mailDeliveries', table: 'mail_deliveries', cols: 'id', binds: [spent, limit], inner:
      "SELECT id FROM mail_deliveries WHERE created_at < ? AND state <> 'held' LIMIT ?" },
  ];
}

const emptyCounts = (): PurgeCounts => ({
  sessions: 0, authTokens: 0, operations: 0, securityEvents: 0, rateLimits: 0, oauthTransactions: 0, oauthOperations: 0, proofRequests: 0, mailDeliveries: 0,
});

export async function purgeExpiredIdentityRecords(db: D1Database, now: Date, limit = 500): Promise<PurgeCounts> {
  const steps = plan(now, limit);
  const results = await db.batch(steps.map((x) => db.prepare(`DELETE FROM ${x.table} WHERE ${x.cols.includes(',') ? `(${x.cols})` : x.cols} IN (${x.inner})`).bind(...x.binds)));
  const counts = emptyCounts();
  steps.forEach((x, i) => { counts[x.key] = results[i]?.meta.changes ?? 0; });
  return counts;
}

/**
 * Count-only twin of purgeExpiredIdentityRecords: the same predicates and the same per-run limit,
 * but it only reads. The hosted scheduler calls this and nothing destructive (Phase 14).
 */
export async function countExpiredIdentityRecords(db: D1Database, now: Date, limit = 500): Promise<PurgeCounts> {
  const steps = plan(now, limit);
  const results = await db.batch(steps.map((x) => db.prepare(`SELECT count(*) AS n FROM (${x.inner})`).bind(...x.binds)));
  const counts = emptyCounts();
  steps.forEach((x, i) => { counts[x.key] = Number((results[i]?.results[0] as { n?: number } | undefined)?.n ?? 0); });
  return counts;
}

export interface DeletionCounts { due: number; heldDue: number }

/** Account deletion requests past their 14-day grace period. Counts only, never purges. */
export async function countDueDeletions(db: D1Database, now: Date): Promise<DeletionCounts> {
  const at = iso(now);
  const row = await db.prepare(
    `SELECT coalesce(sum(CASE WHEN hold = 0 THEN 1 ELSE 0 END), 0) AS due, coalesce(sum(CASE WHEN hold <> 0 THEN 1 ELSE 0 END), 0) AS held
       FROM deletion_requests WHERE cancelled_at IS NULL AND purged_at IS NULL AND purge_after <= ?`).bind(at).first<{ due: number; held: number }>();
  return { due: Number(row?.due ?? 0), heldDue: Number(row?.held ?? 0) };
}

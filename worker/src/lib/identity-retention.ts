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

export async function purgeExpiredIdentityRecords(db: D1Database, now: Date, limit = 500): Promise<PurgeCounts> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('purge limit must be 1-1000');
  const t = now.getTime();
  const ended = iso(t - RETENTION.endedSessionsDays * DAY);
  const spent = iso(t - RETENTION.spentTokenDays * DAY);
  const ops = iso(t - RETENTION.operationsDays * DAY);
  const events = iso(t - RETENTION.securityEventsDays * DAY);
  const oauthDone = iso(t - RETENTION.oauthTransactionHours * 3_600_000);
  // Skip linked sessions to prevent unbounded cascades. Ledger ages are minimums.
  const results = await db.batch([
    db
      .prepare(
        `DELETE FROM sessions WHERE id IN (SELECT id FROM sessions
           WHERE (revoked_at < ? OR idle_expires_at < ? OR absolute_expires_at < ?)
             AND NOT EXISTS (SELECT 1 FROM auth_tokens WHERE session_id = sessions.id) LIMIT ?)`,
      )
      .bind(ended, ended, ended, limit),
    db
      .prepare(
        `DELETE FROM auth_tokens WHERE id IN (SELECT id FROM auth_tokens
           WHERE (consumed_at IS NOT NULL AND consumed_at < ?) OR (superseded_at IS NOT NULL AND superseded_at < ?)
             OR expires_at < ? LIMIT ?)`,
      )
      .bind(spent, spent, spent, limit),
    db.prepare(`DELETE FROM auth_operations WHERE id IN (
      SELECT o.id FROM auth_operations o WHERE o.created_at < ?
        AND NOT EXISTS (SELECT 1 FROM users WHERE last_op = o.id)
        AND NOT EXISTS (SELECT 1 FROM sessions WHERE revoked_op = o.id)
        AND NOT EXISTS (SELECT 1 FROM auth_tokens WHERE consumed_op = o.id)
        AND NOT EXISTS (SELECT 1 FROM consent_records WHERE operation_id = o.id)
        AND NOT EXISTS (SELECT 1 FROM security_events WHERE operation_id = o.id)
        AND NOT EXISTS (SELECT 1 FROM deletion_requests WHERE request_op = o.id OR cancel_op = o.id OR purge_op = o.id)
      LIMIT ?)`).bind(ops, limit),
    db.prepare('DELETE FROM security_events WHERE id IN (SELECT id FROM security_events WHERE created_at < ? LIMIT ?)').bind(events, limit),
    db
      .prepare(
        `DELETE FROM rate_limit_counters WHERE (bucket, window_start) IN
           (SELECT bucket, window_start FROM rate_limit_counters WHERE expires_at <= ? LIMIT ?)`,
      )
      .bind(iso(t), limit),
    // Phase 4E: unclaimed round trips leave at expiry (their sealed secrets with them); finished,
    // failed or abandoned ones after the reconciliation window; a pending signup only after its
    // pending window. No provider token or raw state was ever stored.
    db
      .prepare(
        `DELETE FROM oauth_transactions WHERE id IN (SELECT id FROM oauth_transactions
           WHERE (claimed_at IS NULL AND expires_at <= ?)
              OR (expires_at < ? AND (outcome IS NULL OR outcome <> 'pending_signup'))
              OR (outcome = 'pending_signup' AND pending_expires_at < ?) LIMIT ?)`,
      )
      .bind(iso(t), oauthDone, oauthDone, limit),
    db
      .prepare(
        `DELETE FROM oauth_operations WHERE id IN (SELECT o.id FROM oauth_operations o WHERE o.created_at < ?
           AND NOT EXISTS (SELECT 1 FROM oauth_transactions WHERE completed_op = o.id OR adopted_op = o.id)
           AND NOT EXISTS (SELECT 1 FROM oauth_identities WHERE creation_op = o.id) LIMIT ?)`,
      )
      .bind(oauthDone, limit),
    // Phase 4E review C2: request digests are useless after their proof window ends.
    db.prepare('DELETE FROM proof_requests WHERE id IN (SELECT id FROM proof_requests WHERE expires_at <= ? LIMIT ?)').bind(iso(t), limit),
    // Phase 4F: delivery records live as long as spent proof metadata. A held (never attempted)
    // critical notice stays until it is sent or its recipient is no longer eligible.
    db.prepare("DELETE FROM mail_deliveries WHERE id IN (SELECT id FROM mail_deliveries WHERE created_at < ? AND state <> 'held' LIMIT ?)").bind(spent, limit),
  ]);
  const n = (i: number) => results[i]?.meta.changes ?? 0;
  return {
    sessions: n(0), authTokens: n(1), operations: n(2), securityEvents: n(3), rateLimits: n(4), oauthTransactions: n(5), oauthOperations: n(6), proofRequests: n(7), mailDeliveries: n(8),
  };
}

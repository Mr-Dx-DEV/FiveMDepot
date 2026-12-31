import { ACCOUNT_POLICY, iso, RETENTION } from '../domain/identity-policy';
import { guardStatement, newOperation, runGuarded, type GuardFailure, type Operation } from './atomic-guard';
import { publicSecurityEvent, securityEventStatement, type PublicSecurityEvent } from './security-events';

// Phase 4G account lifecycle (local, synthetic, unscheduled). Statement builders for action-specific
// reauthentication grants, notification preferences, export reservations and the deletion lifecycle.
// Migration 0012 repeats every rule here inside D1, so a caller that omits a check still cannot
// commit. Nothing in this module runs on a schedule; purge and holds are local functions only.

export type GrantAction = 'export' | 'delete' | 'deletion_cancel';
export const GRANT_ACTIONS: readonly GrantAction[] = ['export', 'delete', 'deletion_cancel'];

export interface OpenDeletion {
  id: string;
  requestedAt: string;
  purgeAfter: string;
}

/**
 * The account's open (not cancelled, not purged) deletion request, if any. Fails closed (4G review
 * finding 1): a closed request that is inconsistent with a live account, a purge marker on an account
 * that is not deleted, or a closure without its sealed ledger operation, keeps the account restricted
 * exactly as an open request would. Migration 0014 makes such rows impossible to commit and refuses
 * to apply over existing ones; this is the read-side counterpart, not a repair.
 */
export async function openDeletionRequest(db: D1Database, userId: string): Promise<OpenDeletion | null> {
  return (await db
    .prepare(`SELECT d.id, d.requested_at AS requestedAt, d.purge_after AS purgeAfter FROM deletion_requests d
      WHERE d.user_id = ? AND (
        (d.cancelled_at IS NULL AND d.purged_at IS NULL)
        OR d.purged_at IS NOT NULL
        OR NOT EXISTS (SELECT 1 FROM auth_operations o WHERE o.id = d.cancel_op AND o.kind = 'user.transition'
          AND o.target_id = d.user_id AND o.created_at = d.cancelled_at))
      ORDER BY (d.cancelled_at IS NULL AND d.purged_at IS NULL) DESC, d.requested_at DESC LIMIT 1`)
    .bind(userId)
    .first<OpenDeletion>()) ?? null;
}

/** Grant row for the 'reauth' proof inserted earlier in the same batch (copied from that row). */
export function grantInsertStatement(db: D1Database, tokenId: string, action: GrantAction) {
  return db
    .prepare(
      `INSERT INTO reauth_grants (id, token_id, user_id, session_id, action, binding_hash, security_version, created_at, expires_at)
       SELECT ?, t.id, t.user_id, t.session_id, ?, t.binding_hash, t.security_version, t.created_at, t.expires_at
       FROM auth_tokens t WHERE t.id = ? AND t.purpose = 'reauth' AND t.consumed_at IS NULL AND t.superseded_at IS NULL`,
    )
    .bind(crypto.randomUUID(), action, tokenId);
}

/** Confirmation effect of the consumed proof: same owner and session, no new session (spec §2). */
export function grantConfirmStatement(db: D1Database, op: Operation, input: { userId: string; sessionId: string }, now: Date) {
  return db
    .prepare(
      `UPDATE reauth_grants SET confirmed_at = ?, confirm_op = ?
       WHERE token_id = (SELECT id FROM auth_tokens WHERE consumed_op = ? AND purpose = 'reauth')
         AND user_id = ? AND session_id = ? AND confirmed_at IS NULL AND used_at IS NULL`,
    )
    .bind(iso(now), op.id, op.id, input.userId, input.sessionId);
}

export interface GrantUse {
  userId: string;
  sessionId: string;
  bindingHash: string;
  action: GrantAction;
  /** The protected write's operation id, recorded as used_op and required by its D1 trigger. */
  opId: string;
}

/**
 * Consumes the newest confirmed, unused grant for this exact user, session, browser and action,
 * confirmed less than ten minutes ago. Must be the first statement of the protected batch so a
 * lost grant aborts everything (runGuarded asserts one row).
 */
export function useGrantStatement(db: D1Database, g: GrantUse, now: Date) {
  const at = iso(now);
  return db
    .prepare(
      `UPDATE reauth_grants SET used_at = ?, used_op = ? WHERE id = (
         SELECT id FROM reauth_grants WHERE user_id = ? AND session_id = ? AND binding_hash = ? AND action = ?
           AND confirmed_at IS NOT NULL AND used_at IS NULL AND confirmed_at <= ? AND confirmed_at > ?
         ORDER BY confirmed_at DESC LIMIT 1)`,
    )
    .bind(at, g.opId, g.userId, g.sessionId, g.bindingHash, g.action, at, iso(now.getTime() - ACCOUNT_POLICY.reauthGrantUseMs));
}

// ---------------------------------------------------------------------------------------------
// Notification preferences (OQ4 / OD-17): login alerts default on; critical notices are locked.
// ---------------------------------------------------------------------------------------------

export async function loginAlertsEnabled(db: D1Database, userId: string): Promise<boolean> {
  const value = await db.prepare('SELECT login_alerts FROM notification_preferences WHERE user_id = ?').bind(userId).first<number>('login_alerts');
  return value !== 0;
}

export function setLoginAlertsStatement(db: D1Database, userId: string, enabled: boolean, now: Date) {
  return db
    .prepare(
      `INSERT INTO notification_preferences (user_id, login_alerts, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET login_alerts = excluded.login_alerts,
         updated_at = max(notification_preferences.updated_at, excluded.updated_at)`,
    )
    .bind(userId, enabled ? 1 : 0, iso(now));
}

// ---------------------------------------------------------------------------------------------
// Deletion lifecycle (OQ8 / OD-12)
// ---------------------------------------------------------------------------------------------

export interface DeletionActor {
  userId: string;
  sessionId: string;
  bindingHash: string;
  securityVersion: number;
}

/**
 * Request: use a 'delete' grant, record the 14-day grace and raise the security version, which ends
 * every session (including this one) and every outstanding proof. Sealed by `op` (user.transition).
 */
export function deletionRequestStatements(db: D1Database, op: Operation, actor: DeletionActor, now: Date) {
  const at = iso(now);
  const id = crypto.randomUUID();
  return {
    requestId: id,
    purgeAfter: iso(now.getTime() + ACCOUNT_POLICY.deletionGraceMs),
    statements: [
      useGrantStatement(db, { ...actor, action: 'delete', opId: op.id }, now),
      db.prepare('INSERT INTO deletion_requests (id, user_id, requested_at, purge_after, request_op) VALUES (?, ?, ?, ?, ?)')
        .bind(id, actor.userId, at, iso(now.getTime() + ACCOUNT_POLICY.deletionGraceMs), op.id),
      db.prepare(`UPDATE users SET security_version = security_version + 1, last_op = ?, updated_at = ?
          WHERE id = ? AND status = 'active' AND security_version = ? AND updated_at <= ?`)
        .bind(op.id, at, actor.userId, actor.securityVersion, at),
    ],
  };
}

/**
 * Cancel: use a 'deletion_cancel' grant and close the open request. Sessions and proofs ended by the
 * request stay ended (revoked rows are final), so nothing is revived. Held, never-attempted
 * "scheduled" notices for this account are withdrawn in the same batch (optional statement).
 */
export function deletionCancelStatements(db: D1Database, op: Operation, actor: DeletionActor, now: Date) {
  const at = iso(now);
  const withdraw = db
    .prepare(`UPDATE mail_deliveries SET state = 'rejected', updated_at = max(updated_at, ?)
      WHERE state = 'held' AND id IN (SELECT n.delivery_id FROM deletion_notices n JOIN deletion_requests d ON d.id = n.request_id
        WHERE d.user_id = ? AND n.kind = 'scheduled')`)
    .bind(at, actor.userId);
  return {
    withdraw,
    statements: [
      useGrantStatement(db, { ...actor, action: 'deletion_cancel', opId: op.id }, now),
      db.prepare(`UPDATE deletion_requests SET cancelled_at = ?, cancel_op = ?
          WHERE user_id = ? AND cancelled_at IS NULL AND purged_at IS NULL`).bind(at, op.id, actor.userId),
      db.prepare(`UPDATE users SET last_op = ?, updated_at = ? WHERE id = ? AND status = 'active' AND security_version = ? AND updated_at <= ?`)
        .bind(op.id, at, actor.userId, actor.securityVersion, at),
      withdraw,
    ],
  };
}

export type PurgeResult = { ok: true; userId: string; operationId: string } | { ok: false; reason: 'not_due' | GuardFailure; code: string | null };

/**
 * Final deletion of one due, unheld, open request (local, unscheduled; no hosted job exists). One
 * guarded batch removes provider identities, OAuth round trips, grants, proofs (including the
 * signup proof for the address), sessions, preferences, export reservations and delivery records,
 * then tombstones the user row (status 'deleted', address and name removed). Consent records,
 * activation evidence, security events, operation ledger and the request itself are retained.
 * A cancellation that commits first makes this a no-op, and vice versa.
 */
export async function purgeDeletionRequest(db: D1Database, requestId: string, now: Date): Promise<PurgeResult> {
  const at = iso(now);
  const due = await db
    .prepare(`SELECT d.user_id AS userId FROM deletion_requests d JOIN users u ON u.id = d.user_id
      WHERE d.id = ? AND d.cancelled_at IS NULL AND d.purged_at IS NULL AND d.hold = 0 AND d.purge_after <= ?
        AND (d.hold_changed_at IS NULL OR d.hold_changed_at < ?) AND u.status = 'active'`)
    .bind(requestId, at, at)
    .first<string>('userId');
  if (!due) return { ok: false, reason: 'not_due', code: null };
  const op = newOperation('user.transition', 'user', due);
  const p = purgeStatements(db, op, requestId, due, now);
  const result = await runGuarded(db, [p.claim, ...p.cleanup, p.tombstone, p.event, p.seal], new Set(p.cleanup));
  return result.ok ? { ok: true, userId: due, operationId: op.id } : result;
}

/**
 * The parts of one purge, in order: the claim (completion marker), conditional cleanup, the
 * tombstone, the final event and the seal. Exported so tests can prove that D1 refuses any batch
 * that omits or reorders a part (0014 deletion_purge_seal). Callers use purgeDeletionRequest.
 */
export function purgeStatements(db: D1Database, op: Operation, requestId: string, userId: string, now: Date) {
  const at = iso(now);
  return {
    claim: db.prepare(`UPDATE deletion_requests SET purged_at = ?, purge_op = ?
        WHERE id = ? AND user_id = ? AND cancelled_at IS NULL AND purged_at IS NULL AND hold = 0 AND purge_after <= ?
          AND (hold_changed_at IS NULL OR hold_changed_at < ?)`)
      .bind(at, op.id, requestId, userId, at, at),
    cleanup: [
      db.prepare(`DELETE FROM oauth_transactions WHERE user_id = ? OR adopted_user_id = ?
          OR identity_id IN (SELECT id FROM oauth_identities WHERE user_id = ?)`).bind(userId, userId, userId),
      db.prepare('DELETE FROM reauth_grants WHERE user_id = ?').bind(userId),
      db.prepare('DELETE FROM auth_tokens WHERE user_id = ? OR target_email = (SELECT email FROM users WHERE id = ?)').bind(userId, userId),
      db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
      db.prepare('DELETE FROM oauth_identities WHERE user_id = ?').bind(userId),
      db.prepare('DELETE FROM notification_preferences WHERE user_id = ?').bind(userId),
      db.prepare('DELETE FROM account_exports WHERE user_id = ?').bind(userId),
      db.prepare('DELETE FROM mail_deliveries WHERE user_id = ?').bind(userId),
    ],
    tombstone: db.prepare(`UPDATE users SET status = 'deleted', email = NULL, email_verified_at = NULL, display_name = NULL,
        deleted_at = ?, last_op = ?, updated_at = ? WHERE id = ? AND status = 'active' AND updated_at <= ?`)
      .bind(at, op.id, at, userId, at),
    event: securityEventStatement(db, { event: 'account.purged', outcome: 'success', userId, operationId: op.id }, now),
    seal: guardStatement(db, op, at),
  };
}

/** Every due request, oldest first, bounded. Held and cancelled requests are never touched. */
export async function purgeDueDeletions(db: D1Database, now: Date, limit = 25): Promise<{ purged: number; failed: number }> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('purge limit must be 1-100');
  const { results } = await db
    .prepare(`SELECT id FROM deletion_requests WHERE cancelled_at IS NULL AND purged_at IS NULL AND hold = 0 AND purge_after <= ?
        AND (hold_changed_at IS NULL OR hold_changed_at < ?)
      ORDER BY purge_after LIMIT ?`)
    .bind(iso(now), iso(now), limit)
    .all<{ id: string }>();
  let purged = 0;
  let failed = 0;
  for (const { id } of results) {
    const r = await purgeDeletionRequest(db, id, now);
    if (r.ok) purged++;
    else if (r.reason !== 'not_due') failed++;
  }
  return { purged, failed };
}

/** Housekeeping for export reservations (needed only for the 24 h limit; kept 7 days, OD-14 class). */
export async function purgeExpiredAccountRecords(db: D1Database, now: Date, limit = 500): Promise<{ exports: number }> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('purge limit must be 1-1000');
  const before = iso(now.getTime() - RETENTION.spentTokenDays * 86_400_000);
  const res = await db
    .prepare('DELETE FROM account_exports WHERE id IN (SELECT id FROM account_exports WHERE created_at < ? LIMIT ?)')
    .bind(before, limit)
    .run();
  return { exports: res.meta.changes };
}

// ---------------------------------------------------------------------------------------------
// Account export (spec §7). Allowlisted keys only; built field by field, never from SELECT *.
// ---------------------------------------------------------------------------------------------

export interface AccountExport {
  format: 'fivemdepot.account-export';
  version: 1;
  generatedAt: string;
  profile: { displayName: string | null; email: string | null; emailVerifiedAt: string | null; createdAt: string };
  identities: { provider: string; linkedAt: string; lastUsedAt: string | null }[];
  sessions: {
    method: string; createdAt: string; lastSeenAt: string; idleExpiresAt: string; absoluteExpiresAt: string;
    revokedAt: string | null; revokeReason: string | null; current: boolean;
  }[];
  consent: { document: string; version: string; action: string; recordedAt: string }[];
  securityEvents: SanitizedEvent[];
  preferences: { loginAlerts: boolean; criticalNotices: 'mandatory' };
  deletionRequests: { requestedAt: string; purgeAfter: string; cancelledAt: string | null; status: 'scheduled' | 'cancelled' | 'completed' }[];
  /** Orders placed by this account; empty when commerce is not yet enabled. */
  purchases: {
    orders: Record<string, unknown>[];
    products: Record<string, unknown>[];
    checkouts: Record<string, unknown>[];
    downloads: Record<string, unknown>[];
    cases: Record<string, unknown>[];
  };
}

export type SanitizedEvent = PublicSecurityEvent;

/**
 * Own events, newest first, through the customer-visible allowlist (publicSecurityEvent): name,
 * outcome, method, allowlisted details and time, no ids. Rows outside the allowlist are omitted.
 */
export async function ownSecurityEvents(db: D1Database, userId: string, limit: number): Promise<SanitizedEvent[]> {
  const { results } = await db
    .prepare(`SELECT event, outcome, method, details, created_at AS at FROM security_events WHERE user_id = ?
      ORDER BY created_at DESC, rowid DESC LIMIT ?`)
    .bind(userId, limit)
    .all<{ event: unknown; outcome: unknown; method: unknown; details: unknown; at: unknown }>();
  return results.map(publicSecurityEvent).filter((e): e is SanitizedEvent => e !== null);
}

/** Everything the shop holds about this account. A failed read fails the export: a partial copy must not look complete. */
async function ownPurchases(db: D1Database, userId: string): Promise<AccountExport['purchases']> {
  // A database from before the shop (migration 0020) holds no purchases. Anything else must be readable.
  if (!await db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'orders'").first()) {
    return { orders: [], products: [], checkouts: [], downloads: [], cases: [] };
  }
  const [orders, products, checkouts, downloads, cases] = await db.batch<Record<string, unknown>>([
    db.prepare(`SELECT o.id AS orderId, o.transaction_id AS transactionId,
        (SELECT s.shown FROM order_standing s WHERE s.order_id = o.id) AS status, o.currency, o.total_minor AS totalMinor,
        o.tax_minor AS taxMinor, o.created_at AS createdAt, o.last_event_at AS updatedAt,
        (SELECT json_group_array(json_object('title', l.title_snap, 'packageId', l.package_id, 'quantity', l.quantity, 'paidMinor', l.paid_minor))
          FROM order_lines l WHERE l.order_id = o.id) AS lines,
        (SELECT json_object('reason', r.reason, 'status', r.status, 'requestedAt', r.created_at, 'decidedAt', r.decided_at)
          FROM refund_requests r WHERE r.order_id = o.id AND r.user_id = o.user_id) AS refundRequest
      FROM orders o WHERE o.user_id = ? ORDER BY o.created_at`).bind(userId),
    db.prepare(`SELECT p.title, p.slug, e.source, e.status, e.granted_at AS grantedAt, e.revoked_at AS revokedAt
      FROM entitlements e JOIN products p ON p.id = e.product_id WHERE e.user_id = ? ORDER BY e.granted_at`).bind(userId),
    db.prepare(`SELECT order_ref AS reference, status, created_at AS createdAt, expires_at AS expiresAt, lines
      FROM checkouts WHERE user_id = ? ORDER BY created_at`).bind(userId),
    db.prepare(`SELECT p.title, f.version, d.issued_at AS requestedAt, d.used_at AS downloadedAt FROM downloads d
      JOIN product_files f ON f.id = d.file_id JOIN products p ON p.id = f.product_id WHERE d.user_id = ? ORDER BY d.issued_at`).bind(userId),
    db.prepare(`SELECT c.reference, c.status, c.opened_at AS openedAt, c.settled_at AS settledAt,
        (SELECT json_group_array(json_object('statement', m.statement, 'sentAt', m.created_at)) FROM case_claims m WHERE m.case_id = c.id AND m.user_id = ?1) AS claims
      FROM recovery_cases c WHERE c.user_id = ?1 OR c.id IN (SELECT m.case_id FROM case_claims m WHERE m.user_id = ?1) ORDER BY c.opened_at`).bind(userId),
  ]);
  const parsed = (value: unknown): unknown => (typeof value === 'string' ? JSON.parse(value) : null);
  return {
    orders: orders!.results.map((r) => ({ ...r, lines: parsed(r.lines), refundRequest: parsed(r.refundRequest) })),
    products: products!.results,
    checkouts: checkouts!.results.map((r) => ({ ...r, lines: parsed(r.lines) })),
    downloads: downloads!.results,
    cases: cases!.results.map((r) => ({ ...r, claims: parsed(r.claims) })),
  };
}

export async function collectAccountExport(db: D1Database, userId: string, currentSessionId: string, now: Date): Promise<AccountExport | null> {
  const [user, identities, sessions, consent, prefs, deletions] = await db.batch([
    db.prepare(`SELECT display_name AS displayName, email, email_verified_at AS emailVerifiedAt, created_at AS createdAt
      FROM users WHERE id = ? AND status = 'active'`).bind(userId),
    db.prepare('SELECT provider, linked_at AS linkedAt, last_used_at AS lastUsedAt FROM oauth_identities WHERE user_id = ? ORDER BY linked_at').bind(userId),
    db.prepare(`SELECT id, primary_method AS method, created_at AS createdAt, last_seen_at AS lastSeenAt, idle_expires_at AS idleExpiresAt,
        absolute_expires_at AS absoluteExpiresAt, revoked_at AS revokedAt, revoke_reason AS revokeReason
      FROM sessions WHERE user_id = ? AND kind = 'customer' ORDER BY created_at DESC LIMIT 200`).bind(userId),
    db.prepare(`SELECT document, version, action, created_at AS recordedAt FROM consent_records WHERE user_id = ? ORDER BY created_at, document`).bind(userId),
    db.prepare('SELECT login_alerts AS loginAlerts FROM notification_preferences WHERE user_id = ?').bind(userId),
    db.prepare(`SELECT requested_at AS requestedAt, purge_after AS purgeAfter, cancelled_at AS cancelledAt, purged_at AS purgedAt
      FROM deletion_requests WHERE user_id = ? ORDER BY requested_at`).bind(userId),
  ]);
  type Row = Record<string, unknown>;
  const profile = user?.results[0] as Row | undefined;
  if (!profile) return null;
  const s = (v: unknown) => (typeof v === 'string' ? v : null);
  const text = (v: unknown) => String(v);
  return {
    format: 'fivemdepot.account-export',
    version: 1,
    generatedAt: iso(now),
    profile: { displayName: s(profile.displayName), email: s(profile.email), emailVerifiedAt: s(profile.emailVerifiedAt), createdAt: text(profile.createdAt) },
    identities: (identities!.results as Row[]).map((r) => ({ provider: text(r.provider), linkedAt: text(r.linkedAt), lastUsedAt: s(r.lastUsedAt) })),
    sessions: (sessions!.results as Row[]).map((r) => ({
      method: text(r.method), createdAt: text(r.createdAt), lastSeenAt: text(r.lastSeenAt), idleExpiresAt: text(r.idleExpiresAt),
      absoluteExpiresAt: text(r.absoluteExpiresAt), revokedAt: s(r.revokedAt), revokeReason: s(r.revokeReason), current: r.id === currentSessionId,
    })),
    consent: (consent!.results as Row[]).map((r) => ({ document: text(r.document), version: text(r.version), action: text(r.action), recordedAt: text(r.recordedAt) })),
    securityEvents: await ownSecurityEvents(db, userId, ACCOUNT_POLICY.exportEventLimit),
    preferences: { loginAlerts: (prefs!.results[0] as Row | undefined)?.loginAlerts !== 0, criticalNotices: 'mandatory' },
    deletionRequests: (deletions!.results as Row[]).map((r) => ({
      requestedAt: text(r.requestedAt), purgeAfter: text(r.purgeAfter), cancelledAt: s(r.cancelledAt),
      status: r.purgedAt ? 'completed' : r.cancelledAt ? 'cancelled' : 'scheduled',
    })),
    purchases: await ownPurchases(db, userId),
  };
}

/** Reservation of today's export: the 'export' grant and the 24 h row commit together or not at all. */
export function exportReservationStatements(db: D1Database, actor: Omit<DeletionActor, 'securityVersion'>, now: Date) {
  const id = crypto.randomUUID();
  return [
    useGrantStatement(db, { ...actor, action: 'export', opId: id }, now),
    db.prepare('INSERT INTO account_exports (id, user_id, created_at) VALUES (?, ?, ?)').bind(id, actor.userId, iso(now)),
    securityEventStatement(db, { event: 'account.exported', outcome: 'success', userId: actor.userId }, now),
  ];
}


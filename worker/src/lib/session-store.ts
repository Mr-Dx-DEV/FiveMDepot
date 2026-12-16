import { iso, newSessionWindow, touchWindow, type PrimaryMethod, type SessionKind, type SessionState } from '../domain/identity-policy';
import { guardStatement, newOperation, runGuarded, type GuardFailure } from './atomic-guard';
import { randomToken, tokenDigest } from './identity-crypto';

// D1 session authority (Phase 4C foundation; no route uses it yet). The cookie carries a random
// 256-bit token; D1 stores only its SHA-256 digest. Every read rechecks revocation, idle and
// absolute expiry, account status and security version on the primary (no cached acceptance).

export type RevokeReason = 'logout' | 'logout_all' | 'rotated' | 'user_revoked' | 'admin_revoked';

export interface NewSession {
  userId: string;
  kind: SessionKind;
  state: SessionState;
  method: PrimaryMethod;
  securityVersion: number;
  /** When the primary proof behind this session happened (never later than now). */
  proofAt: Date;
  mfaVerifiedAt?: Date | null;
}

export interface SessionContext {
  sessionId: string;
  userId: string;
  kind: SessionKind;
  state: SessionState;
  method: PrimaryMethod;
  securityVersion: number;
  proofAt: string;
  lastSeenAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
}

export type IssueResult = { ok: true; token: string; sessionId: string } | { ok: false; reason: GuardFailure; code: string | null };

/** Prepared insert for a new session row. The raw token is returned to the caller only. */
export async function newSessionStatement(db: D1Database, input: NewSession, now: Date) {
  const token = randomToken();
  const tokenHash = (await tokenDigest(token))!;
  const sessionId = crypto.randomUUID();
  const w = newSessionWindow(input.kind, input.state, now);
  const statement = db
    .prepare(
      `INSERT INTO sessions (id, token_hash, user_id, kind, state, primary_method, security_version, proof_at,
         mfa_verified_at, created_at, last_seen_at, idle_expires_at, absolute_expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      sessionId, tokenHash, input.userId, input.kind, input.state, input.method, input.securityVersion, iso(input.proofAt),
      input.mfaVerifiedAt ? iso(input.mfaVerifiedAt) : null, w.createdAt, w.lastSeenAt, w.idleExpiresAt, w.absoluteExpiresAt,
    );
  return { token, sessionId, statement };
}

/**
 * Issues a session in one batch, optionally after caller-supplied guarded statements (for
 * example a consumed proof). The token leaves this function only after the commit (R2).
 */
export async function issueSession(db: D1Database, input: NewSession, now: Date, before: D1PreparedStatement[] = []): Promise<IssueResult> {
  const { token, sessionId, statement } = await newSessionStatement(db, input, now);
  const result = await runGuarded(db, [...before, statement]);
  if (!result.ok) return result;
  if (result.results.at(-1)?.meta.changes !== 1) return { ok: false, reason: 'unavailable', code: 'session_not_written' };
  return { ok: true, token, sessionId };
}

/** Revokes the current session only if it is still live, bound to this operation. */
function claimSessionStatement(db: D1Database, sessionId: string, userId: string, digest: string, reason: RevokeReason, opId: string, now: string) {
  return db
    .prepare(
      `UPDATE sessions SET revoked_at = ?, revoke_reason = ?, revoked_op = ?
       WHERE id = ? AND user_id = ? AND token_hash = ? AND revoked_at IS NULL
         AND created_at <= ? AND idle_expires_at > ? AND absolute_expires_at > ?
         AND kind = 'customer' AND state = 'onboarding'
         AND EXISTS (SELECT 1 FROM users u WHERE u.id = sessions.user_id AND u.security_version = sessions.security_version
           AND u.status = 'onboarding' AND u.onboarding_expires_at > ?)`,
    )
    .bind(now, reason, opId, sessionId, userId, digest, now, now, now, now);
}

/**
 * Rotation at every privilege transition (R4): revoke the presented live session and create its
 * successor atomically. A stale, revoked or foreign session aborts the batch: no new token.
 * `between` runs after the checked claim and before the insert (e.g. an activation that the new state
 * depends on).
 */
export async function rotateSession(
  db: D1Database,
  current: { sessionId: string; userId: string; token: unknown },
  next: NewSession,
  now: Date,
  between: (opId: string) => D1PreparedStatement[] = () => [],
): Promise<IssueResult & { operationId?: string }> {
  if (next.userId !== current.userId) throw new Error('rotation cannot change the account');
  // Only the onboarding -> customer transition exists in this foundation.
  // Public device ids alone are never credentials. No same-state lifetime reset.
  const digest = await tokenDigest(current.token);
  if (!digest || next.kind !== 'customer' || next.state !== 'active')
    return { ok: false, reason: 'lost', code: 'guard_lost' };
  const op = newOperation('session.rotate', 'session', current.userId);
  const at = iso(now);
  const { statement, token, sessionId } = await newSessionStatement(db, next, now);
  const result = await runGuarded(db, [
    claimSessionStatement(db, current.sessionId, current.userId, digest, 'rotated', op.id, at),
    ...between(op.id),
    statement,
    guardStatement(db, op, at),
  ]);
  return result.ok ? { ok: true, token, sessionId, operationId: op.id } : result;
}

/** Authoritative lookup. Equality with an expiry instant denies. */
export async function lookupSession(db: D1Database, token: unknown, now: Date): Promise<SessionContext | null> {
  const digest = await tokenDigest(token);
  if (!digest) return null;
  const at = iso(now);
  const row = await db
    .prepare(
      `SELECT s.id AS sessionId, s.user_id AS userId, s.kind, s.state, s.primary_method AS method,
         s.security_version AS securityVersion, s.proof_at AS proofAt, s.last_seen_at AS lastSeenAt,
         s.idle_expires_at AS idleExpiresAt, s.absolute_expires_at AS absoluteExpiresAt
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.kind = 'customer' AND s.created_at <= ? AND s.revoked_at IS NULL AND s.idle_expires_at > ? AND s.absolute_expires_at > ?
         AND s.security_version = u.security_version
         AND ((s.state = 'onboarding' AND u.status = 'onboarding' AND u.onboarding_expires_at > ?)
           OR (s.state <> 'onboarding' AND u.status = 'active' AND u.email_verified_at IS NOT NULL))`,
    )
    .bind(digest, at, at, at, at)
    .first<SessionContext>();
  return row ?? null;
}

/**
 * Sliding idle refresh, at most every five minutes, compare-and-set on the previous last_seen.
 * Never extends the absolute limit and never revives a revoked or expired row.
 */
export async function touchSession(db: D1Database, session: SessionContext, now: Date): Promise<boolean> {
  const next = touchWindow(session, now);
  if (!next) return false;
  const res = await db
    .prepare(
      `UPDATE sessions SET last_seen_at = ?, idle_expires_at = ?
       WHERE id = ? AND revoked_at IS NULL AND last_seen_at = ? AND idle_expires_at > ? AND absolute_expires_at > ?
         AND EXISTS (SELECT 1 FROM users u WHERE u.id = sessions.user_id AND u.security_version = sessions.security_version
           AND (u.status = 'active' OR (u.status = 'onboarding' AND u.onboarding_expires_at > ?)))`,
    )
    .bind(next.lastSeenAt, next.idleExpiresAt, session.sessionId, session.lastSeenAt, next.lastSeenAt, next.lastSeenAt, next.lastSeenAt)
    .run();
  return res.meta.changes === 1;
}

/** Revokes one session of this user (public id is always scoped by the current user). */
export async function revokeSession(
  db: D1Database,
  target: { sessionId: string; userId: string; reason: RevokeReason },
  now: Date,
): Promise<{ ok: boolean; operationId: string }> {
  const op = newOperation('session.revoke', 'session', target.userId);
  const at = iso(now);
  const result = await runGuarded(db, [
    db
      .prepare(
        `UPDATE sessions SET revoked_at = ?, revoke_reason = ?, revoked_op = ?
         WHERE id = ? AND user_id = ? AND revoked_at IS NULL`,
      )
      .bind(at, target.reason, op.id, target.sessionId, target.userId),
    guardStatement(db, op, at),
  ]);
  return { ok: result.ok, operationId: op.id };
}

/** Immediate revocation of every live session of the account. Returns how many ended. */
export async function revokeAllSessions(db: D1Database, userId: string, reason: 'logout_all' | 'admin_revoked', now: Date): Promise<number> {
  const res = await db
    .prepare('UPDATE sessions SET revoked_at = ?, revoke_reason = ? WHERE user_id = ? AND revoked_at IS NULL')
    .bind(iso(now), reason, userId)
    .run();
  return res.meta.changes;
}

/**
 * Logout (R2, R7): revoke the presented session only when the bearer token still matches the live
 * row. `extra` statements (for example the audit record) commit or roll back with the revocation.
 */
export async function revokeCurrentSession(
  db: D1Database,
  current: { sessionId: string; userId: string; token: unknown },
  now: Date,
  extra: (opId: string) => D1PreparedStatement[] = () => [],
): Promise<{ ok: true; operationId: string } | { ok: false; reason: GuardFailure; code: string | null }> {
  const digest = await tokenDigest(current.token);
  if (!digest) return { ok: false, reason: 'lost', code: 'guard_lost' };
  const op = newOperation('session.revoke', 'session', current.userId);
  const at = iso(now);
  const result = await runGuarded(db, [
    db
      .prepare(
        `UPDATE sessions SET revoked_at = ?, revoke_reason = 'logout', revoked_op = ?
         WHERE id = ? AND user_id = ? AND token_hash = ? AND revoked_at IS NULL
           AND created_at <= ? AND idle_expires_at > ? AND absolute_expires_at > ?
           AND EXISTS (SELECT 1 FROM users u WHERE u.id = sessions.user_id AND u.security_version = sessions.security_version
             AND (u.status = 'active' OR (u.status = 'onboarding' AND u.onboarding_expires_at > ?)))`,
      )
      .bind(at, op.id, current.sessionId, current.userId, digest, at, at, at, at),
    ...extra(op.id),
    guardStatement(db, op, at),
  ]);
  return result.ok ? { ok: true, operationId: op.id } : result;
}

/**
 * Logout everywhere for the account behind the presented, live, full customer session. The
 * account comes from the bearer's own row, never from input. One batch revokes the presented
 * session and raises the security version, whose trigger ends every other session and every
 * outstanding proof of that account. Nothing outside the account changes.
 */
export async function revokeAllSessionsForBearer(
  db: D1Database,
  current: { sessionId: string; userId: string; token: unknown; securityVersion: number },
  now: Date,
  extra: (opId: string) => D1PreparedStatement[] = () => [],
): Promise<{ ok: true; operationId: string } | { ok: false; reason: GuardFailure; code: string | null }> {
  const digest = await tokenDigest(current.token);
  if (!digest) return { ok: false, reason: 'lost', code: 'guard_lost' };
  const op = newOperation('session.revoke', 'session', current.userId);
  const at = iso(now);
  const result = await runGuarded(db, [
    db
      .prepare(
        `UPDATE sessions SET revoked_at = ?, revoke_reason = 'logout_all', revoked_op = ?
         WHERE id = ? AND user_id = ? AND token_hash = ? AND revoked_at IS NULL
           AND kind = 'customer' AND state = 'active' AND security_version = ? AND created_at <= ?
           AND idle_expires_at > ? AND absolute_expires_at > ?`,
      )
      .bind(at, op.id, current.sessionId, current.userId, digest, current.securityVersion, at, at, at),
    db
      .prepare(
        `UPDATE users SET security_version = security_version + 1, updated_at = max(updated_at, ?)
         WHERE id = ? AND status = 'active' AND security_version = ?`,
      )
      .bind(at, current.userId, current.securityVersion),
    ...extra(op.id),
    guardStatement(db, op, at),
  ]);
  return result.ok ? { ok: true, operationId: op.id } : result;
}

/**
 * Phase 4G: a customer ends one of their own live sessions by its opaque public id. Ownership is in
 * the SQL (user_id from the bearer's own row), so another account's id matches nothing and the
 * guard reports 'lost' (answered as 404). `extra` (the audit record) commits with the revocation.
 */
export async function revokeOwnSession(
  db: D1Database,
  target: { sessionId: string; userId: string },
  now: Date,
  extra: (opId: string) => D1PreparedStatement[] = () => [],
): Promise<{ ok: true; operationId: string } | { ok: false; reason: GuardFailure; code: string | null }> {
  const op = newOperation('session.revoke', 'session', target.userId);
  const at = iso(now);
  const result = await runGuarded(db, [
    db
      .prepare(
        `UPDATE sessions SET revoked_at = ?, revoke_reason = 'user_revoked', revoked_op = ?
         WHERE id = ? AND user_id = ? AND kind = 'customer' AND revoked_at IS NULL
           AND created_at <= ? AND idle_expires_at > ? AND absolute_expires_at > ?
           AND security_version = (SELECT security_version FROM users WHERE id = ?)`,
      )
      .bind(at, op.id, target.sessionId, target.userId, at, at, at, target.userId),
    ...extra(op.id),
    guardStatement(db, op, at),
  ]);
  return result.ok ? { ok: true, operationId: op.id } : result;
}

/**
 * Phase 4G: end every other live session of the bearer's account, keeping the presented one. The
 * audit record is written only while the presented session is still live, and it is required, so a
 * revoked or expired bearer changes nothing. Proofs bound to ended sessions can no longer be used.
 */
export async function revokeOtherSessions(
  db: D1Database,
  current: { sessionId: string; userId: string; token: unknown; method: PrimaryMethod },
  now: Date,
): Promise<{ ok: true; revoked: number } | { ok: false; reason: GuardFailure; code: string | null }> {
  const digest = await tokenDigest(current.token);
  if (!digest) return { ok: false, reason: 'lost', code: 'guard_lost' };
  const at = iso(now);
  const live = `EXISTS (SELECT 1 FROM sessions c WHERE c.id = ? AND c.user_id = ? AND c.token_hash = ? AND c.revoked_at IS NULL
    AND c.kind = 'customer' AND c.state = 'active' AND c.created_at <= ? AND c.idle_expires_at > ? AND c.absolute_expires_at > ?)`;
  const liveArgs = [current.sessionId, current.userId, digest, at, at, at];
  const revoke = db
    .prepare(`UPDATE sessions SET revoked_at = ?, revoke_reason = 'user_revoked' WHERE user_id = ? AND id <> ? AND revoked_at IS NULL AND ${live}`)
    .bind(at, current.userId, current.sessionId, ...liveArgs);
  const audit = db
    .prepare(`INSERT INTO security_events (id, user_id, event, outcome, method, operation_id, details, created_at)
      SELECT ?, ?, 'session.revoked', 'success', ?, NULL, '{"reason":"user_revoked"}', ? WHERE ${live}`)
    .bind(crypto.randomUUID(), current.userId, current.method, at, ...liveArgs);
  const result = await runGuarded(db, [revoke, audit], new Set([revoke]));
  return result.ok ? { ok: true, revoked: result.results[0]?.meta.changes ?? 0 } : result;
}

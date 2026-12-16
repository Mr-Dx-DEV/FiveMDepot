import { normalizeEmail } from '../domain/email-address';
import { AUTH_TOKEN_TTL_MS, iso, type AuthTokenPurpose } from '../domain/identity-policy';
import { assertOne, classifyDbError, guardStatement, newOperation, runGuarded, type GuardFailure, type Operation } from './atomic-guard';
import { decodeToken, hmacHex, randomToken } from './identity-crypto';

// Single-use email capabilities (foundation for 4D/4F; no endpoint, no mail in Phase 4C).
// D1 keeps an HMAC digest under a purpose-bound key, never the token. Issue supersedes the
// previous live proof only for the same browser and session. Consumption is one guarded batch.

export interface IssueAuthToken {
  purpose: AuthTokenPurpose;
  userId?: string | null;
  sessionId?: string | null;
  targetEmail?: string | null;
  /** SHA-256 of the initiating browser's __Host-fd_bind token (required for signup, verify, login). */
  bindingHash?: string | null;
  securityVersion?: number | null;
  /** Shorter lifetime than the policy maximum (never longer). */
  ttlMs?: number;
  /** Required one-row mail reservations, delivery record and audit. Roll back together on conflict. */
  requiredWrites?: (tokenId: string) => readonly D1PreparedStatement[] | Promise<readonly D1PreparedStatement[]>;
  /**
   * Same-browser replacement of a live proof only after this age (OD-15 proposes 60 s). Younger
   * live proofs stay in place and the issuance fails without charging any budget.
   */
  minReplaceMs?: number;
}

export async function authTokenDigest(key: CryptoKey, purpose: AuthTokenPurpose, token: unknown): Promise<string | null> {
  return decodeToken(token) ? hmacHex(key, `auth-token|${purpose}|${token as string}`) : null;
}

/**
 * C2 (Phase 4E review F1): keyed digest of a requested (purpose, address). D1 never stores the
 * address for a request. Distinct label from proof digests under the same purpose-bound key.
 */
export async function proofRequestDigest(key: CryptoKey, purpose: 'signup' | 'login', email: string): Promise<string> {
  return hmacHex(key, `proof-request|${purpose}|${email}`);
}

/** Record that THIS browser asked for a proof for this address (whether or not one is issued). */
export async function proofRequestStatement(
  db: D1Database,
  key: CryptoKey,
  input: { purpose: 'signup' | 'login'; email: string; bindingHash: string; ttlMs: number },
  now: Date,
): Promise<D1PreparedStatement | null> {
  if (normalizeEmail(input.email) !== input.email || !/^[a-f0-9]{64}$/.test(input.bindingHash)) return null;
  const ttl = input.ttlMs;
  if (!Number.isInteger(ttl) || ttl < 60_000 || ttl > AUTH_TOKEN_TTL_MS[input.purpose]) throw new Error('invalid proof lifetime');
  return db
    .prepare('INSERT INTO proof_requests (id, purpose, binding_hash, target_digest, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), input.purpose, input.bindingHash, await proofRequestDigest(key, input.purpose, input.email), iso(now), iso(now.getTime() + ttl));
}

export async function issueAuthToken(
  db: D1Database,
  key: CryptoKey,
  input: IssueAuthToken,
  now: Date,
): Promise<{ ok: true; token: string; tokenId: string } | { ok: false; reason: GuardFailure; code: string | null }> {
  if (input.targetEmail != null && normalizeEmail(input.targetEmail) !== input.targetEmail)
    return { ok: false, reason: 'conflict', code: 'invalid_email' };
  const ttl = input.ttlMs ?? AUTH_TOKEN_TTL_MS[input.purpose];
  if (!Number.isInteger(ttl) || ttl < 60_000 || ttl > AUTH_TOKEN_TTL_MS[input.purpose]) throw new Error('invalid proof lifetime');
  const token = randomToken();
  const tokenHash = (await authTokenDigest(key, input.purpose, token))!;
  const tokenId = crypto.randomUUID();
  const at = iso(now);
  const userId = input.userId ?? null;
  const minReplace = input.minReplaceMs ?? 0;
  if (!Number.isInteger(minReplace) || minReplace < 0 || minReplace > ttl) throw new Error('invalid replacement interval');
  const replaceBefore = iso(now.getTime() - minReplace);
  const supersede = userId
    ? db
        .prepare(
          `UPDATE auth_tokens SET superseded_at = ?
           WHERE purpose = ? AND user_id = ? AND consumed_at IS NULL AND superseded_at IS NULL
             AND created_at <= ? AND (expires_at <= ? OR (binding_hash IS ? AND session_id IS ? AND created_at <= ?))`,
        )
        .bind(at, input.purpose, userId, at, at, input.bindingHash ?? null, input.sessionId ?? null, replaceBefore)
    : db
        .prepare(
          `UPDATE auth_tokens SET superseded_at = ?
           WHERE purpose = ? AND user_id IS NULL AND target_email = ? AND consumed_at IS NULL AND superseded_at IS NULL
             AND created_at <= ? AND (expires_at <= ? OR (binding_hash IS ? AND session_id IS ? AND created_at <= ?))`,
        )
        .bind(at, input.purpose, input.targetEmail ?? null, at, at, input.bindingHash ?? null, input.sessionId ?? null, replaceBefore);
  const insert = db
    .prepare(
      `INSERT INTO auth_tokens (id, token_hash, purpose, user_id, session_id, target_email, binding_hash,
         security_version, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      tokenId, tokenHash, input.purpose, userId, input.sessionId ?? null, input.targetEmail ?? null,
      input.bindingHash ?? null, input.securityVersion ?? null, at, iso(now.getTime() + ttl),
    );
  const writes = input.requiredWrites ? await input.requiredWrites(tokenId) : [];
  try {
    // Supersession is optional, the insert is mandatory.
    const batch = [supersede, ...[insert, ...writes].flatMap(write => [write, assertOne(db)])];
    const results = await db.batch(batch);
    if (results.length !== batch.length || results.some(r => !r.success) || results[1]?.meta.changes !== 1)
      return { ok: false, reason: 'unavailable', code: null };
    return { ok: true, token, tokenId };
  } catch (error) {
    return { ok: false, ...classifyDbError(error) };
  }
}

export interface ConsumeAuthToken {
  purpose: AuthTokenPurpose;
  token: unknown;
  bindingHash?: string | null;
  sessionId?: string | null;
  /** Conditional cleanup run right after the asserted claim; may match nothing. Gate on the operation id. */
  cleanup?: (op: Operation) => D1PreparedStatement[];
  /** Statements that must commit together with the claim. Gate them on the operation id. */
  effects?: (op: Operation) => D1PreparedStatement[] | Promise<D1PreparedStatement[]>;
}

export type ConsumeResult =
  | { ok: true; operationId: string; tokenId: string; userId: string | null; targetEmail: string | null }
  | { ok: false; reason: GuardFailure | 'malformed'; code: string | null };

/**
 * Claims a proof once: unused, unexpired (equality denies), not superseded, same purpose, same
 * browser binding and live bound session, owner's security version unchanged. Losing the claim,
 * or any failing effect, rolls the whole batch back. Callers answer every failure uniformly.
 */
export async function consumeAuthToken(db: D1Database, key: CryptoKey, input: ConsumeAuthToken, now: Date): Promise<ConsumeResult> {
  const tokenHash = await authTokenDigest(key, input.purpose, input.token);
  if (!tokenHash) return { ok: false, reason: 'malformed', code: null };
  const op = newOperation('auth_token.consume', 'auth_token');
  const at = iso(now);
  const claim = db
    .prepare(
      `UPDATE auth_tokens SET consumed_at = ?, consumed_op = ?
       WHERE token_hash = ? AND purpose = ? AND consumed_at IS NULL AND superseded_at IS NULL AND created_at <= ? AND expires_at > ?
         AND (binding_hash IS NULL OR binding_hash IS ?)
         AND (session_id IS NULL OR (session_id IS ? AND EXISTS (
           SELECT 1 FROM sessions s WHERE s.id = auth_tokens.session_id AND s.revoked_at IS NULL
             AND s.created_at <= ? AND s.idle_expires_at > ? AND s.absolute_expires_at > ?)))
         AND (user_id IS NULL OR EXISTS (
           SELECT 1 FROM users u WHERE u.id = auth_tokens.user_id AND u.security_version = auth_tokens.security_version
             AND (u.status = 'active' OR (u.status = 'onboarding' AND u.onboarding_expires_at > ?))))
       RETURNING id, user_id AS userId, target_email AS targetEmail`,
    )
    .bind(at, op.id, tokenHash, input.purpose, at, at, input.bindingHash ?? null, input.sessionId ?? null, at, at, at, at);
  // runGuarded asserts the claim immediately. Seal the proof with its ledger
  // entry LAST so a later batch cannot reuse even the exact original timestamp.
  const cleanup = input.cleanup ? input.cleanup(op) : [];
  const effects = input.effects ? await input.effects(op) : [];
  const result = await runGuarded(db, [claim, ...cleanup, ...effects, guardStatement(db, op, at)], new Set(cleanup));
  if (!result.ok) return result;
  const row = result.results[0]?.results[0] as { id: string; userId: string | null; targetEmail: string | null } | undefined;
  if (!row) return { ok: false, reason: 'unavailable', code: 'claim_not_returned' };
  return { ok: true, operationId: op.id, tokenId: row.id, userId: row.userId, targetEmail: row.targetEmail };
}

export type RebindResult =
  | { ok: true; token: string; tokenId: string; userId: string | null; targetEmail: string | null; operationId: string }
  | { ok: false; reason: GuardFailure | 'malformed'; code: string | null };

/**
 * Bounded claimant recovery (Phase 4E, R1/R6). A live signup or login proof that a DIFFERENT
 * browser requested is presented by the mailbox holder (only they received the secret). In one
 * guarded batch the old proof is consumed (never replayed, never granting anything) and a fresh
 * proof for the SAME mailbox or account is issued, bound to the presenting browser. Budgets come
 * from the separate recovery reserve.
 *
 * Review F1: the presenter may be a victim lured by the mailbox holder, who would then forward the
 * fresh proof back to the victim. Therefore (C2) the presenter must state the address and hold a
 * live request for it from this browser (proof_requests), and (C1) the fresh proof records
 * `rebound_from` and can never adopt a pending provider identity (findPendingSignup, migration 0009).
 */
export async function rebindAuthToken(
  db: D1Database,
  key: CryptoKey,
  input: {
    purpose: 'signup' | 'login';
    token: unknown;
    bindingHash: string;
    /** Normalized address the presenter typed; must be the proof's mailbox and a live request of this browser. */
    email: string;
    ttlMs: number;
    requiredWrites?: (op: Operation, tokenId: string) => readonly D1PreparedStatement[] | Promise<readonly D1PreparedStatement[]>;
  },
  now: Date,
): Promise<RebindResult> {
  const tokenHash = await authTokenDigest(key, input.purpose, input.token);
  if (!tokenHash || !/^[a-f0-9]{64}$/.test(input.bindingHash) || normalizeEmail(input.email) !== input.email)
    return { ok: false, reason: 'malformed', code: null };
  const requestDigest = await proofRequestDigest(key, input.purpose, input.email);
  const ttl = input.ttlMs;
  if (!Number.isInteger(ttl) || ttl < 60_000 || ttl > AUTH_TOKEN_TTL_MS[input.purpose]) throw new Error('invalid proof lifetime');
  const op = newOperation('auth_token.consume', 'auth_token');
  const at = iso(now);
  const fresh = randomToken();
  const freshHash = (await authTokenDigest(key, input.purpose, fresh))!;
  const freshId = crypto.randomUUID();
  const claim = db
    .prepare(
      `UPDATE auth_tokens SET consumed_at = ?, consumed_op = ?
       WHERE token_hash = ? AND purpose = ? AND consumed_at IS NULL AND superseded_at IS NULL AND created_at <= ? AND expires_at > ?
         AND session_id IS NULL AND binding_hash IS NOT NULL AND binding_hash IS NOT ?
         AND (user_id IS NULL OR EXISTS (
           SELECT 1 FROM users u WHERE u.id = auth_tokens.user_id AND u.security_version = auth_tokens.security_version
             AND u.status = 'active' AND u.email_verified_at IS NOT NULL))
         AND COALESCE(target_email, (SELECT u.email FROM users u WHERE u.id = auth_tokens.user_id)) = ?
         AND EXISTS (SELECT 1 FROM proof_requests r WHERE r.binding_hash = ? AND r.purpose = auth_tokens.purpose
           AND r.target_digest = ? AND r.created_at <= ? AND r.expires_at > ?)
       RETURNING id, user_id AS userId, target_email AS targetEmail`,
    )
    .bind(at, op.id, tokenHash, input.purpose, at, at, input.bindingHash, input.email, input.bindingHash, requestDigest, at, at);
  const reissue = db
    .prepare(
      `INSERT INTO auth_tokens (id, token_hash, purpose, user_id, session_id, target_email, binding_hash, security_version, created_at, expires_at, rebound_from)
       SELECT ?, ?, t.purpose, t.user_id, NULL, t.target_email, ?, t.security_version, ?, ?, t.id FROM auth_tokens t WHERE t.consumed_op = ?`,
    )
    .bind(freshId, freshHash, input.bindingHash, at, iso(now.getTime() + ttl), op.id);
  const writes = input.requiredWrites ? await input.requiredWrites(op, freshId) : [];
  const result = await runGuarded(db, [claim, reissue, ...writes, guardStatement(db, op, at)]);
  if (!result.ok) return result;
  const row = result.results[0]?.results[0] as { id: string; userId: string | null; targetEmail: string | null } | undefined;
  if (!row) return { ok: false, reason: 'unavailable', code: 'claim_not_returned' };
  return { ok: true, token: fresh, tokenId: freshId, userId: row.userId, targetEmail: row.targetEmail, operationId: op.id };
}

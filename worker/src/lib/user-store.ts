import { iso, ONBOARDING_TTL_MS } from '../domain/identity-policy';
import { guardStatement, type Operation } from './atomic-guard';

// Statement builders for account lifecycle (Phase 4C foundation; flows arrive in 4D-4G).
// R1: an address becomes verified only in the same batch that consumed a matching proof (the
// 0004/0005 triggers check the unsealed consumed_op = last_op), and activation needs a verified address plus a
// display name collected after the proof. Nothing here links, merges or replaces by email.

/** Account for a consumed signup proof: verified mailbox, still onboarding (profile pending). */
export function createUserFromSignupStatement(db: D1Database, op: Operation, input: { userId: string; email: string }, now: Date) {
  const at = iso(now);
  return db
    .prepare(
      `INSERT INTO users (id, email, email_verified_at, status, onboarding_expires_at, last_op, created_at, updated_at)
       VALUES (?, ?, ?, 'onboarding', ?, ?, ?, ?)`,
    )
    .bind(input.userId, input.email, at, iso(now.getTime() + ONBOARDING_TTL_MS), op.id, at, at);
}

/** Account for a provider identity without local mailbox proof yet (restricted onboarding). */
export function createOnboardingUserStatement(db: D1Database, userId: string, now: Date) {
  const at = iso(now);
  return db
    .prepare(
      `INSERT INTO users (id, status, onboarding_expires_at, created_at, updated_at)
       VALUES (?, 'onboarding', ?, ?, ?)`,
    )
    .bind(userId, iso(now.getTime() + ONBOARDING_TTL_MS), at, at);
}

/** Binds provider + immutable subject to one user. A duplicate fails; it never transfers. */
export function linkIdentityStatement(db: D1Database, input: { userId: string; provider: 'google' | 'discord'; subject: string }, now: Date) {
  return db
    .prepare('INSERT INTO oauth_identities (id, user_id, provider, provider_subject, linked_at) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), input.userId, input.provider, input.subject, iso(now));
}

/** Effect of a consumed email_verify or email_change proof (same operation id). */
export function verifyEmailStatement(db: D1Database, op: Operation, input: { userId: string; email: string }, now: Date) {
  const at = iso(now);
  return db
    .prepare(
      `UPDATE users SET email = ?, email_verified_at = ?, last_op = ?, updated_at = ?,
         security_version = security_version + CASE WHEN status = 'active' THEN 1 ELSE 0 END
       WHERE id = ? AND status IN ('onboarding', 'active')`,
    )
    .bind(input.email, at, op.id, at, input.userId);
}

/**
 * Onboarding -> active, guarded. Returns the claim and its guard; a missing proof, an expired
 * onboarding deadline or a concurrent change aborts the batch.
 */
export function activateUserStatements(db: D1Database, op: Operation, input: { userId: string; displayName: string }, now: Date) {
  const at = iso(now);
  return [
    db
      .prepare(
        `UPDATE users SET status = 'active', display_name = ?, onboarding_expires_at = NULL, last_op = ?, updated_at = ?
         WHERE id = ? AND status = 'onboarding' AND email IS NOT NULL AND email_verified_at IS NOT NULL
           AND onboarding_expires_at > ?`,
      )
      .bind(input.displayName, op.id, at, input.userId, at),
    guardStatement(db, op, at),
  ];
}

/** Bumps the security version: every session and outstanding proof of the user ends (trigger). */
export function bumpSecurityVersionStatement(db: D1Database, userId: string, now: Date) {
  return db
    .prepare('UPDATE users SET security_version = security_version + 1, updated_at = ? WHERE id = ?')
    .bind(iso(now), userId);
}

/**
 * Account for the signup proof this operation is consuming. The address comes from the claimed
 * proof row itself, so a request can never name a different mailbox (R1).
 */
export function createUserFromClaimedSignupStatement(db: D1Database, op: Operation, userId: string, now: Date) {
  const at = iso(now);
  return db
    .prepare(
      `INSERT INTO users (id, email, email_verified_at, status, onboarding_expires_at, last_op, created_at, updated_at)
       SELECT ?, t.target_email, ?, 'onboarding', ?, ?, ?, ? FROM auth_tokens t
       WHERE t.consumed_op = ? AND t.purpose = 'signup' AND t.user_id IS NULL`,
    )
    .bind(userId, at, iso(now.getTime() + ONBOARDING_TTL_MS), op.id, at, at, op.id);
}

/**
 * OQ1: release the abandoned onboarding row that this signup proof is about to replace. Belongs
 * only in the final verification batch, directly before createUserFromClaimedSignupStatement, so a
 * later failure restores the row. A recovery reissue consumes a proof too and must never run it.
 * Matches an expired row, or one with no provider identity and no live session. Its dependants
 * cascade and nothing is transferred. Active accounts are never matched.
 */
export function releaseAbandonedSignupStatement(db: D1Database, op: Operation, now: Date) {
  const at = iso(now);
  return db
    .prepare(
      `DELETE FROM users WHERE status = 'onboarding'
         AND email = (SELECT target_email FROM auth_tokens WHERE consumed_op = ? AND purpose = 'signup' AND user_id IS NULL)
         AND (onboarding_expires_at <= ? OR (
           NOT EXISTS (SELECT 1 FROM oauth_identities WHERE user_id = users.id)
           AND NOT EXISTS (SELECT 1 FROM sessions WHERE user_id = users.id AND revoked_at IS NULL
             AND idle_expires_at > ? AND absolute_expires_at > ?)))`,
    )
    .bind(op.id, at, at, at);
}

/**
 * E1: mark an existing, unexpired onboarding account as the winner of this signup proof. The
 * address comes from the claimed proof; deadline, identity and consent state are untouched.
 */
export function resumeOnboardingStatement(db: D1Database, op: Operation, userId: string, now: Date) {
  const at = iso(now);
  return db
    .prepare(
      `UPDATE users SET last_op = ?, updated_at = max(updated_at, ?)
       WHERE id = ? AND status = 'onboarding' AND onboarding_expires_at > ?
         AND email = (SELECT target_email FROM auth_tokens WHERE consumed_op = ? AND purpose = 'signup')
         AND NOT EXISTS (SELECT 1 FROM sessions WHERE user_id = users.id AND revoked_at IS NULL
           AND idle_expires_at > ? AND absolute_expires_at > ?)`,
    )
    .bind(op.id, at, userId, at, op.id, at, at);
}

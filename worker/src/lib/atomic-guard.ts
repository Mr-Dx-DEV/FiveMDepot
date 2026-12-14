// R2 / R10 foundation: guarded D1 transitions.
//
// A D1 batch is one transaction that rolls back when any statement throws, but a conditional
// UPDATE that matches zero rows is still SQL success. So every guarded transition:
//   1. marks the row it claims with a fresh operation id (consumed_op / revoked_op / last_op),
//   2. asserts one row immediately after each mutation and seals the mark with
//      a NOT NULL auth_operations target in the same transaction.
//      If the claim lost (stale, expired, consumed, raced), the subquery is NULL, the insert
//      fails and the whole batch, including every dependent effect, rolls back,
//   3. reports success only after the batch committed. Cookies and mail come after that.
// Verified against local D1 in worker/test/workers/identity-atomic.test.ts.

export type OperationKind = 'auth_token.consume' | 'session.rotate' | 'session.revoke' | 'user.transition';
export type OperationTarget = 'auth_token' | 'session' | 'user';

// Fixed SQL only. The operation id is the single bound parameter.
const WINNER: Readonly<Record<OperationTarget, string>> = {
  auth_token: 'SELECT id FROM auth_tokens WHERE consumed_op = ?',
  session: 'SELECT id FROM sessions WHERE revoked_op = ?',
  user: 'SELECT id FROM users WHERE last_op = ?',
};

export interface Operation {
  id: string;
  kind: OperationKind;
  targetType: OperationTarget;
  actorUserId: string | null;
}

export function newOperation(kind: OperationKind, targetType: OperationTarget, actorUserId: string | null = null): Operation {
  return { id: crypto.randomUUID(), kind, targetType, actorUserId };
}

/** Seal a claim within runGuarded. Token effects must precede this seal. */
export function guardStatement(db: D1Database, op: Operation, now: string): D1PreparedStatement {
  if (!Object.hasOwn(WINNER, op.targetType) || !op.kind.startsWith(op.targetType + '.')) throw new Error('invalid operation target');
  const actor = op.targetType === 'auth_token' ? '(SELECT user_id FROM auth_tokens WHERE consumed_op = ?)' : '?';
  return db
    .prepare(
      `INSERT INTO auth_operations (id, kind, actor_user_id, target_type, target_id, created_at)
       VALUES (?, ?, ${actor}, ?, (${WINNER[op.targetType]}), ?)`,
    )
    .bind(op.id, op.kind, op.targetType === 'auth_token' ? op.id : op.actorUserId, op.targetType, op.id, now);
}

export type GuardFailure = 'lost' | 'duplicate' | 'conflict' | 'unavailable';
export type GuardedResult = { ok: true; results: D1Result[] } | { ok: false; reason: GuardFailure; code: string | null };

const TRIGGER_CODES = [
  'invalid_identity_time', 'user_immutable', 'user_status_transition', 'email_proof_required', 'user_delete_restricted',
  'oauth_identity_immutable', 'oauth_identity_user_ineligible', 'staff_sessions_disabled',
  'session_user_ineligible', 'session_lifetime', 'session_immutable', 'auth_token_invalid',
  'auth_token_user_ineligible', 'auth_token_session_ineligible', 'auth_token_final', 'append_only',
  'consent_invalid', 'consent_immutable', 'oauth_transaction_invalid',
  // Phase 4G (migration 0012).
  'reauth_grant_invalid', 'account_pending_deletion', 'account_export_limited', 'deletion_request_invalid',
  'deletion_request_immutable', 'account_purge_invalid',
  // Phase 4G review corrections (migration 0014).
  'deletion_transition_invalid',
] as const;
export type DbRuleCode = (typeof TRIGGER_CODES)[number];

/** Maps a D1 error to a stable code without exposing SQL text to callers or logs. */
export function classifyDbError(error: unknown): { reason: GuardFailure; code: string | null } {
  const message = error instanceof Error ? error.message : '';
  if (/NOT NULL constraint failed: (?:auth_operations\.target_id|oauth_operations\.transaction_id)/.test(message)) return { reason: 'lost', code: 'guard_lost' };
  if (/UNIQUE constraint failed: auth_operations\.id/.test(message)) return { reason: 'duplicate', code: 'operation_replayed' };
  const rule = /(?:^|[^a-z_])([a-z_]+): SQLITE_CONSTRAINT/.exec(message)?.[1];
  if (rule === 'email_taken') return { reason: 'conflict', code: 'unique:users.email' };
  if (rule === 'operation_replayed') return { reason: 'duplicate', code: rule };
  const known = TRIGGER_CODES.find((code) => code === rule);
  if (known) return { reason: 'conflict', code: known };
  const constraint = /(UNIQUE|CHECK|FOREIGN KEY|NOT NULL) constraint failed(?:: ([a-z_]+(?:\.[a-z_]+)?))?/.exec(message);
  if (constraint) return { reason: 'conflict', code: (constraint[1] ?? '').toLowerCase().replace(' ', '_') + (constraint[2] ? ':' + constraint[2] : '') };
  return { reason: 'unavailable', code: null };
}

// Each required mutation must change exactly one row. Check immediately, within the
// transaction, before another write can replace SQLite's changes() value. On failure
// deliberately violate the same NOT NULL anchor. A transport error is indeterminate.
export function assertOne(db: D1Database) {
  return db.prepare(`INSERT INTO auth_operations (target_id, id, kind, target_type, created_at)
    SELECT NULL, '00000000-0000-0000-0000-000000000000', 'user.transition', 'user', '2000-01-01T00:00:00.000Z' WHERE changes() <> 1`);
}

/**
 * `optional` marks statements that may match nothing (conditional cleanup). They still commit or
 * roll back with the batch; never list a claim or a required effect there.
 */
export async function runGuarded(
  db: D1Database, statements: D1PreparedStatement[], optional: ReadonlySet<D1PreparedStatement> = new Set(),
): Promise<GuardedResult> {
  if (statements.length === 0 || statements.length > 50) throw new Error('guarded batch must hold 1-50 statements');
  try {
    const batch: D1PreparedStatement[] = [];
    const positions = statements.map((statement) => {
      const at = batch.push(statement) - 1;
      if (!optional.has(statement)) batch.push(assertOne(db));
      return at;
    });
    const results = await db.batch(batch);
    if (results.length !== batch.length || results.some(r => !r.success)) return { ok: false, reason: 'unavailable', code: null };
    return { ok: true, results: positions.map((at) => results[at]!) };
  } catch (error) {
    return { ok: false, ...classifyDbError(error) };
  }
}

/**
 * R10 reconciliation after a lost response: did this exact operation (same actor, kind and
 * target type) commit? Never re-run the effect or issue another credential to find out.
 */
export async function findOperation(db: D1Database, op: Operation): Promise<{ targetId: string; createdAt: string } | null> {
  const row = await db
    .prepare(
      `SELECT target_id AS targetId, created_at AS createdAt FROM auth_operations
       WHERE id = ? AND kind = ? AND target_type = ? AND actor_user_id IS ?`,
    )
    .bind(op.id, op.kind, op.targetType, op.actorUserId)
    .first<{ targetId: string; createdAt: string }>();
  return row ?? null;
}

import { iso, type PrimaryMethod } from '../domain/identity-policy';

// Minimal authentication telemetry (OD-14: 180 days, provisional). Allowlisted event names and
// detail keys only, short slug values, no IP, no raw email, no tokens, codes or cookies.

export const SECURITY_EVENTS = [
  'session.issued', 'session.rotated', 'session.revoked', 'auth_token.issued', 'auth_token.consumed',
  'auth_token.rejected', 'user.activated', 'user.status_changed', 'rate_limit.blocked', 'csrf.rejected',
  'consent.recorded', 'oauth.started', 'oauth.signed_in', 'oauth.linked', 'oauth.signup_pending', 'oauth.rejected',
  'oauth.failed', 'oauth.identity_adopted', 'auth_token.rebound', 'onboarding.resumed',
] as const;
export type SecurityEventName = (typeof SECURITY_EVENTS)[number];

const VALUES: Readonly<Record<string, readonly string[]>> = {
  reason: ['expired', 'revoked', 'limited', 'invalid', 'unavailable', 'logout', 'rotated', 'logout_all',
    // Phase 4E OAuth outcomes (bounded slugs, never provider text).
    'cancelled', 'exchange_failed', 'invalid_id_token', 'signature', 'profile_failed', 'unsealed', 'identity_in_use',
    'already_linked', 'account_exists', 'account_unavailable', 'signup_disabled', 'stale_proof', 'cross_browser'],
  provider: ['google', 'discord'],
  intent: ['login', 'link'],
  purpose: ['signup', 'login', 'reauth', 'email_change', 'email_verify'],
  state: ['onboarding', 'active', 'enrollment', 'mfa_pending', 'recovery'],
  kind: ['customer', 'staff'],
  dimension: ['source', 'account', 'email_target', 'action', 'global_cost'],
  // Phase 4E review C3: provider adoption records that the claimant selected it explicitly.
  selection: ['explicit'],
};
const ID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

export interface SecurityEvent {
  event: SecurityEventName;
  outcome: 'success' | 'failure' | 'blocked' | 'info';
  userId?: string | null;
  method?: PrimaryMethod | null;
  operationId?: string | null;
  details?: Record<string, string | number>;
}

function safeDetails(details: SecurityEvent['details']): string | null {
  if (!details) return null;
  const clean: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(details)) {
    const valid = k === 'count' ? typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000
      : typeof v === 'string' && Object.hasOwn(VALUES, k) && VALUES[k]?.includes(v);
    if (!valid) throw new Error('security event detail rejected');
    clean[k] = v;
  }
  return JSON.stringify(clean);
}

/**
 * Prepared insert. With `onlyIfOperation`, require a token claim awaiting its seal
 * in the same batch, so a success record can never outlive a rolled-back transition.
 */
export function securityEventStatement(db: D1Database, e: SecurityEvent, now: Date, onlyIfOperation?: string): D1PreparedStatement {
  if (!(SECURITY_EVENTS as readonly string[]).includes(e.event)) throw new Error('unknown security event');
  for (const id of [e.userId, e.operationId, onlyIfOperation]) {
    if (id != null && !ID.test(id)) throw new Error('invalid security event reference');
  }
  if (onlyIfOperation && onlyIfOperation !== e.operationId) throw new Error('operation mismatch');
  const values = [crypto.randomUUID(), e.userId ?? null, e.event, e.outcome, e.method ?? null, e.operationId ?? null, safeDetails(e.details), iso(now)];
  const columns = 'id, user_id, event, outcome, method, operation_id, details, created_at';
  if (!onlyIfOperation) {
    return db.prepare(`INSERT INTO security_events (${columns}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(...values);
  }
  return db
    .prepare(
      `INSERT INTO security_events (${columns}) SELECT ?, ?, ?, ?, ?, ?, ?, ?
       WHERE EXISTS (SELECT 1 FROM auth_tokens WHERE consumed_op = ? AND consumed_at = ?)
         AND NOT EXISTS (SELECT 1 FROM auth_operations WHERE id = ?)`,
    )
    .bind(...values, onlyIfOperation, iso(now), onlyIfOperation);
}

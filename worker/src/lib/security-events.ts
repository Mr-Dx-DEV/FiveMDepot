import { iso, type PrimaryMethod } from '../domain/identity-policy';

// Minimal authentication telemetry (OD-14: 180 days, provisional). Allowlisted event names and
// detail keys only, short slug values, no IP, no raw email, no tokens, codes or cookies.

export const SECURITY_EVENTS = [
  'session.issued', 'session.rotated', 'session.revoked', 'auth_token.issued', 'auth_token.consumed',
  'auth_token.rejected', 'user.activated', 'user.status_changed', 'rate_limit.blocked', 'csrf.rejected',
  'consent.recorded', 'oauth.started', 'oauth.signed_in', 'oauth.linked', 'oauth.signup_pending', 'oauth.rejected',
  'oauth.failed', 'oauth.identity_adopted', 'auth_token.rebound', 'onboarding.resumed',
  // Phase 4G account management (customer-visible through the sanitized account views).
  'reauth.requested', 'reauth.confirmed', 'profile.updated', 'preferences.updated', 'account.exported',
  'deletion.requested', 'deletion.cancelled', 'account.purged', 'staff.denied',
] as const;
export type SecurityEventName = (typeof SECURITY_EVENTS)[number];

const VALUES: Readonly<Record<string, readonly string[]>> = {
  reason: ['expired', 'revoked', 'limited', 'invalid', 'unavailable', 'logout', 'rotated', 'logout_all',
    // Phase 4E OAuth outcomes (bounded slugs, never provider text).
    'cancelled', 'exchange_failed', 'invalid_id_token', 'signature', 'profile_failed', 'unsealed', 'identity_in_use',
    'already_linked', 'account_exists', 'account_unavailable', 'signup_disabled', 'stale_proof', 'cross_browser',
    // Phase 4G: a customer ended one of their own sessions.
    'user_revoked'],
  provider: ['google', 'discord'],
  intent: ['login', 'link'],
  purpose: ['signup', 'login', 'reauth', 'email_change', 'email_verify'],
  state: ['onboarding', 'active', 'enrollment', 'mfa_pending', 'recovery'],
  kind: ['customer', 'staff'],
  dimension: ['source', 'account', 'email_target', 'action', 'global_cost'],
  // Phase 4E review C3: provider adoption records that the claimant selected it explicitly.
  selection: ['explicit'],
  // Phase 4G: the protected action a reauthentication grant was issued for, and changed settings.
  action: ['export', 'delete', 'deletion_cancel'],
  field: ['display_name', 'login_alerts'],
  setting: ['on', 'off'],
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

// ---------------------------------------------------------------------------------------------
// Customer-visible projection (4G review finding 3). The write-side checks above constrain normal
// writers, but a read must not trust stored rows: each event name, detail key and value shown to a
// customer (GET /api/v2/account/security-events and the account export) is allowlisted here, and a
// row with anything outside the allowlist is omitted entirely (fail closed). Internal-only events
// (rate limits, CSRF, rejected proofs, failed OAuth, status changes and the purge itself) never show.
// ---------------------------------------------------------------------------------------------

const PUBLIC_EVENTS: Readonly<Partial<Record<SecurityEventName, readonly string[]>>> = {
  'session.issued': ['kind', 'state'],
  'session.rotated': ['state'],
  'session.revoked': ['reason'],
  'auth_token.issued': ['purpose'],
  'auth_token.consumed': ['purpose'],
  'auth_token.rebound': [],
  'user.activated': [],
  'consent.recorded': [],
  'oauth.signed_in': ['provider'],
  'oauth.linked': ['provider'],
  'oauth.signup_pending': ['provider'],
  'oauth.identity_adopted': ['provider', 'selection'],
  'onboarding.resumed': [],
  'reauth.requested': ['action'],
  'reauth.confirmed': [],
  'profile.updated': ['field'],
  'preferences.updated': ['field', 'setting'],
  'account.exported': [],
  'deletion.requested': [],
  'deletion.cancelled': [],
};
const PUBLIC_OUTCOMES: readonly string[] = ['success', 'failure', 'blocked', 'info'];
const PUBLIC_METHODS: readonly (PrimaryMethod | null)[] = ['email_link', 'google', 'discord', null];
const CANONICAL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export interface PublicSecurityEvent {
  event: string;
  outcome: string;
  method: PrimaryMethod | null;
  details: Record<string, string>;
  at: string;
}

/** The customer-visible form of one stored row, or null when any part is not allowlisted. */
export function publicSecurityEvent(row: { event: unknown; outcome: unknown; method: unknown; details: unknown; at: unknown }): PublicSecurityEvent | null {
  if (typeof row.event !== 'string' || !Object.hasOwn(PUBLIC_EVENTS, row.event)) return null;
  const keys = PUBLIC_EVENTS[row.event as SecurityEventName]!;
  if (typeof row.outcome !== 'string' || !PUBLIC_OUTCOMES.includes(row.outcome)) return null;
  const method = row.method ?? null;
  if (!PUBLIC_METHODS.includes(method as PrimaryMethod | null)) return null;
  if (typeof row.at !== 'string' || !CANONICAL_TIME.test(row.at)) return null;
  const details: Record<string, string> = {};
  if (row.details !== null && row.details !== undefined) {
    if (typeof row.details !== 'string') return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(row.details);
    } catch {
      return null;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!keys.includes(k) || typeof v !== 'string' || !VALUES[k]?.includes(v)) return null;
      details[k] = v;
    }
  }
  return { event: row.event, outcome: row.outcome, method: method as PrimaryMethod | null, details, at: row.at };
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

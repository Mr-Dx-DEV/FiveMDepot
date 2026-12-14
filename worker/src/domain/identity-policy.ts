// Identity policy constants (Phase 4C). Pure: no I/O. Values mirror the triggers in
// worker/migrations/0004_identity_core.sql, which enforce them again inside D1.

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type SessionKind = 'customer' | 'staff';
export type SessionState = 'onboarding' | 'active' | 'mfa_pending' | 'enrollment' | 'recovery';
export type PrimaryMethod = 'google' | 'discord' | 'email_link';
export type AuthTokenPurpose = 'signup' | 'email_verify' | 'login' | 'email_change' | 'reauth';

/**
 * OD-6 (approved 2026-12-14): customer 24 h idle / 7 d absolute, staff 30 min / 8 h, no
 * persistent login. Restricted states (onboarding, MFA pending, enrollment, recovery) use a
 * confirmed limit of 15 min / 1 h.
 */
export const SESSION_POLICY = {
  customer: { idleMs: 24 * HOUR, absoluteMs: 7 * DAY },
  staff: { idleMs: 30 * MINUTE, absoluteMs: 8 * HOUR },
  restricted: { idleMs: 15 * MINUTE, absoluteMs: HOUR },
  touchIntervalMs: 5 * MINUTE,
  persistentLogin: false,
} as const;

/** R6 / independent review: login and reauth at most 15 min, verify and change at most 24 h. */
export const AUTH_TOKEN_TTL_MS: Readonly<Record<AuthTokenPurpose, number>> = {
  signup: 24 * HOUR,
  email_verify: 24 * HOUR,
  email_change: 24 * HOUR,
  login: 15 * MINUTE,
  reauth: 15 * MINUTE,
};

/**
 * Phase 4G account lifecycle. OD-12: 14-day deletion grace (purge allowed at exactly +14 d). A
 * confirmed reauthentication grant is usable once within ten minutes. Exports once per 24 h.
 */
export const ACCOUNT_POLICY = {
  deletionGraceMs: 14 * DAY,
  reauthGrantUseMs: 10 * MINUTE,
  exportIntervalMs: DAY,
  securityEventsShown: 50,
  exportEventLimit: 1000,
} as const;

/** Owner confirmed a 24 h onboarding deadline. */
export const ONBOARDING_TTL_MS = 24 * HOUR;

/**
 * OD-14 (provisionally approved for development only; legal and privacy review required before
 * production). Not scheduled anywhere. auth_operations follows the spent token metadata class.
 */
export const RETENTION = {
  provisional: true,
  securityEventsDays: 180,
  adminAuditDays: 730,
  endedSessionsDays: 30,
  spentTokenDays: 7,
  operationsDays: 7,
  /** Phase 4E: finished or abandoned OAuth round trips (minimal retention, reconciliation only). */
  oauthTransactionHours: 24,
} as const;

export function sessionLimits(kind: SessionKind, state: SessionState): { idleMs: number; absoluteMs: number } {
  if (state !== 'active') return SESSION_POLICY.restricted;
  return SESSION_POLICY[kind];
}

/** Canonical stored time: ISO-8601 UTC with milliseconds (matches the D1 CHECKs). */
export function iso(time: Date | number): string {
  return new Date(time).toISOString();
}

export interface SessionWindow {
  createdAt: string;
  lastSeenAt: string;
  idleExpiresAt: string;
  absoluteExpiresAt: string;
}

export function newSessionWindow(kind: SessionKind, state: SessionState, now: Date): SessionWindow {
  const { idleMs, absoluteMs } = sessionLimits(kind, state);
  const t = now.getTime();
  return {
    createdAt: iso(t),
    lastSeenAt: iso(t),
    idleExpiresAt: iso(t + Math.min(idleMs, absoluteMs)),
    absoluteExpiresAt: iso(t + absoluteMs),
  };
}

/**
 * Sliding idle expiry. Returns null when no write is due (touch at most every five minutes) or
 * when the session already expired: a touch never revives or extends past the absolute limit.
 */
export function touchWindow(
  session: { kind: SessionKind; state: SessionState; lastSeenAt: string; idleExpiresAt: string; absoluteExpiresAt: string },
  now: Date,
): { lastSeenAt: string; idleExpiresAt: string } | null {
  const t = now.getTime();
  const absolute = Date.parse(session.absoluteExpiresAt);
  if (t >= Date.parse(session.idleExpiresAt) || t >= absolute) return null;
  if (t - Date.parse(session.lastSeenAt) < SESSION_POLICY.touchIntervalMs) return null;
  const { idleMs } = sessionLimits(session.kind, session.state);
  return { lastSeenAt: iso(t), idleExpiresAt: iso(Math.min(t + idleMs, absolute)) };
}

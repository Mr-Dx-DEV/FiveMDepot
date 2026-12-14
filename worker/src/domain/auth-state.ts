import type { SessionKind, SessionState } from './identity-policy';

// R4: restricted authentication states. Deny by default; each state lists the only actions it
// may perform. Necessary, not sufficient: staff actions also need current role permissions and a
// fresh step-up (4H), and every route rechecks the live D1 session.

export type AuthAction =
  | 'session.read'
  | 'session.logout'
  | 'session.logout_all'
  | 'onboarding.prove_email'
  | 'onboarding.complete_profile'
  | 'staff.mfa_challenge'
  | 'staff.enroll_factor'
  | 'staff.recovery_step'
  | 'customer.profile'
  | 'customer.orders'
  | 'customer.link_identity'
  | 'customer.sessions'
  | 'customer.notifications'
  | 'account.reauth'
  | 'account.export'
  | 'account.deletion_status'
  | 'account.deletion_request'
  | 'account.deletion_cancel'
  | 'staff.admin';

export interface AuthContext {
  kind: SessionKind;
  state: SessionState;
  /**
   * Phase 4G (OQ8): the account has an open deletion request. The account stays 'active' during the
   * 14-day grace, but a signed-in customer may only read the deletion status, cancel it, export,
   * reauthenticate for those two actions, log out and log out everywhere. D1 triggers repeat this
   * inside the writes.
   */
  pendingDeletion?: boolean;
}

const COMMON: readonly AuthAction[] = ['session.read', 'session.logout'];

const ALLOWED: Readonly<Record<`${SessionKind}:${SessionState}`, readonly AuthAction[]>> = {
  'customer:onboarding': [...COMMON, 'onboarding.prove_email', 'onboarding.complete_profile'],
  'customer:active': [...COMMON, 'session.logout_all', 'customer.profile', 'customer.orders', 'customer.link_identity', 'customer.sessions',
    'customer.notifications', 'account.reauth', 'account.export', 'account.deletion_status', 'account.deletion_request'],
  'customer:mfa_pending': [],
  'customer:enrollment': [],
  'customer:recovery': [],
  'staff:onboarding': [],
  'staff:mfa_pending': [...COMMON, 'staff.mfa_challenge'],
  'staff:enrollment': [...COMMON, 'staff.enroll_factor'],
  'staff:recovery': [...COMMON, 'staff.recovery_step'],
  // A staff session never reaches customer actions (no assurance downgrade through customer routes).
  'staff:active': [...COMMON, 'staff.admin'],
};

/**
 * Restricted grace: everything else, including profile reads, session listing, targeted revocation
 * and checkout, is denied. 'session.logout_all' (4G review decision) is risk-reducing only: it lets
 * the owner end every session, including one an intruder opened during the grace period.
 */
const PENDING_DELETION: readonly AuthAction[] = [
  ...COMMON, 'session.logout_all', 'account.deletion_status', 'account.deletion_cancel', 'account.reauth', 'account.export',
];

/** Anonymous callers may only read their (empty) session state. */
export function isActionAllowed(context: AuthContext | null, action: AuthAction): boolean {
  if (!context) return action === 'session.read';
  if (context.pendingDeletion) {
    return context.kind === 'customer' && context.state === 'active' && PENDING_DELETION.includes(action);
  }
  const allowed = ALLOWED[`${context.kind}:${context.state}`];
  return allowed !== undefined && allowed.includes(action);
}

/** Full (unrestricted) access exists only in the active state. */
export function isFullyAuthorized(context: AuthContext | null): boolean {
  return context !== null && context.state === 'active';
}

import type { SessionKind, SessionState } from './identity-policy';

// R4: restricted authentication states. Deny by default; each state lists the only actions it
// may perform. Necessary, not sufficient: staff actions also need current role permissions and a
// fresh step-up (4H), and every route rechecks the live D1 session.

export type AuthAction =
  | 'session.read'
  | 'session.logout'
  | 'onboarding.prove_email'
  | 'onboarding.complete_profile'
  | 'staff.mfa_challenge'
  | 'staff.enroll_factor'
  | 'staff.recovery_step'
  | 'customer.profile'
  | 'customer.orders'
  | 'customer.link_identity'
  | 'customer.sessions'
  | 'staff.admin';

export interface AuthContext {
  kind: SessionKind;
  state: SessionState;
}

const COMMON: readonly AuthAction[] = ['session.read', 'session.logout'];

const ALLOWED: Readonly<Record<`${SessionKind}:${SessionState}`, readonly AuthAction[]>> = {
  'customer:onboarding': [...COMMON, 'onboarding.prove_email', 'onboarding.complete_profile'],
  'customer:active': [...COMMON, 'customer.profile', 'customer.orders', 'customer.link_identity', 'customer.sessions'],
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

/** Anonymous callers may only read their (empty) session state. */
export function isActionAllowed(context: AuthContext | null, action: AuthAction): boolean {
  if (!context) return action === 'session.read';
  const allowed = ALLOWED[`${context.kind}:${context.state}`];
  return allowed !== undefined && allowed.includes(action);
}

/** Full (unrestricted) access exists only in the active state. */
export function isFullyAuthorized(context: AuthContext | null): boolean {
  return context !== null && context.state === 'active';
}

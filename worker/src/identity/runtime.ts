import type { OAuthProvider } from '../domain/oauth';
import type { IdentityKeys } from '../lib/identity-crypto';
import type { MailSender } from '../lib/mailer';
import type { ProviderTransport } from '../lib/oauth-provider';
import type { TurnstileVerifier } from '../lib/turnstile';

// Phase 4D/4E identity runtime. Nothing in the deployed Worker constructs one: worker/src/index.ts
// calls createApp() without identity, so every /api/v2/auth/* path answers 404 there. Tests mount
// the router with a synthetic runtime. Activation needs a reviewed SESSION_SECRET binding,
// approved OD-15 limits, real transports and explicit owner approval (see PHASE4E_READINESS_REPORT).

export interface LimitRule {
  windowSeconds: number;
  /** Zero disables the action (fail closed). */
  cap: number;
  /** Charge this and the next fixed window (rolling ceiling, no boundary burst). */
  coverAdjacent?: boolean;
}

/** Explicit caps for every dimension. No defaults exist in code: OD-15 approves real values. */
export interface AuthLimits {
  /** Per source network (IPv4, IPv6 /64) per action. Answers 429. */
  source: LimitRule;
  /** All sources together per action (global abuse ceiling). Answers 429. */
  action: LimitRule;
  /** Per normalised target address across actions. Silent: still answers 202. */
  emailTarget: readonly LimitRule[];
  /** Global mail spending ceiling shared by every mail-sending action. Silent. */
  mail: readonly LimitRule[];
  /** Per account for authenticated writes. Answers 429. */
  account: LimitRule;
  /**
   * Phase 4E distinct mail scopes. `mail` above is the combined budget (global_cost 'all').
   * Routine sends also charge `routineMail` (global_cost 'routine'); recovery rebinds charge
   * `recovery.target` per address and `recovery.global` (global_cost 'recovery') instead, so
   * routine traffic can never borrow the recovery reserve. Missing recovery rules disable rebind.
   */
  routineMail?: readonly LimitRule[];
  /**
   * Phase 4F (OQ6): independent category ceilings inside the routine aggregate. Ordinary proof
   * mail and login notices also charge `ordinaryMail` (global_cost 'ordinary'); critical notices
   * charge `criticalMail` (global_cost 'critical'). Neither ever touches the recovery reserve.
   */
  ordinaryMail?: readonly LimitRule[];
  criticalMail?: readonly LimitRule[];
  recovery?: { target: readonly LimitRule[]; global: readonly LimitRule[] };
  /** OAuth start and callback: per network, global per minute and global per day. Missing = 503. */
  oauth?: { start: OAuthLimits; callback: OAuthLimits };
}

export interface OAuthLimits {
  source: LimitRule;
  action: LimitRule;
  daily: LimitRule;
}

/** Phase 4E local OAuth wiring. Only the mock transport type exists. */
export interface OAuthRuntime {
  transport: ProviderTransport;
  clients: Partial<Record<OAuthProvider, { clientId: string; clientSecret: string }>>;
}

export interface IdentityRuntime {
  /** Local development or reviewed preview environment. Production is never permitted. */
  environment: 'development' | 'preview';
  /** Exact configured origin; must equal the app's SITE_ORIGIN. */
  origin: string;
  db: D1Database;
  keys: IdentityKeys;
  /**
   * Disabled unless a test turns them on. There is no password switch. Google and Discord need
   * their flag, a client and the OAuth limits; linking additionally needs `oauthLink`.
   */
  features: { signup: boolean; magicLink: boolean; google: boolean; discord: boolean; oauthLink: boolean };
  oauth?: OAuthRuntime;
  turnstile: TurnstileVerifier;
  mailer: MailSender;
  limits: AuthLimits;
  /**
   * Proof lifetimes (proposed values need review). `resendMinMs`: a same-browser replacement of a
   * live proof is refused before this age (OD-15 proposes 60 s; absent means no minimum).
   */
  proofs: { signupTtlMs: number; loginTtlMs: number; resendMinMs?: number };
  clock: () => Date;
  recipients?: (email: string) => boolean;
  /**
   * Schedules mail-issuing work that the neutral response never waits for (equal response timing,
   * no existence leak). A Worker would call ctx.waitUntil(task()); tests queue and run it later.
   */
  defer: (task: () => Promise<void>) => void;
}

/**
 * Recipient policy. Absent (local development): only synthetic example.invalid addresses are
 * eligible, so no real address can ever be mailed from a test. Hosted construction supplies a
 * policy that refuses example.invalid and accepts only normalised addresses (hosted-runtime.ts).
 */
export const recipientAllowed = (rt: Pick<IdentityRuntime, 'recipients'>, email: string): boolean =>
  rt.recipients ? rt.recipients(email) : email.endsWith('@example.invalid');

export type IdentityRuntimeFactory = (env: unknown) => IdentityRuntime | null | Promise<IdentityRuntime | null>;

import type { IdentityKeys } from '../lib/identity-crypto';
import type { MailSender } from '../lib/mailer';
import type { TurnstileVerifier } from '../lib/turnstile';

// Phase 4D identity runtime. Nothing in the deployed Worker constructs one: worker/src/index.ts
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
}

export interface IdentityRuntime {
  /** Only the local development environment may host Phase 4D identity. */
  environment: 'development';
  /** Exact configured origin; must equal the app's SITE_ORIGIN. */
  origin: string;
  db: D1Database;
  keys: IdentityKeys;
  /** Disabled unless a test turns them on. There is no Google, Discord or password switch. */
  features: { signup: boolean; magicLink: boolean };
  turnstile: TurnstileVerifier;
  mailer: MailSender;
  limits: AuthLimits;
  /** Proof lifetimes (proposed values need review). */
  proofs: { signupTtlMs: number; loginTtlMs: number };
  clock: () => Date;
  /**
   * Schedules mail-issuing work that the neutral response never waits for (equal response timing,
   * no existence leak). A Worker would call ctx.waitUntil(task()); tests queue and run it later.
   */
  defer: (task: () => Promise<void>) => void;
}

export type IdentityRuntimeFactory = (env: unknown) => IdentityRuntime | null;

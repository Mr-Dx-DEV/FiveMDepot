import type { AuthLimits, IdentityRuntime } from './runtime';

// OD-15 controlled-development policy (PHASE4D_OD15_RECOMMENDATIONS, accepted for LOCAL use by
// the Phase 4E authorization). Local values only: nothing here is wired to the shipping Worker,
// a preview or production environment, a hosted limiter or a paid service. Hosted enforcement,
// edge admission, per-action daily ceilings, failure-specific counters and alerts stay outstanding.

const MIN = 60;
const HOUR = 3600;
const DAY = 86_400;
const DAYS_30 = 30 * DAY;

export const OD15_LOCAL_LIMITS: AuthLimits = Object.freeze({
  // Register and magic-link starts: 5/network/min, 30/min global (per-action daily: outstanding).
  source: { windowSeconds: MIN, cap: 5 },
  action: { windowSeconds: MIN, cap: 30 },
  // All signup and login mail per address: 1/min, 3/hour, 10/day.
  emailTarget: [{ windowSeconds: MIN, cap: 1 }, { windowSeconds: HOUR, cap: 3 }, { windowSeconds: DAY, cap: 10 }],
  // Combined delivery (routine + recovery): 5/min, 80/day, 2,000/30 days.
  mail: [{ windowSeconds: MIN, cap: 5 }, { windowSeconds: DAY, cap: 80 }, { windowSeconds: DAYS_30, cap: 2000 }],
  // Routine aggregate: ordinary plus critical. Leaves the recovery reserve outside it.
  routineMail: [{ windowSeconds: MIN, cap: 4 }, { windowSeconds: DAY, cap: 60 }, { windowSeconds: DAYS_30, cap: 1500 }],
  // Independent categories inside the routine aggregate (owner approved, local only).
  ordinaryMail: [{ windowSeconds: MIN, cap: 3 }, { windowSeconds: DAY, cap: 50 }, { windowSeconds: DAYS_30, cap: 1250 }],
  criticalMail: [{ windowSeconds: MIN, cap: 1 }, { windowSeconds: DAY, cap: 10 }, { windowSeconds: DAYS_30, cap: 250 }],
  // Recovery reserve: 1/min, 20/day, 500/30 days. Per address 3/day is provisional for local use.
  recovery: {
    target: [{ windowSeconds: DAY, cap: 3 }],
    global: [{ windowSeconds: MIN, cap: 1 }, { windowSeconds: DAY, cap: 20 }, { windowSeconds: DAYS_30, cap: 500 }],
  },
  // Authenticated writes (onboarding completion 5/account/15 min).
  account: { windowSeconds: 15 * MIN, cap: 5 },
  // OAuth start 20/network/min, callback 30/network/min; each 60/min and 300/day global.
  oauth: {
    start: { source: { windowSeconds: MIN, cap: 20 }, action: { windowSeconds: MIN, cap: 60 }, daily: { windowSeconds: DAY, cap: 300 } },
    callback: { source: { windowSeconds: MIN, cap: 30 }, action: { windowSeconds: MIN, cap: 60 }, daily: { windowSeconds: DAY, cap: 300 } },
  },
});

/** Signup proof 30 min, login proof 15 min, same-browser replacement after at least 60 s. */
export const OD15_LOCAL_PROOFS: IdentityRuntime['proofs'] = Object.freeze({ signupTtlMs: 30 * 60_000, loginTtlMs: 15 * 60_000, resendMinMs: 60_000 });

/** Identity trial stop (measured, not enforced in code): whichever comes first, or 80% of shared Free allowances. */
export const OD15_D1_TRIAL_BUDGET = Object.freeze({ writesPerDay: 25_000, readsPerDay: 1_000_000, warnAt: [0.5, 0.8] as const });

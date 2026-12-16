import type { AuthLimits, IdentityRuntime } from '../identity/runtime';

// Explicit OD-15 limits for the hosted preview environment (Phase 15B). These are the same
// approved values as OD15_LOCAL_LIMITS in od15-policy.ts, re-declared here with an explicit hosted
// label so the wiring is intentional and auditable. Never import the local policy file from
// production-bound modules; this file is the hosted contract.

const MIN = 60;
const HOUR = 3600;
const DAY = 86_400;
const DAYS_30 = 30 * DAY;

export const HOSTED_OD15_LIMITS: AuthLimits = Object.freeze({
  source: { windowSeconds: MIN, cap: 5 },
  action: { windowSeconds: MIN, cap: 30 },
  emailTarget: [{ windowSeconds: MIN, cap: 1 }, { windowSeconds: HOUR, cap: 3 }, { windowSeconds: DAY, cap: 10 }],
  mail: [{ windowSeconds: MIN, cap: 5 }, { windowSeconds: DAY, cap: 80 }, { windowSeconds: DAYS_30, cap: 2000 }],
  routineMail: [{ windowSeconds: MIN, cap: 4 }, { windowSeconds: DAY, cap: 60 }, { windowSeconds: DAYS_30, cap: 1500 }],
  ordinaryMail: [{ windowSeconds: MIN, cap: 3 }, { windowSeconds: DAY, cap: 50 }, { windowSeconds: DAYS_30, cap: 1250 }],
  criticalMail: [{ windowSeconds: MIN, cap: 1 }, { windowSeconds: DAY, cap: 10 }, { windowSeconds: DAYS_30, cap: 250 }],
  recovery: {
    target: [{ windowSeconds: DAY, cap: 3 }],
    global: [{ windowSeconds: MIN, cap: 1 }, { windowSeconds: DAY, cap: 20 }, { windowSeconds: DAYS_30, cap: 500 }],
  },
  account: { windowSeconds: 15 * MIN, cap: 5 },
  oauth: {
    start: { source: { windowSeconds: MIN, cap: 20 }, action: { windowSeconds: MIN, cap: 60 }, daily: { windowSeconds: DAY, cap: 300 } },
    callback: { source: { windowSeconds: MIN, cap: 30 }, action: { windowSeconds: MIN, cap: 60 }, daily: { windowSeconds: DAY, cap: 300 } },
  },
});

/** Proof lifetimes for hosted use: same as local OD-15 values. */
export const HOSTED_OD15_PROOFS: IdentityRuntime['proofs'] = Object.freeze({ signupTtlMs: 30 * 60_000, loginTtlMs: 15 * 60_000, resendMinMs: 60_000 });

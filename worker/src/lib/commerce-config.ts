/**
 * Commerce configuration — validated once per isolate, fail-closed.
 *
 * Returns null if COMMERCE_ENABLED is not 'enabled' (routes answer 503).
 * Throws ConfigError only if COMMERCE_ENABLED is 'enabled' but required secrets
 * are missing; that keeps the rest of the app working via the app-level 503 handler.
 *
 * Required secrets (all via wrangler secret / .dev.vars):
 *   TEBEX_SECRET_KEY       — private key, the password of every Tebex API call
 *   TEBEX_WEBHOOK_SECRET   — HMAC-SHA256 key for webhook signature verification
 *
 * Vars (not secret):
 *   TEBEX_STORE_IDENT      — public token of the webstore, required unless the mock is used
 *   TEBEX_PROJECT_ID       — Checkout API project, needed only to look up single payments
 *   TEBEX_USE_MOCK         — 'true' to use the mock adapter (always true in development, refused in production)
 *   COMMERCE_DATA_EPOCH    — raised by the operator before a database restore (lib/commerce-restore.ts)
 */

import { z } from 'zod';
import { ConfigError } from './errors';

export interface CommerceConfig {
  secretKey: string;
  webhookSecret: string;
  storeIdent: string | undefined;
  /** Absent: payments cannot be looked up, so only webhooks settle orders. */
  projectId: string | undefined;
  useMock: boolean;
  /** Must match commerce_state.data_epoch. */
  dataEpoch: string;
}

const nonEmpty = z.string().min(1);

const schema = z.object({
  TEBEX_SECRET_KEY:     nonEmpty,
  TEBEX_WEBHOOK_SECRET: nonEmpty,
  TEBEX_STORE_IDENT:    z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).optional(),
  TEBEX_PROJECT_ID:     z.string().regex(/^[A-Za-z0-9_-]{1,100}$/).optional(),
  TEBEX_USE_MOCK:       z.string().optional(),
  COMMERCE_DATA_EPOCH:  z.string().regex(/^[A-Za-z0-9._-]{1,64}$/).default('initial'),
  ENVIRONMENT:          z.string().optional(),
});

type ParseInput = {
  COMMERCE_ENABLED?: unknown;
  TEBEX_SECRET_KEY?: unknown;
  TEBEX_WEBHOOK_SECRET?: unknown;
  TEBEX_STORE_IDENT?: unknown;
  TEBEX_PROJECT_ID?: unknown;
  TEBEX_USE_MOCK?: unknown;
  COMMERCE_DATA_EPOCH?: unknown;
  ENVIRONMENT?: unknown;
};

export function parseCommerceConfig(env: ParseInput): CommerceConfig | null {
  if (env.COMMERCE_ENABLED !== 'enabled') return null;

  const r = schema.safeParse({
    TEBEX_SECRET_KEY:     env.TEBEX_SECRET_KEY,
    TEBEX_WEBHOOK_SECRET: env.TEBEX_WEBHOOK_SECRET,
    TEBEX_STORE_IDENT:    typeof env.TEBEX_STORE_IDENT === 'string' && env.TEBEX_STORE_IDENT ? env.TEBEX_STORE_IDENT : undefined,
    TEBEX_PROJECT_ID:     typeof env.TEBEX_PROJECT_ID === 'string' && env.TEBEX_PROJECT_ID ? env.TEBEX_PROJECT_ID : undefined,
    TEBEX_USE_MOCK:       env.TEBEX_USE_MOCK,
    COMMERCE_DATA_EPOCH:  env.COMMERCE_DATA_EPOCH,
    ENVIRONMENT:          env.ENVIRONMENT,
  });
  if (!r.success) {
    throw new ConfigError(
      r.error.issues.map((i) => ({ key: i.path.join('.') || '(root)', problem: i.message })),
    );
  }

  if (r.data.ENVIRONMENT === 'production' && r.data.TEBEX_USE_MOCK === 'true') {
    throw new ConfigError([{ key: 'TEBEX_USE_MOCK', problem: 'not allowed in production' }]);
  }
  // The default 'initial' epoch matches a freshly-applied DB, so a restore to that state would go
  // undetected. Production must carry an explicit, operator-set epoch to close this gap.
  if (r.data.ENVIRONMENT === 'production' && r.data.COMMERCE_DATA_EPOCH === 'initial') {
    throw new ConfigError([{ key: 'COMMERCE_DATA_EPOCH', problem: 'must be set explicitly in production (default \'initial\' is not allowed)' }]);
  }

  // Local development uses the mock unless it is switched off in so many words.
  const useMock = r.data.TEBEX_USE_MOCK === 'true' || (r.data.ENVIRONMENT === 'development' && r.data.TEBEX_USE_MOCK !== 'false');

  if (!useMock && !r.data.TEBEX_STORE_IDENT) {
    throw new ConfigError([{ key: 'TEBEX_STORE_IDENT', problem: 'is required to reach Tebex' }]);
  }

  return {
    secretKey:     r.data.TEBEX_SECRET_KEY,
    webhookSecret: r.data.TEBEX_WEBHOOK_SECRET,
    storeIdent:    r.data.TEBEX_STORE_IDENT,
    projectId:     r.data.TEBEX_PROJECT_ID,
    useMock,
    dataEpoch: r.data.COMMERCE_DATA_EPOCH,
  };
}

const cache = new WeakMap<object, CommerceConfig | null>();

/** Whether the storefront offers purchases. A broken configuration counts as closed. */
export function storeIsOpen(env: object): boolean {
  try {
    // Without the register nothing can be sold (lib/decision-register.ts), so the shop does not offer it.
    return getCommerceConfig(env) !== null && !!(env as { REGISTER?: unknown }).REGISTER;
  } catch {
    return false;
  }
}

/** Cached per env object. Returns null if commerce is disabled/unconfigured. */
export function getCommerceConfig(env: object): CommerceConfig | null {
  if (cache.has(env)) return cache.get(env)!;
  const cfg = parseCommerceConfig(env as ParseInput);
  cache.set(env, cfg);
  return cfg;
}

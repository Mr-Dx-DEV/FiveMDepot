import { z } from 'zod';
import { ConfigError } from './errors';

/**
 * Environment configuration, validated on first use per isolate.
 *
 * Non-secret values come from `vars` in wrangler.jsonc (per environment); secrets will come from
 * `wrangler secret put` / `.dev.vars`. Validation errors name the key and the problem, never the value.
 */

export const ENVIRONMENTS = ['development', 'preview', 'production'] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

/** Raw bindings as the runtime provides them. Vars are treated as untrusted input. */
export interface Bindings {
  ASSETS: Fetcher;
  CF_VERSION_METADATA?: WorkerVersionMetadata;
  /** D1. Bound only in the local "development" environment until the remote databases exist. */
  DB?: D1Database;
  ENVIRONMENT?: unknown;
  LOG_LEVEL?: unknown;
  SITE_ORIGIN?: unknown;
}

const emptyToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

/** An origin is scheme + host (+ port), no path, query or fragment. */
const origin = z
  .string()
  .trim()
  .refine((v) => {
    try {
      const u = new URL(v);
      return (u.protocol === 'https:' || u.protocol === 'http:') && u.origin === v.replace(/\/$/, '');
    } catch {
      return false;
    }
  }, 'must be an origin such as https://example.com (no path)')
  .transform((v) => v.replace(/\/$/, ''));

const schema = z
  .object({
    ENVIRONMENT: z.enum(ENVIRONMENTS, { error: `must be one of ${ENVIRONMENTS.join(', ')}` }),
    LOG_LEVEL: z.preprocess(emptyToUndefined, z.enum(LOG_LEVELS, { error: `must be one of ${LOG_LEVELS.join(', ')}` }).default('info')),
    SITE_ORIGIN: z.preprocess(emptyToUndefined, origin.optional()),
  })
  .superRefine((cfg, ctx) => {
    if (cfg.ENVIRONMENT === 'production') {
      if (!cfg.SITE_ORIGIN) {
        ctx.addIssue({ code: 'custom', path: ['SITE_ORIGIN'], message: 'is required in production' });
      } else if (!cfg.SITE_ORIGIN.startsWith('https://')) {
        ctx.addIssue({ code: 'custom', path: ['SITE_ORIGIN'], message: 'must use https in production' });
      }
    }
  });

export interface Config {
  environment: Environment;
  logLevel: LogLevel;
  /** Canonical public origin (no trailing slash). Undefined only outside production. */
  siteOrigin: string | undefined;
}

const cache = new WeakMap<object, Config>();

/** Validate the environment. Throws ConfigError (keys + reasons only). */
export function parseConfig(env: Record<string, unknown>): Config {
  const result = schema.safeParse({
    ENVIRONMENT: env.ENVIRONMENT,
    LOG_LEVEL: env.LOG_LEVEL,
    SITE_ORIGIN: env.SITE_ORIGIN,
  });
  if (!result.success) {
    throw new ConfigError(
      result.error.issues.map((i) => ({ key: i.path.join('.') || '(root)', problem: i.message })),
    );
  }
  return {
    environment: result.data.ENVIRONMENT,
    logLevel: result.data.LOG_LEVEL,
    siteOrigin: result.data.SITE_ORIGIN,
  };
}

/** Cached per env object (the runtime reuses it across requests in an isolate). */
export function getConfig(env: object): Config {
  const hit = cache.get(env);
  if (hit) return hit;
  const cfg = parseConfig(env as Record<string, unknown>);
  cache.set(env, cfg);
  return cfg;
}

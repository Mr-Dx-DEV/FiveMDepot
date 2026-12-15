import type { OAuthProvider } from '../domain/oauth';
import { deriveIdentityKeys } from './identity-crypto';
import { hostedParts } from './hosted-runtime';
import { HOSTED_OD15_LIMITS, HOSTED_OD15_PROOFS } from './hosted-limits';
import type { IdentityKeys } from './identity-crypto';
import type { IdentityRuntime, IdentityRuntimeFactory } from '../identity/runtime';

// Phase 15B hosted identity factory. Constructs an IdentityRuntime for the preview environment
// from a validated HostedConfig + HostedParts. All secrets are read from the env bindings;
// none are hard-coded. Keys are derived once per isolate and cached by the env object reference.

type RuntimeResolver = (factory: IdentityRuntimeFactory, env: unknown, config: { environment: string; siteOrigin?: string }) => IdentityRuntime | null | Promise<IdentityRuntime | null>;

/** Isolate-scoped key cache: derivation happens once per Worker isolate start. */
const keysCache = new WeakMap<object, Promise<IdentityKeys | null>>();

function getHostedKeys(env: object, secret: string): Promise<IdentityKeys | null> {
  if (!keysCache.has(env)) {
    const bytes = new TextEncoder().encode(secret);
    keysCache.set(env, deriveIdentityKeys(bytes, 'preview').catch(() => null));
  }
  return keysCache.get(env)!;
}

function buildHostedRuntime(env: unknown, keys: IdentityKeys): IdentityRuntime | null {
  const parts = hostedParts(env, { fetchImpl: fetch });
  if (!parts) return null;
  const db = (env as Record<string, unknown>).DB as D1Database | undefined;
  if (!db) return null;
  return {
    environment: 'preview',
    origin: parts.config.origin,
    db,
    keys,
    features: { signup: true, magicLink: true, google: true, discord: true, oauthLink: true },
    oauth: { transport: parts.oauth.transport, clients: parts.oauth.clients },
    turnstile: parts.turnstile,
    mailer: parts.mailer,
    limits: HOSTED_OD15_LIMITS,
    proofs: HOSTED_OD15_PROOFS,
    clock: () => new Date(),
    recipients: parts.recipients,
    // Best-effort background work (no ctx.waitUntil wired yet; task starts but completion is not
    // guaranteed if the isolate shuts down before it finishes — see NEXT_PHASE_HANDOFF.md §15B).
    defer: (task) => { void task().catch(() => undefined); },
  };
}

/** Returns a factory that derives keys on first use and caches them per isolate. */
export function createHostedRuntimeFactory(fetchImpl?: typeof fetch): IdentityRuntimeFactory {
  void fetchImpl; // fetchImpl is implicit via globalThis.fetch; retained for testability
  return async (env: unknown) => {
    if (typeof env !== 'object' || !env) return null;
    const parts = hostedParts(env, { fetchImpl: fetchImpl ?? fetch });
    if (!parts) return null;
    const secret = (env as Record<string, string>).SESSION_SECRET;
    if (!secret || secret.length < 32) return null;
    const keys = await getHostedKeys(env as object, secret);
    if (!keys) return null;
    return buildHostedRuntime(env, keys);
  };
}

/** Preview-environment isolation gate: symmetric to resolveRuntime but for hosted config. */
export async function resolveHostedRuntime(factory: IdentityRuntimeFactory, env: unknown, config: { environment: string; siteOrigin?: string }): Promise<IdentityRuntime | null> {
  if (config.environment !== 'preview') return null;
  const rt = await factory(env);
  if (!rt || rt.environment !== 'preview') return null;
  if (!config.siteOrigin || rt.origin !== config.siteOrigin) return null;
  if (!rt.origin.startsWith('https://')) return null;
  if (rt.mailer.transport !== 'resend' || rt.turnstile.transport !== 'siteverify') return null;
  if (!rt.oauth || rt.oauth.transport.kind !== 'live') return null;
  return rt;
}

/** Hosted provider check: requires live transport (parallel to oauthProviderEnabled in routes.ts). */
export function hostedProviderEnabled(rt: IdentityRuntime, provider: OAuthProvider): boolean {
  return rt.features[provider] === true
    && !!rt.oauth?.clients[provider as keyof typeof rt.oauth.clients]?.clientId
    && !!rt.oauth.clients[provider as keyof typeof rt.oauth.clients]?.clientSecret
    && rt.oauth.transport.kind === 'live'
    && !!rt.limits.oauth;
}

export type { RuntimeResolver };

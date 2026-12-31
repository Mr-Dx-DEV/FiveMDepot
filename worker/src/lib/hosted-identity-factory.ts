import type { OAuthProvider } from '../domain/oauth';
import { currentConsentVersions } from './consent-store';
import { deriveIdentityKeys } from './identity-crypto';
import { hostedParts, type HostedParts } from './hosted-runtime';
import { HOSTED_OD15_LIMITS, HOSTED_OD15_PROOFS } from './hosted-limits';
import type { IdentityKeys } from './identity-crypto';
import type { IdentityRuntime, IdentityRuntimeFactory } from '../identity/runtime';
import type { RuntimeResolver, WaitUntil } from '../identity/routes';

// Phase 15B hosted identity factory. Constructs an IdentityRuntime for the preview environment
// from a validated HostedConfig + HostedParts. All secrets are read from the env bindings;
// none are hard-coded. Keys are derived once per isolate and cached by the env object reference.

/** Isolate-scoped key cache: derivation happens once per Worker isolate start. */
const keysCache = new WeakMap<object, Promise<IdentityKeys | null>>();

function getHostedKeys(env: object, secret: string): Promise<IdentityKeys | null> {
  if (!keysCache.has(env)) {
    const bytes = new TextEncoder().encode(secret);
    keysCache.set(env, deriveIdentityKeys(bytes, 'preview').catch(() => null));
  }
  return keysCache.get(env)!;
}

/** Environments whose Terms and Privacy versions were seen in force. A published version never ends, it is only replaced. */
const legalReady = new WeakSet<object>();

/** New accounts only once the approved Terms and Privacy texts are in force and can be read on the site (H-2). */
async function signupOpen(env: object, db: D1Database): Promise<boolean> {
  if (legalReady.has(env)) return true;
  try {
    const { terms, privacy } = await currentConsentVersions(db, new Date(), 'preview');
    if (!terms || !privacy) return false;
  } catch {
    return false;
  }
  legalReady.add(env);
  return true;
}

async function buildHostedRuntime(env: object, parts: HostedParts, keys: IdentityKeys): Promise<IdentityRuntime | null> {
  const db = (env as Record<string, unknown>).DB as D1Database | undefined;
  if (!db) return null;
  return {
    environment: 'preview',
    origin: parts.config.origin,
    db,
    keys,
    // Linking stays off until action-specific reauthentication is approved (PHASE4_APPROVED_DECISIONS.md).
    features: { signup: await signupOpen(env, db), magicLink: true, google: true, discord: true, oauthLink: false },
    oauth: { transport: parts.oauth.transport, clients: parts.oauth.clients },
    turnstile: parts.turnstile,
    mailer: parts.mailer,
    limits: HOSTED_OD15_LIMITS,
    proofs: HOSTED_OD15_PROOFS,
    clock: () => new Date(),
    recipients: parts.recipients,
    // Requests never use this one: resolveHostedRuntime replaces it with the request's waitUntil.
    defer: () => { throw new Error('deferred work needs an execution context'); },
  };
}

/** Returns a factory that derives keys on first use and caches them per isolate. */
export function createHostedRuntimeFactory(fetchImpl?: typeof fetch): IdentityRuntimeFactory {
  return async (env: unknown) => {
    if (typeof env !== 'object' || !env) return null;
    const parts = hostedParts(env, { fetchImpl: fetchImpl ?? fetch });
    if (!parts) return null;
    const secret = (env as Record<string, string>).SESSION_SECRET;
    if (!secret || secret.length < 32) return null;
    const keys = await getHostedKeys(env as object, secret);
    if (!keys) return null;
    return buildHostedRuntime(env, parts, keys);
  };
}

/**
 * Preview-environment isolation gate: symmetric to resolveRuntime but for hosted config. Refuses
 * without an execution context: workerd cancels work that waitUntil does not track, so mail
 * would be accepted and never sent.
 */
export const resolveHostedRuntime: RuntimeResolver = async (factory, env, config, ctx: WaitUntil | null = null) => {
  if (!ctx) return null;
  if (config.environment !== 'preview') return null;
  const rt = await factory(env);
  if (!rt || rt.environment !== 'preview') return null;
  if (!config.siteOrigin || rt.origin !== config.siteOrigin) return null;
  if (!rt.origin.startsWith('https://')) return null;
  if (rt.mailer.transport !== 'resend' || rt.turnstile.transport !== 'siteverify') return null;
  if (!rt.oauth || rt.oauth.transport.kind !== 'live') return null;
  if (rt.features.oauthLink) return null;
  return { ...rt, defer: (task) => ctx.waitUntil(task().catch(() => undefined)) };
};

/** Hosted provider check: requires live transport (parallel to oauthProviderEnabled in routes.ts). */
export function hostedProviderEnabled(rt: IdentityRuntime, provider: OAuthProvider): boolean {
  return rt.features[provider] === true
    && !!rt.oauth?.clients[provider as keyof typeof rt.oauth.clients]?.clientId
    && !!rt.oauth.clients[provider as keyof typeof rt.oauth.clients]?.clientSecret
    && rt.oauth.transport.kind === 'live'
    && !!rt.limits.oauth;
}

import * as oauth from 'oauth4webapi';
import { safeReturnTo } from '../domain/safe-redirect';
import { OAUTH_TRANSACTION_TTL_MS, validateDiscordUser, validateGoogleClaims, type OAuthIntent, type OAuthProvider, type OAuthTransaction, type ProviderIdentity } from '../domain/oauth';
import { parseHostedOrigin } from './hosted-config';
import { base64urlEncode, randomToken, sha256Hex } from './identity-crypto';

// R5 provider abstraction. Phase 4D added the pure transaction and claim checks with a claim-only
// mock. Phase 4E adds the authorization code exchange on the approved oauth4webapi 3.8.9: static,
// trusted provider metadata (no discovery), exact redirect URI, S256 PKCE, RFC 9207 issuer check,
// ID token claim validation by the library plus an explicit JWS signature check against the
// provider JWKS (RS256 only). This file never parses or verifies a JWT itself.
// The transport is typed 'mock': only a local, deterministic authorization server can be wired in
// Phase 4E. A live transport, client registration and secrets need separate owner approval.

/**
 * Trusted, pinned authorization server metadata. Values from the official Google discovery
 * document and Discord OAuth2 documentation (verified 14 December 2026, PHASE4E_OAUTH_SECURITY_REPORT).
 * Both providers state that every authorization response carries `iss` (RFC 9207).
 */
export const PROVIDER_METADATA: Readonly<Record<OAuthProvider, oauth.AuthorizationServer>> = Object.freeze({
  google: Object.freeze({
    issuer: 'https://accounts.google.com',
    authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    token_endpoint: 'https://oauth2.googleapis.com/token',
    jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
    id_token_signing_alg_values_supported: ['RS256'],
    code_challenge_methods_supported: ['S256'],
    authorization_response_iss_parameter_supported: true,
  }),
  discord: Object.freeze({
    issuer: 'https://discord.com',
    authorization_endpoint: 'https://discord.com/oauth2/authorize',
    token_endpoint: 'https://discord.com/api/oauth2/token',
    code_challenge_methods_supported: ['S256'],
    authorization_response_iss_parameter_supported: true,
  }),
});
export const DISCORD_ME = 'https://discord.com/api/v10/users/@me';
const AUTHORIZE: Readonly<Record<OAuthProvider, string>> = {
  google: PROVIDER_METADATA.google.authorization_endpoint!,
  discord: PROVIDER_METADATA.discord.authorization_endpoint!,
};
const LOCAL_ORIGIN = 'http://localhost:8787';
const SCOPES: Readonly<Record<OAuthProvider, string>> = { google: 'openid email', discord: 'identify email' };

/** RFC 7636 S256: verifier is 43 base64url characters (256 random bits). */
export async function pkceS256(verifier: string): Promise<string> {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) throw new Error('invalid PKCE verifier');
  return base64urlEncode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

export interface StartedTransaction {
  transaction: OAuthTransaction;
  /** Raw values: state and challenge go to the provider; the nonce also goes to Google. Keep the verifier server-side. */
  state: string;
  codeVerifier: string;
  nonce: string | null;
  authorizationUrl: URL;
}

/** Creates a browser-, provider-, intent- and session-bound transaction with S256 PKCE. */
export async function startTransaction(input: {
  provider: OAuthProvider;
  intent: OAuthIntent;
  clientId: string;
  redirectUri: string;
  /** Configured application origin. Omitted means the local development origin only. */
  origin?: string;
  bindingHash: string;
  sessionId: string | null;
  returnTo: string;
  now: number;
}): Promise<StartedTransaction> {
  if (input.intent === 'link' && !input.sessionId) throw new Error('link intent needs a session');
  const origin = input.origin ?? LOCAL_ORIGIN;
  if (!Number.isSafeInteger(input.now) || !input.clientId || !/^[a-f0-9]{64}$/.test(input.bindingHash)
    || (input.intent === 'login' && input.sessionId !== null)
    || (origin !== LOCAL_ORIGIN && !parseHostedOrigin(origin))
    || input.redirectUri !== origin + '/auth/' + input.provider + '/callback') {
    throw new Error('invalid transaction');
  }
  const state = randomToken();
  const codeVerifier = randomToken();
  const nonce = input.provider === 'google' ? randomToken() : null;
  const url = new URL(AUTHORIZE[input.provider]);
  const params: Record<string, string> = {
    response_type: 'code', client_id: input.clientId, redirect_uri: input.redirectUri, scope: SCOPES[input.provider],
    state, code_challenge: await pkceS256(codeVerifier), code_challenge_method: 'S256',
  };
  if (nonce) params.nonce = nonce;
  if (input.provider === 'discord') params.prompt = 'consent';
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return {
    state, codeVerifier, nonce, authorizationUrl: url,
    transaction: {
      provider: input.provider, intent: input.intent, stateHash: await sha256Hex(state), bindingHash: input.bindingHash,
      sessionId: input.sessionId, redirectUri: input.redirectUri, returnTo: safeReturnTo(input.returnTo),
      nonceHash: nonce ? await sha256Hex(nonce) : null, createdAt: input.now, expiresAt: input.now + OAUTH_TRANSACTION_TTL_MS, consumed: false,
    },
  };
}

export interface ProviderAdapter {
  readonly provider: OAuthProvider;
  /** Type-level guard: real provider traffic cannot be constructed in Phase 4D. */
  readonly live: false;
  /** Exchanges a code (with its verifier) and returns validated identity claims. */
  exchange(input: { code: string; codeVerifier: string; redirectUri: string; nonce: string | null; now: number }): Promise<
    { ok: true; identity: ProviderIdentity } | { ok: false; reason: string }
  >;
}

/**
 * Deterministic mock: `respond` plays the provider (token endpoint plus verified ID token or
 * user object). Its answer still passes through the same claim validation real adapters will use.
 */
export function createMockProvider(
  provider: OAuthProvider,
  options: { clientId: string; respond: (input: { code: string; codeVerifier: string; redirectUri: string }) => unknown },
): ProviderAdapter {
  return {
    provider,
    live: false,
    async exchange(input) {
      let answer: unknown;
      try {
        answer = await options.respond(input);
      } catch {
        return { ok: false, reason: 'provider_unavailable' };
      }
      if (provider === 'google') {
        if (!input.nonce) return { ok: false, reason: 'nonce' };
        return validateGoogleClaims(answer, { clientId: options.clientId, nonce: input.nonce, now: input.now });
      }
      return validateDiscordUser(answer);
    },
  };
}

/** Fetch used by oauth4webapi. Phase 4E can only construct the local mock authorization server. */
export interface ProviderTransport {
  /** 'mock' is the local authorization server. 'live' only exists via createLiveTransport (hosted). */
  readonly kind: 'mock' | 'live';
  fetch(url: string, init: oauth.CustomFetchOptions<string, unknown>): Promise<Response>;
}

export interface ProviderClient {
  clientId: string;
  /** Synthetic in tests. A real value would come from an isolated Worker secret (not wired). */
  clientSecret: string;
  redirectUri: string;
}

export type ExchangeFailure =
  | 'cancelled' | 'invalid_response' | 'exchange_failed' | 'invalid_id_token' | 'signature' | 'profile_failed' | 'claims';
export type ExchangeResult = { ok: true; identity: ProviderIdentity } | { ok: false; reason: ExchangeFailure };

const EXCHANGE_TIMEOUT_MS = 5_000;
const DISCORD_SCOPES = ['identify', 'email'];

/**
 * Exchanges the authorization code of an already claimed transaction and returns the validated
 * provider identity. Provider tokens never leave this function (authentication only: they are
 * discarded, never stored, logged or returned). Every failure is a bounded reason slug.
 */
export async function exchangeAuthorizationCode(input: {
  provider: OAuthProvider;
  client: ProviderClient;
  transport: ProviderTransport;
  callback: URLSearchParams;
  state: string;
  codeVerifier: string;
  /** Required for Google (OIDC); null for Discord. */
  nonce: string | null;
  now: number;
}): Promise<ExchangeResult> {
  if (input.transport.kind !== 'mock' && input.transport.kind !== 'live') return { ok: false, reason: 'exchange_failed' };
  // A fresh metadata object per exchange: the library caches JWKS per object, so keys are always
  // the provider's current set and nothing is shared across runtimes.
  const as: oauth.AuthorizationServer = { ...PROVIDER_METADATA[input.provider] };
  const client: oauth.Client = {
    client_id: input.client.clientId,
    id_token_signed_response_alg: 'RS256',
    // Align the library's clock with the runtime clock (whole seconds).
    [oauth.clockSkew]: Math.floor(input.now / 1000) - Math.floor(Date.now() / 1000),
    [oauth.clockTolerance]: 30,
  };
  const options = { [oauth.customFetch]: input.transport.fetch.bind(input.transport), signal: AbortSignal.timeout(EXCHANGE_TIMEOUT_MS) };
  let params: URLSearchParams;
  try {
    params = oauth.validateAuthResponse(as, client, input.callback, input.state);
  } catch (error) {
    return { ok: false, reason: error instanceof oauth.AuthorizationResponseError ? 'cancelled' : 'invalid_response' };
  }
  let response: Response;
  try {
    response = await oauth.authorizationCodeGrantRequest(as, client, oauth.ClientSecretBasic(input.client.clientSecret), params,
      input.client.redirectUri, input.codeVerifier, options);
  } catch {
    return { ok: false, reason: 'exchange_failed' };
  }
  if (input.provider === 'google') {
    if (!input.nonce) return { ok: false, reason: 'invalid_id_token' };
    let tokens: oauth.TokenEndpointResponse;
    try {
      tokens = await oauth.processAuthorizationCodeResponse(as, client, response, { expectedNonce: input.nonce, requireIdToken: true });
    } catch (error) {
      return { ok: false, reason: error instanceof oauth.ResponseBodyError ? 'exchange_failed' : 'invalid_id_token' };
    }
    try {
      // Explicit JWS check against the provider JWKS. Nothing below runs before it passes.
      await oauth.validateApplicationLevelSignature(as, response, options);
    } catch {
      return { ok: false, reason: 'signature' };
    }
    const claims = oauth.getValidatedIdTokenClaims(tokens);
    // Defense in depth with the runtime clock: issuer, audience, azp, times, nonce and subject.
    const checked = validateGoogleClaims(claims, { clientId: input.client.clientId, nonce: input.nonce, now: input.now });
    return checked.ok ? checked : { ok: false, reason: 'claims' };
  }
  let accessToken: string;
  try {
    const tokens = await oauth.processAuthorizationCodeResponse(as, client, response);
    const granted = typeof tokens.scope === 'string' ? tokens.scope.split(' ') : [];
    if (tokens.token_type !== 'bearer' || !DISCORD_SCOPES.every((s) => granted.includes(s))) return { ok: false, reason: 'exchange_failed' };
    accessToken = tokens.access_token;
  } catch {
    return { ok: false, reason: 'exchange_failed' };
  }
  let user: unknown;
  try {
    const me = await oauth.protectedResourceRequest(accessToken, 'GET', new URL(DISCORD_ME), new Headers({ accept: 'application/json' }), null, options);
    if (me.status !== 200 || !/^application\/json\b/i.test(me.headers.get('content-type') ?? '')) return { ok: false, reason: 'profile_failed' };
    const text = await me.text();
    if (text.length > 16_384) return { ok: false, reason: 'profile_failed' };
    user = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'profile_failed' };
  }
  const checked = validateDiscordUser(user);
  return checked.ok ? checked : { ok: false, reason: 'claims' };
}

const LIVE_ALLOWED: ReadonlySet<string> = new Set([
  PROVIDER_METADATA.google.token_endpoint!, PROVIDER_METADATA.google.jwks_uri!,
  PROVIDER_METADATA.discord.token_endpoint!, DISCORD_ME,
]);

/**
 * Hosted transport: exactly the four pinned provider URLs, no redirects, bounded response. Any
 * other URL (including a provider metadata or JWKS URI changed by a hostile response) is refused
 * before a network call. Provider tokens are never logged by this layer.
 */
export function createLiveTransport(fetchImpl: typeof fetch): ProviderTransport {
  return {
    kind: 'live',
    async fetch(url, init) {
      if (!LIVE_ALLOWED.has(url.split('?')[0]!)) throw new Error('provider url refused');
      // workerd refuses redirect 'error', and 'manual' hands back the real 3xx response, so the
      // status is checked here. All four endpoints answer 200 on success.
      const response = await fetchImpl(url, { ...init, redirect: 'manual' } as RequestInit);
      if (response.status !== 200) {
        void response.body?.cancel().catch(() => undefined);
        throw new Error('provider status refused');
      }
      const length = Number(response.headers.get('content-length') ?? 0);
      if (length > 65_536) throw new Error('provider response too large');
      return response;
    },
  };
}

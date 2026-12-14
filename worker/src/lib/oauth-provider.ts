import { safeReturnTo } from '../domain/safe-redirect';
import { OAUTH_TRANSACTION_TTL_MS, validateDiscordUser, validateGoogleClaims, type OAuthIntent, type OAuthProvider, type OAuthTransaction, type ProviderIdentity } from '../domain/oauth';
import { base64urlEncode, randomToken, sha256Hex } from './identity-crypto';

// R5 provider abstraction (Phase 4D). Only mock adapters exist: no client registration, secret,
// discovery, JWKS fetch or network call. Real adapters arrive in 4E on oauth4webapi after its
// separately authorized installation; this file never verifies JWT signatures itself.

const AUTHORIZE: Readonly<Record<OAuthProvider, string>> = {
  google: 'https://accounts.google.com/o/oauth2/v2/auth',
  discord: 'https://discord.com/oauth2/authorize',
};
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
  bindingHash: string;
  sessionId: string | null;
  returnTo: string;
  now: number;
}): Promise<StartedTransaction> {
  if (input.intent === 'link' && !input.sessionId) throw new Error('link intent needs a session');
  if (!Number.isSafeInteger(input.now) || !input.clientId || !/^[a-f0-9]{64}$/.test(input.bindingHash)
    || (input.intent === 'login' && input.sessionId !== null)
    || input.redirectUri !== 'http://localhost:8787/auth/' + input.provider + '/callback') {
    throw new Error('invalid local transaction');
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

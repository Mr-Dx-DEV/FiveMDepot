import type { CustomFetchOptions } from 'oauth4webapi';
import type { OAuthProvider } from '../../../src/domain/oauth';
import type { OAuthRuntime } from '../../../src/identity/runtime';
import { base64urlEncode, sha256Hex } from '../../../src/lib/identity-crypto';
import type { ProviderTransport } from '../../../src/lib/oauth-provider';

// Phase 4E deterministic local authorization server (tests only, never bundled). It plays Google
// (OIDC: RS256 ID tokens, JWKS) and Discord (OAuth 2.0 + /users/@me) at their pinned endpoints,
// verifies Basic client authentication, the exact redirect URI, single-use codes and the S256
// PKCE verifier. Signing uses Web Crypto test keys generated per harness: synthetic only.

export const GOOGLE_CLIENT = { clientId: 'synthetic-google-client.apps.example.invalid', clientSecret: 'synthetic-google-secret' };
export const DISCORD_CLIENT = { clientId: '100000000000000001', clientSecret: 'synthetic-discord-secret' };

const enc = new TextEncoder();
/** RFC 6749 §2.3.1: application/x-www-form-urlencoded before Basic (as the client library does). */
const formEncode = (v: string) => encodeURIComponent(v).replace(/[-_.!~*'()]|%20/g, (c) => c === '%20' ? '+' : '%' + c.charCodeAt(0).toString(16).toUpperCase());
const b64json = (v: unknown) => base64urlEncode(enc.encode(JSON.stringify(v)));

interface PendingCode {
  provider: OAuthProvider;
  clientId: string;
  redirectUri: string;
  challenge: string;
  nonce: string | null;
  user: MockUser;
  used: boolean;
}

export interface MockUser {
  subject: string;
  email?: string | null;
  emailVerified?: boolean;
}

/** Per-exchange tampering knobs for negative tests. */
export interface Tamper {
  claims?: Record<string, unknown>;
  dropClaims?: string[];
  header?: Record<string, unknown>;
  /** Sign with a key the JWKS does not publish. */
  foreignKey?: boolean;
  /** Corrupt the signature bytes. */
  badSignature?: boolean;
  /** Raw token-endpoint answer. */
  tokenResponse?: { status: number; body: unknown };
  /** Raw Discord /users/@me answer. */
  profile?: { status: number; body: unknown };
  scope?: string;
  tokenType?: string;
  omitIdToken?: boolean;
}

async function rsaKey() {
  return crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'],
  ) as Promise<CryptoKeyPair>;
}

export async function mockAuthorizationServer(options: { now: () => Date }) {
  const key = await rsaKey();
  const foreign = await rsaKey();
  const kid = 'synthetic-kid-1';
  const jwk = { ...(await crypto.subtle.exportKey('jwk', key.publicKey) as JsonWebKey), kid, alg: 'RS256', use: 'sig' };
  const codes = new Map<string, PendingCode>();
  const accessTokens = new Map<string, MockUser>();
  const requests: { url: string; method: string; authorization: string | null; body: string | null }[] = [];
  let tamper: Tamper = {};
  let jwksHits = 0;

  async function sign(header: Record<string, unknown>, payload: Record<string, unknown>, signer: CryptoKey) {
    const input = b64json(header) + '.' + b64json(payload);
    const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', signer, enc.encode(input)));
    if (tamper.badSignature) sig[0] = sig[0]! ^ 0xff;
    return input + '.' + base64urlEncode(sig);
  }

  const json = (status: number, body: unknown, type = 'application/json') =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': type, 'cache-control': 'no-store' } });

  async function tokenEndpoint(provider: OAuthProvider, init: CustomFetchOptions<string, unknown>) {
    const form = new URLSearchParams(String(init.body));
    const client = provider === 'google' ? GOOGLE_CLIENT : DISCORD_CLIENT;
    const auth = init.headers['authorization'] ?? init.headers['Authorization'] ?? '';
    const expected = 'Basic ' + btoa(formEncode(client.clientId) + ':' + formEncode(client.clientSecret));
    if (auth !== expected) return json(401, { error: 'invalid_client' });
    if (tamper.tokenResponse) return json(tamper.tokenResponse.status, tamper.tokenResponse.body);
    const code = codes.get(form.get('code') ?? '');
    if (form.get('grant_type') !== 'authorization_code' || !code || code.used || code.provider !== provider
      || code.redirectUri !== form.get('redirect_uri') || code.clientId !== client.clientId) return json(400, { error: 'invalid_grant' });
    code.used = true;
    const verifier = form.get('code_verifier') ?? '';
    const digest = base64urlEncode(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(verifier))));
    if (!verifier || digest !== code.challenge) return json(400, { error: 'invalid_grant' });
    const access = 'synthetic-access-' + crypto.randomUUID();
    accessTokens.set(access, code.user);
    const body: Record<string, unknown> = {
      access_token: access, token_type: tamper.tokenType ?? 'Bearer', expires_in: 3600,
      scope: tamper.scope ?? (provider === 'google' ? 'openid email' : 'identify email'),
    };
    if (provider === 'google' && !tamper.omitIdToken) {
      const iat = Math.floor(options.now().getTime() / 1000);
      const claims: Record<string, unknown> = {
        iss: 'https://accounts.google.com', aud: client.clientId, azp: client.clientId, sub: code.user.subject, iat, exp: iat + 3600,
        nonce: code.nonce, ...(code.user.email ? { email: code.user.email, email_verified: code.user.emailVerified ?? false } : {}),
        ...tamper.claims,
      };
      for (const name of tamper.dropClaims ?? []) delete claims[name];
      body.id_token = await sign({ alg: 'RS256', kid, typ: 'JWT', ...tamper.header }, claims, tamper.foreignKey ? foreign.privateKey : key.privateKey);
    }
    return json(200, body);
  }

  const transport: ProviderTransport = {
    kind: 'mock',
    async fetch(url, init) {
      const body = init.body === undefined || init.body === null ? null : String(init.body);
      const headers = init.headers as Record<string, string>;
      requests.push({ url, method: init.method, authorization: headers['authorization'] ?? null, body });
      if (url === 'https://oauth2.googleapis.com/token' && init.method === 'POST') return tokenEndpoint('google', init);
      if (url === 'https://discord.com/api/oauth2/token' && init.method === 'POST') return tokenEndpoint('discord', init);
      if (url === 'https://www.googleapis.com/oauth2/v3/certs' && init.method === 'GET') {
        jwksHits++;
        return json(200, { keys: [jwk] }, 'application/json');
      }
      if (url === 'https://discord.com/api/v10/users/@me' && init.method === 'GET') {
        if (tamper.profile) return json(tamper.profile.status, tamper.profile.body);
        const user = accessTokens.get((headers['authorization'] ?? '').replace(/^Bearer /, ''));
        if (!user) return json(401, { message: '401: Unauthorized', code: 0 });
        return json(200, {
          id: user.subject, username: 'synthetic', global_name: null, avatar: null,
          ...(user.email !== undefined ? { email: user.email, verified: user.emailVerified ?? false } : {}),
        });
      }
      return json(404, { error: 'not_found' });
    },
  };

  /**
   * Simulates the user approving at the provider: returns the callback URL (path + query) the
   * provider would redirect the browser to. `overrides` edit the callback query for negatives.
   */
  async function approve(authorizationUrl: string, user: MockUser, overrides: Record<string, string | null> = {}) {
    const u = new URL(authorizationUrl);
    const provider: OAuthProvider = u.hostname === 'accounts.google.com' ? 'google' : 'discord';
    if (u.searchParams.get('code_challenge_method') !== 'S256') throw new Error('mock: S256 required');
    const code = 'synthetic-code-' + crypto.randomUUID();
    codes.set(code, {
      provider, clientId: u.searchParams.get('client_id')!, redirectUri: u.searchParams.get('redirect_uri')!,
      challenge: u.searchParams.get('code_challenge')!, nonce: u.searchParams.get('nonce'), user, used: false,
    });
    const cb = new URL(u.searchParams.get('redirect_uri')!);
    const params: Record<string, string | null> = {
      code, state: u.searchParams.get('state'), iss: provider === 'google' ? 'https://accounts.google.com' : 'https://discord.com', ...overrides,
    };
    for (const [k, v] of Object.entries(params)) if (v !== null) cb.searchParams.set(k, v);
    return { url: cb.pathname + cb.search, code, state: u.searchParams.get('state')!, provider };
  }

  const runtime: OAuthRuntime = { transport, clients: { google: { ...GOOGLE_CLIENT }, discord: { ...DISCORD_CLIENT } } };

  return {
    runtime, transport, approve, requests,
    setTamper: (t: Tamper) => { tamper = t; },
    jwksHits: () => jwksHits,
    stateHash: (state: string) => sha256Hex(state),
    usedCodes: () => [...codes.values()].filter((c) => c.used).length,
  };
}

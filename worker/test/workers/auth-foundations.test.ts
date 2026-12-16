import { describe, expect, it } from 'vitest';
import { checkOAuthCallback, decideProviderSignIn, validateDiscordUser, validateGoogleClaims, type OAuthTransaction } from '../../src/domain/oauth';
import { safeReturnTo } from '../../src/domain/safe-redirect';
import { identityConfig } from '../../src/lib/identity-config';
import { sha256Hex } from '../../src/lib/identity-crypto';
import { createMockProvider, pkceS256, startTransaction } from '../../src/lib/oauth-provider';
import { evaluateTurnstile, verifyTurnstile, createMockTurnstile } from '../../src/lib/turnstile';

// Pure and mock-only 4D foundations: no network, no registered client, no real provider traffic.
const NOW = Date.parse('2026-12-14T10:00:00.000Z');
const CLIENT = 'synthetic-client.apps.invalid';
const BIND = 'b'.repeat(64);

async function tx(provider: 'google' | 'discord' = 'google', intent: 'login' | 'link' = 'login', sessionId: string | null = null) {
  return startTransaction({ provider, intent, clientId: CLIENT, redirectUri: `http://localhost:8787/auth/${provider}/callback`, bindingHash: BIND, sessionId, returnTo: '/account', now: NOW });
}
const params = (o: Record<string, string | string[]>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) p.append(k, x);
  return p;
};

describe('OAuth transaction binding (R5)', () => {
  it('uses S256 PKCE (RFC 7636 appendix B vector) and binds state, nonce, browser, intent and expiry', async () => {
    expect(await pkceS256('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
    await expect(pkceS256('short')).rejects.toThrow();
    const g = await tx();
    const q = g.authorizationUrl.searchParams;
    expect(g.authorizationUrl.origin + g.authorizationUrl.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(q)).toMatchObject({ response_type: 'code', client_id: CLIENT, scope: 'openid email', code_challenge_method: 'S256', state: g.state, nonce: g.nonce });
    expect(q.get('code_challenge')).toBe(await pkceS256(g.codeVerifier));
    expect(g.transaction).toMatchObject({ stateHash: await sha256Hex(g.state), bindingHash: BIND, intent: 'login', expiresAt: NOW + 600_000, consumed: false });
    expect(JSON.stringify(g.transaction)).not.toContain(g.state);
    const d = await tx('discord');
    expect(d.nonce).toBeNull();
    expect(d.authorizationUrl.searchParams.get('scope')).toBe('identify email');
    await expect(startTransaction({ provider: 'discord', intent: 'link', clientId: CLIENT, redirectUri: 'x', bindingHash: BIND, sessionId: null, returnTo: '/', now: NOW })).rejects.toThrow();
  });

  it('accepts only the callback of the configured origin, and only localhost or an exact https origin', async () => {
    const hosted = 'https://auth-preview.fivemdepot.com';
    const start = (origin: string | undefined, redirectUri: string) => startTransaction({
      provider: 'google', intent: 'login', clientId: CLIENT, redirectUri, ...(origin ? { origin } : {}), bindingHash: BIND, sessionId: null, returnTo: '/account', now: NOW,
    });
    const ok = await start(hosted, hosted + '/auth/google/callback');
    expect(ok.authorizationUrl.searchParams.get('redirect_uri')).toBe(hosted + '/auth/google/callback');
    for (const [origin, uri] of [
      [undefined, hosted + '/auth/google/callback'], [hosted, 'http://localhost:8787/auth/google/callback'],
      [hosted, hosted + '/auth/discord/callback'], [hosted, 'https://evil.example.com/auth/google/callback'],
      ['http://auth-preview.fivemdepot.com', 'http://auth-preview.fivemdepot.com/auth/google/callback'],
      [hosted + '/', hosted + '//auth/google/callback'], ['http://localhost:9999', 'http://localhost:9999/auth/google/callback'],
    ] as const) await expect(start(origin, uri), uri).rejects.toThrow('invalid transaction');
  });

  it('rejects swapped browsers, provider confusion, replay, expiry, ambiguity, cancellation and wrong issuers', async () => {
    const g = await tx();
    const ok = { provider: 'google' as const, stateHash: g.transaction.stateHash, bindingHash: BIND, sessionId: null, now: NOW + 1000 };
    const good = params({ state: g.state, code: 'synthetic-code' });
    expect(await checkOAuthCallback(g.transaction, { ...ok, params: good })).toEqual({ ok: true, code: 'synthetic-code' });
    const cases: [OAuthTransaction | null, Partial<Omit<Parameters<typeof checkOAuthCallback>[1], 'params'>>, URLSearchParams, string][] = [
      [g.transaction, { bindingHash: 'c'.repeat(64) }, good, 'binding_mismatch'],
      [g.transaction, { bindingHash: null }, good, 'binding_mismatch'],
      [g.transaction, { provider: 'discord' }, good, 'provider_mismatch'],
      [g.transaction, { stateHash: 'd'.repeat(64) }, good, 'state_mismatch'],
      [null, {}, good, 'state_mismatch'],
      [{ ...g.transaction, consumed: true }, {}, good, 'replayed'],
      [g.transaction, { now: NOW + 600_000 }, good, 'expired'],
      [g.transaction, { now: NOW - 1 }, good, 'expired'],
      [g.transaction, {}, params({ state: [g.state, g.state], code: 'c' }), 'ambiguous'],
      [g.transaction, {}, params({ state: g.state, code: ['a', 'b'] }), 'ambiguous'],
      [g.transaction, {}, params({ state: g.state, error: 'access_denied' }), 'cancelled'],
      [g.transaction, {}, params({ state: g.state, code: 'c', iss: 'https://attacker.example' }), 'issuer_mismatch'],
      [g.transaction, {}, params({ state: g.state }), 'malformed'],
      [g.transaction, {}, params({ state: g.state, code: 'has space' }), 'malformed'],
    ];
    for (const [t, override, p, reason] of cases) expect(await checkOAuthCallback(t, { ...ok, ...override, params: p }), reason).toEqual({ ok: false, reason });
    const d = await tx('discord');
    const dOk = { provider: 'discord' as const, stateHash: d.transaction.stateHash, bindingHash: BIND, sessionId: null, now: NOW };
    expect(await checkOAuthCallback(d.transaction, { ...dOk, params: params({ state: d.state, code: 'c' }) })).toEqual({ ok: false, reason: 'issuer_mismatch' });
    expect((await checkOAuthCallback(d.transaction, { ...dOk, params: params({ state: d.state, code: 'c', iss: 'https://discord.com' }) })).ok).toBe(true);
    const link = await tx('google', 'link', 'session-a');
    const lOk = { provider: 'google' as const, stateHash: link.transaction.stateHash, bindingHash: BIND, now: NOW, params: params({ state: link.state, code: 'c' }) };
    expect(await checkOAuthCallback(link.transaction, { ...lOk, sessionId: 'session-b' })).toEqual({ ok: false, reason: 'session_mismatch' });
    expect((await checkOAuthCallback(link.transaction, { ...lOk, sessionId: 'session-a' })).ok).toBe(true);
  });
});

describe('provider claims (R5)', () => {
  const nowS = Math.floor(NOW / 1000);
  const claims = { iss: 'https://accounts.google.com', aud: CLIENT, sub: '1234567890', exp: nowS + 300, iat: nowS, nonce: 'n-1', email: 'a@example.invalid', email_verified: true };
  const expected = { clientId: CLIENT, nonce: 'n-1', now: NOW };

  it('accepts only issuer, audience, authorized party, time, nonce and subject matches', () => {
    expect(validateGoogleClaims(claims, expected)).toEqual({ ok: true, identity: { provider: 'google', subject: '1234567890', email: 'a@example.invalid', emailVerified: true } });
    const cases: [Record<string, unknown>, string][] = [
      [{ iss: 'https://evil.example' }, 'issuer'],
      [{ aud: 'other-client' }, 'audience'],
      [{ aud: [CLIENT, 'other'] }, 'authorized_party'],
      [{ azp: 'other' }, 'authorized_party'],
      [{ exp: nowS }, 'expired'],
      [{ iat: nowS + 120 }, 'not_yet_valid'],
      [{ nonce: 'n-2' }, 'nonce'],
      [{ nonce: undefined }, 'nonce'],
      [{ sub: '' }, 'subject'],
      [{ sub: 42 }, 'subject'],
    ];
    for (const [patch, reason] of cases) expect(validateGoogleClaims({ ...claims, ...patch }, expected), reason).toEqual({ ok: false, reason });
    expect(validateGoogleClaims({ ...claims, aud: [CLIENT, 'other'], azp: CLIENT }, expected).ok).toBe(true);
    expect(validateGoogleClaims({ ...claims, email_verified: false }, expected)).toMatchObject({ ok: true, identity: { emailVerified: false } });
    expect(validateGoogleClaims({ ...claims, email_verified: 'true' }, expected)).toMatchObject({ ok: true, identity: { emailVerified: false } });
    expect(validateGoogleClaims(null, expected)).toEqual({ ok: false, reason: 'shape' });
  });

  it('keeps Discord ids as canonical decimal strings and requires verified email for email use', () => {
    expect(validateDiscordUser({ id: '9007199254740993', email: 'd@example.invalid', verified: true })).toMatchObject({ ok: true, identity: { subject: '9007199254740993', emailVerified: true } });
    for (const id of [Number.MAX_SAFE_INTEGER + 2, '0123', '', '1'.repeat(21), '12a']) expect(validateDiscordUser({ id, verified: true }).ok, String(id)).toBe(false);
    expect(validateDiscordUser({ id: '42', email: 'd@example.invalid', verified: false })).toMatchObject({ ok: true, identity: { emailVerified: false } });
  });

  it('runs mock exchanges through the same validation and fails closed on provider errors', async () => {
    const google = createMockProvider('google', { clientId: CLIENT, respond: () => ({ ...claims, nonce: 'n-1' }) });
    expect(google.live).toBe(false);
    expect((await google.exchange({ code: 'c', codeVerifier: 'v', redirectUri: 'r', nonce: 'n-1', now: NOW })).ok).toBe(true);
    expect(await google.exchange({ code: 'c', codeVerifier: 'v', redirectUri: 'r', nonce: 'n-2', now: NOW })).toEqual({ ok: false, reason: 'nonce' });
    expect(await google.exchange({ code: 'c', codeVerifier: 'v', redirectUri: 'r', nonce: null, now: NOW })).toEqual({ ok: false, reason: 'nonce' });
    const down = createMockProvider('discord', { clientId: CLIENT, respond: () => { throw new Error('outage'); } });
    expect(await down.exchange({ code: 'c', codeVerifier: 'v', redirectUri: 'r', nonce: null, now: NOW })).toEqual({ ok: false, reason: 'provider_unavailable' });
  });
});

describe('account linking policy (R1, R5, H1)', () => {
  it('never signs in or links by email, and refuses identities owned by someone else', () => {
    expect(decideProviderSignIn({ intent: 'login', identityOwner: 'u1', emailOwner: 'u2', sessionUserId: null })).toEqual({ action: 'sign_in', userId: 'u1' });
    expect(decideProviderSignIn({ intent: 'login', identityOwner: null, emailOwner: 'u2', sessionUserId: null })).toEqual({ action: 'reject', code: 'account_exists_sign_in_first' });
    expect(decideProviderSignIn({ intent: 'login', identityOwner: null, emailOwner: null, sessionUserId: 'u3' })).toEqual({ action: 'start_onboarding', requiresMailboxProof: true });
    expect(decideProviderSignIn({ intent: 'link', identityOwner: null, emailOwner: 'u2', sessionUserId: null })).toEqual({ action: 'reject', code: 'unauthenticated' });
    expect(decideProviderSignIn({ intent: 'link', identityOwner: 'u2', emailOwner: null, sessionUserId: 'u1' })).toEqual({ action: 'reject', code: 'identity_in_use' });
    expect(decideProviderSignIn({ intent: 'link', identityOwner: 'u1', emailOwner: null, sessionUserId: 'u1' })).toEqual({ action: 'reject', code: 'already_linked' });
    expect(decideProviderSignIn({ intent: 'link', identityOwner: null, emailOwner: 'u2', sessionUserId: 'u1' })).toEqual({ action: 'link', userId: 'u1', requiresFreshProof: true });
  });

  it('keeps provider configuration disabled outside the local mock profile', () => {
    for (const input of [{}, { ENVIRONMENT: 'preview', SITE_ORIGIN: 'http://localhost:8787', IDENTITY_MODE: 'mock' }, { ENVIRONMENT: 'development', SITE_ORIGIN: 'http://localhost:8787', IDENTITY_MODE: 'live' }]) {
      const config = identityConfig(input);
      expect(config.mode).toBe('off');
      expect(config.enabled.google || config.enabled.discord || config.enabled.turnstile || config.enabled.mailDelivery).toBe(false);
    }
  });
});

describe('Turnstile evaluation and safe redirects', () => {
  const expected = { hostname: 'localhost', action: 'register', now: new Date(NOW) };
  const pass = { success: true, hostname: 'localhost', action: 'register', challenge_ts: new Date(NOW - 1000).toISOString() };

  it('passes only fresh exact matches and fails closed otherwise', async () => {
    expect(evaluateTurnstile(pass, expected)).toBe('pass');
    for (const bad of [
      { ...pass, success: false }, { ...pass, hostname: 'localhost.attacker.example' }, { ...pass, action: 'magic_link' },
      { ...pass, challenge_ts: new Date(NOW - 300_000).toISOString() }, { ...pass, challenge_ts: new Date(NOW + 120_000).toISOString() },
      { ...pass, challenge_ts: 'yesterday' }, { ...pass, 'error-codes': ['timeout-or-duplicate'] }, { ...pass, challenge_ts: undefined }, 'success', null,
    ]) expect(evaluateTurnstile(bad, expected), JSON.stringify(bad)).toBe('fail');
    const verifier = createMockTurnstile(() => pass);
    expect(await verifyTurnstile(verifier, { token: 'x', remoteIp: null, idempotencyKey: crypto.randomUUID() }, expected)).toBe('pass');
    expect(await verifyTurnstile(verifier, { token: '', remoteIp: null, idempotencyKey: crypto.randomUUID() }, expected)).toBe('fail');
    expect(await verifyTurnstile(verifier, { token: 'x'.repeat(2049), remoteIp: null, idempotencyKey: crypto.randomUUID() }, expected)).toBe('fail');
    expect(await verifyTurnstile(createMockTurnstile(() => Promise.reject(new Error('down'))), { token: 'x', remoteIp: null, idempotencyKey: crypto.randomUUID() }, expected)).toBe('fail');
  });

  it('allows only internal destinations', () => {
    expect(safeReturnTo('/store?sort=new#frag')).toBe('/store?sort=new');
    expect(safeReturnTo('/account/orders')).toBe('/account/orders');
    for (const bad of [undefined, '', 'store', 'https://attacker.example', '//attacker.example', '/\\attacker.example', '\\\\attacker.example',
      '/%5Cattacker.example', '/%2f%2fattacker.example', '/a\nb', '/ x', '/auth/sign-in', '/api/v2/auth/session', '/auth', 'javascript:alert(1)',
      '/' + 'a'.repeat(512), 'http:/attacker.example']) {
      expect(safeReturnTo(bad), String(bad)).toBe('/account');
    }
  });
});

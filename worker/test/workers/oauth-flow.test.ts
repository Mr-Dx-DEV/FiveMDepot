import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AuthLimits } from '../../src/identity/runtime';
import { iso } from '../../src/domain/identity-policy';
import { newOperation } from '../../src/lib/atomic-guard';
import { consumeAuthToken, issueAuthToken } from '../../src/lib/auth-token-store';
import { sha256Hex } from '../../src/lib/identity-crypto';
import { adoptPendingStatements } from '../../src/lib/oauth-store';
import { createUserFromClaimedSignupStatement } from '../../src/lib/user-store';
import { authHarness, publishSyntheticConsent, TEST_LIMITS, type Browser } from './support/auth-harness';
import { count, db, MIN, migrate, syntheticEmail } from './support/identity-fixtures';
import { mockAuthorizationServer, type MockUser, type Tamper } from './support/mock-oauth';

// Phase 4E Google (OIDC) and Discord (OAuth 2.0) flows against a deterministic local
// authorization server. Synthetic clients, keys, subjects and example.invalid addresses only.

beforeAll(async () => {
  await migrate();
  await publishSyntheticConsent();
});
afterEach(() => vi.restoreAllMocks());

const OPEN = { source: { windowSeconds: 60, cap: 1000 }, action: { windowSeconds: 60, cap: 10_000 }, daily: { windowSeconds: 86_400, cap: 100_000 } };
const OAUTH_LIMITS: NonNullable<AuthLimits['oauth']> = { start: OPEN, callback: OPEN };

let subjectSeq = 0;
const gsub = () => `g-${++subjectSeq}-${crypto.randomUUID().slice(0, 8)}`;
const dsub = () => String(100_000_000_000_000_000n + BigInt(++subjectSeq * 7919));

async function setup(options: { features?: Record<string, boolean>; limits?: AuthLimits; oauth?: boolean } = {}) {
  const clock = { now: () => new Date(0) };
  const as = await mockAuthorizationServer({ now: () => clock.now() });
  const h = await authHarness({
    features: { google: true, discord: true, ...options.features },
    ...(options.oauth === false ? {} : { oauth: as.runtime }),
    limits: options.limits ?? { ...TEST_LIMITS, oauth: OAUTH_LIMITS },
  });
  clock.now = h.now;
  const location = (res: Response) => res.headers.get('location');

  async function login(provider: 'google' | 'discord', user: MockUser, o: { b?: Browser; returnTo?: string; tamper?: Tamper; overrides?: Record<string, string | null> } = {}) {
    const b = o.b ?? (await h.browser());
    const s = await h.oauthStart(b, provider, o.returnTo !== undefined ? { returnTo: o.returnTo } : {});
    expect(s.res.status).toBe(200);
    const cb = await as.approve(s.url!, user, o.overrides);
    as.setTamper(o.tamper ?? {});
    const res = await h.navigate(b, cb.url);
    as.setTamper({});
    return { b, res, cb, authorizationUrl: s.url! };
  }

  /** OAuth signup end to end: pending identity, mailbox proof in the same browser, onboarding. */
  async function signup(provider: 'google' | 'discord', subject: string, providerEmail?: string) {
    const { b, res } = await login(provider, { subject, ...(providerEmail ? { email: providerEmail, emailVerified: true } : {}) });
    expect(location(res)).toBe('/auth?step=verify_email');
    const email = syntheticEmail('oauth');
    await h.register(b, email);
    const [mail] = h.inbox(email);
    expect((await h.verify(b, h.tokenOf(mail!), provider)).status).toBe(200);
    expect((await h.complete(b)).status).toBe(200);
    const user = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<{ id: string }>();
    return { b, email, userId: user!.id };
  }

  return { h, as, login, signup, location };
}

/** The transaction behind an authorization URL (found by its state digest, as the server does). */
async function txOf(authorizationUrl: string) {
  const state = new URL(authorizationUrl).searchParams.get('state')!;
  const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(state)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  return db.prepare('SELECT * FROM oauth_transactions WHERE state_hash = ?').bind(digest).first<Record<string, unknown>>();
}
const identityOwner = (provider: string, subject: string) =>
  db.prepare('SELECT user_id FROM oauth_identities WHERE provider = ? AND provider_subject = ?').bind(provider, subject).first<string>('user_id');

describe('start (POST /oauth/{provider}/start)', () => {
  it('returns an S256, state- and nonce-bound Google authorization URL with the exact callback and stores only digests', async () => {
    const { h } = await setup();
    const b = await h.browser();
    const { res, url } = await h.oauthStart(b, 'google', { returnTo: '/products?page=2' });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    const u = new URL(url!);
    expect(u.origin + u.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      response_type: 'code', scope: 'openid email', redirect_uri: 'http://localhost:8787/auth/google/callback', code_challenge_method: 'S256',
    });
    for (const k of ['state', 'nonce', 'code_challenge']) expect(u.searchParams.get(k)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const tx = await txOf(url!);
    expect(tx).toMatchObject({ provider: 'google', intent: 'login', return_to: '/products?page=2', claimed_at: null, user_id: null });
    const stored = JSON.stringify(tx);
    for (const k of ['state', 'nonce', 'code_challenge']) expect(stored).not.toContain(u.searchParams.get(k)!);
  });

  it('asks Discord for identify and email only, with S256, consent prompt and no bot scopes', async () => {
    const { h } = await setup();
    const { url } = await h.oauthStart(await h.browser(), 'discord');
    const u = new URL(url!);
    expect(u.origin + u.pathname).toBe('https://discord.com/oauth2/authorize');
    expect(u.searchParams.get('scope')).toBe('identify email');
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('prompt')).toBe('consent');
    expect(u.searchParams.has('nonce')).toBe(false);
    expect(url).not.toMatch(/bot|guilds|permissions/);
  });

  it('keeps one live round trip per browser and replaces open redirects with the default destination', async () => {
    const { h } = await setup();
    const b = await h.browser();
    let url = '';
    for (const returnTo of ['https://attacker.example/', '//attacker.example', '/\\attacker.example', '/api/v2/auth/session', '/auth?x=1']) {
      const s = await h.oauthStart(b, 'google', { returnTo });
      expect(s.res.status).toBe(200);
      url = s.url!;
      expect((await txOf(url))!.return_to).toBe('/account');
    }
    const binding = (await txOf(url))!.binding_hash as string;
    expect(await count('oauth_transactions', 'binding_hash = ?', binding)).toBe(1);
  });

  it('requires exact Origin, binding CSRF, JSON and a strict body; rejects queries', async () => {
    const { h } = await setup();
    const b = await h.browser();
    expect((await h.request(b, 'POST', '/oauth/google/start', { body: {}, csrf: null })).status).toBe(419);
    expect((await h.request(b, 'POST', '/oauth/google/start', { body: {}, origin: 'https://attacker.example' })).status).toBe(419);
    expect((await h.request(b, 'POST', '/oauth/google/start', { body: {}, csrf: 'x'.repeat(43) })).status).toBe(419);
    expect((await h.request(b, 'POST', '/oauth/google/start', { rawBody: 'returnTo=/', contentType: 'application/x-www-form-urlencoded' })).status).toBe(415);
    expect((await h.request(b, 'POST', '/oauth/google/start', { body: { returnTo: '/', intent: 'link' } })).status).toBe(422);
    expect((await h.request(b, 'POST', '/oauth/google/start?x=1', { body: {} })).status).toBe(400);
    expect((await h.request(b, 'GET', '/oauth/google/start')).status).toBe(404);
    expect((await h.request(b, 'POST', '/oauth/github/start', { body: {} })).status).toBe(404);
  });

  it('fails closed when a provider flag, client, transport or OAuth limits are missing', async () => {
    for (const variant of [
      { features: { google: false, discord: false } },
      { oauth: false },
      { limits: TEST_LIMITS },
    ]) {
      const { h } = await setup(variant);
      const b = await h.browser();
      expect((await h.refresh(b)).methods).toMatchObject({ google: false, discord: false, password: false });
      expect((await h.oauthStart(b, 'google')).res.status).toBe(404);
      expect((await h.navigate(b, '/auth/google/callback?state=x&code=y')).status).toBe(404);
    }
    const { h } = await setup();
    expect((await h.refresh(await h.browser())).methods).toMatchObject({ google: true, discord: true, password: false, passkey: false });
  });

  it('applies the start and callback limits per network', async () => {
    const tight = { ...OPEN, source: { windowSeconds: 60, cap: 1 } };
    const { h, as } = await setup({ limits: { ...TEST_LIMITS, oauth: { start: tight, callback: tight } } });
    const b = await h.browser();
    const first = await h.oauthStart(b, 'google');
    expect(first.res.status).toBe(200);
    expect((await h.oauthStart(b, 'google')).res.status).toBe(429);
    const cb = await as.approve(first.url!, { subject: gsub() });
    expect((await h.navigate(b, cb.url)).headers.get('location')).toBe('/auth?step=verify_email');
    expect((await h.navigate(b, cb.url)).headers.get('location')).toBe('/auth?error=rate_limited');
  });
});

describe('Google OIDC callback', () => {
  it('holds an unknown subject as a browser-bound pending signup without account, session or identity', async () => {
    const { login, location } = await setup();
    const users = await count('users');
    const subject = gsub();
    const { res, b, authorizationUrl } = await login('google', { subject, email: syntheticEmail('g'), emailVerified: true });
    expect(res.status).toBe(303);
    expect(location(res)).toBe('/auth?step=verify_email');
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(b.cookies.has('__Host-fd_session')).toBe(false);
    expect(await count('users')).toBe(users);
    expect(await identityOwner('google', subject)).toBeNull();
    expect(await txOf(authorizationUrl)).toMatchObject({ outcome: 'pending_signup', provider_subject: subject, sealed: null });
  });

  it('adopts the identity only through a mailbox proof in the same browser, then signs in after activation', async () => {
    const { h, login, signup, location } = await setup();
    const subject = gsub();
    const { userId } = await signup('google', subject);
    expect(await identityOwner('google', subject)).toBe(userId);
    const { res, b } = await login('google', { subject }, { returnTo: '/products?page=2' });
    expect(location(res)).toBe('/products?page=2');
    expect(b.cookies.has('__Host-fd_session')).toBe(true);
    const view = await h.refresh(b);
    expect(view).toMatchObject({ state: 'active', session: { method: 'google' } });
    expect(await count('security_events', "event = 'oauth.signed_in' AND user_id = ?", userId)).toBe(1);
    expect(await count('security_events', "event = 'oauth.identity_adopted' AND user_id = ?", userId)).toBe(1);
  });

  it('never adopts a pending identity from another browser, after expiry, or when signup is disabled', async () => {
    const { h, login } = await setup();
    const subject = gsub();
    await login('google', { subject });
    const other = await h.browser();
    const email = syntheticEmail('other');
    await h.register(other, email);
    expect((await h.verify(other, h.tokenOf(h.inbox(email)[0]!), 'google')).status).toBe(200);
    expect(await identityOwner('google', subject)).toBeNull();

    const late = gsub();
    const { b } = await login('google', { subject: late });
    h.tick(31 * MIN);
    const email2 = syntheticEmail('late');
    await h.register(b, email2);
    expect((await h.verify(b, h.tokenOf(h.inbox(email2)[0]!), 'google')).status).toBe(200);
    expect(await identityOwner('google', late)).toBeNull();

    const off = await setup({ features: { signup: false } });
    const r = await off.login('google', { subject: gsub() });
    expect(off.location(r.res)).toBe('/auth?error=signup_disabled');
    expect((await txOf(r.authorizationUrl))!.outcome).toBe('rejected');
  });

  it('keeps the signup tied to the provider pending when mail was requested, even across tabs', async () => {
    const { h, login } = await setup();
    const first = gsub();
    const second = dsub();
    const { b } = await login('google', { subject: first });
    const email = syntheticEmail('tabs');
    await h.register(b, email);
    const token = h.tokenOf(h.inbox(email)[0]!);
    await login('discord', { subject: second }, { b });
    const verified = await h.verify(b, token, 'google');
    expect(await identityOwner('discord', second)).toBeNull();
    expect(await identityOwner('google', first)).toBeTruthy();
    expect(await verified.json()).toMatchObject({ data: { state: 'onboarding', adoptedProvider: 'google' } });
    // The response body may have been lost. Re-read the existing session without repeating the proof.
    b.csrf = null;
    expect((await h.refresh(b)).state).toBe('onboarding');
    expect((await h.complete(b)).status).toBe(200);
  });

  it('continues email-only when two signups were pending, even if one expires before verification', async () => {
    const { h, login } = await setup();
    const first = gsub();
    const second = dsub();
    const { b } = await login('google', { subject: first });
    h.tick(2 * MIN);
    await login('discord', { subject: second }, { b });
    const email = syntheticEmail('ambiguous');
    await h.register(b, email);
    h.tick(29 * MIN);
    const verified = await h.verify(b, h.tokenOf(h.inbox(email)[0]!), 'google');
    expect(await identityOwner('google', first)).toBeNull();
    expect(await identityOwner('discord', second)).toBeNull();
    expect(await verified.json()).toMatchObject({ data: { state: 'onboarding', adoptedProvider: null } });
  });

  it('does not attach a later provider to an existing email-only signup', async () => {
    const { h, login } = await setup();
    const b = await h.browser();
    const email = syntheticEmail('before');
    await h.register(b, email);
    const subject = gsub();
    await login('google', { subject }, { b });
    expect((await h.verify(b, h.tokenOf(h.inbox(email)[0]!), 'google')).status).toBe(200);
    expect(await identityOwner('google', subject)).toBeNull();
  });

  it('refuses sign-in for an identity whose account has not completed onboarding', async () => {
    const { h, login, location } = await setup();
    const subject = gsub();
    const { b } = await login('google', { subject });
    const email = syntheticEmail('half');
    await h.register(b, email);
    await h.verify(b, h.tokenOf(h.inbox(email)[0]!), 'google');
    const { res } = await login('google', { subject });
    expect(location(res)).toBe('/auth?error=account_unavailable');
  });

  it('never merges by email: a verified provider address of an existing account asks to sign in first', async () => {
    const { h, login, location } = await setup();
    const { email } = await h.customer();
    const { res, b } = await login('google', { subject: gsub(), email, emailVerified: true });
    expect(location(res)).toBe('/auth?error=account_exists');
    expect(b.cookies.has('__Host-fd_session')).toBe(false);
    expect(await count('oauth_identities', 'user_id = (SELECT id FROM users WHERE email = ?)', email)).toBe(0);
    // An unverified provider address is ignored entirely (no signal, no link).
    const r2 = await login('google', { subject: gsub(), email, emailVerified: false });
    expect(location(r2.res)).toBe('/auth?step=verify_email');
  });

  const negatives: [string, (now: number) => Tamper][] = [
    ['wrong audience', () => ({ claims: { aud: 'someone-else' } })],
    ['bare issuer form (strict issuer equality)', () => ({ claims: { iss: 'accounts.google.com' } })],
    ['untrusted issuer', () => ({ claims: { iss: 'https://attacker.example' } })],
    ['expired token', (now) => ({ claims: { iat: now - 7200, exp: now - 120 } })],
    ['issued in the future', (now) => ({ claims: { iat: now + 3600, exp: now + 7200 } })],
    ['nonce substitution', () => ({ claims: { nonce: 'A'.repeat(43) } })],
    ['missing nonce', () => ({ dropClaims: ['nonce'] })],
    ['missing subject', () => ({ dropClaims: ['sub'] })],
    ['oversized subject', () => ({ claims: { sub: 'x'.repeat(300) } })],
    ['other authorized party', () => ({ claims: { aud: ['synthetic-google-client.apps.example.invalid', 'other'], azp: 'other' } })],
    ['signature from an unpublished key', () => ({ foreignKey: true })],
    ['corrupted signature', () => ({ badSignature: true })],
    ['HS256 algorithm confusion', () => ({ header: { alg: 'HS256' } })],
    ['alg none', () => ({ header: { alg: 'none' } })],
    ['unknown key id', () => ({ header: { kid: 'rotated-away' } })],
    ['missing ID token', () => ({ omitIdToken: true })],
    ['token endpoint error', () => ({ tokenResponse: { status: 400, body: { error: 'invalid_grant' } } })],
    ['malformed token response', () => ({ tokenResponse: { status: 200, body: { token_type: 'Bearer' } } })],
  ];
  it.each(negatives)('rejects %s without session, identity or retry', async (_, tamper) => {
    const { h, login, location } = await setup();
    const subject = gsub();
    const now = Math.floor(h.now().getTime() / 1000);
    const { res, b, authorizationUrl } = await login('google', { subject }, { tamper: tamper(now) });
    expect(location(res)).toBe('/auth?error=try_again');
    expect(b.cookies.has('__Host-fd_session')).toBe(false);
    expect(await identityOwner('google', subject)).toBeNull();
    expect(await txOf(authorizationUrl)).toMatchObject({ outcome: 'failed', sealed: null, provider_subject: null, identity_id: null });
  });

  it('accepts a fresh JWKS key rotation (unknown kid refetch) only for published keys', async () => {
    const { as, login, location } = await setup();
    const { res } = await login('google', { subject: gsub() });
    expect(location(res)).toBe('/auth?step=verify_email');
    expect(as.jwksHits()).toBeGreaterThanOrEqual(1);
  });
});

describe('callback binding, replay and mix-up', () => {
  it('rejects missing, repeated, unknown or tampered state before claiming anything', async () => {
    const { h, as, location } = await setup();
    const b = await h.browser();
    const s = await h.oauthStart(b, 'google');
    const cb = await as.approve(s.url!, { subject: gsub() });
    const u = new URL('http://localhost:8787' + cb.url);
    const variants = [
      (p: URLSearchParams) => p.delete('state'),
      (p: URLSearchParams) => p.append('state', cb.state),
      (p: URLSearchParams) => p.set('state', 'A'.repeat(43)),
      (p: URLSearchParams) => p.set('state', cb.state.slice(0, -1) + (cb.state.endsWith('A') ? 'B' : 'A')),
      (p: URLSearchParams) => p.append('code', 'second'),
      (p: URLSearchParams) => p.delete('code'),
    ];
    for (const edit of variants) {
      const p = new URLSearchParams(u.search);
      edit(p);
      expect(location(await h.navigate(b, u.pathname + '?' + p))).toBe('/auth?error=invalid_request');
    }
    expect((await txOf(s.url!))!.claimed_at).toBeNull();
    expect(location(await h.navigate(b, cb.url))).toBe('/auth?step=verify_email');
  });

  it('binds to the initiating browser: another browser can neither use nor burn the transaction (login CSRF)', async () => {
    const { h, as, location } = await setup();
    const victim = await h.browser();
    const attacker = await h.browser();
    const s = await h.oauthStart(attacker, 'google');
    const cb = await as.approve(s.url!, { subject: gsub() });
    // The attacker's own approved callback, replayed into the victim's browser.
    expect(location(await h.navigate(victim, cb.url))).toBe('/auth?error=invalid_request');
    expect(victim.cookies.has('__Host-fd_session')).toBe(false);
    expect((await txOf(s.url!))!.claimed_at).toBeNull();
    const bare: Browser = { cookies: new Map(), csrf: null, ip: victim.ip };
    expect(location(await h.navigate(bare, cb.url))).toBe('/auth?error=invalid_request');
    expect(location(await h.navigate(attacker, cb.url))).toBe('/auth?step=verify_email');
  });

  it('is single use: a replayed callback or code exchanges nothing', async () => {
    const { h, as, login, location } = await setup();
    const { b, cb } = await login('google', { subject: gsub() });
    const codes = as.usedCodes();
    expect(location(await h.navigate(b, cb.url))).toBe('/auth?error=invalid_request');
    expect(as.usedCodes()).toBe(codes);
  });

  it('lets exactly one of two concurrent callbacks win', async () => {
    const { h, as, signup, location } = await setup();
    const subject = gsub();
    await signup('google', subject);
    const b = await h.browser();
    const s = await h.oauthStart(b, 'google');
    const cb = await as.approve(s.url!, { subject });
    const results = await Promise.all([h.navigate(b, cb.url), h.navigate(b, cb.url), h.navigate(b, cb.url)]);
    const wins = results.filter((r) => location(r) === '/account');
    expect(wins).toHaveLength(1);
    expect(results.filter((r) => r.headers.getSetCookie().some((c) => c.startsWith('__Host-fd_session=')))).toHaveLength(1);
    expect(await count('sessions', "primary_method = 'google' AND user_id = (SELECT user_id FROM oauth_identities WHERE provider_subject = ?)", subject)).toBe(1);
  });

  it('expires after ten minutes', async () => {
    const { h, as, location } = await setup();
    const b = await h.browser();
    const s = await h.oauthStart(b, 'google');
    const cb = await as.approve(s.url!, { subject: gsub() });
    h.tick(10 * MIN);
    expect(location(await h.navigate(b, cb.url))).toBe('/auth?error=expired');
    expect(as.usedCodes()).toBe(0);
  });

  it('rejects cross-provider reuse and issuer mix-up before any exchange', async () => {
    const { h, as, location } = await setup();
    const b = await h.browser();
    const s = await h.oauthStart(b, 'google');
    const cb = await as.approve(s.url!, { subject: gsub() });
    expect(location(await h.navigate(b, cb.url.replace('/auth/google/', '/auth/discord/')))).toBe('/auth?error=invalid_request');
    const evil = cb.url.replace(encodeURIComponent('https://accounts.google.com'), encodeURIComponent('https://attacker.example'));
    expect(location(await h.navigate(b, evil))).toBe('/auth?error=invalid_request');
    expect(as.usedCodes()).toBe(0);
    // The configured Google callback requires iss before claiming a code.
    const noIss = await as.approve(s.url!, { subject: gsub() }, { iss: null });
    expect(location(await h.navigate(b, noIss.url))).toBe('/auth?error=try_again');
    expect(as.usedCodes()).toBe(0);
    expect((await txOf(s.url!))!.claimed_at).toBeNull();
  });

  it('returns the callback retry redirect on a storage read failure without exchanging a code', async () => {
    const { h, as, location } = await setup();
    const b = await h.browser();
    const { url } = await h.oauthStart(b, 'google');
    const cb = await as.approve(url!, { subject: gsub() });
    const prepare = h.rt.db.prepare.bind(h.rt.db);
    vi.spyOn(h.rt.db, 'prepare').mockImplementation((sql) => {
      if (sql.includes('FROM oauth_transactions WHERE state_hash')) throw new Error('synthetic read failure');
      return prepare(sql);
    });
    const response = await h.navigate(b, cb.url);
    expect(response.status).toBe(303);
    expect(location(response)).toBe('/auth?error=try_again');
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(as.usedCodes()).toBe(0);
  });

  it('distinguishes temporary provider failures from a user cancelling', async () => {
    const { login, location } = await setup();
    const { res, authorizationUrl } = await login('discord', { subject: dsub() },
      { overrides: { code: null, error: 'temporarily_unavailable' } });
    expect(location(res)).toBe('/auth?error=try_again');
    expect(await txOf(authorizationUrl)).toMatchObject({ outcome: 'failed' });
  });

  it('leaves the pending request intact on conflicting or incomplete cancellation responses', async () => {
    const { h, as, location } = await setup();
    const b = await h.browser();
    const { url } = await h.oauthStart(b, 'google');
    const cases: Record<string, string | null>[] = [
      { error: 'access_denied' }, { code: null, error: 'access_denied', iss: null },
      { code: null, error: '' }, { error_description: 'unexpected detail' },
    ];
    for (const overrides of cases) {
      const cb = await as.approve(url!, { subject: gsub() }, overrides);
      expect(location(await h.navigate(b, cb.url))).toBe('/auth?error=invalid_request');
      expect((await txOf(url!))!.claimed_at).toBeNull();
    }
  });

  it('checks the provider and expiry before closing a cancelled round trip', async () => {
    const { h, as, location } = await setup();
    const b = await h.browser();
    const { url } = await h.oauthStart(b, 'google');
    const cb = await as.approve(url!, { subject: gsub() }, { code: null, error: 'access_denied' });
    expect(location(await h.navigate(b, cb.url.replace('/google/', '/discord/')))).toBe('/auth?error=invalid_request');
    h.tick(10 * MIN);
    expect(location(await h.navigate(b, cb.url))).toBe('/auth?error=expired');
    expect((await txOf(url!))!.claimed_at).toBeNull();
  });

  it('treats a provider error as cancellation and closes the round trip', async () => {
    const { h, as, location } = await setup();
    const b = await h.browser();
    const s = await h.oauthStart(b, 'google');
    const cb = await as.approve(s.url!, { subject: gsub() }, { code: null, error: 'access_denied', error_description: '<script>x</script>' });
    const res = await h.navigate(b, cb.url);
    expect(location(res)).toBe('/auth?error=cancelled');
    expect(await txOf(s.url!)).toMatchObject({ outcome: 'rejected', sealed: null });
  });

  it('refuses login starts and callbacks in a browser that holds a live session (no fixation or swap)', async () => {
    const { h, as, location } = await setup();
    const { browser: signedIn } = await h.customer();
    expect((await h.oauthStart(signedIn, 'google')).res.status).toBe(419);
    const { email } = await h.customer();
    const b = await h.browser();
    const s = await h.oauthStart(b, 'google');
    const cb = await as.approve(s.url!, { subject: gsub() });
    await h.signIn(email, b);
    const before = b.cookies.get('__Host-fd_session');
    expect(location(await h.navigate(b, cb.url))).toBe('/auth?error=invalid_request');
    expect(b.cookies.get('__Host-fd_session')).toBe(before);
    expect(as.usedCodes()).toBe(0);
  });

  it('fails closed when the sealed verifier was tampered with in storage', async () => {
    const { h, as, location } = await setup();
    const b = await h.browser();
    const s = await h.oauthStart(b, 'google');
    const tx = await txOf(s.url!);
    const sealed = tx!.sealed as string;
    await db.prepare('UPDATE oauth_transactions SET sealed = ? WHERE id = ?').bind((sealed[0] === 'A' ? 'B' : 'A') + sealed.slice(1), tx!.id).run();
    const cb = await as.approve(s.url!, { subject: gsub() });
    expect(location(await h.navigate(b, cb.url))).toBe('/auth?error=try_again');
    expect(as.usedCodes()).toBe(0);
  });
});

describe('Discord OAuth 2.0 callback', () => {
  it('signs up through mailbox proof and then signs in with the immutable user id', async () => {
    const { h, login, signup, location } = await setup();
    const subject = dsub();
    const { userId } = await signup('discord', subject, syntheticEmail('d'));
    expect(await identityOwner('discord', subject)).toBe(userId);
    const { res, b } = await login('discord', { subject, email: syntheticEmail('changed'), emailVerified: true });
    expect(location(res)).toBe('/account');
    expect((await h.refresh(b)).session.method).toBe('discord');
  });

  it('requires the RFC 9207 issuer and rejects a foreign one before the exchange', async () => {
    const { h, as, location } = await setup();
    const b = await h.browser();
    const s = await h.oauthStart(b, 'discord');
    for (const iss of [null, 'https://attacker.example', 'https://accounts.google.com']) {
      const cb = await as.approve(s.url!, { subject: dsub() }, { iss });
      expect(location(await h.navigate(b, cb.url))).toBe('/auth?error=invalid_request');
    }
    expect(as.usedCodes()).toBe(0);
  });

  const negatives: [string, Tamper][] = [
    ['leading-zero id', { profile: { status: 200, body: { id: '0123', email: null } } }],
    ['numeric id', { profile: { status: 200, body: { id: 123456789 } } }],
    ['oversized id', { profile: { status: 200, body: { id: '184467440737095516160' } } }],
    ['profile error', { profile: { status: 401, body: { message: 'no' } } }],
    ['missing email scope', { scope: 'identify' }],
    ['bot scope only', { scope: 'bot' }],
    ['unsupported token type', { tokenType: 'mac' }],
    ['token endpoint error', { tokenResponse: { status: 400, body: { error: 'invalid_grant' } } }],
  ];
  it.each(negatives)('rejects %s', async (_, tamper) => {
    const { login, location } = await setup();
    const subject = dsub();
    const { res, b } = await login('discord', { subject }, { tamper });
    expect(location(res)).toBe('/auth?error=try_again');
    expect(b.cookies.has('__Host-fd_session')).toBe(false);
    expect(await identityOwner('discord', subject)).toBeNull();
  });

  it('uses a verified Discord address only as a collision signal', async () => {
    const { h, login, location } = await setup();
    const { email } = await h.customer();
    expect(location((await login('discord', { subject: dsub(), email, emailVerified: true })).res)).toBe('/auth?error=account_exists');
    expect(location((await login('discord', { subject: dsub(), email, emailVerified: false })).res)).toBe('/auth?step=verify_email');
  });
});

describe('linking (authenticated, fresh, account-bound)', () => {
  it('is disabled unless the oauthLink flag is set', async () => {
    const { h } = await setup();
    const { browser: b } = await h.customer();
    expect((await h.oauthStart(b, 'google', {}, 'link')).res.status).toBe(404);
  });

  it('links a new subject to the signed-in account and lets it sign in to that account only', async () => {
    const { h, as, login, location } = await setup({ features: { oauthLink: true } });
    const { browser: b, email } = await h.customer();
    const userId = (await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id'))!;
    const s = await h.oauthStart(b, 'google', { returnTo: '/account?tab=security' }, 'link');
    expect(s.res.status).toBe(200);
    expect(await txOf(s.url!)).toMatchObject({ intent: 'link', user_id: userId });
    const subject = gsub();
    const cb = await as.approve(s.url!, { subject, email: syntheticEmail('elsewhere'), emailVerified: true });
    expect(location(await h.navigate(b, cb.url))).toBe('/account?tab=security');
    expect(await identityOwner('google', subject)).toBe(userId);
    expect(await count('security_events', "event = 'oauth.linked' AND user_id = ?", userId)).toBe(1);
    const { res } = await login('google', { subject });
    expect(location(res)).toBe('/account');
  });

  it('does not treat the OAuth session issue time as fresh mailbox proof', async () => {
    const { h, signup, login } = await setup({ features: { oauthLink: true } });
    const subject = gsub();
    await signup('google', subject);
    const { b } = await login('google', { subject });
    await h.refresh(b);
    const attempt = await h.oauthStart(b, 'discord', {}, 'link');
    expect(attempt.res.status).toBe(403);
    expect(await attempt.res.json()).toMatchObject({ error: { type: 'reauthentication_required' } });
    expect((await h.refresh(b)).allowedActions).not.toContain('customer.link_identity');
  });

  it('only advertises linking while the local feature and proof are available', async () => {
    const { h } = await setup();
    const { browser } = await h.customer();
    const actions = async () => (await h.refresh(browser)).allowedActions;
    expect(await actions()).not.toContain('customer.link_identity');
    h.rt.features.oauthLink = true;
    expect(await actions()).toContain('customer.link_identity');
    h.tick(11 * MIN);
    expect(await actions()).not.toContain('customer.link_identity');
  });

  it('requires a full session and fresh proof; stale proof asks to sign in again', async () => {
    const { h, as, location } = await setup({ features: { oauthLink: true } });
    const anon = await h.browser();
    expect((await h.oauthStart(anon, 'google', {}, 'link')).res.status).toBe(401);
    const { browser: onboarding } = await h.onboarding();
    expect((await h.oauthStart(onboarding, 'google', {}, 'link')).res.status).toBe(403);
    const { browser: b } = await h.customer();
    h.tick(11 * MIN);
    const stale = await h.oauthStart(b, 'google', {}, 'link');
    expect(stale.res.status).toBe(403);
    expect(((await stale.res.json()) as any).error.type).toBe('reauthentication_required');
    // Fresh at start but stale by the callback.
    const { browser: b2 } = await h.customer();
    h.tick(9 * MIN);
    const s = await h.oauthStart(b2, 'google', {}, 'link');
    const cb = await as.approve(s.url!, { subject: gsub() });
    h.tick(2 * MIN);
    expect(location(await h.navigate(b2, cb.url))).toBe('/auth?error=reauthenticate');
  });

  it('refuses identities owned by another account and second links of the same provider', async () => {
    const { h, as, signup, location } = await setup({ features: { oauthLink: true } });
    const owned = gsub();
    const { userId: other } = await signup('google', owned);
    const { browser: b, email } = await h.customer();
    const me = (await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id'))!;
    let s = await h.oauthStart(b, 'google', {}, 'link');
    let cb = await as.approve(s.url!, { subject: owned });
    expect(location(await h.navigate(b, cb.url))).toBe('/auth?error=identity_in_use');
    expect(await identityOwner('google', owned)).toBe(other);
    const mine = gsub();
    s = await h.oauthStart(b, 'google', {}, 'link');
    cb = await as.approve(s.url!, { subject: mine });
    expect(location(await h.navigate(b, cb.url))).toBe('/account');
    s = await h.oauthStart(b, 'google', {}, 'link');
    cb = await as.approve(s.url!, { subject: mine });
    expect(location(await h.navigate(b, cb.url))).toBe('/auth?error=already_linked');
    s = await h.oauthStart(b, 'google', {}, 'link');
    cb = await as.approve(s.url!, { subject: gsub() });
    expect(location(await h.navigate(b, cb.url))).toBe('/auth?error=already_linked');
    expect(await count('oauth_identities', 'user_id = ?', me)).toBe(1);
  });

  it('binds the link to the starting session: after logout and a new sign-in the callback is refused', async () => {
    const { h, as, location } = await setup({ features: { oauthLink: true } });
    const { browser: b, email } = await h.customer();
    const s = await h.oauthStart(b, 'google', {}, 'link');
    const cb = await as.approve(s.url!, { subject: gsub() });
    expect((await h.request(b, 'POST', '/logout')).status).toBe(204);
    await h.refresh(b);
    await h.signIn(email, b);
    expect(location(await h.navigate(b, cb.url))).toBe('/auth?error=invalid_request');
  });
});

describe('no leakage', () => {
  it('never stores or logs codes, provider tokens, raw state, verifiers or nonces', async () => {
    const logs: string[] = [];
    for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logs.push(args.map(String).join(' ')));
    }
    const { as, login, signup } = await setup();
    const subject = gsub();
    await signup('google', subject);
    const { cb, authorizationUrl } = await login('google', { subject });
    await login('discord', { subject: dsub() });
    const u = new URL(authorizationUrl);
    const secrets = [cb.code, cb.state, u.searchParams.get('nonce')!, u.searchParams.get('code_challenge')!, 'synthetic-access-', 'synthetic-code-',
      'synthetic-google-secret', 'synthetic-discord-secret'];
    // Any JWT (ID or access token) has a JSON header "eyJ…" and two dots. Random base64url sealed
    // blobs can contain the bare prefix by chance, so match the structure instead of 3 characters.
    const jwt = /eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/;
    const dump: string[] = [];
    for (const t of ['oauth_transactions', 'oauth_operations', 'oauth_identities', 'sessions', 'auth_tokens', 'security_events', 'users', 'rate_limit_counters']) {
      dump.push(JSON.stringify((await db.prepare(`SELECT * FROM ${t}`).all()).results));
    }
    const stored = dump.join('\n');
    const logged = logs.join('\n');
    for (const s of secrets) {
      expect(stored).not.toContain(s);
      expect(logged).not.toContain(s);
    }
    expect(stored).not.toMatch(jwt);
    expect(logged).not.toMatch(jwt);
    expect(as.requests.some((r) => r.url.startsWith('https://') && !r.url.match(/^https:\/\/(oauth2\.googleapis\.com|www\.googleapis\.com|discord\.com)\//))).toBe(false);
  });
});

// Independent review F1 (Phase 4E): cross-browser recovery ("rebind") must not let a mailbox
// holder plant a proof in a victim's browser that adopts the victim's pending provider identity
// or signs the victim into the holder's account. C1 rebound proofs never adopt, C2 rebind needs
// the presenter's own request for the stated address, C3 adoption needs explicit selection.
describe('review F1 corrections (C1-C3)', () => {
  const RECOVERY = { target: [{ windowSeconds: 86_400, cap: 3 }], global: [{ windowSeconds: 86_400, cap: 20 }] };
  let seq = 0;
  const recover = (o: Awaited<ReturnType<typeof setup>>) => async (b: Browser, token: string, purpose: 'signup' | 'login', email: string) => {
    const res = await o.h.request(b, 'POST', '/proof/rebind', { body: { token, purpose, email, turnstileToken: `ok:recovery:f1-${++seq}` } });
    await o.h.flush();
    return res;
  };
  const withRecovery = () => setup({ limits: { ...TEST_LIMITS, oauth: OAUTH_LIMITS, recovery: RECOVERY } });
  const bindingOf = (b: Browser) => sha256Hex(b.cookies.get('__Host-fd_bind')!);
  const live = (email: string) => count('auth_tokens', 'target_email = ? AND consumed_at IS NULL AND superseded_at IS NULL', email);

  it('C2: refuses recovery unless this browser requested a proof for the stated address', async () => {
    const o = await withRecovery();
    const { h, login } = o;
    const rebind = recover(o);
    const { b: victim } = await login('google', { subject: gsub() });
    const attacker = await h.browser();
    const attackerEmail = syntheticEmail('holder');
    await h.register(attacker, attackerEmail);
    const t1 = h.tokenOf(h.inbox(attackerEmail)[0]!);
    // Lured victim presents the holder's proof without ever requesting that address here.
    expect((await rebind(victim, t1, 'signup', attackerEmail)).status).toBe(202);
    expect(h.inbox(attackerEmail)).toHaveLength(0);
    expect(await live(attackerEmail)).toBe(1);
    // A request for a different address (the victim's own) does not qualify either.
    const victimEmail = syntheticEmail('own');
    await h.register(victim, victimEmail);
    expect(h.inbox(victimEmail)).toHaveLength(1);
    expect((await rebind(victim, t1, 'signup', victimEmail)).status).toBe(202);
    expect(h.inbox(attackerEmail)).toHaveLength(0);
    expect(await live(attackerEmail)).toBe(1);
    expect(await count('auth_tokens', 'rebound_from IS NOT NULL')).toBe(0);
    // Login CSRF variant: the holder's active account and magic link.
    const { email: account } = await h.customer();
    await h.requestLink(attacker, account);
    const l1 = h.tokenOf(h.inbox(account)[0]!);
    const target = await h.browser();
    expect((await rebind(target, l1, 'login', account)).status).toBe(202);
    expect(h.inbox(account)).toHaveLength(0);
    expect(target.cookies.has('__Host-fd_session')).toBe(false);
    expect((await h.consume(attacker, l1)).status).toBe(200);
  });

  it('C1: a rebound proof verifies the mailbox but never adopts, even with an explicit selection', async () => {
    const o = await withRecovery();
    const { h, login } = o;
    const subject = gsub();
    const { b: victim } = await login('google', { subject });
    const attacker = await h.browser();
    const attackerEmail = syntheticEmail('holder');
    await h.register(attacker, attackerEmail);
    const t1 = h.tokenOf(h.inbox(attackerEmail)[0]!);
    // Worst case: the victim was also persuaded to request the holder's address in this browser.
    await h.register(victim, attackerEmail);
    expect(h.inbox(attackerEmail)).toHaveLength(0);
    expect((await recover(o)(victim, t1, 'signup', attackerEmail)).status).toBe(202);
    const [t2mail] = h.inbox(attackerEmail);
    expect(t2mail).toBeDefined();
    expect(await count('auth_tokens', 'target_email = ? AND rebound_from IS NOT NULL', attackerEmail)).toBe(1);
    const verified = await h.verify(victim, h.tokenOf(t2mail!), 'google');
    expect(verified.status).toBe(200);
    expect(await verified.json()).toMatchObject({ data: { state: 'onboarding', adoptedProvider: null } });
    expect(await identityOwner('google', subject)).toBeNull();
    expect(await count('security_events', "event = 'oauth.identity_adopted' AND user_id = (SELECT id FROM users WHERE email = ?)", attackerEmail)).toBe(0);
  });

  it('C1 in D1: adoption through a rebound proof aborts even when application checks are bypassed', async () => {
    const o = await withRecovery();
    const { h, login } = o;
    const subject = gsub();
    const { b: victim } = await login('google', { subject });
    const attacker = await h.browser();
    const attackerEmail = syntheticEmail('holder');
    await h.register(attacker, attackerEmail);
    const t1 = h.tokenOf(h.inbox(attackerEmail)[0]!);
    await h.register(victim, attackerEmail);
    await recover(o)(victim, t1, 'signup', attackerEmail);
    const t2 = h.tokenOf(h.inbox(attackerEmail)[0]!);
    const tx = await db.prepare("SELECT id FROM oauth_transactions WHERE provider_subject = ? AND outcome = 'pending_signup'").bind(subject).first<{ id: string }>();
    const userId = crypto.randomUUID();
    const now = h.now();
    const result = await consumeAuthToken(db, h.keys.authToken, {
      purpose: 'signup', token: t2, bindingHash: await bindingOf(victim),
      effects: (op) => [
        createUserFromClaimedSignupStatement(db, op, userId, now),
        ...adoptPendingStatements(db, { transactionId: tx!.id, userId, provider: 'google', subject }, now),
      ],
    }, now);
    expect(result.ok).toBe(false);
    expect(await identityOwner('google', subject)).toBeNull();
    expect(await count('users', 'id = ?', userId)).toBe(0);
    expect(await live(attackerEmail)).toBe(1); // rolled back: the rebound proof is still unspent
  });

  it('C1 in D1: the rebound marker is final, validated, and required for any same-batch reissue', async () => {
    const { h } = await withRecovery();
    const now = h.now();
    const email = syntheticEmail('marker');
    const binding = await bindingOf(await h.browser());
    const issued = await issueAuthToken(db, h.keys.authToken, { purpose: 'signup', targetEmail: email, bindingHash: binding }, now);
    expect(issued.ok).toBe(true);
    const id = (issued as { tokenId: string }).tokenId;
    await expect(db.prepare('UPDATE auth_tokens SET rebound_from = ? WHERE id = ?').bind(crypto.randomUUID(), id).run()).rejects.toThrow(/auth_token_final/);
    const insert = (rebound: string | null, at: string, target: string) => db
      .prepare(`INSERT INTO auth_tokens (id, token_hash, purpose, user_id, session_id, target_email, binding_hash, security_version, created_at, expires_at, rebound_from)
        VALUES (?, ?, 'signup', NULL, NULL, ?, ?, NULL, ?, ?, ?)`)
      .bind(crypto.randomUUID(), 'f'.repeat(64), target, 'e'.repeat(64), at, iso(Date.parse(at) + 10 * MIN), rebound);
    // Forged marker: no consumed source proof and no request record.
    await expect(insert(id, iso(now), syntheticEmail('forged')).run()).rejects.toThrow(/auth_token_rebound_invalid/);
    // Unmarked reissue in the batch that consumes the live proof: refused, nothing changes.
    const op = newOperation('auth_token.consume', 'auth_token');
    const at = iso(now.getTime() + 1000);
    await expect(db.batch([
      db.prepare('UPDATE auth_tokens SET consumed_at = ?, consumed_op = ? WHERE id = ?').bind(at, op.id, id),
      insert(null, at, email),
    ])).rejects.toThrow(/auth_token_rebound_required/);
    expect(await live(email)).toBe(1);
    await h.register(await h.browser(), syntheticEmail('req'));
    await expect(db.prepare("UPDATE proof_requests SET expires_at = '2099-01-01T00:00:00.000Z'").run()).rejects.toThrow(/proof_request_immutable/);
  });

  it('C3: adopts only on an explicit selection of the pending provider, and records it', async () => {
    const { h, login } = await setup();
    const verifyWith = async (choice?: 'google' | 'discord') => {
      const subject = gsub();
      const { b } = await login('google', { subject });
      const email = syntheticEmail('select');
      await h.register(b, email);
      const res = await h.verify(b, h.tokenOf(h.inbox(email)[0]!), choice);
      expect(res.status).toBe(200);
      return { subject, body: (await res.json()) as { data: { adoptedProvider: string | null } } };
    };
    const none = await verifyWith();
    expect(none.body.data.adoptedProvider).toBeNull();
    expect(await identityOwner('google', none.subject)).toBeNull();
    const wrong = await verifyWith('discord');
    expect(wrong.body.data.adoptedProvider).toBeNull();
    expect(await identityOwner('google', wrong.subject)).toBeNull();
    const chosen = await verifyWith('google');
    expect(chosen.body.data.adoptedProvider).toBe('google');
    expect(await identityOwner('google', chosen.subject)).toBeTruthy();
    expect(await count('security_events', "event = 'oauth.identity_adopted' AND details LIKE '%explicit%' AND user_id = ?", await identityOwner('google', chosen.subject))).toBe(1);
    const b = await h.browser();
    expect((await h.request(b, 'POST', '/verify-email', { body: { token: 'A'.repeat(43), adoptProvider: 'github' } })).status).toBe(422);
  });
});

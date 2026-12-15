import { env } from 'cloudflare:workers';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app';
import { iso } from '../../src/domain/identity-policy';
import { tokenDigest } from '../../src/lib/identity-crypto';
import { authHarness, freshIp, ORIGIN, PRIVACY, publishSyntheticConsent, TERMS, TEST_LIMITS } from './support/auth-harness';
import { count, DAY, db, HOUR, migrate, MIN, syntheticEmail } from './support/identity-fixtures';

// Phase 4D routes against isolated local D1 with synthetic identities (example.invalid only).
beforeAll(async () => {
  await migrate();
  await publishSyntheticConsent();
});
afterEach(() => vi.restoreAllMocks());

const json = async (res: Response) => (await res.json()) as any;
const userByEmail = (email: string) => db.prepare('SELECT id, status, security_version AS v FROM users WHERE email = ?').bind(email).first<{ id: string; status: string; v: number }>();

describe('session endpoint and method discovery (AUTH-4)', () => {
  it('answers anonymous state with a pre-auth binding cookie, CSRF and only the enabled methods', async () => {
    const h = await authHarness({ features: { signup: false } });
    const res = await h.request(null, 'GET', '/session');
    expect(res.status).toBe(200);
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatch(/^__Host-fd_bind=[A-Za-z0-9_-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax$/);
    const body = await json(res);
    expect(body.data).toMatchObject({ state: 'anonymous', user: null, session: null, allowedActions: ['session.read'] });
    expect(body.data.methods).toEqual({ signup: false, magicLink: true, google: false, discord: false, password: false, passkey: false });
    expect(body.data.csrf).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
  });

  it('keeps the binding cookie stable and clears a stale session cookie', async () => {
    const h = await authHarness();
    const b = await h.browser();
    const bind = b.cookies.get('__Host-fd_bind');
    b.cookies.set('__Host-fd_session', 'A'.repeat(43));
    const res = await h.request(b, 'GET', '/session');
    expect(res.headers.getSetCookie()).toEqual(['__Host-fd_session=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0']);
    expect(b.cookies.get('__Host-fd_bind')).toBe(bind);
    expect(b.cookies.has('__Host-fd_session')).toBe(false);
  });
});

describe('passwordless registration (R1)', () => {
  it('registers a synthetic identity end to end: intent, mailbox proof, fresh profile, consent, rotation', async () => {
    const h = await authHarness();
    const email = syntheticEmail('flow');
    const b = await h.browser();
    const reg = await h.register(b, email);
    expect(reg.status).toBe(202);
    expect(await json(reg)).toEqual({ data: { status: 'check_email' } });
    expect(await userByEmail(email)).toBeNull(); // an intent reserves nothing
    const [mail, extra] = h.inbox(email);
    expect(extra).toBeUndefined();
    expect(mail!.template).toBe('signup-verify');
    expect(mail!.link).toMatch(/^http:\/\/localhost:8787\/auth\/verify#token=[A-Za-z0-9_-]{43}$/);

    const verified = await h.verify(b, h.tokenOf(mail!));
    expect(verified.status).toBe(200);
    const onboarding = (await json(verified)).data;
    expect(onboarding).toMatchObject({ state: 'onboarding', user: { displayName: null, emailVerified: true } });
    expect(onboarding.allowedActions).toEqual(['session.read', 'session.logout', 'onboarding.prove_email', 'onboarding.complete_profile']);
    expect(onboarding.onboarding.documents).toEqual({ terms: TERMS, privacy: PRIVACY });
    expect(Date.parse(onboarding.session.absoluteExpiresAt) - h.now().getTime()).toBe(HOUR);
    const onboardingCookie = b.cookies.get('__Host-fd_session')!;

    const done = await h.complete(b, { displayName: '  Synthetic   Person ' });
    expect(done.status).toBe(200);
    const active = (await json(done)).data;
    expect(active).toMatchObject({ state: 'active', user: { displayName: 'Synthetic Person', emailVerified: true }, onboarding: null });
    expect(active.allowedActions).toContain('customer.sessions');
    expect(Date.parse(active.session.absoluteExpiresAt) - h.now().getTime()).toBe(7 * DAY);
    expect(b.cookies.get('__Host-fd_session')).not.toBe(onboardingCookie);
    const user = await userByEmail(email);
    expect(user!.status).toBe('active');
    expect(await count('consent_records', 'user_id = ?', user!.id)).toBe(2);
    expect(await count('consent_records', "user_id = ? AND document = 'terms' AND action = 'accepted' AND version = ?", user!.id, TERMS)).toBe(1);
    expect(await count('consent_records', "user_id = ? AND document = 'privacy' AND action = 'acknowledged' AND version = ?", user!.id, PRIVACY)).toBe(1);
    expect(await count('security_events', "user_id = ? AND event IN ('user.activated','consent.recorded','session.rotated','session.issued')", user!.id)).toBe(4);
  });

  it('rejects activation without proof, without a session and from an anonymous context', async () => {
    const h = await authHarness();
    const email = syntheticEmail('unverified');
    const b = await h.browser();
    await h.register(b, email);
    expect(await userByEmail(email)).toBeNull();
    const res = await h.complete(b);
    expect(res.status).toBe(401);
    expect((await json(res)).error.type).toBe('unauthenticated');
    expect(await count('consent_records')).toBe(await count('consent_records', "method = 'signup'"));
  });

  it('requires the initiating browser: another browser, a scanner or a missing binding cannot use the proof', async () => {
    const h = await authHarness();
    const email = syntheticEmail('binding');
    const owner = await h.browser();
    await h.register(owner, email);
    const token = h.tokenOf(h.inbox(email)[0]!);
    const other = await h.browser();
    expect((await h.verify(other, token)).status).toBe(400);
    const scanner = { cookies: new Map<string, string>(), csrf: null, ip: freshIp() };
    expect((await h.request(scanner, 'POST', '/verify-email', { body: { token } })).status).toBe(419);
    for (const method of ['GET', 'HEAD']) {
      expect((await h.request(scanner, method, '/verify-email?token=' + token)).status).toBe(404);
    }
    expect(await userByEmail(email)).toBeNull();
    expect((await h.verify(owner, token)).status).toBe(200);
  });

  it('answers registration identically for new, onboarding and existing addresses and sends no mail before the response', async () => {
    const h = await authHarness();
    const existing = (await h.customer()).email;
    const pendingOnboarding = (await h.onboarding()).email;
    const fresh = syntheticEmail('fresh');
    const shapes: string[] = [];
    for (const email of [fresh, existing, pendingOnboarding]) {
      const b = await h.browser();
      const outbox = h.mailer.size;
      const res = await h.request(b, 'POST', '/register', { body: { email, turnstileToken: h.challenge('register') } });
      expect(h.mailer.size).toBe(outbox); // work runs only after the neutral response
      expect(h.pending()).toBe(1); // the same deferred work is scheduled for every address state
      const headers = [...res.headers].filter(([k]) => !['x-request-id', 'set-cookie'].includes(k)).map(([k, v]) => `${k}:${v}`).sort().join('|');
      shapes.push(`${res.status}|${await res.text()}|${headers}|${res.headers.getSetCookie().length}`);
      await h.flush();
    }
    expect(new Set(shapes).size).toBe(1);
    expect(h.inbox(existing)).toHaveLength(0);
    expect(h.inbox(pendingOnboarding)).toHaveLength(0);
    expect(h.inbox(fresh)).toHaveLength(1);
  });

  it('prevents pre-hijacking: a stranger cannot cancel a fresh claim, cannot use the proof and only delays recovery boundedly', async () => {
    const h = await authHarness();
    const email = syntheticEmail('victim');
    const attacker = await h.browser();
    const victim = await h.browser();
    // Attacker occupies the slot first. The proof goes to the victim's mailbox, bound to the attacker browser.
    await h.register(attacker, email);
    const attackerProof = h.tokenOf(h.inbox(email)[0]!);
    // Within the hold the victim's request is neutral and changes nothing.
    await h.register(victim, email);
    expect(h.inbox(email)).toHaveLength(0);
    // The victim's browser cannot use the attacker-bound proof, and the attacker never sees it.
    expect((await h.verify(victim, attackerProof)).status).toBe(400);
    // A stranger cannot cancel a live proof, even after the old hold.
    h.tick(10 * MIN);
    await h.register(victim, email);
    expect(h.inbox(email)).toHaveLength(0);
    h.tick(20 * MIN); // a new claimant can recover only after expiry
    await h.register(victim, email);
    const victimProof = h.tokenOf(h.inbox(email)[0]!);
    // A stranger cannot cancel the victim's fresh proof during its hold either.
    h.tick(MIN);
    await h.register(attacker, email);
    expect(h.inbox(email)).toHaveLength(0);
    expect((await h.verify(attacker, attackerProof)).status).toBe(400); // expired
    expect((await h.verify(victim, victimProof)).status).toBe(200);
    // The attacker cannot complete the victim's profile or consent.
    expect((await h.complete(attacker)).status).toBe(401);
    expect((await h.complete(victim)).status).toBe(200);
    expect(await count('consent_records', 'user_id = ?', (await userByEmail(email))!.id)).toBe(2);
  });

  it('creates exactly one account and one session from concurrent proof submissions', async () => {
    const h = await authHarness();
    const email = syntheticEmail('race');
    const b = await h.browser();
    await h.register(b, email);
    const token = h.tokenOf(h.inbox(email)[0]!);
    const results = await Promise.all(Array.from({ length: 6 }, () => h.request(b, 'POST', '/verify-email', { body: { token } })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 400, 400, 400, 400, 400]);
    const user = await userByEmail(email);
    expect(await count('sessions', 'user_id = ?', user!.id)).toBe(1);
    expect(await count('auth_operations', "kind = 'auth_token.consume' AND actor_user_id IS NULL AND target_id IN (SELECT id FROM auth_tokens WHERE target_email = ?)", email)).toBe(1);
  });

  it('rejects replayed, expired and malformed proofs uniformly', async () => {
    const h = await authHarness();
    const email = syntheticEmail('replay');
    const b = await h.browser();
    await h.register(b, email);
    const token = h.tokenOf(h.inbox(email)[0]!);
    expect((await h.verify(b, token)).status).toBe(200);
    const again = await h.browser();
    again.cookies.set('__Host-fd_bind', b.cookies.get('__Host-fd_bind')!);
    await h.refresh(again);
    const replay = await h.verify(again, token);
    expect(replay.status).toBe(400);
    const late = syntheticEmail('late');
    const c = await h.browser();
    await h.register(c, late);
    const lateToken = h.tokenOf(h.inbox(late)[0]!);
    h.tick(30 * MIN);
    await h.refresh(c);
    const expired = await h.verify(c, lateToken);
    const malformed = await h.verify(c, 'x'.repeat(43));
    for (const res of [replay, expired, malformed]) {
      expect(res.status).toBe(400);
      expect((await json(res)).error).toMatchObject({ code: 400, type: 'invalid_or_expired_token' });
    }
  });

  it('lets the mailbox owner restart after an abandoned onboarding session and keeps a live one reserved', async () => {
    const h = await authHarness();
    const { browser, email } = await h.onboarding();
    await h.register(await h.browser(), email);
    expect(h.inbox(email)).toHaveLength(0); // live onboarding still reserves the address
    const firstId = (await userByEmail(email))!.id;
    h.tick(16 * MIN); // restricted idle limit passed
    expect((await h.refresh(browser)).state).toBe('anonymous');
    const fresh = await h.browser();
    await h.register(fresh, email);
    const [mail] = h.inbox(email);
    expect(mail).toBeDefined();
    expect((await userByEmail(email))!.id).toBe(firstId); // a send request cannot delete the prior claimant
    expect((await h.verify(fresh, h.tokenOf(mail!))).status).toBe(200);
    expect((await userByEmail(email))!.id).not.toBe(firstId);
    expect(await count('users', 'id = ?', firstId)).toBe(0);
  });
});

describe('passwordless login (magic link)', () => {
  it('signs in with a browser-bound single-use link and answers identically for every address state', async () => {
    const h = await authHarness();
    const { email } = await h.customer();
    const onboardingEmail = (await h.onboarding()).email;
    const unknown = syntheticEmail('unknown');
    const bodies = new Set<string>();
    const browsers = new Map<string, Awaited<ReturnType<typeof h.browser>>>();
    for (const target of [email, onboardingEmail, unknown]) {
      const b = await h.browser();
      browsers.set(target, b);
      const outbox = h.mailer.size;
      const res = await h.request(b, 'POST', '/magic-link', { body: { email: target, turnstileToken: h.challenge('magic_link') } });
      bodies.add(`${res.status}|${await res.text()}`);
      expect(h.mailer.size).toBe(outbox);
      expect(h.pending()).toBe(1);
      await h.flush();
    }
    expect([...bodies]).toEqual(['202|{"data":{"status":"check_email"}}']);
    expect(h.inbox(onboardingEmail)).toHaveLength(0);
    expect(h.inbox(unknown)).toHaveLength(0);
    const b = browsers.get(email)!;
    const [mail, extra] = h.inbox(email);
    expect(extra).toBeUndefined();
    expect(mail!.link).toMatch(/^http:\/\/localhost:8787\/auth\/sign-in#token=/);
    const res = await h.consume(b, h.tokenOf(mail!), '/account/orders?tab=1');
    expect(res.status).toBe(200);
    expect((await json(res)).data).toMatchObject({ state: 'active', next: '/account/orders?tab=1' });
    expect((await h.consume(b, h.tokenOf(mail!))).status).toBe(419); // signed in: no anonymous CSRF
    const sameBrowser = { cookies: new Map([['__Host-fd_bind', b.cookies.get('__Host-fd_bind')!]]), csrf: null, ip: b.ip };
    await h.refresh(sameBrowser);
    expect((await h.consume(sameBrowser, h.tokenOf(mail!))).status).toBe(400); // replay
  });

  it('issues exactly one session for concurrent consumption of one login proof', async () => {
    const h = await authHarness();
    const { email } = await h.customer();
    const b = await h.browser();
    await h.requestLink(b, email);
    const token = h.tokenOf(h.inbox(email)[0]!);
    const user = await userByEmail(email);
    const before = await count('sessions', 'user_id = ?', user!.id);
    const results = await Promise.all(Array.from({ length: 6 }, () => h.request(b, 'POST', '/magic-link/consume', { body: { token } })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(await count('sessions', 'user_id = ?', user!.id)).toBe(before + 1);
  });

  it('expires login links after 15 minutes, supersedes older links from the same browser and refuses other browsers', async () => {
    const h = await authHarness();
    const { email } = await h.customer();
    const b = await h.browser();
    await h.requestLink(b, email);
    const first = h.tokenOf(h.inbox(email)[0]!);
    await h.requestLink(b, email);
    const second = h.tokenOf(h.inbox(email)[0]!);
    expect((await h.consume(b, first)).status).toBe(400);
    expect((await h.consume(await h.browser(), second)).status).toBe(400);
    h.tick(15 * MIN);
    await h.refresh(b);
    expect((await h.consume(b, second)).status).toBe(400);
  });

  it('never lets a stranger cancel a fresh login link and allows bounded recovery', async () => {
    const h = await authHarness();
    const { email } = await h.customer();
    const owner = await h.browser();
    await h.requestLink(owner, email);
    const token = h.tokenOf(h.inbox(email)[0]!);
    await h.requestLink(await h.browser(), email);
    expect(h.inbox(email)).toHaveLength(0);
    expect((await h.consume(owner, token)).status).toBe(200);
  });

  it('protects against session fixation: a planted cookie is never adopted', async () => {
    const h = await authHarness();
    const { email } = await h.customer();
    const b = await h.browser();
    const planted = 'B'.repeat(43);
    b.cookies.set('__Host-fd_session', planted);
    await h.requestLink(b, email);
    await h.refresh(b);
    const res = await h.consume(b, h.tokenOf(h.inbox(email)[0]!));
    expect(res.status).toBe(200);
    const issued = b.cookies.get('__Host-fd_session')!;
    expect(issued).not.toBe(planted);
    expect(await count('sessions', 'token_hash = ?', (await tokenDigest(planted))!)).toBe(0);
    expect(await count('sessions', 'token_hash = ?', (await tokenDigest(issued))!)).toBe(1);
  });

  it('safe redirects: next is always an internal path', async () => {
    const h = await authHarness();
    const { email } = await h.customer();
    for (const target of ['https://attacker.example/', '//attacker.example', '/\\attacker.example', '/%2F%2Fattacker.example', 'javascript:alert(1)', '/auth/sign-in', '/api/v2/auth/logout']) {
      const b = await h.browser();
      await h.requestLink(b, email);
      const res = await h.consume(b, h.tokenOf(h.inbox(email)[0]!), target);
      expect((await json(res)).data.next, target).toBe('/account');
    }
  });

  it('stops issuing and honouring proofs for a suspended account without revealing it', async () => {
    const h = await authHarness();
    const { email, browser } = await h.customer();
    const b = await h.browser();
    await h.requestLink(b, email);
    const pending = h.tokenOf(h.inbox(email)[0]!);
    await db.prepare("UPDATE users SET status = 'suspended', updated_at = ? WHERE email = ?").bind(iso(h.now()), email).run();
    expect((await h.refresh(browser)).state).toBe('anonymous');
    expect((await h.consume(b, pending)).status).toBe(400);
    const res = await h.requestLink(await h.browser(), email);
    expect(res.status).toBe(202);
    expect(h.inbox(email)).toHaveLength(0);
  });
});

describe('sessions: expiry, rotation, revocation and logout-all (AUTH-3, R4)', () => {
  it('rotates on activation and denies the old onboarding cookie and its CSRF token', async () => {
    const h = await authHarness();
    const { browser } = await h.onboarding();
    const oldCookie = browser.cookies.get('__Host-fd_session')!;
    const oldCsrf = browser.csrf;
    expect((await h.complete(browser)).status).toBe(200);
    const stale = { cookies: new Map(browser.cookies).set('__Host-fd_session', oldCookie), csrf: oldCsrf, ip: browser.ip };
    expect((await h.request(stale, 'POST', '/logout')).status).toBe(401);
    expect((await h.request(browser, 'POST', '/logout', { csrf: oldCsrf })).status).toBe(419);
  });

  it('enforces idle and absolute expiry for full and restricted sessions', async () => {
    const h = await authHarness();
    const { browser } = await h.customer();
    for (let day = 0; day < 6; day++) {
      h.tick(DAY - MIN);
      expect((await h.refresh(browser)).state).toBe('active');
    }
    h.tick(DAY);
    expect((await h.refresh(browser)).state).toBe('anonymous'); // absolute 7 days despite activity
    const idle = (await h.customer()).browser;
    h.tick(DAY);
    expect((await h.refresh(idle)).state).toBe('anonymous');
    const restricted = (await h.onboarding()).browser;
    h.tick(15 * MIN);
    expect((await h.refresh(restricted)).state).toBe('anonymous');
  });

  it('logout revokes immediately and clears the cookie; a second logout is unauthenticated', async () => {
    const h = await authHarness();
    const { browser } = await h.customer();
    const cookie = browser.cookies.get('__Host-fd_session')!;
    const res = await h.request(browser, 'POST', '/logout');
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(res.headers.getSetCookie()).toEqual(['__Host-fd_session=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0']);
    expect(await count('sessions', "token_hash = ? AND revoke_reason = 'logout'", (await tokenDigest(cookie))!)).toBe(1);
    browser.cookies.set('__Host-fd_session', cookie);
    expect((await h.request(browser, 'POST', '/logout')).status).toBe(401);
  });

  it('logout-all ends every session and pending proof of the bearer only, ignoring any supplied account', async () => {
    const h = await authHarness();
    const a = await h.customer();
    const second = await h.signIn(a.email);
    const pendingBrowser = await h.browser();
    await h.requestLink(pendingBrowser, a.email);
    const pendingProof = h.tokenOf(h.inbox(a.email)[0]!);
    const b = await h.customer();
    const res = await h.request(a.browser, 'POST', '/logout-all', { body: { userId: (await userByEmail(b.email))!.id } });
    expect(res.status).toBe(204);
    expect((await h.refresh(a.browser)).state).toBe('anonymous');
    expect((await h.refresh(second)).state).toBe('anonymous');
    expect((await h.consume(pendingBrowser, pendingProof)).status).toBe(400);
    expect((await h.refresh(b.browser)).state).toBe('active');
    expect((await userByEmail(a.email))!.v).toBe(2);
    expect((await userByEmail(b.email))!.v).toBe(1);
  });

  it('restricts onboarding sessions to their listed actions and full sessions away from onboarding', async () => {
    const h = await authHarness();
    const { browser } = await h.onboarding();
    const denied = await h.request(browser, 'POST', '/logout-all');
    expect(denied.status).toBe(403);
    expect((await json(denied)).error.type).toBe('forbidden');
    expect((await h.complete(browser)).status).toBe(200);
    expect((await h.complete(browser)).status).toBe(403);
  });

  it('gives one winner when the same onboarding session completes twice concurrently', async () => {
    const h = await authHarness();
    const { browser, email } = await h.onboarding();
    const body = { displayName: 'Racer', acceptTerms: true, termsVersion: TERMS, acknowledgePrivacy: true, privacyVersion: PRIVACY };
    const results = await Promise.all(Array.from({ length: 4 }, () => h.request(browser, 'POST', '/onboarding/complete', { body })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    const id = (await userByEmail(email))!.id;
    expect(await count('consent_records', 'user_id = ?', id)).toBe(2);
    expect(await count('sessions', "user_id = ? AND state = 'active'", id)).toBe(1);
  });
});

describe('CSRF, Origin and request contract (R7, R11)', () => {
  it('rejects missing, wrong, foreign-context and rotated tokens and every bad Origin with 419', async () => {
    const h = await authHarness();
    const b = await h.browser();
    const other = await h.browser();
    const body = { email: syntheticEmail('csrf'), turnstileToken: h.challenge('register') };
    const attempts = [
      h.request(b, 'POST', '/register', { body, csrf: null }),
      h.request(b, 'POST', '/register', { body, csrf: 'A'.repeat(43) }),
      h.request(b, 'POST', '/register', { body, csrf: other.csrf }),
      h.request(b, 'POST', '/register', { body, origin: null }),
      h.request(b, 'POST', '/register', { body, origin: 'null' }),
      h.request(b, 'POST', '/register', { body, origin: 'https://attacker.example' }),
      h.request(b, 'POST', '/register', { body, origin: 'http://localhost:8788' }),
      h.request(b, 'POST', '/register', { body, headers: { 'Sec-Fetch-Site': 'cross-site' } }),
      h.request(b, 'POST', '/register', { body, url: 'http://127.0.0.1:8787' }),
      h.request(b, 'POST', '/register', { rawBody: 'email=x', contentType: 'application/x-www-form-urlencoded', csrf: null }),
    ];
    for (const res of await Promise.all(attempts)) {
      expect(res.status).toBe(419);
      expect((await json(res)).error).toMatchObject({ code: 419, type: 'csrf_failed' });
    }
    expect(await h.flush()).toBeUndefined();
    expect(h.mailer.size).toBe(0);
  });

  it('binds anonymous flows to the browser and session flows to the session', async () => {
    const h = await authHarness();
    const { browser } = await h.customer();
    const anonymousCsrf = (await h.browser()).csrf;
    expect((await h.request(browser, 'POST', '/logout', { csrf: anonymousCsrf })).status).toBe(419);
    const res = await h.request(browser, 'POST', '/magic-link', { body: { email: syntheticEmail(), turnstileToken: h.challenge('magic_link') } });
    expect(res.status).toBe(419); // a signed-in browser holds session CSRF, not the pre-auth one
  });

  it('validates content type, size, JSON and strict schemas', async () => {
    const h = await authHarness();
    const b = await h.browser();
    const text = await h.request(b, 'POST', '/register', { rawBody: '{}', contentType: 'text/plain' });
    expect(text.status).toBe(415);
    const big = await h.request(b, 'POST', '/register', { rawBody: JSON.stringify({ email: 'a'.repeat(5000) }) });
    expect(big.status).toBe(413);
    const broken = await h.request(b, 'POST', '/register', { rawBody: '{"email":' });
    expect(broken.status).toBe(400);
    const extra = await h.request(b, 'POST', '/register', { body: { email: syntheticEmail(), turnstileToken: 'x', role: 'admin' } });
    expect(extra.status).toBe(422);
    const bad = await h.request(b, 'POST', '/register', { body: { email: 'not-an-address', turnstileToken: h.challenge('register') } });
    expect((await json(bad)).error).toMatchObject({ code: 422, type: 'validation_failed', fields: { email: 'Enter a valid email address' } });
  });
});

describe('Turnstile and abuse limits (R8, OD-15 test thresholds)', () => {
  it('fails closed on missing, wrong-host, stale, duplicate, malformed, unavailable and replayed challenges', async () => {
    const h = await authHarness();
    const email = syntheticEmail('challenge');
    for (const token of ['nope', 'host:register', 'old:register', 'ok:magic_link', 'dup', 'garbage', 'throw']) {
      const res = await h.request(await h.browser(), 'POST', '/register', { body: { email, turnstileToken: token } });
      expect(res.status, token).toBe(403);
      expect((await json(res)).error.type).toBe('turnstile_failed');
    }
    const token = h.challenge('register');
    expect((await h.register(await h.browser(), email, token)).status).toBe(202);
    expect((await h.register(await h.browser(), email, token)).status).toBe(403); // replay of an accepted token
    h.tick(9 * MIN);
    expect((await h.register(await h.browser(), syntheticEmail(), token)).status).toBe(403);
    expect(h.inbox(email)).toHaveLength(1);
  });

  it('times out a hanging challenge provider and fails closed', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const h = await authHarness();
      const b = await h.browser();
      const pending = h.request(b, 'POST', '/register', { body: { email: syntheticEmail(), turnstileToken: 'hang' } });
      await vi.advanceTimersByTimeAsync(5_000);
      expect((await pending).status).toBe(403);
    } finally {
      vi.useRealTimers();
    }
  });

  it('limits per source network: IPv6 rotation within a /64 and mapped IPv4 aliases share a bucket', async () => {
    const h = await authHarness({ limits: { ...TEST_LIMITS, source: { windowSeconds: 60, cap: 2 } } });
    const try6 = async (ip: string) => h.request({ ...(await h.browser()), ip }, 'POST', '/register', { body: { email: syntheticEmail(), turnstileToken: h.challenge('register') } });
    expect((await try6('2001:db8:aa::1')).status).toBe(202);
    expect((await try6('2001:db8:aa::ffff')).status).toBe(202);
    const blocked = await try6('2001:db8:aa:0:1234::9');
    expect(blocked.status).toBe(429);
    expect((await json(blocked)).error.type).toBe('rate_limited');
    expect((await try6('192.0.2.7')).status).toBe(202);
    expect((await try6('::ffff:192.0.2.7')).status).toBe(202);
    expect((await try6('::ffff:c000:207')).status).toBe(429);
    await h.flush();
  });

  it('applies a global per-action ceiling across sources and rejects before challenge or mail work', async () => {
    const h = await authHarness({ limits: { ...TEST_LIMITS, action: { windowSeconds: 60, cap: 3, coverAdjacent: true } } });
    const statuses = [];
    for (let i = 0; i < 5; i++) statuses.push((await h.requestLink(await h.browser(), syntheticEmail(), 'nope')).status);
    expect(statuses).toEqual([403, 403, 403, 429, 429]);
    h.tick(60_000); // paired windows: the next window still carries the charge (no boundary burst)
    expect((await h.requestLink(await h.browser(), syntheticEmail(), 'nope')).status).toBe(429);
  });

  it('silently bounds mail per address and globally while answering 202', async () => {
    const h = await authHarness({ limits: { ...TEST_LIMITS, emailTarget: [{ windowSeconds: 3600, cap: 2 }], mail: [{ windowSeconds: 86_400, cap: 3 }] } });
    const { email } = await h.customer(); // uses 1 address + 1 mail
    for (let i = 0; i < 3; i++) {
      const res = await h.requestLink(await h.browser(), email);
      expect(res.status).toBe(202);
    }
    expect(h.inbox(email)).toHaveLength(1); // cap 2 per address including the signup mail
    const others = [syntheticEmail(), syntheticEmail(), syntheticEmail()];
    for (const other of others) expect((await h.register(await h.browser(), other)).status).toBe(202);
    // Charged so far: signup + one link. A denied per-address attempt rolls back its mail charge.
    expect(others.flatMap((o) => h.inbox(o))).toHaveLength(1); // global mail cap 3 reached, still 202
  });

  it('limits authenticated writes per account', async () => {
    const h = await authHarness({ limits: { ...TEST_LIMITS, account: { windowSeconds: 60, cap: 0 } } });
    const res = await h.request((await h.onboarding()).browser, 'POST', '/onboarding/complete', {
      body: { displayName: 'X', acceptTerms: true, termsVersion: TERMS, acknowledgePrivacy: true, privacyVersion: PRIVACY },
    });
    expect(res.status).toBe(429);
  });
});

describe('disabled methods and environment isolation', () => {
  it('serves no identity endpoint from the default app (no runtime is constructed)', async () => {
    const app = createApp();
    for (const [method, path] of [['GET', '/session'], ['POST', '/register'], ['POST', '/magic-link'], ['POST', '/logout'], ['POST', '/onboarding/complete']] as const) {
      const res = await app.request(ORIGIN + '/api/v2/auth' + path, { method, headers: { Origin: ORIGIN } }, env);
      expect(res.status, path).toBe(404);
      expect(res.headers.get('set-cookie')).toBeNull();
      expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    }
  });

  it('returns 404 for disabled signup and magic links, and has no provider routes', async () => {
    const h = await authHarness({ features: { signup: false, magicLink: false } });
    const b = await h.browser();
    for (const path of ['/register', '/verify-email', '/magic-link', '/magic-link/consume', '/google/start', '/discord/callback']) {
      const res = await h.request(b, 'POST', path, { body: { email: syntheticEmail(), turnstileToken: 'x' } });
      expect(res.status, path).toBe(404);
    }
    expect((await h.request(b, 'GET', '/google/start')).status).toBe(404);
    expect(h.mailer.size).toBe(0);
  });

  it('refuses a runtime outside development or with a mismatched origin', async () => {
    for (const mutate of [
      (rt: any) => ({ ...rt, origin: 'http://localhost:8788' }),
      (rt: any) => ({ ...rt, origin: 'https://fivemdepot.com' }),
      (rt: any) => ({ ...rt, environment: 'production' }),
      () => null,
    ]) {
      const h = await authHarness({ runtime: mutate });
      expect((await h.request(null, 'GET', '/session')).status).toBe(404);
    }
  });

  it('keeps development-only identity adapters out of app middleware and catalogue routes', () => {
    // After 15B wiring, index.ts intentionally imports hosted identity modules. This test verifies
    // that app.ts and the catalogue routes remain free of identity code, and that index.ts itself
    // imports only hosted (not development-only) adapters.
    const appAndRoutes = import.meta.glob(['../../src/app.ts', '../../src/routes/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    for (const [file, text] of Object.entries(appAndRoutes)) expect(text, file).not.toMatch(/identity\/|IdentityRuntime/);
    const entryPoint = import.meta.glob(['../../src/index.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    for (const [file, text] of Object.entries(entryPoint)) {
      expect(text, file).not.toMatch(/createCaptureMailer|createMockTurnstile|resolveRuntime\b/);
    }
  });
});

describe('sensitive data (R6, R9)', () => {
  it('never exposes proofs, session tokens or addresses in responses, logs, telemetry or limit storage', async () => {
    const lines: string[] = [];
    for (const level of ['log', 'warn', 'error', 'info', 'debug'] as const) vi.spyOn(console, level).mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(' ')));
    const h = await authHarness();
    const email = syntheticEmail('secret');
    const b = await h.browser();
    const responses: string[] = [];
    const record = async (res: Response) => {
      responses.push(JSON.stringify([...res.headers].filter(([k]) => k !== 'set-cookie')) + (await res.clone().text()));
      return res;
    };
    await record(await h.register(b, email));
    const proof = h.tokenOf(h.inbox(email)[0]!);
    await record(await h.verify(b, proof));
    await record(await h.complete(b));
    const session = b.cookies.get('__Host-fd_session')!;
    await record(await h.request(b, 'GET', '/session'));
    await record(await h.request(b, 'POST', '/logout'));
    const tables = await db.batch(['auth_tokens', 'sessions', 'security_events', 'rate_limit_counters', 'auth_operations', 'consent_records'].map((t) => db.prepare(`SELECT * FROM ${t}`)));
    const stored = JSON.stringify(tables.map((t) => t.results));
    for (const secret of [proof, session, b.cookies.get('__Host-fd_bind')!]) {
      expect(responses.join('\n')).not.toContain(secret);
      expect(lines.join('\n')).not.toContain(secret);
      expect(stored).not.toContain(secret);
    }
    expect(responses.join('\n')).not.toContain(email);
    expect(lines.join('\n')).not.toContain(email);
    expect(lines.join('\n')).not.toContain(b.ip);
    const telemetry = JSON.stringify((await db.batch(['security_events', 'rate_limit_counters', 'consent_records'].map((t) => db.prepare(`SELECT * FROM ${t}`)))).map((t) => t.results));
    expect(telemetry).not.toContain(email);
    expect(telemetry).not.toContain('@');
    expect(telemetry).not.toContain(b.ip);
  });

  it('captures at most one message per proof and only for synthetic recipients and fragment links', async () => {
    const h = await authHarness();
    const message = { to: 'a@example.invalid', template: 'magic-link' as const, link: ORIGIN + '/auth/sign-in#token=' + 'C'.repeat(43), idempotencyKey: crypto.randomUUID() };
    expect(await h.mailer.send(message)).toBe('sent');
    expect(await h.mailer.send(message)).toBe('duplicate');
    for (const bad of [
      { ...message, idempotencyKey: crypto.randomUUID(), to: 'person@example.com' },
      { ...message, idempotencyKey: crypto.randomUUID(), link: ORIGIN + '/auth/sign-in?token=' + 'C'.repeat(43) },
      { ...message, idempotencyKey: crypto.randomUUID(), link: 'https://attacker.example/auth/sign-in#token=' + 'C'.repeat(43) },
      { ...message, idempotencyKey: crypto.randomUUID(), template: 'signup-verify' as const },
    ]) expect(await h.mailer.send(bad)).toBe('rejected');
    const email = syntheticEmail('once');
    const b = await h.browser();
    await h.register(b, email);
    expect(h.inbox(email)).toHaveLength(1);
  });
});

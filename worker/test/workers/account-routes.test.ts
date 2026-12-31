import { env } from 'cloudflare:workers';
import { syntheticIdentity } from './support/oauth-identity-fixtures';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { ACCOUNT_POLICY } from '../../src/domain/identity-policy';
import { lookupSession, revokeOwnSession, touchSession } from '../../src/lib/session-store';
import { authHarness, freshIp, ORIGIN, publishSyntheticConsent, TEST_LIMITS, type Browser } from './support/auth-harness';
import { count, DAY, db, HOUR, migrate, MIN, syntheticEmail } from './support/identity-fixtures';

// Phase 4G account API (test harness only, synthetic data, capture mail). Profile, identities,
// security events, sessions, notification preferences, action-specific reauthentication and export.
beforeAll(async () => {
  await migrate();
  await publishSyntheticConsent();
});

type H = Awaited<ReturnType<typeof authHarness>>;
const json = async (res: Response) => (await res.json()) as any;
const acct = (h: H, b: Browser | null, method: string, path: string, o: Parameters<H['request']>[3] = {}) =>
  h.request(b, method, path, { ...o, base: '/api/v2/account' });
const userId = async (email: string) => (await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id'))!;

/** Request, receive and confirm a grant for `action` in this browser and session. */
async function grant(h: H, b: Browser, email: string, action: 'export' | 'delete' | 'deletion_cancel') {
  const res = await acct(h, b, 'POST', '/reauth', { body: { action } });
  expect(res.status).toBe(202);
  await h.flush();
  const [mail] = h.inbox(email);
  expect(mail?.template).toBe('reauth-confirm');
  const confirmed = await acct(h, b, 'POST', '/reauth/confirm', { body: { token: h.tokenOf(mail!) } });
  expect(confirmed.status).toBe(200);
  expect((await json(confirmed)).data.action).toBe(action);
}

/** A second signed-in browser of the same account (pending proof mail is delivered and set aside first). */
async function secondBrowser(h: H, email: string) {
  await h.flush();
  h.inbox(email);
  return h.signIn(email);
}

/** Same session cookie, different (valid, canonical) browser binding: a copied cookie elsewhere. */
function otherBrowser(b: Browser): Browser {
  const clone: Browser = { cookies: new Map(b.cookies), csrf: b.csrf, ip: freshIp() };
  clone.cookies.set('__Host-fd_bind', 'Q'.repeat(42) + 'A');
  return clone;
}

/** Keep a session inside its 24 h idle window while the clock moves on. */
async function advance(h: H, b: Browser, ms: number) {
  for (let left = ms; left > 0; left -= Math.min(left, 12 * HOUR)) {
    h.tick(Math.min(left, 12 * HOUR));
    expect((await acct(h, b, 'GET', '/profile')).status).toBe(200);
  }
}

describe('boundaries on every account route', () => {
  const ROUTES: [string, string, unknown?][] = [
    ['GET', '/profile'], ['PATCH', '/profile', { displayName: 'X' }], ['GET', '/identities'], ['GET', '/security-events'],
    ['GET', '/sessions'], ['DELETE', '/sessions/' + crypto.randomUUID()], ['POST', '/sessions/revoke-others'],
    ['GET', '/notifications'], ['PATCH', '/notifications', { loginAlerts: false }], ['POST', '/reauth', { action: 'export' }],
    ['POST', '/reauth/inspect', { token: 'x'.repeat(43) }], ['POST', '/reauth/confirm', { token: 'x'.repeat(43) }], ['POST', '/export'], ['GET', '/deletion'], ['POST', '/deletion'],
    ['POST', '/deletion/cancel'],
  ];

  it('answers 401 without a session and 404 when the identity runtime is absent', async () => {
    const h = await authHarness();
    const anon = await h.browser();
    for (const [method, path, body] of ROUTES) {
      const res = await acct(h, anon, method, path, body === undefined ? {} : { body });
      expect([method, path, res.status]).toEqual([method, path, 401]);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    }
    const off = await authHarness({ runtime: () => null });
    const b = await off.browser().catch(() => ({ cookies: new Map(), csrf: null, ip: freshIp() }));
    expect((await acct(off, b, 'GET', '/profile')).status).toBe(404);
  });

  it('is not mounted in the shipping app (404, hardened, nothing written)', async () => {
    const app = createApp();
    for (const [method, path] of ROUTES) {
      const res = await app.request(ORIGIN + '/api/v2/account' + path, { method, headers: { Origin: ORIGIN } }, env);
      expect(res.status).toBe(404);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
    }
  });

  it('refuses onboarding sessions, bad CSRF, foreign Origin, cross-site reads and query strings', async () => {
    const h = await authHarness();
    const { browser: onboarding } = await h.onboarding();
    for (const [method, path, body] of ROUTES) {
      const res = await acct(h, onboarding, method, path, body === undefined ? {} : { body });
      expect([method, path, res.status]).toEqual([method, path, 403]);
      expect((await json(res)).error.type).toBe('forbidden');
    }

    const { browser: b } = await h.customer();
    for (const [method, path, body] of ROUTES.filter(([m]) => m !== 'GET')) {
      const o = body === undefined ? {} : { body };
      expect((await acct(h, b, method, path, { ...o, csrf: 'x'.repeat(43) })).status).toBe(419);
      expect((await acct(h, b, method, path, { ...o, csrf: null })).status).toBe(419);
      expect((await acct(h, b, method, path, { ...o, origin: 'https://attacker.example' })).status).toBe(419);
      expect((await acct(h, b, method, path, { ...o, origin: null })).status).toBe(419);
    }
    for (const [method, path] of ROUTES.filter(([m]) => m === 'GET')) {
      expect((await acct(h, b, method, path, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(419);
      expect((await acct(h, b, method, path, { origin: 'https://attacker.example' })).status).toBe(419);
      expect((await acct(h, b, method, path + '?x=1')).status).toBe(400);
    }
    expect((await acct(h, b, 'PUT', '/profile', { body: {} })).status).toBe(404);
    expect((await acct(h, b, 'PATCH', '/profile', { rawBody: 'displayName=x', contentType: 'application/x-www-form-urlencoded' })).status).toBe(415);
    expect((await acct(h, b, 'PATCH', '/profile', { body: { displayName: 'Ok', email: 'x@example.invalid' } })).status).toBe(422);
    expect((await acct(h, b, 'PATCH', '/profile', { rawBody: JSON.stringify({ displayName: 'x'.repeat(5000) }) })).status).toBe(413);
  });
});

describe('profile, identities and security events', () => {
  it('reads and renames the own profile with an audit event and initials source', async () => {
    const h = await authHarness();
    const { browser: b, email } = await h.customer();
    const profile = (await json(await acct(h, b, 'GET', '/profile'))).data;
    expect(Object.keys(profile).sort()).toEqual(['displayName', 'email', 'emailVerified', 'initialsSource', 'memberSince', 'providers', 'security']);
    expect(profile).toMatchObject({ displayName: 'Synthetic Person', initialsSource: 'Synthetic Person', email, emailVerified: true, providers: [] });
    expect(profile.security).toEqual({ activeSessions: 1, loginAlerts: true, currentMethod: 'email_link' });

    const renamed = await acct(h, b, 'PATCH', '/profile', { body: { displayName: '  Zoë   Example ' } });
    expect(renamed.status).toBe(200);
    expect((await json(renamed)).data).toEqual({ displayName: 'Zoë Example', initialsSource: 'Zoë Example' });
    for (const bad of ['', '   ', 'a'.repeat(51), 'bad\u0000name', 'rtl‮override']) {
      expect((await acct(h, b, 'PATCH', '/profile', { body: { displayName: bad } })).status).toBe(422);
    }
    const events = (await json(await acct(h, b, 'GET', '/security-events'))).data.events;
    expect(events[0]).toEqual({ event: 'profile.updated', outcome: 'success', method: 'email_link', details: { field: 'display_name' }, at: expect.any(String) });
    expect((await acct(h, b, 'GET', '/profile')).status).toBe(200);
    expect(await db.prepare('SELECT display_name FROM users WHERE email = ?').bind(email).first('display_name')).toBe('Zoë Example');
  });

  it('rate limits renames per account', async () => {
    const h = await authHarness({ limits: { ...TEST_LIMITS, account: { windowSeconds: 60, cap: 2 } } });
    const { browser: b } = await h.customer();
    h.tick(MIN);
    expect((await acct(h, b, 'PATCH', '/profile', { body: { displayName: 'One' } })).status).toBe(200);
    expect((await acct(h, b, 'PATCH', '/profile', { body: { displayName: 'Two' } })).status).toBe(200);
    expect((await acct(h, b, 'PATCH', '/profile', { body: { displayName: 'Three' } })).status).toBe(429);
  });

  it('lists read-only identities and keeps linking and unlinking disabled', async () => {
    const h = await authHarness();
    const { browser: b, email } = await h.customer();
    const id = await userId(email);
    const linkedAt = h.now();
    await syntheticIdentity(id, 'google', 'synthetic-sub', linkedAt);
    const body = (await json(await acct(h, b, 'GET', '/identities'))).data;
    expect(body).toEqual({
      identities: [{ provider: 'google', linkedAt: linkedAt.toISOString(), canUnlink: false, reason: 'unlinking_disabled' }],
      linking: { available: false, reason: 'linking_disabled' },
    });
    expect(JSON.stringify(body)).not.toContain('synthetic-sub');
    expect((await acct(h, b, 'DELETE', '/identities/google')).status).toBe(404);
    expect((await acct(h, b, 'POST', '/email', { body: { newEmail: syntheticEmail() } })).status).toBe(404);
  });

  it('shows at most the last 50 own events without ids or other accounts', async () => {
    const h = await authHarness();
    const a = await h.customer();
    const other = await h.customer();
    for (let i = 0; i < 55; i++) await acct(h, a.browser, 'PATCH', '/profile', { body: { displayName: 'Name ' + i } });
    await acct(h, other.browser, 'PATCH', '/profile', { body: { displayName: 'Other' } });
    const events = (await json(await acct(h, a.browser, 'GET', '/security-events'))).data.events as any[];
    expect(events).toHaveLength(ACCOUNT_POLICY.securityEventsShown);
    const ownTotal = await count('security_events', 'user_id = ?', await userId(a.email));
    expect(ownTotal).toBeGreaterThan(50);
    for (const e of events) expect(Object.keys(e).sort()).toEqual(['at', 'details', 'event', 'method', 'outcome']);
    expect(JSON.stringify(events)).not.toMatch(/[a-f0-9]{8}-[a-f0-9]{4}-/);
    expect(events.every((e) => e.event === 'profile.updated')).toBe(true);
  });
});

describe('session inventory and revocation', () => {
  it('lists own live sessions with the current flag and both expiries, never token data', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    const b = await secondBrowser(h, email);
    const other = await h.customer();
    const list = (await json(await acct(h, a, 'GET', '/sessions'))).data.sessions as any[];
    expect(list).toHaveLength(2);
    for (const s of list) {
      expect(Object.keys(s).sort()).toEqual(['absoluteExpiresAt', 'createdAt', 'current', 'id', 'idleExpiresAt', 'lastSeenAt', 'method']);
      expect(Date.parse(s.idleExpiresAt)).toBeLessThanOrEqual(Date.parse(s.absoluteExpiresAt));
    }
    expect(list.filter((s) => s.current)).toHaveLength(1);
    const fromB = (await json(await acct(h, b, 'GET', '/sessions'))).data.sessions as any[];
    expect(fromB.find((s) => s.current).id).not.toBe(list.find((s) => s.current).id);
    const raw = JSON.stringify(list);
    const hashes = (await db.prepare('SELECT token_hash FROM sessions').all<{ token_hash: string }>()).results;
    for (const { token_hash } of hashes) expect(raw).not.toContain(token_hash);
    const otherIds = (await json(await acct(h, other.browser, 'GET', '/sessions'))).data.sessions.map((s: any) => s.id);
    for (const id of otherIds) expect(raw).not.toContain(id);
  });

  it('revokes one session immediately, clears the cookie for the current one and hides other accounts', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    const b = await secondBrowser(h, email);
    const victim = await h.customer();
    const victimId = (await json(await acct(h, victim.browser, 'GET', '/sessions'))).data.sessions[0].id;
    expect((await acct(h, a, 'DELETE', '/sessions/' + victimId)).status).toBe(404);
    expect((await acct(h, a, 'DELETE', '/sessions/not-a-uuid')).status).toBe(404);
    expect((await acct(h, victim.browser, 'GET', '/profile')).status).toBe(200);

    const bId = (await json(await acct(h, b, 'GET', '/sessions'))).data.sessions.find((s: any) => s.current).id;
    const res = await acct(h, a, 'DELETE', '/sessions/' + bId);
    expect(res.status).toBe(204);
    expect(res.headers.getSetCookie()).toEqual([]);
    expect((await acct(h, b, 'GET', '/profile')).status).toBe(401);
    expect((await acct(h, a, 'DELETE', '/sessions/' + bId)).status).toBe(404);
    expect(await db.prepare('SELECT revoke_reason FROM sessions WHERE id = ?').bind(bId).first('revoke_reason')).toBe('user_revoked');

    const aId = (await json(await acct(h, a, 'GET', '/sessions'))).data.sessions[0].id;
    const self = await acct(h, a, 'DELETE', '/sessions/' + aId);
    expect(self.status).toBe(204);
    expect(self.headers.getSetCookie()[0]).toMatch(/^__Host-fd_session=; .*Max-Age=0$/);
    expect((await h.request(a, 'GET', '/session').then(json)).data.state).toBe('anonymous');
  });

  it('revokes every other session and keeps the current one; logout-all ends all of them', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    const b = await secondBrowser(h, email);
    const c = await secondBrowser(h, email);
    const res = await acct(h, a, 'POST', '/sessions/revoke-others');
    expect((await json(res)).data).toEqual({ revoked: 2 });
    for (const x of [b, c]) expect((await acct(h, x, 'GET', '/sessions')).status).toBe(401);
    expect((await json(await acct(h, a, 'GET', '/sessions'))).data.sessions).toHaveLength(1);
    expect((await json(await acct(h, a, 'POST', '/sessions/revoke-others'))).data).toEqual({ revoked: 0 });
    expect((await acct(h, a, 'POST', '/sessions/revoke-others', { body: { all: true } })).status).toBe(422);

    const d = await secondBrowser(h, email);
    expect((await h.request(d, 'POST', '/logout-all')).status).toBe(204);
    for (const x of [a, d]) expect((await acct(h, x, 'GET', '/profile')).status).toBe(401);
  });

  it('never revives a revoked session when a touch races the revocation', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    const token = a.cookies.get('__Host-fd_session')!;
    const id = await userId(email);
    h.tick(10 * MIN);
    const session = (await lookupSession(db, token, h.now()))!;
    const [touched, revoked] = await Promise.all([
      touchSession(db, session, h.now()),
      revokeOwnSession(db, { sessionId: session.sessionId, userId: id }, h.now()),
    ]);
    expect(revoked.ok).toBe(true);
    expect(typeof touched).toBe('boolean');
    expect(await lookupSession(db, token, h.now())).toBeNull();
    expect(await touchSession(db, session, new Date(h.now().getTime() + 10 * MIN))).toBe(false);
    await expect(db.prepare('UPDATE sessions SET revoked_at = NULL, revoke_reason = NULL WHERE id = ?').bind(session.sessionId).run())
      .rejects.toThrow(/session_immutable/);
  });

  it('enforces expiry on the inventory and on revocation', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    const b = await secondBrowser(h, email);
    const bId = (await json(await acct(h, b, 'GET', '/sessions'))).data.sessions.find((s: any) => s.current).id;
    h.tick(23 * HOUR);
    expect((await acct(h, a, 'GET', '/sessions')).status).toBe(200); // touches a only
    h.tick(2 * HOUR);
    const list = (await json(await acct(h, a, 'GET', '/sessions'))).data.sessions as any[];
    expect(list.map((s) => s.id)).not.toContain(bId);
    expect((await acct(h, a, 'DELETE', '/sessions/' + bId)).status).toBe(404);
    h.tick(7 * DAY);
    expect((await acct(h, a, 'GET', '/sessions')).status).toBe(401);
  });
});

describe('AUTH-8: account status changes apply on the next request', () => {
  it.each(['suspended', 'banned'] as const)('refuses every account route once the user is %s', async (status) => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    expect((await acct(h, a, 'GET', '/profile')).status).toBe(200);
    h.tick(MIN);
    await db.prepare('UPDATE users SET status = ?, updated_at = ? WHERE email = ?').bind(status, h.now().toISOString(), email).run();
    for (const [method, path, body] of [['GET', '/profile'], ['GET', '/sessions'], ['POST', '/reauth', { action: 'export' }], ['POST', '/export']] as const) {
      expect((await acct(h, a, method, path, body === undefined ? {} : { body })).status).toBe(401);
    }
  });
});

describe('notification preferences and login alerts (OQ4)', () => {
  it('defaults login alerts on, honours the opt-out and keeps security notices locked', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    expect((await json(await acct(h, a, 'GET', '/notifications'))).data).toEqual({
      loginAlerts: { enabled: true, locked: false }, securityNotices: { enabled: true, locked: true },
    });
    h.notices(email);
    await secondBrowser(h, email);
    await h.flush();
    expect(h.notices(email).map((m) => m.template)).toEqual(['new-sign-in']);

    const off = await acct(h, a, 'PATCH', '/notifications', { body: { loginAlerts: false } });
    expect((await json(off)).data.loginAlerts).toEqual({ enabled: false, locked: false });
    for (const body of [{ securityNotices: false }, { loginAlerts: false, securityNotices: false }, { loginAlerts: 'no' }, {}]) {
      expect((await acct(h, a, 'PATCH', '/notifications', { body })).status).toBe(422);
    }
    await secondBrowser(h, email);
    await h.flush();
    expect(h.notices(email)).toEqual([]);
    expect(await count('mail_deliveries', "template = 'new-sign-in' AND user_id = ?", await userId(email))).toBe(1);

    expect((await json(await acct(h, a, 'PATCH', '/notifications', { body: { loginAlerts: true } }))).data.loginAlerts.enabled).toBe(true);
    await secondBrowser(h, email);
    await h.flush();
    expect(h.notices(email).map((m) => m.template)).toEqual(['new-sign-in']);
    const events = (await json(await acct(h, a, 'GET', '/security-events'))).data.events as any[];
    expect(events.filter((e) => e.event === 'preferences.updated').map((e) => e.details.setting)).toEqual(['on', 'off']);
  });
});

describe('action-specific reauthentication (spec §2)', () => {
  it('requires a confirmed grant: a fresh sign-in alone never qualifies', async () => {
    const h = await authHarness();
    const { email } = await h.customer();
    const fresh = await secondBrowser(h, email);
    const res = await acct(h, fresh, 'POST', '/export');
    expect(res.status).toBe(403);
    expect((await json(res)).error.type).toBe('reauthentication_required');
    expect((await acct(h, fresh, 'POST', '/deletion')).status).toBe(403);
    expect(await count('deletion_requests')).toBe(0);
  });

  it('binds the grant to action, session and browser and allows one use', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    const b = await secondBrowser(h, email);
    await grant(h, a, email, 'export');
    expect((await acct(h, a, 'POST', '/deletion')).status).toBe(403); // wrong action
    expect((await acct(h, b, 'POST', '/export')).status).toBe(403); // other session
    expect((await acct(h, otherBrowser(a), 'POST', '/export')).status).toBe(403); // same session cookie, other browser
    expect((await acct(h, a, 'POST', '/export')).status).toBe(200);
    expect((await acct(h, a, 'POST', '/export')).status).toBe(403); // replay of the used grant
  });

  it('previews only the masked target and bound action without consumption, disclosure or replay', async () => {
    const h = await authHarness();
    const { browser, email } = await h.customer();
    const second = await secondBrowser(h, email);
    expect((await acct(h, browser, 'POST', '/reauth', { body: { action: 'delete' } })).status).toBe(202);
    await h.flush();
    const body = { token: h.tokenOf(h.inbox(email)[0]!) };
    const inspect = async (b: Browser) => (await json(await acct(h,b,'POST','/reauth/inspect',{ body }))).data;
    expect(await inspect(second)).toEqual({ usableHere: false });
    expect(await inspect(otherBrowser(browser))).toEqual({ usableHere: false });
    const expected = { usableHere: true, maskedEmail: email[0] + '***@example.invalid', action: 'delete' };
    expect(await inspect(browser)).toEqual(expected);
    expect(await inspect(browser)).toEqual(expected);
    expect((await acct(h, browser, 'POST', '/deletion')).status).toBe(403);
    expect((await acct(h, browser, 'POST', '/reauth/confirm', { body })).status).toBe(200);
    expect(await inspect(browser)).toEqual({ usableHere: false });
  });

  it('confirms only in the requesting session and browser, once, before expiry', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    const b = await secondBrowser(h, email);
    await acct(h, a, 'POST', '/reauth', { body: { action: 'export' } });
    await h.flush();
    const token = h.tokenOf(h.inbox(email)[0]!);
    expect((await acct(h, b, 'POST', '/reauth/confirm', { body: { token } })).status).toBe(400);
    expect((await acct(h, otherBrowser(a), 'POST', '/reauth/confirm', { body: { token } })).status).toBe(400);
    expect((await acct(h, a, 'POST', '/reauth/confirm', { body: { token } })).status).toBe(200);
    expect((await acct(h, a, 'POST', '/reauth/confirm', { body: { token } })).status).toBe(400);
    // Confirmation rotates nothing.
    expect((await acct(h, a, 'GET', '/profile')).status).toBe(200);
    expect(await count('sessions', "user_id = ? AND revoked_at IS NULL", await userId(email))).toBe(2);

    await acct(h, b, 'POST', '/reauth', { body: { action: 'export' } });
    await h.flush();
    const late = h.tokenOf(h.inbox(email)[0]!);
    h.tick(15 * MIN);
    expect((await acct(h, b, 'POST', '/reauth/confirm', { body: { token: late } })).status).toBe(400);
  });

  it('expires a confirmed grant ten minutes after confirmation (boundary)', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    await grant(h, a, email, 'export');
    h.tick(ACCOUNT_POLICY.reauthGrantUseMs - 5); // request adds 1 ms: still inside
    expect((await acct(h, a, 'POST', '/export')).status).toBe(200);
    await advance(h, a, DAY);
    await grant(h, a, email, 'export');
    h.tick(ACCOUNT_POLICY.reauthGrantUseMs);
    expect((await acct(h, a, 'POST', '/export')).status).toBe(403);
  });

  it('lets exactly one of two concurrent protected writes consume a grant', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    await grant(h, a, email, 'export');
    const statuses = (await Promise.all([1, 2, 3].map(() => acct(h, a, 'POST', '/export')))).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 403, 403]);
    expect(await count('account_exports', 'user_id = ?', await userId(email))).toBe(1);
  });

  it('kills outstanding proofs and grants when the security version changes', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    await acct(h, a, 'POST', '/reauth', { body: { action: 'export' } });
    await h.flush();
    const token = h.tokenOf(h.inbox(email)[0]!);
    const b = await secondBrowser(h, email);
    expect((await h.request(b, 'POST', '/logout-all')).status).toBe(204);
    const c = await secondBrowser(h, email);
    expect((await acct(h, c, 'POST', '/reauth/confirm', { body: { token } })).status).toBe(400);
    expect((await acct(h, a, 'POST', '/reauth/confirm', { body: { token } })).status).toBe(401);
  });

  it('refuses unknown or wrong-state actions and a second pending proof from another session', async () => {
    const h = await authHarness({ proofs: { resendMinMs: 60_000 } });
    const { browser: a, email } = await h.customer();
    expect((await acct(h, a, 'POST', '/reauth', { body: { action: 'email_change' } })).status).toBe(422);
    expect((await acct(h, a, 'POST', '/reauth', { body: { action: 'link' } })).status).toBe(422);
    expect((await json(await acct(h, a, 'POST', '/reauth', { body: { action: 'deletion_cancel' } }))).error.type).toBe('reauth_action_unavailable');
    const b = await secondBrowser(h, email);
    expect((await acct(h, a, 'POST', '/reauth', { body: { action: 'export' } })).status).toBe(202);
    expect((await json(await acct(h, a, 'POST', '/reauth', { body: { action: 'export' } }))).error.type).toBe('reauth_pending');
    expect((await acct(h, b, 'POST', '/reauth', { body: { action: 'export' } })).status).toBe(409);
    h.tick(MIN);
    expect((await acct(h, a, 'POST', '/reauth', { body: { action: 'export' } })).status).toBe(202); // same session replaces after 60 s
    await h.flush();
    expect(h.inbox(email).map((m) => m.template)).toEqual(['reauth-confirm', 'reauth-confirm']);
    expect(await count('auth_tokens', "purpose = 'reauth' AND consumed_at IS NULL AND superseded_at IS NULL AND user_id = ?", await userId(email))).toBe(1);
  });

  it('charges reauth mail to the ordinary routine budget only, never the recovery reserve', async () => {
    const limits = {
      ...TEST_LIMITS,
      mail: [{ windowSeconds: 60, cap: 5 }], routineMail: [{ windowSeconds: 60, cap: 4 }],
      ordinaryMail: [{ windowSeconds: 60, cap: 3 }], criticalMail: [{ windowSeconds: 60, cap: 1 }],
      recovery: { target: [{ windowSeconds: 86_400, cap: 3 }], global: [{ windowSeconds: 60, cap: 1 }] },
    };
    const h = await authHarness({ limits });
    const { browser: a, email } = await h.customer();
    h.tick(2 * MIN);
    for (let i = 0; i < 3; i++) {
      expect((await acct(h, a, 'POST', '/reauth', { body: { action: 'export' } })).status).toBe(202);
    }
    const refused = await acct(h, a, 'POST', '/reauth', { body: { action: 'export' } });
    expect(refused.status).toBe(429);
    await h.flush();
    expect(h.inbox(email)).toHaveLength(3);
    const scopes = await db.prepare("SELECT COUNT(*) AS n FROM rate_limit_counters WHERE dimension = 'global_cost'").first<number>('n');
    expect(scopes).toBeGreaterThan(0);
  });

  it('records delivery and never retries an uncertain send', async () => {
    const h = await authHarness({ mailScript: (m) => (m.template === 'reauth-confirm' ? 'throw' : 'accept') });
    const { browser: a, email } = await h.customer();
    expect((await acct(h, a, 'POST', '/reauth', { body: { action: 'export' } })).status).toBe(202);
    await h.flush();
    expect(h.inbox(email)).toEqual([]);
    const row = await db.prepare("SELECT state, class, user_id FROM mail_deliveries WHERE template = 'reauth-confirm' AND user_id = ?").bind(await userId(email)).first<any>();
    expect(row).toMatchObject({ state: 'unknown', class: 'routine', user_id: await userId(email) });
    await h.flush();
    expect(await count('mail_deliveries', "template = 'reauth-confirm' AND user_id = ?", await userId(email))).toBe(1);
  });
});

describe('account export (spec §7)', () => {
  it('streams an allowlisted attachment with exactly the approved keys', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    const id = await userId(email);
    const linkedAt = h.now();
    await syntheticIdentity(id, 'discord', '12345678901234567', linkedAt);
    const other = await h.customer();
    await acct(h, a, 'PATCH', '/notifications', { body: { loginAlerts: false } });
    await grant(h, a, email, 'export');
    const res = await acct(h, a, 'POST', '/export');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="fivemdepot-account-export.json"');
    expect(res.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const text = await res.text();
    const data = JSON.parse(text);
    expect(Object.keys(data).sort()).toEqual(['consent', 'deletionRequests', 'format', 'generatedAt', 'identities', 'preferences', 'profile', 'purchases', 'securityEvents', 'sessions', 'version']);
    expect(Object.keys(data.profile).sort()).toEqual(['createdAt', 'displayName', 'email', 'emailVerifiedAt']);
    expect(data.identities).toEqual([{ provider: 'discord', linkedAt: linkedAt.toISOString(), lastUsedAt: null }]);
    expect(Object.keys(data.sessions[0]).sort()).toEqual(['absoluteExpiresAt', 'createdAt', 'current', 'idleExpiresAt', 'lastSeenAt', 'method', 'revokeReason', 'revokedAt']);
    expect(data.sessions.filter((s: any) => s.current)).toHaveLength(1);
    expect(data.consent.map((c: any) => Object.keys(c).sort().join())).toEqual(['action,document,recordedAt,version', 'action,document,recordedAt,version']);
    expect(data.preferences).toEqual({ loginAlerts: false, criticalNotices: 'mandatory' });
    expect(data.deletionRequests).toEqual([]);
    expect(data.purchases).toEqual({ orders: [], products: [], checkouts: [], downloads: [], cases: [] });
    for (const e of data.securityEvents) expect(Object.keys(e).sort()).toEqual(['at', 'details', 'event', 'method', 'outcome']);
    expect(data.securityEvents.map((e: any) => e.event)).toContain('reauth.confirmed');

    // Never internal ids, digests, subjects, sealed data, rate data or other people.
    const forbidden = [
      id, '12345678901234567', other.email,
      ...(await db.prepare('SELECT id, token_hash FROM sessions').all<{ id: string; token_hash: string }>()).results.flatMap((r) => [r.id, r.token_hash]),
      ...(await db.prepare('SELECT token_hash FROM auth_tokens').all<{ token_hash: string }>()).results.map((r) => r.token_hash),
      ...(await db.prepare('SELECT operation_id FROM security_events WHERE operation_id IS NOT NULL').all<{ operation_id: string }>()).results.map((r) => r.operation_id),
      ...(await db.prepare('SELECT bucket FROM rate_limit_counters').all<{ bucket: string }>()).results.map((r) => r.bucket),
      ...(await db.prepare('SELECT binding_hash FROM reauth_grants').all<{ binding_hash: string }>()).results.map((r) => r.binding_hash),
    ];
    for (const value of forbidden) expect(text).not.toContain(value);
    expect(text).not.toMatch(/[a-f0-9]{64}/);
    expect(text).not.toMatch(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/);
  });

  it('allows one export per 24 hours, atomically, and keeps the grant when refused', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    await grant(h, a, email, 'export');
    expect((await acct(h, a, 'POST', '/export')).status).toBe(200);
    await grant(h, a, email, 'export');
    const refused = await acct(h, a, 'POST', '/export');
    expect(refused.status).toBe(429);
    expect((await json(refused)).error.type).toBe('export_limited');
    expect(await count('reauth_grants', "action = 'export' AND used_at IS NULL AND confirmed_at IS NOT NULL AND user_id = ?", await userId(email))).toBe(1);
    await advance(h, a, ACCOUNT_POLICY.exportIntervalMs - 10 * MIN);
    await grant(h, a, email, 'export');
    expect((await acct(h, a, 'POST', '/export')).status).toBe(429);
    h.tick(10 * MIN);
    expect((await acct(h, a, 'POST', '/export')).status).toBe(403); // both refused grants have now expired unused
    await grant(h, a, email, 'export');
    expect((await acct(h, a, 'POST', '/export')).status).toBe(200);
    expect(await count('account_exports', 'user_id = ?', await userId(email))).toBe(2);
  });

  it('admits one of two concurrent exports with two separate grants', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    const b = await secondBrowser(h, email);
    await grant(h, a, email, 'export');
    await grant(h, b, email, 'export');
    const statuses = (await Promise.all([acct(h, a, 'POST', '/export'), acct(h, b, 'POST', '/export')])).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 429]);
    expect(await count('account_exports', 'user_id = ?', await userId(email))).toBe(1);
  });
});

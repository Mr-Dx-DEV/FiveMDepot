import { expect } from 'vitest';
import { randomToken } from '../../../src/lib/identity-crypto';
import { staffOperator, type OperatorInput } from '../../../src/lib/staff-operator';
import { BINDING_COOKIE, SESSION_COOKIE } from '../../../src/lib/session-cookie';
import { staffRouter } from '../../../src/identity/staff';
import { staffAccessFixture } from '../staff-access-fixture';
import { authHarness, publishSyntheticConsent } from './auth-harness';
import { db, migrate } from './identity-fixtures';
import { staffAuthenticator } from './staff-authenticator';

export async function staffHarness() {
  await migrate();
  await publishSyntheticConsent();
  return staffClient(await authHarness());
}

export async function staffClient(h: Awaited<ReturnType<typeof authHarness>>) {
  const access = await staffAccessFixture();
  const app = staffRouter({ environment: 'development', access: access.policy, keys: h.keys, db, clock: h.now });
  const origin = 'https://staff.example.invalid';
  function operator(action: OperatorInput['action'], target: string, from?: string, approval?: string) {
    return staffOperator(db, { environment: 'development', action, target, from, approval }, h.now());
  }
  async function login(email: string) {
    await h.flush();
    h.inbox(email);
    const b = await h.signIn(email);
    const jar = { token: b.cookies.get(SESSION_COOKIE)!, browser: b.cookies.get(BINDING_COOKIE) ?? randomToken(), csrf: '' };
    async function send(payload?: unknown, extra: Record<string, string> = {}) {
      h.tick(1);
      const headers = {
        'content-type': 'application/json', origin, 'x-csrf-token': jar.csrf,
        'cf-access-jwt-assertion': await access.assertion(h.now().getTime()),
        cookie: SESSION_COOKIE + '=' + jar.token + '; ' + BINDING_COOKIE + '=' + jar.browser, ...extra
      };
      const res = await app.request(origin + '/api/v2/admin/session', { method: payload ? 'POST' : 'GET', headers, body: JSON.stringify(payload) });
      expect(res.headers.get('cache-control')).toBe('no-store');
      const cookie = res.headers.get('set-cookie');
      if (cookie) {
        expect(cookie).toContain('Secure; HttpOnly');
        jar.token = cookie.split(';')[0]!.split('=')[1]!;
      }
      const out = await res.json() as any;
      if (out.data?.csrf) jar.csrf = out.data.csrf;
      return { status: res.status, data: out.data };
    }
    async function ok(payload?: unknown) {
      const r = await send(payload);
      expect(r.status, JSON.stringify(payload?.constructor.name)).toBe(200);
      return r.data;
    }
    async function start() {
      expect((await ok()).state).toBe('primary');
      const prev = jar.token;
      const state = (await ok({ command: 'start' })).state;
      expect(jar.token).not.toBe(prev);
      expect((await ok()).state).toBe(state);
      return state;
    }
    async function signed(action: string, key?: Awaited<ReturnType<typeof staffAuthenticator>>, target?: string, newKey?: Awaited<ReturnType<typeof staffAuthenticator>>) {
      const intent = { action, target };
      const options = await ok({ command: 'options', intent });
      return {
        command: 'finish', intent, assertion: key && await key.authenticate(options.assertion),
        registration: newKey && await newKey.register(options.registration)
      };
    }
    async function register(key: Awaited<ReturnType<typeof staffAuthenticator>>) {
      return ok(await signed('register', undefined, undefined, key));
    }
    return { send, ok, jar, start, signed, register };
  }
  async function enroll(invite: (uid: string) => Promise<boolean> = uid => operator('invite', uid)) {
    const { email } = await h.customer();
    const uid = (await db.prepare('SELECT id FROM users WHERE email=?').bind(email).first<string>('id'))!;
    expect(await invite(uid)).toBe(true);
    const b = await login(email);
    expect(await b.start()).toBe('enrollment');
    const first = await staffAuthenticator();
    const second = await staffAuthenticator({ synced: true });
    expect(await b.register(first)).toEqual({ remaining: 1 });
    const { codes } = await b.register(second);
    expect(new Set(codes).size).toBe(10);
    return { uid, email, first, second, codes: codes as string[] };
  }
  async function owner() {
    const a = await enroll();
    expect(await operator('bootstrap', a.uid)).toBe(true);
    return a;
  }
  async function active(a: Awaited<ReturnType<typeof owner>>) {
    const b = await login(a.email);
    expect(await b.start()).toBe('mfa_pending');
    expect((await b.ok(await b.signed('authenticate', a.first))).state).toBe('active');
    expect((await b.ok()).state).toBe('active');
    return b;
  }
  return { h, access, operator, login, enroll, owner, active };
}

/** Give the staff actor a separate clock so stale/equal-time and purge races exercise
 * signed actions at the original instants without advancing the customer's session. */
export async function staffHoldFixture() {
  const h = await authHarness();
  h.tick(-60000);
  const t = await staffClient(h);
  const owner = await t.owner();
  let browser = await t.active(owner);
  let started = h.now().getTime();
  async function prepare(id: string, hold: boolean, at: Date) {
    const time = at.getTime();
    if (time < started || time - started >= 30 * 60000) {
      h.tick(time - h.now().getTime() - 60000);
      browser = await t.active(owner);
      started = h.now().getTime();
    }
    h.tick(time - h.now().getTime() - 2);
    const signed = await browser.signed(hold ? 'hold' : 'release', owner.first, id);
    return async () => {
      const result = await browser.send(signed);
      expect(h.now().getTime()).toBe(time);
      expect([200, 403]).toContain(result.status);
      return result.status === 200;
    };
  }
  return { prepare, change: async (id: string, hold: boolean, at: Date) => (await prepare(id, hold, at))() };
}

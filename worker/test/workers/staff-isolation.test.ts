import { exports } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import { count, db, MIN } from './support/identity-fixtures';
import { staffAuthenticator } from './support/staff-authenticator';
import { staffHarness } from './support/staff-harness';

it('keeps the shipping router disabled for every staff method including bootstrap', async () => {
  for (const path of ['/api/v2/admin/session', '/api/v2/admin/bootstrap', '/api/v2/admin/recovery']) {
    for (const method of ['GET', 'POST']) {
      const res = await exports.default.fetch(new Request('http://localhost' + path, { method }));
      expect(res.status).toBe(404);
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
  }
});

it('allows only enrollment, idle refresh, cancellation and logout before readiness', async () => {
  const t = await staffHarness();
  const { email } = await t.h.customer();
  const id = (await db.prepare('SELECT id FROM users WHERE email=?').bind(email).first<string>('id'))!;
  expect(await t.operator('invite', id)).toBe(true);
  const b = await t.login(email);
  expect(await b.start()).toBe('enrollment');
  const initial = await b.ok();
  const key = await staffAuthenticator();
  await b.register(key);
  expect(await t.operator('bootstrap', id)).toBe(false);
  expect(await count('staff_bootstrap')).toBe(0);
  expect((await b.send(await b.signed('register', undefined, undefined, key))).status).toBe(403);
  for (const action of ['grant', 'authenticate', 'codes', 'hold']) {
    expect((await b.send({ command: 'options', intent: { action, ...(['grant', 'hold'].includes(action) ? { target: id } : {}) } })).status).toBe(403);
  }
  t.h.tick(6 * MIN);
  const refreshed = await b.ok();
  expect(refreshed.absoluteExpiresAt).toBe(initial.absoluteExpiresAt);
  expect(Date.parse(refreshed.idleExpiresAt)).toBeGreaterThan(Date.parse(initial.idleExpiresAt));
  await b.ok({ command: 'cancel' });
  expect(await count('staff_credentials')).toBe(0);
  const c = await t.login(email);
  await c.start();
  const token = c.jar.token;
  await c.ok({ command: 'logout' });
  c.jar.token = token;
  expect((await c.send()).status).toBe(403);
  expect(await count('security_events', "event='staff.denied'")).toBeGreaterThan(0);
});

import { expect, it } from 'vitest';
import { userId } from './support/account-owner-fixtures';
import { count, db, MIN } from './support/identity-fixtures';
import { staffAuthenticator } from './support/staff-authenticator';
import { staffHarness } from './support/staff-harness';

it('retires idle, absolute, cancelled and revoked stages without mixing live generations or dropping committed keys', async () => {
  const t = await staffHarness();
  const { email } = await t.h.customer();
  const uid = await userId(email);
  expect(await t.operator('invite', uid)).toBe(true);
  const key = await staffAuthenticator(), other = await staffAuthenticator({ synced: true });
  async function start() {
    const b = await t.login(email);
    expect(await b.start()).toBe('enrollment');
    return b;
  }
  async function exclusions(browser: Awaited<ReturnType<typeof start>>) {
    const { registration } = await browser.ok({ command: 'options', intent: { action: 'register' } });
    return registration.excludeCredentials.map((k: { id: string }) => k.id);
  }
  for (const reason of ['idle', 'absolute', 'cancel', 'revoked']) {
    const b = await start();
    expect(await count('staff_credentials')).toBe(0);
    expect(await exclusions(b)).toEqual([]);
    expect(await b.register(key)).toEqual({ remaining: 1 });
    const stale = await b.signed('register', undefined, undefined, other);
    if (reason === 'idle') t.h.tick(15 * MIN);
    if (reason === 'absolute') {
      const limit = Date.parse((await b.ok()).absoluteExpiresAt);
      for (let n = 0; n < 5; n++) {
        t.h.tick(10 * MIN);
        expect(Date.parse((await b.ok()).absoluteExpiresAt)).toBe(limit);
      }
      t.h.tick(limit - t.h.now().getTime());
    }
    if (reason === 'cancel') await b.ok({ command: 'cancel' });
    if (reason === 'revoked') await db.prepare('UPDATE users SET security_version=security_version+1 WHERE id=?').bind(uid).run();
    expect((await b.send()).status).toBe(403);
    expect((await b.send(stale)).status).toBe(403);
  }
  const live = await start();
  expect(await exclusions(live)).toEqual([]);
  await live.register(key);
  const parallel = await start();
  expect(await exclusions(parallel)).toEqual([key.id]);
  expect((await parallel.send(await parallel.signed('register', undefined, undefined, key))).status).toBe(403);
  expect(await parallel.register(other)).toEqual({ remaining: 1 });
  expect(await count('staff_ready')).toBe(0);
  await parallel.ok({ command: 'logout' });
  expect(await count('staff_credentials', 'id=?', key.id)).toBe(1);
  expect((await live.register(other)).codes).toHaveLength(10);
  expect(await t.operator('bootstrap', uid)).toBe(true);
  t.h.tick(61 * MIN);
  const owner = await t.login(email);
  await owner.start();
  expect((await owner.ok(await owner.signed('authenticate', key))).state).toBe('active');
  await owner.ok();
  expect((await exclusions(owner)).sort()).toEqual([key.id, other.id].sort());
  expect(await count('staff_credentials')).toBe(2);
  expect(await count('staff_staging')).toBe(0);
});

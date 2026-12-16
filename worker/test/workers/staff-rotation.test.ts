import { expect, it } from 'vitest';
import { randomToken } from '../../src/lib/identity-crypto';
import { lookupSession } from '../../src/lib/session-store';
import { count, db, MIN } from './support/identity-fixtures';
import { staffHarness } from './support/staff-harness';

it('binds a pending session to browser, nonce, version and absolute/idle limits', async () => {
  const t = await staffHarness();
  const a = await t.owner();
  const b = await t.login(a.email);
  const old = b.jar.token;
  await b.start();
  expect(await lookupSession(db, old, t.h.now())).toBeNull();
  expect(await lookupSession(db, b.jar.token, t.h.now())).toBeNull();
  const browser = b.jar.browser;
  b.jar.browser = randomToken();
  expect((await b.send()).status).toBe(403);
  b.jar.browser = browser;
  expect((await b.send({ command: 'options', intent: { action: 'codes' } })).status).toBe(403);
  const stale = await b.signed('authenticate', a.first);
  t.h.tick(5 * MIN);
  expect((await b.send(stale)).status).toBe(403);
  const signed = await b.signed('authenticate', a.first);
  const pending = b.jar.token;
  const race = await Promise.all([b.send(signed), b.send(signed)]);
  expect(race.map(r => r.status).sort()).toEqual([200, 403]);
  expect(b.jar.token).not.toBe(pending);
  expect((await b.ok()).state).toBe('active');
  const rows = await db.prepare("SELECT state,created_at,idle_expires_at,absolute_expires_at FROM sessions WHERE kind='staff'").all<Record<string, string>>();
  for (const row of rows.results) {
    const started = Date.parse(row.created_at!);
    expect(Date.parse(row.idle_expires_at!) - started).toBe((row.state === 'active' ? 30 : 15) * MIN);
    expect(Date.parse(row.absolute_expires_at!) - started).toBe((row.state === 'active' ? 480 : 60) * MIN);
  }
  t.h.tick(30 * MIN);
  expect((await b.send()).status).toBe(403);
  expect(await count('activity_log', "json_extract(details,'$.result')='denied'")).toBeGreaterThan(0);
});

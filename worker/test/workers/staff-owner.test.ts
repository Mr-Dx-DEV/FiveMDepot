import { beforeAll, expect, it } from 'vitest';
import { count, db } from './support/identity-fixtures';
import { staffHarness } from './support/staff-harness';

// One real fixture on this file's isolated D1. Keep dependent operations together.
async function prepareFixture() {
  const t = await staffHarness();
  const a = await t.owner();
  const one = await t.active(a);
  const b = await t.enroll(async uid => (await one.ok(await one.signed('invite', a.first, uid))).ok);
  const signed = await one.signed('grant', a.first, b.uid);
  await t.h.flush();
  return { t, a, one, b, signed };
}

let fixture: Awaited<ReturnType<typeof prepareFixture>>;
beforeAll(async () => { fixture = await prepareFixture(); });

it('binds grants to actor, action and target, serializes competing demotions and revokes the loser', async () => {
  const { t, a, one, b, signed } = fixture;
  for (const intent of [{ action: 'ban', target: b.uid }, { action: 'grant', target: a.uid }]) {
    expect((await one.send({ ...signed, intent })).status).toBe(403);
  }
  await one.ok(signed);
  expect((await one.send(signed)).status).toBe(403);
  expect(await count('staff_owners')).toBe(2);
  expect(await count('staff_alerts', "operation IN (SELECT id FROM activity_log WHERE action='grant' AND json_extract(details,'$.result')='success')")).toBe(2);
  const two = await t.active(b);
  const x = await one.signed('remove', a.first, b.uid);
  const y = await two.signed('remove', b.first, a.uid);
  const results = await Promise.all([one.send(x), two.send(y)]);
  expect(results.map(r => r.status).sort()).toEqual([200, 403]);
  expect(await count('staff_owners')).toBe(1);
  expect(await count('staff_members')).toBe(1);
  expect(await count('sessions', "kind='staff' AND state='active' AND revoked_at IS NULL")).toBe(1);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  await t.h.flush();
  expect(t.h.pending()).toBe(0);
});

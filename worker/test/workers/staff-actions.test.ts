import { beforeAll, expect, it } from 'vitest';
import { count, db } from './support/identity-fixtures';
import { staffHarness } from './support/staff-harness';
import { scheduled } from './support/account-owner-fixtures';

// One real fixture on this file's isolated D1. Keep dependent operations together.
async function prepareFixture() {
  const t = await staffHarness();
  const a = await t.owner();
  const b = await t.active(a);
  const pending = await scheduled(t.h);
  await t.h.flush();
  return { t, a, b, pending };
}

let fixture: Awaited<ReturnType<typeof prepareFixture>>;
beforeAll(async () => { fixture = await prepareFixture(); });

it('requires audited status and hold changes with fresh proof and rolls back a late outbox failure', async () => {
  const { t, a, b, pending } = fixture;
  const hold = await b.signed('hold', a.first, pending.requestId);
  await db.prepare("CREATE TRIGGER simulate_outage BEFORE INSERT ON staff_alerts BEGIN SELECT RAISE(ABORT,'outage'); END").run();
  expect((await b.send(hold)).status).toBe(403);
  expect(await count('deletion_requests', 'hold=1')).toBe(0);
  await db.prepare('DROP TRIGGER simulate_outage').run();
  await b.ok(hold);
  expect(await count('deletion_requests', 'hold=1')).toBe(1);
  await b.ok(await b.signed('release', a.first, pending.requestId));
  const { email } = await t.h.customer();
  const target = (await db.prepare('SELECT id FROM users WHERE email=?').bind(email).first<string>('id'))!;
  for (const [action, status] of [['suspend', 'suspended'], ['restore', 'active'], ['ban', 'banned']] as const) {
    await b.ok(await b.signed(action, a.first, target));
    expect(await count('users', 'id=? AND status=?', target, status)).toBe(1);
    expect(await count('sessions', 'user_id=? AND revoked_at IS NULL', target)).toBe(0);
  }
  expect(await count('activity_log', "action='hold' AND length(ip_hash)=64 AND json_extract(details,'$.result')='success'")).toBe(1);
  await t.h.flush();
  expect(t.h.pending()).toBe(0);
});

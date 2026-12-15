import { beforeAll, expect, it } from 'vitest';
import { userId } from './support/account-owner-fixtures';
import { count, db } from './support/identity-fixtures';
import { staffHarness } from './support/staff-harness';

// One real fixture on this file's isolated D1. Keep dependent operations together.
async function prepareFixture() {
  const t = await staffHarness();
  const a = await t.owner();
  const active = await t.active(a);
  const ordinary = await t.enroll(async uid => (await active.ok(await active.signed('invite', a.first, uid))).ok);
  const grant = await active.signed('grant', a.first, ordinary.uid);
  const stale = crypto.randomUUID();
  const oldPlan = await t.enroll(id => t.operator('prepare-transfer', id, a.uid, stale));
  await t.h.flush();
  return { t, a, ordinary, active, grant, stale, oldPlan };
}

let fixture: Awaited<ReturnType<typeof prepareFixture>>;
beforeAll(async () => { fixture = await prepareFixture(); });

it('freezes sole-owner changes after cancellation and transfers only to a separately prepared successor', async () => {
  const { t, a, ordinary, active, grant, stale, oldPlan } = fixture;
  const lost = await t.login(a.email);
  await lost.start();
  await lost.ok({ command: 'recover', code: a.codes[0] });
  expect((await lost.ok()).state).toBe('recovery');
  await lost.ok({ command: 'cancel' });
  expect((await active.send(grant)).status).toBe(403);
  expect(await count('staff_owners')).toBe(0);
  expect(await count('staff_roles')).toBe(1);
  expect(await t.operator('transfer', oldPlan.uid, a.uid, stale)).toBe(false);
  expect(await t.operator('transfer', ordinary.uid, a.uid, crypto.randomUUID())).toBe(false);
  expect(await t.operator('bootstrap', ordinary.uid)).toBe(false);
  const proof = crypto.randomUUID();
  const successor = await t.enroll(id => t.operator('prepare-transfer', id, a.uid, proof));
  const other = await userId((await t.h.customer()).email);
  expect(await t.operator('invite', other)).toBe(false);
  expect(await t.operator('prepare-transfer', other, a.uid, proof)).toBe(false);
  expect(await t.operator('transfer', ordinary.uid, a.uid, proof)).toBe(false);
  expect(await t.operator('transfer', successor.uid, a.uid, proof)).toBe(true);
  expect(await count('staff_owners', 'user_id=?', successor.uid)).toBe(1);
  expect(await count('staff_roles')).toBe(1);
  expect(await count('staff_members', 'user_id=?', a.uid)).toBe(0);
  expect(await count('staff_bootstrap')).toBe(1);
  expect(await t.operator('bootstrap', ordinary.uid)).toBe(false);
  expect(await t.operator('prepare-transfer', other, successor.uid, proof)).toBe(false);
  expect(await count('staff_transfers')).toBe(1);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  await t.h.flush();
  expect(t.h.pending()).toBe(0);
});

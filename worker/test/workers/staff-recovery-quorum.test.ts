import { beforeAll, expect, it } from 'vitest';
import { userId } from './support/account-owner-fixtures';
import { count, db, MIN } from './support/identity-fixtures';
import { staffHarness } from './support/staff-harness';
import { staffAuthenticator } from './support/staff-authenticator';

// Prepare both real grants once on this file's isolated D1. Keep every recovery
// transition in a single test so cancellation, expiry and transfer share history.
async function enrolledOwners() {
  const t = await staffHarness();
  const a = await t.owner();
  const admin = await t.active(a);
  const b = await t.enroll(async uid => (await admin.ok(await admin.signed('invite', a.first, uid))).ok);
  await admin.ok(await admin.signed('grant', a.first, b.uid));
  await t.h.flush();
  return { t, a, b };
}

let owners: Awaited<ReturnType<typeof enrolledOwners>>;
beforeAll(async () => { owners = await enrolledOwners(); });

it('serializes distinct-owner factor loss and preserves the losing ceremony through cancellation and expiry', async () => {
  const { t, a, b } = owners;
  expect(await count('staff_owners')).toBe(2);
  const outsider = await userId((await t.h.customer()).email);
  expect(await t.operator('prepare-transfer', outsider, a.uid, crypto.randomUUID())).toBe(false);

  async function pending(person: typeof a) {
    const browser = await t.login(person.email);
    await browser.start();
    const proof = await browser.signed('authenticate', person.first);
    const recover = (index = 0) => browser.send({ command: 'recover', code: person.codes[index] });
    return { person, browser, proof, recover };
  }
  const one = await pending(a), two = await pending(b);
  const version = (id: string) => db.prepare('SELECT security_version FROM users WHERE id=?').bind(id).first('security_version');
  const before = new Map([[a.uid, await version(a.uid)], [b.uid, await version(b.uid)]]);
  // Compare all eight counts at a single database instant.
  const snapshot = () => db.prepare(`SELECT
    (SELECT count(*) FROM staff_roles) AS roles, (SELECT count(*) FROM staff_owners) AS owners,
    (SELECT count(*) FROM staff_codes) AS codes, (SELECT count(*) FROM staff_proofs) AS proofs,
    (SELECT count(*) FROM staff_alerts) AS alerts, (SELECT count(*) FROM staff_challenges) AS challenges,
    (SELECT count(*) FROM sessions) AS sessions, (SELECT count(*) FROM staff_receipts) AS receipts`).first();
  const initial = await snapshot();
  await db.prepare("CREATE TRIGGER fail_recovery BEFORE INSERT ON staff_alerts BEGIN SELECT RAISE(ABORT,'late'); END").run();
  expect((await one.recover()).status).toBe(403);
  expect(await snapshot()).toEqual(initial);
  expect(await version(a.uid)).toBe(before.get(a.uid));
  await db.prepare('DROP TRIGGER fail_recovery').run();

  const results = await Promise.all([one.recover(), two.recover()]);
  expect(results.map(r => r.status).sort()).toEqual([200, 403]);
  const [winner, loser] = results[0]!.status === 200 ? [one, two] as const : [two, one] as const;
  expect(await count('staff_roles')).toBe(2);
  expect(await count('staff_owners')).toBe(1);
  expect(await count('staff_owners', 'user_id=?', loser.person.uid)).toBe(1);
  expect(await count('staff_codes', 'user_id=?', loser.person.uid)).toBe(10);
  expect(await count('staff_codes', 'user_id=?', winner.person.uid)).toBe(9);
  expect(await version(loser.person.uid)).toBe(before.get(loser.person.uid));
  expect(await count('staff_alerts', "operation IN (SELECT id FROM activity_log WHERE action='recover')")).toBe(2);
  const committed = await snapshot();
  expect((await loser.recover()).status).toBe(403);
  expect(await snapshot()).toEqual(committed);
  expect((await loser.browser.ok(loser.proof)).state).toBe('active');

  expect((await winner.browser.ok()).state).toBe('recovery');
  await winner.browser.ok({ command: 'cancel' });
  const last = await pending(loser.person);
  expect((await last.recover()).status).toBe(403);
  const retry = await t.login(winner.person.email);
  await retry.start();
  await retry.ok({ command: 'recover', code: winner.person.codes[1] });
  expect((await retry.ok()).state).toBe('recovery');
  const key = await staffAuthenticator();
  await retry.register(key);
  t.h.tick(16 * MIN);
  expect((await retry.send()).status).toBe(403);
  const surviving = await pending(loser.person);
  expect((await surviving.recover()).status).toBe(403);
  const restart = await t.login(winner.person.email);
  await restart.start();
  await restart.ok({ command: 'recover', code: winner.person.codes[2] });
  expect((await restart.ok()).state).toBe('recovery');
  expect(await count('staff_credentials', 'user_id=?', winner.person.uid)).toBe(2);
  expect(await restart.register(key)).toEqual({ remaining: 1 });
  expect((await restart.register(await staffAuthenticator())).codes).toHaveLength(10);
  expect(await count('staff_owners')).toBe(2);
  expect((await surviving.recover()).status).toBe(200);
  expect(await count('staff_owners')).toBe(1);
  // If the remaining eligible owner is lost too, replace that exact grant
  // through independently authorized transfer. The frozen grant cannot be substituted.
  const approval = crypto.randomUUID();
  expect(await t.operator('prepare-transfer', outsider, loser.person.uid, approval)).toBe(false);
  const next = await t.enroll(id => t.operator('prepare-transfer', id, winner.person.uid, approval));
  expect(await t.operator('transfer', next.uid, winner.person.uid, approval)).toBe(true);
  expect(await count('staff_owners', 'user_id=?', next.uid)).toBe(1);
  expect(await count('staff_roles', 'user_id=?', loser.person.uid)).toBe(1);
  expect(await count('staff_roles', 'user_id=?', winner.person.uid)).toBe(0);
  expect(await count('staff_bootstrap')).toBe(1);
  await t.h.flush();
  expect(t.h.pending()).toBe(0);
});

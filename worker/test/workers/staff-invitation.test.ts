import { expect, it } from 'vitest';
import { mayPerform } from '../../src/domain/staff-policy';
import { userId } from './support/account-owner-fixtures';
import { count, db, MIN } from './support/identity-fixtures';
import { staffHarness } from './support/staff-harness';

it('requires current owner step-up for subsequent invitations and commits exactly one audited revocation', async () => {
  const t = await staffHarness();
  const a = await t.owner();
  const target = await userId((await t.h.customer()).email);
  expect(mayPerform('active', 'owner', 'invite')).toBe(true);
  for (const role of [null, 'admin', 'customer']) expect(mayPerform('active', role, 'invite')).toBe(false);
  expect(await t.operator('invite', target)).toBe(false);
  await expect(db.prepare("INSERT INTO staff_members(user_id,state,generation) VALUES(?,'invited','unproved')").bind(target).run()).rejects.toThrow(/staff_invite/);
  const browser = await t.login(a.email);
  await browser.start();
  const intent = { action: 'invite', target };
  expect((await browser.send({ command: 'options', intent })).status).toBe(403);
  const one = await t.active(a), two = await t.active(a);
  const expired = await one.signed('invite', a.first, target);
  t.h.tick(5 * MIN);
  expect((await one.send(expired)).status).toBe(403);
  const signed = await one.signed('invite', a.first, target);
  for (const changed of [{ ...intent, target: a.uid }, { ...intent, action: 'grant' }]) {
    expect((await one.send({ ...signed, intent: changed })).status).toBe(403);
  }
  expect((await two.send(signed)).status).toBe(403);
  const competing = await two.signed('invite', a.second, target);
  await db.prepare("CREATE TRIGGER omit_notice BEFORE INSERT ON staff_alerts BEGIN SELECT RAISE(IGNORE); END").run();
  expect((await one.send(signed)).status).toBe(403);
  await db.prepare('DROP TRIGGER omit_notice').run();
  expect(await count('staff_members', 'user_id=?', target)).toBe(0);
  expect(await count('sessions', 'user_id=? AND revoked_at IS NULL', target)).toBe(1);
  const results = await Promise.all([one.send(signed), two.send(competing)]);
  expect(results.map(r => r.status).sort()).toEqual([200, 403]);
  expect((await one.send(signed)).status).toBe(403);
  expect((await two.send(competing)).status).toBe(403);
  expect(await count('staff_members', "user_id=? AND state='invited'", target)).toBe(1);
  expect(await count('sessions', 'user_id=? AND revoked_at IS NULL', target)).toBe(0);
  expect(await count('staff_roles', 'user_id=?', target)).toBe(0);
  expect((await one.send(await one.signed('grant', a.first, target))).status).toBe(403);
  const receipts = await db.prepare(`SELECT l.id FROM activity_log l JOIN staff_proofs p ON p.operation=l.id
    JOIN staff_receipts r ON r.operation=l.id JOIN users u ON u.id=l.entity_id
    WHERE l.action='invite' AND l.user_id=? AND l.entity_id=? AND length(l.ip_hash)=64
    AND json_extract(l.details,'$.result')='success' AND u.security_version=r.version_before+1`).bind(a.uid, target).all<{ id: string }>();
  expect(receipts.results).toHaveLength(1);
  for (const uid of [a.uid, target]) expect(await count('staff_alerts', 'operation=? AND recipient=?', receipts.results[0]!.id, uid)).toBe(1);
  const revoked = await two.signed('invite', a.second, await userId((await t.h.customer()).email));
  await one.ok(await one.signed('codes', a.first));
  expect((await two.send(revoked)).status).toBe(403);
  expect(await count('staff_members')).toBe(2);
});

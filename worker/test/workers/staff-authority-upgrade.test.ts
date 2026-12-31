import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { scheduled, schema, userId } from './support/account-owner-fixtures';
import { authHarness, publishSyntheticConsent } from './support/auth-harness';
import { count, db, testEnv } from './support/identity-fixtures';
import { staffAuthenticator } from './support/staff-authenticator';
import { staffClient } from './support/staff-harness';

it('preserves a live 0017 enrollment and open deletion across late 0018 failure, upgrade and replay', async () => {
  const migrations = testEnv.TEST_MIGRATIONS;
  await applyD1Migrations(db, migrations.slice(0, 17));
  await publishSyntheticConsent();
  const t = await staffClient(await authHarness());
  const open = await scheduled(t.h);
  const { email } = await t.h.customer();
  const uid = await userId(email);
  const op = crypto.randomUUID(), at = t.h.now().toISOString();
  // Original 0017 operator contract, before the new schema requires prepared transfers.
  await db.batch([
    db.prepare(`INSERT INTO activity_log(id,user_id,actor_type,action,entity_type,entity_id,details,created_at)
      VALUES(?,'offline','system','invite','user',?,?,?)`).bind(op, uid, JSON.stringify({ operation: op, result: 'success' }), at),
    db.prepare("INSERT INTO staff_context(singleton,operation,action,actor,target,at_time) VALUES(1,?,'invite','offline',?,?)").bind(op, uid, at),
    db.prepare("INSERT INTO staff_members(user_id,state,generation) VALUES(?,'invited',?)").bind(uid, op),
    db.prepare('UPDATE users SET security_version=security_version+1,updated_at=? WHERE id=?').bind(at, uid),
    db.prepare('INSERT INTO staff_alerts VALUES(?,?)').bind(op, uid),
    db.prepare('DELETE FROM staff_context'),
  ]);
  const b = await t.login(email);
  expect(await b.start()).toBe('enrollment');
  const snapshot = async () => (await db.batch(['users', 'deletion_requests', 'sessions', 'activity_log',
    'staff_bindings', 'staff_receipts', 'staff_alerts'].map(name => db.prepare('SELECT * FROM ' + name + ' ORDER BY 1'))
    .concat(db.prepare('SELECT user_id,state,generation,failures,retry_at FROM staff_members')))).map(r => r.results);
  const before = await snapshot();
  await db.prepare('CREATE TRIGGER staff_cleanup_staging AFTER INSERT ON staff_context BEGIN SELECT 1; END').run();
  const original = await schema();
  await expect(applyD1Migrations(db, migrations)).rejects.toThrow(/already exists/);
  expect(await count('d1_migrations')).toBe(17);
  expect(await schema()).toEqual(original);
  expect(await snapshot()).toEqual(before);
  await db.prepare('DROP TRIGGER staff_cleanup_staging').run();
  await applyD1Migrations(db, migrations);
  const upgraded = await schema();
  await applyD1Migrations(db, migrations);
  expect(await count('d1_migrations')).toBe(migrations.length); // Replay must not duplicate migrations.
  expect(await schema()).toEqual(upgraded);
  expect(await snapshot()).toEqual(before);
  expect(await count('staff_members', 'transfer_approval IS NULL')).toBe(1);
  const first = await staffAuthenticator();
  expect(await b.register(first)).toEqual({ remaining: 1 });
  const second = await staffAuthenticator();
  const { codes } = await b.register(second);
  expect(await t.operator('bootstrap', uid)).toBe(true);
  const owner = await t.active({ uid, email, first, second, codes });
  await owner.ok(await owner.signed('hold', first, open.requestId));
  expect(await count('deletion_requests', 'hold=1')).toBe(1);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');
});

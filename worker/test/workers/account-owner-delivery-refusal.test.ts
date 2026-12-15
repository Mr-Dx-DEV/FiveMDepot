import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { authHarness, publishSyntheticConsent } from './support/auth-harness';
import { CLEANUP, purgeBatch, rows, schema, scheduled } from './support/account-owner-fixtures';
import { count, db, testEnv } from './support/identity-fixtures';

// Phase 4G review round 1 closure. Own database: a 0013 purge that kept an owner mail delivery is
// reachable, 0014 does not check it, so 0015 must refuse it alone, change nothing, and apply once
// the operator removes the row.

const migrations = testEnv.TEST_MIGRATIONS.slice(0, 15);

it('refuses 0015 over a 0013 purge that kept a mail delivery, until an operator removes it', async () => {
  await applyD1Migrations(db, migrations.slice(0, 13));
  await publishSyntheticConsent();
  const h = await authHarness();
  const a = await scheduled(h);
  await purgeBatch(a.uid, a.requestId, a.purgeAfter, [CLEANUP.deliveries]);
  expect(await count('mail_deliveries', 'user_id = ?', a.uid)).toBeGreaterThan(0);
  await applyD1Migrations(db, migrations.slice(0, 14));
  const before = await schema();
  const data = await rows();
  await expect(applyD1Migrations(db, migrations)).rejects.toThrow(/CHECK constraint/);
  expect(await schema()).toEqual(before);
  expect(await rows()).toEqual(data);
  expect(await count('d1_migrations')).toBe(14);
  await db.prepare('DELETE FROM mail_deliveries WHERE user_id = ?').bind(a.uid).run();
  await applyD1Migrations(db, migrations);
  expect(await count('d1_migrations')).toBe(15);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});

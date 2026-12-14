import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { authHarness, publishSyntheticConsent } from './support/auth-harness';
import { CLEANUP, purgeBatch, rows, schema, scheduled } from './support/account-owner-fixtures';
import { count, db, testEnv } from './support/identity-fixtures';

// Phase 4G review round 1 closure. Separate database: 0015 export-refusal case only.
// An export reservation kept by a 0013 purge is reachable. 0014 does not check it, so 0015 must
// refuse it alone, leave schema, data and ledger unchanged, and apply once the operator removes it.
// Guard refusals use their own database.

const migrations = testEnv.TEST_MIGRATIONS.slice(0, 15);

it('refuses 0015 over a 0013 purge that kept an export reservation, until an operator removes it', async () => {
  await applyD1Migrations(db, migrations.slice(0, 13));
  expect(await count('d1_migrations')).toBe(13);
  await publishSyntheticConsent();
  const h = await authHarness();
  const a = await scheduled(h, { exported: true });
  await purgeBatch(a.uid, a.requestId, a.purgeAfter, [CLEANUP.exports]); // reachable on 0013
  expect(await count('account_exports', 'user_id = ?', a.uid)).toBeGreaterThan(0);
  expect(await count('users', "id = ? AND status = 'deleted'", a.uid)).toBe(1);
  await applyD1Migrations(db, migrations.slice(0, 14)); // 0014 does not check the cleanup
  expect(await count('d1_migrations')).toBe(14);
  const ledger = async () => (await db.prepare('SELECT * FROM d1_migrations ORDER BY id').all()).results;
  const beforeLedger = await ledger();
  const before = await schema();
  const data = await rows();
  await expect(applyD1Migrations(db, migrations)).rejects.toThrow(/CHECK constraint/);
  expect(await schema()).toEqual(before);
  expect(await rows()).toEqual(data);
  expect(await count('d1_migrations')).toBe(14);
  expect(await ledger()).toEqual(beforeLedger);
  await db.prepare('DELETE FROM account_exports WHERE user_id = ?').bind(a.uid).run();
  await applyD1Migrations(db, migrations);
  expect(await count('d1_migrations')).toBe(15);
  const repaired = { schema: await schema(), rows: await rows(), ledger: await ledger() };
  await applyD1Migrations(db, migrations);
  expect({ schema: await schema(), rows: await rows(), ledger: await ledger() }).toEqual(repaired);
  expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});

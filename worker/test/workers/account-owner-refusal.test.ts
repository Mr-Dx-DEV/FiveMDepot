import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { authHarness, publishSyntheticConsent } from './support/auth-harness';
import { CLEANUP, purgeBatch, rows, schema, scheduled } from './support/account-owner-fixtures';
import { count, db, testEnv } from './support/identity-fixtures';

// Phase 4G review round 1 closure. Database at 0013.
// 1. The 0012 purge guard already refuses a purge that keeps a session, a proof, or a preference.
//    The refusal rolls the whole batch back at that earlier boundary.
// 2. An export reservation kept by a 0013 purge is reachable. 0014 does not check it, so 0015 must
//    refuse it alone, leave schema, data and ledger unchanged, and apply once the operator removes it.
// Mail deliveries have their own database (account-owner-delivery-refusal.test.ts).

const migrations = testEnv.TEST_MIGRATIONS;

it('0012 refuses a purge that keeps a session, a proof, or a preference, and rolls the batch back', async () => {
  await applyD1Migrations(db, migrations.slice(0, 13));
  await publishSyntheticConsent();
  const h = await authHarness();
  for (const [name, keep, setup] of [
    ['session', CLEANUP.sessions, {}],
    ['proof', CLEANUP.proofs, {}],
    ['preference', CLEANUP.preferences, { preference: true }],
  ] as const) {
    const a = await scheduled(h, setup);
    const before = await rows();
    await expect(purgeBatch(a.uid, a.requestId, a.purgeAfter, [keep]), name).rejects.toThrow(/account_purge_invalid/);
    expect(await rows(), `${name}: rolled back`).toEqual(before);
    expect(await count('users', "id = ? AND status <> 'deleted'", a.uid), name).toBe(1);
    expect(await count('deletion_requests', 'user_id = ? AND purged_at IS NULL', a.uid), name).toBe(1);
  }
});

it('refuses 0015 over a 0013 purge that kept an export reservation, until an operator removes it', async () => {
  const h = await authHarness();
  const a = await scheduled(h, { exported: true });
  await purgeBatch(a.uid, a.requestId, a.purgeAfter, [CLEANUP.exports]); // reachable on 0013
  expect(await count('account_exports', 'user_id = ?', a.uid)).toBeGreaterThan(0);
  expect(await count('users', "id = ? AND status = 'deleted'", a.uid)).toBe(1);
  await applyD1Migrations(db, migrations.slice(0, 14)); // 0014 does not check the cleanup
  const before = await schema();
  const data = await rows();
  await expect(applyD1Migrations(db, migrations)).rejects.toThrow(/CHECK constraint/);
  expect(await schema()).toEqual(before);
  expect(await rows()).toEqual(data);
  expect(await count('d1_migrations')).toBe(14);
  await db.prepare('DELETE FROM account_exports WHERE user_id = ?').bind(a.uid).run();
  await applyD1Migrations(db, migrations);
  expect(await count('d1_migrations')).toBe(15);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});

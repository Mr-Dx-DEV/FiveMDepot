import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { purgeDeletionRequest } from '../../src/lib/account-store';
import { deliveryStatement } from '../../src/lib/mail-delivery';
import { authHarness, publishSyntheticConsent } from './support/auth-harness';
import { rows, schema, scheduled } from './support/account-owner-fixtures';
import { count, db, testEnv } from './support/identity-fixtures';

// Phase 4G review round 1 closure. Own database at 0014: a validly sealed purge (full cleanup) is
// followed by an owner mail delivery, which 0014 still allows. 0015 must refuse that, change
// nothing, and apply once the operator removes the row.

const migrations = testEnv.TEST_MIGRATIONS.slice(0, 15);

it('refuses 0015 over a delivery recorded after a validly sealed 0014 purge', async () => {
  await applyD1Migrations(db, migrations.slice(0, 14));
  await publishSyntheticConsent();
  const h = await authHarness();
  const a = await scheduled(h);
  expect((await purgeDeletionRequest(db, a.requestId, a.purgeAfter)).ok).toBe(true);
  expect(await count('users', "id = ? AND status = 'deleted'", a.uid)).toBe(1);
  await deliveryStatement(db, { id: crypto.randomUUID(), template: 'new-sign-in', mailClass: 'routine', userId: a.uid }, h.now()).run();
  expect(await count('mail_deliveries', 'user_id = ?', a.uid)).toBe(1);
  const before = await schema();
  const data = await rows();
  await expect(applyD1Migrations(db, migrations)).rejects.toThrow(/CHECK constraint/);
  expect(await schema()).toEqual(before);
  expect(await rows()).toEqual(data);
  expect(await count('d1_migrations')).toBe(14);
  await db.prepare('DELETE FROM mail_deliveries WHERE user_id = ?').bind(a.uid).run();
  await applyD1Migrations(db, migrations);
  expect(await count('d1_migrations')).toBe(15);
});

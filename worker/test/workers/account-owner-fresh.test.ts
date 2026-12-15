import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { purgeDeletionRequest } from '../../src/lib/account-store';
import { deliveryStatement } from '../../src/lib/mail-delivery';
import { authHarness, publishSyntheticConsent } from './support/auth-harness';
import { scheduled } from './support/account-owner-fixtures';
import { count, db, testEnv } from './support/identity-fixtures';

// Phase 4G review round 1 closure. Clean database through 0015: a mail delivery can no longer be
// recorded for a tombstoned account (the one owner-linked table that lacked a live-owner check).

it('rejects a mail delivery for a tombstoned account on a clean 0015 database', async () => {
  await applyD1Migrations(db, testEnv.TEST_MIGRATIONS.slice(0, 15));
  expect(await count('d1_migrations')).toBe(15);
  await publishSyntheticConsent();
  const h = await authHarness();
  const a = await scheduled(h);
  expect((await purgeDeletionRequest(db, a.requestId, a.purgeAfter)).ok).toBe(true);
  await expect(deliveryStatement(db, { id: crypto.randomUUID(), template: 'new-sign-in', mailClass: 'routine', userId: a.uid }, h.now()).run())
    .rejects.toThrow(/mail_delivery_invalid/);
  expect(await count('mail_deliveries', 'user_id = ?', a.uid)).toBe(0);
});

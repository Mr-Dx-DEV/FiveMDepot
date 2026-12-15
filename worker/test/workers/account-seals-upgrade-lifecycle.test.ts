import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { purgeDeletionRequest } from '../../src/lib/account-store';
import { authHarness, publishSyntheticConsent } from './support/auth-harness';
import { acct, grant, setDeletionHold, scheduled } from './support/account-owner-fixtures';
import { count, db, scheduledDeletionUser, testEnv, testKeys, T0 } from './support/identity-fixtures';

// Carry real grace sessions and a hold across the upgrade in a separate local database.
const migrations = testEnv.TEST_MIGRATIONS.slice(0, 15);

it('post-upgrade lifecycle behaves correctly on the 0015 schema', async () => {
  await applyD1Migrations(db, migrations.slice(0, 13));
  expect(await count('d1_migrations')).toBe(13);
  await publishSyntheticConsent();
  const h = await authHarness();
  const keys = await testKeys();

  // Open deletion: direct DB creation; signIn gives a browser session at the bumped security_version.
  const openUser = await scheduledDeletionUser(keys, T0);
  const openGrace = await h.signIn(openUser.email);

  // Cancelled deletion: direct DB creation; signIn gives a browser in the deletion-grace restricted
  // state; then grant + POST /deletion/cancel via the application routes.
  const cancelledUser = await scheduledDeletionUser(keys, T0);
  const cancelledBrowser = await h.signIn(cancelledUser.email);
  await grant(h, cancelledBrowser, cancelledUser.email, 'deletion_cancel');
  expect((await acct(h, cancelledBrowser, 'POST', '/deletion/cancel')).status).toBe(200);

  // Held deletion: direct DB only (no session needed for the purgeDeletionRequest assertions).
  const heldUser = await scheduledDeletionUser(keys, T0);
  expect(await setDeletionHold(db, heldUser.requestId, true, h.now())).toBe(true);
  const heldPurgeAfter = (await db.prepare('SELECT purge_after AS p FROM deletion_requests WHERE id = ?')
    .bind(heldUser.requestId).first<string>('p'))!;

  await h.flush();
  await applyD1Migrations(db, migrations.slice(0, 14));
  expect(await count('d1_migrations')).toBe(14);
  await applyD1Migrations(db, migrations);
  expect(await count('d1_migrations')).toBe(15);

  // Upgraded rows behave: restricted where open, normal where cancelled.
  expect((await acct(h, openGrace, 'GET', '/profile')).status).toBe(403);
  expect((await acct(h, cancelledBrowser, 'GET', '/profile')).status).toBe(200);
  // A bare purge marker without the proper batch is refused by the foreign key constraint.
  await expect(
    db.prepare('UPDATE deletion_requests SET purged_at = purge_after, purge_op = ? WHERE id = ?')
      .bind(crypto.randomUUID(), openUser.requestId).run(),
  ).rejects.toThrow(/FOREIGN KEY constraint failed|internal error/);
  expect((await acct(h, openGrace, 'GET', '/profile')).status).toBe(403);

  // The full deletion lifecycle still completes after the upgrade.
  await grant(h, openGrace, openUser.email, 'deletion_cancel');
  expect((await acct(h, openGrace, 'POST', '/deletion/cancel')).status).toBe(200);
  expect((await acct(h, openGrace, 'GET', '/profile')).status).toBe(200);
  const due = new Date(Date.parse(heldPurgeAfter) + 60_000);
  expect((await purgeDeletionRequest(db, heldUser.requestId, due)).ok).toBe(false); // held blocks purge
  expect(await setDeletionHold(db, heldUser.requestId, false, due)).toBe(true);
  expect((await purgeDeletionRequest(db, heldUser.requestId, new Date(due.getTime() + 1))).ok).toBe(true);

  // A fresh scheduled deletion account also behaves correctly under 0015.
  const againUser = await scheduled(h);
  h.inbox(againUser.email);
  const againGrace = await h.signIn(againUser.email);
  expect((await acct(h, againGrace, 'GET', '/profile')).status).toBe(403);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});

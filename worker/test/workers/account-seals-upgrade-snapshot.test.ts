import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { purgeDeletionRequest, setDeletionHold } from '../../src/lib/account-store';
import { acct, grant, scheduled, schema, userId } from './support/account-owner-fixtures';
import { authHarness, publishSyntheticConsent } from './support/auth-harness';
import { count, DAY, db, scheduledDeletionUser, testEnv, testKeys } from './support/identity-fixtures';

// Phase 4G: 0014 upgrades a populated 0013 that holds every lifecycle state without changing any
// row; 0015 also applies cleanly over a fully cleaned purge. Use guarded store fixtures for open, held and purged users.
// Post-upgrade lifecycle behavior lives in account-seals-upgrade-lifecycle.test.ts.

const migrations = testEnv.TEST_MIGRATIONS.slice(0, 15);
const TABLES: Record<string, string> = {
  deletion_requests: 'id, user_id, requested_at, purge_after, request_op, cancelled_at, cancel_op, hold, hold_changed_at, purged_at, purge_op',
  deletion_notices: '*', reauth_grants: '*', account_exports: '*', notification_preferences: '*', users: '*', sessions: '*',
  auth_tokens: '*', auth_operations: '*', security_events: '*', mail_deliveries: '*', consent_records: '*',
};
const snapshot = async () => Promise.all(
  Object.entries(TABLES).map(async ([t, cols]) => (await db.prepare(`SELECT ${cols} FROM ${t} ORDER BY 1`).all()).results),
);

it('upgrades a populated 0013 through 0014 and 0015 without changing any row', async () => {
  expect(migrations.slice(13).map(m => m.name)).toEqual(['0014_lifecycle_seals.sql', '0015_purged_owner_invariants.sql']);
  await applyD1Migrations(db, migrations.slice(0, 13));
  expect(await count('d1_migrations')).toBe(13);
  await publishSyntheticConsent();
  const keys = await testKeys();

  const h = await authHarness();
  const open = await scheduledDeletionUser(keys, h.now());
  const held = await scheduledDeletionUser(keys, h.now());
  expect(await setDeletionHold(db, held.requestId, true, h.now())).toBe(true);
  const purged = await scheduledDeletionUser(keys, h.now());
  const due = new Date(h.now().getTime() + 14 * DAY);
  expect((await purgeDeletionRequest(db, purged.requestId, due)).ok).toBe(true);
  expect(await count('users', "id = ? AND status = 'deleted'", purged.userId)).toBe(1);

  // Exercise linked notices and grant consumption through the routes on 0013.
  const cancelled = await scheduled(h);
  h.inbox(cancelled.email);
  const grace = await h.signIn(cancelled.email);
  await grant(h, grace, cancelled.email, 'deletion_cancel');
  expect((await acct(h, grace, 'POST', '/deletion/cancel')).status).toBe(200);
  const exporter = await h.customer();
  await grant(h, exporter.browser, exporter.email, 'export');
  expect((await acct(h, exporter.browser, 'POST', '/export')).status).toBe(200);
  await h.flush();
  expect(await count('account_exports', 'user_id = ?', await userId(exporter.email))).toBe(1);
  expect(await count('deletion_notices', 'request_id = ?', cancelled.requestId)).toBe(2);
  expect(await count('deletion_requests', 'id = ? AND cancelled_at IS NOT NULL', cancelled.requestId)).toBe(1);
  expect(await count('deletion_requests', 'id = ? AND hold = 0 AND cancelled_at IS NULL AND purged_at IS NULL', open.requestId)).toBe(1);
  expect(await count('deletion_requests', 'id = ? AND hold = 1', held.requestId)).toBe(1);
  expect(await count('deletion_requests')).toBe(4);

  const populated = await snapshot();
  const schemaBefore = await schema();

  // 0014 changes the schema and preserves all populated rows.
  await applyD1Migrations(db, migrations.slice(0, 14));
  await applyD1Migrations(db, migrations.slice(0, 14));
  expect(await count('d1_migrations')).toBe(14);
  expect(await snapshot()).toEqual(populated);
  expect(await schema()).not.toEqual(schemaBefore); // 0014 adds triggers/FKs

  // 0015 applies (no residual personal data on deleted users) and is idempotent.
  await applyD1Migrations(db, migrations);
  await applyD1Migrations(db, migrations);
  expect(await count('d1_migrations')).toBe(15);
  expect(await snapshot()).toEqual(populated);
  expect(await count('sqlite_master', "name = 'lifecycle_preflight'")).toBe(0);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');
});

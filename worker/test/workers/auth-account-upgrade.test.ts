import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { deliveryStatement } from '../../src/lib/mail-delivery';
import { activeUser, at, count, db, MIN, onboardedUser, T0, testEnv, testKeys } from './support/identity-fixtures';

// Phase 4G: 0012 (account lifecycle) and 0013 (forward correction of the 0009 proof_requests time
// checks) upgrade a populated 0011 without changing existing rows, replay as no-ops, and 0013
// refuses to apply over a non-canonical proof request. Local D1 only.

const migrations = testEnv.TEST_MIGRATIONS.slice(0, 15);
const TABLES = ['users', 'sessions', 'auth_tokens', 'consent_records', 'signup_activations', 'mail_deliveries', 'proof_requests', 'auth_operations', 'security_events'];
const snapshot = async () => Promise.all(TABLES.map(async (t) => (await db.prepare(`SELECT * FROM ${t} ORDER BY 1`).all()).results));
const schema = async () => (await db.prepare('SELECT name, sql FROM sqlite_master ORDER BY name').all()).results;
const hex = (c: string) => c.repeat(64);
const proofRequest = (created: string, expires: string, id: string = crypto.randomUUID()) =>
  db.prepare("INSERT INTO proof_requests (id, purpose, binding_hash, target_digest, created_at, expires_at) VALUES (?, 'login', ?, ?, ?, ?)")
    .bind(id, hex('a'), hex('b'), created, expires).run();

it('upgrades a populated 0011 through 0012 and 0013, refusing a non-canonical proof request', async () => {
  expect(migrations.map((m) => m.name).slice(11, 13)).toEqual(['0012_account_lifecycle.sql', '0013_proof_request_times.sql']);
  await applyD1Migrations(db, migrations.slice(0, 11));
  const keys = await testKeys();
  const user = await activeUser(keys);
  await onboardedUser(keys);
  await deliveryStatement(db, { id: crypto.randomUUID(), template: 'deletion-scheduled', mailClass: 'critical', userId: user.userId, state: 'held' }, T0).run();
  await proofRequest(T0.toISOString(), at(10 * MIN).toISOString());

  // The 0009 defect this corrects: a value strftime() cannot parse passes 0009's CHECKs.
  const bad = crypto.randomUUID();
  await proofRequest(T0.toISOString(), 'later', bad);
  const populated = await snapshot();

  await applyD1Migrations(db, migrations.slice(0, 12));
  await applyD1Migrations(db, migrations.slice(0, 12));
  expect(await count('d1_migrations')).toBe(12);
  expect(await snapshot()).toEqual(populated);

  // 0013 aborts as a whole while the bad row exists: schema, rows and ledger unchanged.
  const before = await schema();
  await expect(applyD1Migrations(db, migrations.slice(0, 13))).rejects.toThrow(/CHECK constraint/);
  expect(await schema()).toEqual(before);
  expect(await snapshot()).toEqual(populated);
  expect(await count('d1_migrations')).toBe(12);
  expect(await count('sqlite_master', "name = 'proof_requests_preflight'")).toBe(0);

  await db.prepare('DELETE FROM proof_requests WHERE id = ?').bind(bad).run();
  const clean = await snapshot();
  await applyD1Migrations(db, migrations.slice(0, 13));
  await applyD1Migrations(db, migrations.slice(0, 13));
  expect(await count('d1_migrations')).toBe(13);
  expect(await snapshot()).toEqual(clean);
  expect(await count('sqlite_master', "name = 'proof_requests_preflight'")).toBe(0);

  // After 0013: NULL-safe canonical times on insert; canonical rows still accepted; still append-only.
  for (const [created, expires] of [
    [T0.toISOString(), 'later'], ['invalid', 'invalid2'], [T0.toISOString(), '2026-12-14T10:05:00Z'],
    ['2026-12-14 10:00:00.000', at(MIN).toISOString()], [T0.toISOString(), '2026-02-30T10:00:00.000Z'],
  ] as const) {
    await expect(proofRequest(created, expires)).rejects.toThrow(/invalid_identity_time/);
  }
  await proofRequest(at(MIN).toISOString(), at(5 * MIN).toISOString());
  await expect(proofRequest(at(MIN).toISOString(), at(31 * MIN + 1).toISOString())).rejects.toThrow(/CHECK constraint/);
  await expect(db.prepare("UPDATE proof_requests SET expires_at = '2099-01-01T00:00:00.000Z'").run()).rejects.toThrow(/proof_request_immutable/);

  // The rewritten status trigger keeps every 0004 edge and adds only active>deleted (guarded).
  await db.prepare("UPDATE users SET status = 'suspended', updated_at = ? WHERE id = ?").bind(at(MIN).toISOString(), user.userId).run();
  await db.prepare("UPDATE users SET status = 'active', updated_at = ? WHERE id = ?").bind(at(2 * MIN).toISOString(), user.userId).run();
  await expect(db.prepare("UPDATE users SET status = 'deleted' WHERE id = ?").bind(user.userId).run()).rejects.toThrow(/account_purge_invalid/);
  await expect(db.prepare("UPDATE users SET status = 'deleted' WHERE status = 'onboarding'").run()).rejects.toThrow(/user_status_transition|account_purge_invalid/);

  // New tables refuse rows that did not come through their guarded paths.
  await expect(db.prepare("INSERT INTO account_exports (id, user_id, created_at) VALUES (?, ?, ?)").bind(crypto.randomUUID(), user.userId, T0.toISOString()).run())
    .rejects.toThrow(/reauth_grant_invalid/);
  await expect(db.prepare(`INSERT INTO reauth_grants (id, token_id, user_id, session_id, action, binding_hash, security_version, created_at, expires_at)
    VALUES (?, ?, ?, ?, 'export', ?, 0, ?, ?)`).bind(crypto.randomUUID(), crypto.randomUUID(), user.userId, (user.session as { sessionId: string }).sessionId, hex('c'), T0.toISOString(), at(10 * MIN).toISOString()).run())
    .rejects.toThrow();
  await expect(db.prepare(`INSERT INTO deletion_requests (id, user_id, requested_at, purge_after, request_op) VALUES (?, ?, ?, ?, ?)`)
    .bind(crypto.randomUUID(), user.userId, T0.toISOString(), at(14 * 86_400_000).toISOString(), crypto.randomUUID()).run())
    .rejects.toThrow(/deletion_request_invalid/);

  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');
});

it('replays every migration as a no-op and exposes the 4G objects (fresh apply: every test file)', async () => {
  await applyD1Migrations(db, migrations);
  const first = await schema();
  await applyD1Migrations(db, migrations);
  expect(await schema()).toEqual(first);
  expect(await count('d1_migrations')).toBe(15);
  const names = first.map((r) => (r as { name: string }).name);
  for (const table of ['reauth_grants', 'notification_preferences', 'account_exports', 'deletion_requests', 'deletion_notices']) expect(names).toContain(table);
  for (const trigger of ['reauth_grants_update_guard', 'users_purge_guard', 'auth_operations_purge_seal', 'proof_requests_utc_insert',
    'deletion_request_seal', 'deletion_cancel_seal', 'deletion_purge_seal', 'deletion_requests_hold_order',
    'deletion_requests_unsealed_insert', 'deletion_requests_unsealed_cancel', 'mail_deliveries_deleted_owner']) expect(names).toContain(trigger);
  expect(names).not.toContain('lifecycle_preflight');
  expect(names).not.toContain('purged_owner_preflight');
});

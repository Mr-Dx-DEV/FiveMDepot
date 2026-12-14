import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { deliveryStatement, recordDelivery, type DeliveryState } from '../../src/lib/mail-delivery';
import { activeUser, at, count, db, onboardedUser, T0, testEnv, testKeys } from './support/identity-fixtures';

// Phase 4F: 0011 upgrades a populated 0010, refuses non-canonical rows without changing anything,
// and then enforces canonical times and forward-only states. Local D1 only.

// Through 0011 only: later migrations have their own upgrade tests (auth-account-upgrade).
const migrations = testEnv.TEST_MIGRATIONS.slice(0, 11);
const TABLES = ['users', 'sessions', 'auth_tokens', 'consent_records', 'signup_activations'];
const snapshot = async (tables: string[]) =>
  Promise.all(tables.map(async (t) => (await db.prepare(`SELECT * FROM ${t} ORDER BY 1`).all()).results));
const schema = async () => (await db.prepare('SELECT name, sql FROM sqlite_master ORDER BY name').all()).results;
const insert = (state: string, created: string, updated = created, id: string = crypto.randomUUID()) =>
  db.prepare("INSERT INTO mail_deliveries (id, template, class, user_id, state, created_at, updated_at) VALUES (?, 'magic-link', 'critical', ?, ?, ?, ?)")
    .bind(id, crypto.randomUUID(), state, created, updated).run();

const BAD_TIMES = [
  'invalid', '', '2026-12-14', '2026-12-14T10:00:00Z', '2026-12-14 10:00:00.000', '2026-12-14T10:00:00.000+00:00',
  '2026-02-30T10:00:00.000Z', '2026-12-14T24:00:00.000Z',
];
const STATES: DeliveryState[] = ['held', 'pending', 'accepted', 'rejected', 'suppressed', 'delayed', 'unknown'];
const ALLOWED = [
  'held>pending', 'held>rejected',
  'pending>accepted', 'pending>rejected', 'pending>suppressed', 'pending>delayed', 'pending>unknown',
  'unknown>accepted', 'unknown>rejected', 'unknown>suppressed', 'unknown>delayed',
  'delayed>accepted', 'delayed>rejected', 'delayed>suppressed',
  'accepted>rejected', 'accepted>suppressed',
];

/** A row brought to `state` through allowed transitions only. */
async function rowIn(state: DeliveryState): Promise<string> {
  const id = crypto.randomUUID();
  const first = state === 'held' ? 'held' : 'pending';
  await deliveryStatement(db, { id, template: 'magic-link', mailClass: 'critical', userId: crypto.randomUUID(), state: first }, T0).run();
  if (state !== 'held' && state !== 'pending') expect(await recordDelivery(db, id, state, at(1))).toBe(true);
  return id;
}

it('upgrades populated 0009 through 0011, then enforces times and states', async () => {
  await applyD1Migrations(db, migrations.slice(0, 9));
  const keys = await testKeys();
  await activeUser(keys);
  await onboardedUser(keys);
  const identity = await snapshot(TABLES);
  await applyD1Migrations(db, migrations.slice(0, 10));
  expect(await snapshot(TABLES)).toEqual(identity);
  for (const state of STATES) await rowIn(state);

  // An existing non-canonical row stops the upgrade and nothing changes.
  const bad = crypto.randomUUID();
  await insert('pending', 'invalid', 'invalid', bad);
  const before = { schema: await schema(), rows: await snapshot(['mail_deliveries']) };
  await expect(applyD1Migrations(db, migrations)).rejects.toThrow(/CHECK constraint/);
  expect(await schema()).toEqual(before.schema);
  expect(await snapshot(['mail_deliveries'])).toEqual(before.rows);
  expect(await count('d1_migrations')).toBe(10);
  await db.prepare('DELETE FROM mail_deliveries WHERE id = ?').bind(bad).run();

  const rows = await snapshot(['mail_deliveries']);
  await applyD1Migrations(db, migrations);
  await applyD1Migrations(db, migrations);
  expect(await count('d1_migrations')).toBe(11);
  expect(await snapshot(TABLES)).toEqual(identity);
  expect(await snapshot(['mail_deliveries'])).toEqual(rows);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');
  expect(await count('sqlite_master', "name = 'signup_restart_proved'")).toBe(0);
  expect(await count('sqlite_master', "tbl_name = 'mail_deliveries' AND type = 'trigger'")).toBe(2);
  expect(await count('sqlite_master', "name IN ('idx_mail_deliveries_state', 'idx_mail_deliveries_created')")).toBe(2);

  const good = '2026-12-14T10:00:00.000Z';
  for (const value of BAD_TIMES) {
    await expect(insert('pending', value)).rejects.toThrow(/CHECK constraint/);
    await expect(insert('pending', good, value)).rejects.toThrow(/CHECK constraint/);
  }
  const pending = await rowIn('pending');
  // Values that sort after the current one, so the CHECK decides and not the ordering guard.
  for (const value of ['invalid', '2027-02-30T10:00:00.000Z', '2027-01-01T00:00:00Z']) {
    await expect(db.prepare("UPDATE mail_deliveries SET state = 'accepted', updated_at = ? WHERE id = ?").bind(value, pending).run())
      .rejects.toThrow(/CHECK constraint/);
  }
  await expect(insert('pending', good, '2026-12-14T09:59:59.999Z')).rejects.toThrow(/CHECK constraint/);
  await expect(insert('accepted', good)).rejects.toThrow(/mail_delivery_invalid/);
  for (const from of STATES) {
    for (const to of STATES) {
      const id = await rowIn(from);
      const write = db.prepare('UPDATE mail_deliveries SET state = ?, updated_at = ? WHERE id = ?').bind(to, at(2).toISOString(), id).run();
      if (ALLOWED.includes(`${from}>${to}`)) await write;
      else await expect(write).rejects.toThrow(/mail_delivery_invalid/);
    }
  }
});

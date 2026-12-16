import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { activeUser, count, db, T0, testEnv, testKeys } from './support/identity-fixtures';

it('refuses unexplained 0015 identities without changing schema, rows or ledger', async () => {
  const m = testEnv.TEST_MIGRATIONS;
  await applyD1Migrations(db, m.slice(0, 15));
  const a = await activeUser(await testKeys());
  await db.prepare("INSERT INTO oauth_identities(id,user_id,provider,provider_subject,linked_at) VALUES(?,?,'google','legacy',?)")
    .bind(crypto.randomUUID(), a.userId, T0.toISOString()).run();
  const snapshot = async () => (await db.batch(['SELECT sql FROM sqlite_master ORDER BY name', 'SELECT * FROM oauth_identities', 'SELECT * FROM d1_migrations'].map(q => db.prepare(q)))).map(r => r.results);
  const before = await snapshot();
  await expect(applyD1Migrations(db, m.slice(0, 16))).rejects.toThrow(/CHECK constraint/);
  expect(await snapshot()).toEqual(before);
  expect(await count('d1_migrations')).toBe(15);
});

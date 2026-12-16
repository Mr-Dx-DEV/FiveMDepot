import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { lookupSession } from '../../src/lib/session-store';
import { activeUser, count, db, T0, testEnv, testKeys } from './support/identity-fixtures';

it('preserves a populated 0005 and rolls back late failures in the 4D, 4E, 4F and 4G migrations', async () => {
  const migrations = testEnv.TEST_MIGRATIONS;
  await applyD1Migrations(db, migrations.slice(0,5));
  const u = await activeUser(await testKeys());
  const schema = async () => (await db.prepare('SELECT name,sql FROM sqlite_master ORDER BY name').all()).results;
  for (const index of [5,6,7,8,9,10,11,12]) {
    const before = await schema();
    const m = migrations[index]!;
    const failure = { ...m, queries: [...m.queries, 'CREATE TABLE users (x TEXT)'] };
    await expect(applyD1Migrations(db,[failure])).rejects.toThrow(/already exists/);
    expect(await schema()).toEqual(before);
    expect(await count('d1_migrations')).toBe(index);
    for (let attempt = 0; attempt < 2; attempt++) {
      await applyD1Migrations(db, migrations.slice(0,index+1));
      expect(await count('d1_migrations')).toBe(index+1);
      expect((await lookupSession(db,u.session.token,T0))?.userId).toBe(u.userId);
      expect(await count('consent_records')).toBe(0);
      expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
    }
  }
});

import { expect, it } from 'vitest';
import { purgeExpiredIdentityRecords } from '../../src/lib/identity-retention';
import { createIdentityStatement } from '../../src/lib/oauth-store';
import { activeUser, at, count, DAY, db, migrate, T0, testKeys } from './support/identity-fixtures';
import { claimedLink } from './support/oauth-identity-fixtures';

it('binds identity writes to one exact unsealed winner, retains the seal and rolls back lost claims', async () => {
  await migrate();
  const keys = await testKeys();
  const a = await activeUser(keys);
  const b = await activeUser(keys);
  const link = await claimedLink(a.userId, 'google', 'synthetic-claim', T0);
  const { identity, complete, insert, seal } = link;
  await expect(db.prepare(`INSERT INTO oauth_identities(id,user_id,provider,provider_subject,linked_at)
    VALUES(?,?,'google','direct',?)`).bind(crypto.randomUUID(), a.userId, T0.toISOString()).run()).rejects.toThrow();
  for (const override of [
    { opId: crypto.randomUUID() }, { subject: 'other' }, { provider: 'discord' as const, subject: '12345678901234567' },
    { userId: b.userId }, { identityId: crypto.randomUUID() },
  ]) {
    await expect(db.batch([complete, createIdentityStatement(db, { ...identity, ...override }, T0), seal])).rejects.toThrow();
    expect(await count('oauth_identities')).toBe(0);
    expect(await count('oauth_transactions', 'completed_at IS NOT NULL')).toBe(0);
  }
  await expect(db.batch([complete, createIdentityStatement(db, identity, at(1)), seal])).rejects.toThrow();
  await expect(db.batch([complete, insert, seal, db.prepare('INSERT INTO staff_assert VALUES(0)')])).rejects.toThrow();
  expect(await count('oauth_operations')).toBe(0);
  const results = await Promise.allSettled([db.batch([complete, insert, seal]), db.batch([complete, insert, seal])]);
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
  expect(await count('oauth_identities', 'creation_op=?', identity.opId)).toBe(1);
  await expect(db.prepare('UPDATE oauth_identities SET creation_op=NULL').run()).rejects.toThrow();
  await purgeExpiredIdentityRecords(db, at(800 * DAY));
  expect(await count('oauth_transactions')).toBe(0);
  expect(await count('oauth_operations', 'id=?', identity.opId)).toBe(1);
  await db.prepare('DELETE FROM oauth_identities').run();
  await expect(insert.run()).rejects.toThrow();
  await purgeExpiredIdentityRecords(db, at(801 * DAY));
  expect(await count('oauth_operations')).toBe(0);
});

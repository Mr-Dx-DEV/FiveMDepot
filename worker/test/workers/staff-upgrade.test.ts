import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { consumeAuthToken, issueAuthToken } from '../../src/lib/auth-token-store';
import { sha256Hex } from '../../src/lib/identity-crypto';
import { oauthSealStatement } from '../../src/lib/oauth-store';
import { createUserFromSignupStatement } from '../../src/lib/user-store';
import { at, browserBinding, count, db, MIN, syntheticEmail, T0, testEnv, testKeys } from './support/identity-fixtures';

it('upgrades a proved historical adoption, refuses inconsistent staff state and replays a populated database', async () => {
  const m = testEnv.TEST_MIGRATIONS;
  await applyD1Migrations(db, m.slice(0, 15));
  const keys = await testKeys();
  const binding = await browserBinding();
  const id = crypto.randomUUID(), claim = crypto.randomUUID(), done = crypto.randomUUID(), adopt = crypto.randomUUID();
  const uid = crypto.randomUUID(), email = syntheticEmail();
  const t = T0.toISOString(), deadline = at(10 * MIN).toISOString();
  await db.batch([
    db.prepare(`INSERT INTO oauth_transactions(id,state_hash,provider,intent,binding_hash,redirect_uri,return_to,sealed,created_at,expires_at)
      VALUES(?,?,'google','login',?,'http://localhost:8787/auth/google/callback','/account',?,?,?)`)
      .bind(id, await sha256Hex(id), binding.hash, 'S'.repeat(60), t, deadline),
    db.prepare('UPDATE oauth_transactions SET claimed_at=?,claim_op=?,sealed=NULL WHERE id=?').bind(t, claim, id),
    db.prepare(`UPDATE oauth_transactions SET completed_at=?,completed_op=?,outcome='pending_signup',provider_subject='historic',
      pending_expires_at=? WHERE id=?`).bind(t, done, deadline, id),
    oauthSealStatement(db, { opId: done, kind: 'complete', actorUserId: null }, T0),
  ]);
  const issued = await issueAuthToken(db, keys.authToken, { purpose: 'signup', targetEmail: email, bindingHash: binding.hash }, at(1));
  if (!issued.ok) throw new Error('historical signup');
  const now = at(2);
  const consumed = await consumeAuthToken(db, keys.authToken, {
    purpose: 'signup', token: issued.token, bindingHash: binding.hash,
    effects: op => [
      createUserFromSignupStatement(db, op, { userId: uid, email }, now),
      db.prepare('UPDATE oauth_transactions SET adopted_at=?,adopted_op=?,adopted_user_id=? WHERE id=?').bind(now.toISOString(), adopt, uid, id),
      db.prepare("INSERT INTO oauth_identities(id,user_id,provider,provider_subject,linked_at) VALUES(?,?,'google','historic',?)")
        .bind(crypto.randomUUID(), uid, now.toISOString()),
      oauthSealStatement(db, { opId: adopt, kind: 'adopt', actorUserId: uid }, now),
    ]
  }, now);
  expect(consumed.ok).toBe(true);
  await applyD1Migrations(db, m.slice(0, 16));
  expect(await count('oauth_identities', 'creation_op=?', adopt)).toBe(1);
  await db.prepare("INSERT INTO activity_log(id,actor_type,action) VALUES('existing','system','legacy')").run();
  const snapshot = async () => (await db.batch(['users', 'oauth_identities', 'activity_log'].map(name => db.prepare('SELECT * FROM ' + name)))).map(r => r.results);
  const before = await snapshot();
  // Late DDL failure must restore the previous session block, DDL, data and ledger.
  await db.prepare('CREATE TABLE staff_transfers(conflict TEXT)').run();
  await expect(applyD1Migrations(db, m)).rejects.toThrow(/already exists/);
  expect(await snapshot()).toEqual(before);
  expect(await count('sqlite_master', "name='sessions_staff_disabled'")).toBe(1);
  expect(await count('d1_migrations')).toBe(16);
  await db.prepare('DROP TABLE staff_transfers').run();
  await applyD1Migrations(db, m.slice(0, 17));
  await applyD1Migrations(db, m.slice(0, 17));
  expect(await count('d1_migrations')).toBe(17);
  expect(await snapshot()).toEqual(before);
  await applyD1Migrations(db, m);
  await applyD1Migrations(db, m);
  expect(await count('d1_migrations')).toBe(m.length); // Full chain including Agency intake, applied once.
  expect(await snapshot()).toEqual(before);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');
});

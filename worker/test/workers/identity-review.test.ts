import { applyD1Migrations } from 'cloudflare:test';
import { syntheticIdentity } from './support/oauth-identity-fixtures';
import { beforeAll, expect, it } from 'vitest';
import { normalizeEmail } from '../../src/domain/email-address';
import { iso } from '../../src/domain/identity-policy';
import { guardStatement, newOperation, runGuarded } from '../../src/lib/atomic-guard';
import { consumeAuthToken, issueAuthToken } from '../../src/lib/auth-token-store';
import { randomToken, type IdentityKeys } from '../../src/lib/identity-crypto';
import { purgeExpiredIdentityRecords } from '../../src/lib/identity-retention';
import { reserve, sourceSubject } from '../../src/lib/rate-limit';
import { securityEventStatement } from '../../src/lib/security-events';
import { issueSession, lookupSession, newSessionStatement, rotateSession } from '../../src/lib/session-store';
import { activateUserStatements, createUserFromSignupStatement, verifyEmailStatement } from '../../src/lib/user-store';
import { fixtureActivation, activeUser, at, browserBinding, count, DAY, db, HOUR, MIN, onboardedUser, syntheticEmail, T0, testEnv, testKeys } from './support/identity-fixtures';

let keys: IdentityKeys;
const migrations = testEnv.TEST_MIGRATIONS;
beforeAll(async () => {
  keys = await testKeys();
  await applyD1Migrations(db, migrations);
});

async function intent() {
  const bindingHash = (await browserBinding()).hash;
  const targetEmail = syntheticEmail();
  const input = { purpose: 'signup' as const, bindingHash, targetEmail };
  const issued = await issueAuthToken(db, keys.authToken, input, T0);
  if (!issued.ok) throw new Error('intent failed');
  return { ...input, token: issued.token, id: issued.tokenId };
}
const next = (userId: string) => ({
  userId, kind: 'customer' as const, state: 'active' as const, method: 'email_link' as const, securityVersion: 1, proofAt: T0,
});

it('rejects invalid UTC, deletion shortcuts, unproved addresses and overlong onboarding', async () => {
  for (const end of ['zzz', '2026-12-14T24:00:00.000Z', iso(at(DAY + 1)), iso(T0)]) {
    await expect(db.prepare("INSERT INTO users (id,status,created_at,updated_at,onboarding_expires_at) VALUES (?,'onboarding',?,?,?)")
      .bind(crypto.randomUUID(), iso(T0), iso(T0), end).run()).rejects.toThrow();
  }
  await expect(db.prepare("INSERT INTO users (id,status) VALUES (?,'pending_deletion')").bind(crypto.randomUUID()).run()).rejects.toThrow();
  await expect(db.prepare("INSERT INTO users (id,status,email,onboarding_expires_at) VALUES (?,'onboarding',?,?)")
    .bind(crypto.randomUUID(), syntheticEmail(), iso(at(HOUR))).run()).rejects.toThrow();
  expect(normalizeEmail('K@example.invalid')).toBeNull();
});

it('prevents implicit REPLACE transfers of both account and provider identity', async () => {
  const a = await activeUser(keys);
  const b = await activeUser(keys);
  const link = (user: string) => db.prepare("INSERT OR REPLACE INTO oauth_identities (id,user_id,provider,provider_subject) VALUES (?,?,'google','subject')")
    .bind(crypto.randomUUID(), user).run();
  await syntheticIdentity(a.userId, 'google', 'subject', T0);
  await expect(link(b.userId)).rejects.toThrow();
  await expect(db.prepare("INSERT OR REPLACE INTO users(id,status,onboarding_expires_at) VALUES (?,'onboarding',?)")
    .bind(a.userId, iso(at(DAY))).run()).rejects.toThrow();
  expect(await count('oauth_identities','user_id = ?', a.userId)).toBe(1);
});

it('requires a complete operation even for a direct token claim', async () => {
  const t = await intent();
  await expect(db.prepare('UPDATE auth_tokens SET consumed_at=?, consumed_op=? WHERE id=?')
    .bind(iso(T0), crypto.randomUUID(), t.id).run()).rejects.toThrow();
  expect(await count('auth_tokens','id=? AND consumed_at IS NULL', t.id)).toBe(1);
});

it('rejects a stale exact-time signup proof even after its account disappears', async () => {
  const t = await intent();
  const userId = crypto.randomUUID();
  const result = await consumeAuthToken(db, keys.authToken, { ...t, effects: op =>
    [createUserFromSignupStatement(db, op, { userId, email: t.targetEmail }, T0)] }, T0);
  if (!result.ok) throw new Error('setup');
  await db.prepare('DELETE FROM users WHERE id=?').bind(userId).run();
  const op = { ...newOperation('auth_token.consume','auth_token'), id: result.operationId };
  await expect(createUserFromSignupStatement(db, op, { userId, email: t.targetEmail }, T0).run()).rejects.toThrow();
});

it('rolls back a successful proof claim on a zero-row dependent mutation before a grant', async () => {
  const t = await intent();
  const userId = crypto.randomUUID();
  const grant = await newSessionStatement(db, { ...next(userId), state: 'onboarding' }, T0);
  const result = await consumeAuthToken(db, keys.authToken, { ...t, effects: op => [
    createUserFromSignupStatement(db, op, { userId, email: t.targetEmail }, T0),
    verifyEmailStatement(db, op, { userId: crypto.randomUUID(), email: t.targetEmail }, T0), grant.statement,
  ] }, T0);
  expect(result).toMatchObject({ ok: false, reason: 'lost' });
  expect(await count('auth_tokens','id=? AND consumed_at IS NULL', t.id)).toBe(1);
  expect(await count('users','id=?', userId)).toBe(0);
  expect(await lookupSession(db, grant.token, T0)).toBeNull();
});

it('rolls back two grants attempted from one proof', async () => {
  const t = await intent();
  const userId = crypto.randomUUID();
  const input = { ...next(userId), state: 'onboarding' as const };
  const a = await newSessionStatement(db, input, T0);
  const b = await newSessionStatement(db, input, T0);
  const result = await consumeAuthToken(db, keys.authToken, { ...t, effects: op => [
    createUserFromSignupStatement(db, op, { userId, email: t.targetEmail }, T0), a.statement, b.statement,
  ] }, T0);
  expect(result.ok).toBe(false);
  expect(await count('sessions','user_id=?', userId)).toBe(0);
});

it('does not let another browser cancel a pending link or use it before issue', async () => {
  const t = await intent();
  const other = { purpose: t.purpose, targetEmail: t.targetEmail, bindingHash: (await browserBinding()).hash };
  const results = await Promise.all(Array.from({ length: 5 }, () => issueAuthToken(db, keys.authToken, other, at(MIN))));
  expect(results.some(r => r.ok)).toBe(false);
  expect((await consumeAuthToken(db, keys.authToken, t, at(-1))).ok).toBe(false);
  expect((await consumeAuthToken(db, keys.authToken, t, at(HOUR))).ok).toBe(true);
  const expired = await intent();
  expect((await issueAuthToken(db, keys.authToken, { ...other, targetEmail: expired.targetEmail }, at(DAY))).ok).toBe(true);
});

it('denies public-id rotation, stale primary proof and standalone active grants', async () => {
  const u = await onboardedUser(keys);
  const current = { ...u.session, userId: u.userId };
  const activate = await fixtureActivation(u.userId, at(MIN));
  expect((await rotateSession(db, { ...current, token: randomToken() }, next(u.userId), at(MIN), activate)).ok).toBe(false);
  expect((await rotateSession(db, current, { ...next(u.userId), proofAt: at(MIN) }, at(MIN), activate)).ok).toBe(false);
  expect(await lookupSession(db, current.token, at(MIN))).not.toBeNull();
  expect((await rotateSession(db, current, next(u.userId), at(MIN), activate)).ok).toBe(true);
  expect((await issueSession(db, next(u.userId), at(2 * MIN))).ok).toBe(false);
});

it('invalidates prior sessions and outstanding login proofs on mailbox change', async () => {
  const u = await activeUser(keys);
  const userId = u.userId;
  const sessionId = u.session.sessionId;
  const email = syntheticEmail();
  const input = { userId, securityVersion: 1, bindingHash: u.binding.hash };
  const login = await issueAuthToken(db, keys.authToken, { ...input, purpose: 'login' }, T0);
  expect((await issueAuthToken(db, keys.authToken, { ...input, purpose: 'email_verify', targetEmail: email }, T0)).ok).toBe(false);
  const change = await issueAuthToken(db, keys.authToken, { ...input, purpose: 'email_change', targetEmail: email, sessionId }, T0);
  if (!change.ok || !login.ok) throw new Error('setup');
  const claim = { purpose: 'email_change' as const, token: change.token, bindingHash: input.bindingHash, sessionId };
  expect((await consumeAuthToken(db, keys.authToken, { ...claim, sessionId: crypto.randomUUID() }, T0)).ok).toBe(false);
  expect((await consumeAuthToken(db, keys.authToken, { ...claim, effects: op => [verifyEmailStatement(db, op, { userId, email }, at(MIN))] }, at(MIN))).ok).toBe(true);
  expect(await lookupSession(db, u.session.token, at(MIN))).toBeNull();
  expect((await consumeAuthToken(db, keys.authToken, { purpose: 'login', token: login.token, bindingHash: input.bindingHash }, at(MIN))).ok).toBe(false);
});

it('keeps referenced guards past day seven and denies reuse after cleanup', async () => {
  const u = await activeUser(keys);
  const op = { ...newOperation('session.rotate','session',u.userId), id: u.session.operationId! };
  const fresh = await onboardedUser(keys, at(8 * DAY));
  await purgeExpiredIdentityRecords(db, at(8 * DAY));
  expect(await lookupSession(db, fresh.session.token, at(8 * DAY))).not.toBeNull();
  expect(await count('auth_operations','id=?', op.id)).toBe(1);
  const attempt = () => runGuarded(db, [
    db.prepare('UPDATE sessions SET revoked_op=? WHERE id=?').bind(op.id, crypto.randomUUID()),
    guardStatement(db, op, iso(T0)),
    securityEventStatement(db, { event: 'session.rotated', outcome: 'success', operationId: op.id }, T0),
  ]);
  expect((await attempt()).ok).toBe(false);
  await purgeExpiredIdentityRecords(db, at(40 * DAY));
  expect(await count('auth_operations','id=?', op.id)).toBe(0);
  expect((await attempt()).ok).toBe(false);
  expect(await count('security_events','operation_id=?', op.id)).toBe(0);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');
});

it('rejects IP, credential-shaped and numeric code telemetry', () => {
  for (const reason of ['192.0.2.3','2001:db8::1','a'.repeat(43),123456]) {
    expect(() => securityEventStatement(db, { event: 'csrf.rejected', outcome: 'blocked', details: { reason } }, T0)).toThrow();
  }
  expect(sourceSubject('::ffff:192.0.2.3')).toBe(sourceSubject('192.0.2.3'));
  expect(sourceSubject('01.2.3.4')).toBeNull();
});

it('shares global costs across actions and rolls back high-cardinality attempts', async () => {
  const key = (await testKeys()).rateLimit;
  const attempt = (action: string) => reserve(db, key, { environment: 'development', action, reservations: [
    { dimension: 'account', subject: syntheticEmail(), windowSeconds: 60, cap: 1 },
    { dimension: 'global_cost', subject: 'all', windowSeconds: 60, cap: 2 },
  ] }, T0);
  const results = await Promise.all(Array.from({ length: 12 }, (_, i) => attempt(i % 2 ? 'send' : 'resend')));
  expect(results.filter(r => r.admitted)).toHaveLength(2);
  expect(await count('rate_limit_counters',"dimension='account'")).toBe(2);
  expect(JSON.stringify((await db.prepare('SELECT * FROM rate_limit_counters').all()).results).includes('@')).toBe(false);
});

it('reproduces fixed-window burst and caps adjacent-window contention atomically', async () => {
  const attempt = (time: number, coverAdjacent: boolean) => reserve(db, keys.rateLimit, {
    environment: 'development', action: 'login', reservations: [
      { dimension: 'account', subject: 'one', windowSeconds: 60, cap: 1, coverAdjacent },
    ],
  }, at(time));
  for (const paired of [false,true]) {
    expect((await attempt(-1, paired)).admitted).toBe(true);
    expect((await attempt(0, paired)).admitted).toBe(!paired);
  }
  const race = await Promise.all(Array.from({ length: 8 }, () => attempt(MIN, true)));
  expect(race.filter(r => r.admitted)).toHaveLength(1);
});

it('rejects equality at the onboarding deadline and prevents moving it', async () => {
  const { userId } = await onboardedUser(keys);
  await expect(db.prepare('UPDATE users SET onboarding_expires_at=? WHERE id=?').bind(iso(at(2 * DAY)), userId).run()).rejects.toThrow();
  const op = newOperation('user.transition','user',userId);
  expect((await runGuarded(db, activateUserStatements(db, op, { userId, displayName: 'Example' }, at(DAY)))).ok).toBe(false);
  expect(await count('users', "id=? AND status='onboarding'", userId)).toBe(1);
});

it('retains live proofs, event references and current guards through bounded cleanup', async () => {
  const t = await intent();
  const old = await issueAuthToken(db, keys.authToken, { purpose: 'signup', targetEmail: syntheticEmail(), bindingHash: t.bindingHash }, at(-9 * DAY));
  if (!old.ok) throw new Error('setup');
  const result = await consumeAuthToken(db, keys.authToken, { purpose: 'signup', token: old.token, bindingHash: t.bindingHash,
    effects: op => [securityEventStatement(db, { event: 'auth_token.consumed', outcome: 'success', operationId: op.id }, at(-9 * DAY), op.id)],
  }, at(-9 * DAY));
  if (!result.ok) throw new Error('claim');
  await purgeExpiredIdentityRecords(db, T0, 1);
  expect(await count('auth_operations','id=?',result.operationId)).toBe(1);
  expect((await consumeAuthToken(db, keys.authToken, t, T0)).ok).toBe(true);
  expect(await count('auth_tokens','id=?',old.tokenId)).toBe(0);
});

it('denies preparation errors and incomplete rate-limit responses without disclosing their contents', async () => {
  const input = { environment: 'development', action: 'login', reservations: [
    { dimension: 'global_cost' as const, subject: 'all', windowSeconds: 60, cap: 2 },
  ] };
  for (const broken of [{ prepare() { throw new Error(randomToken()); } }, { prepare: db.prepare.bind(db), batch: async () => [] }]) {
    expect(await reserve(broken as unknown as D1Database, keys.rateLimit, input, T0)).toEqual({ admitted: false, reason: 'unavailable' });
  }
});

import { beforeAll, describe, expect, it } from 'vitest';
import { iso } from '../../src/domain/identity-policy';
import { newOperation, runGuarded } from '../../src/lib/atomic-guard';
import { consumeAuthToken, issueAuthToken } from '../../src/lib/auth-token-store';
import { consentRecordStatements, currentConsentVersions } from '../../src/lib/consent-store';
import type { IdentityKeys } from '../../src/lib/identity-crypto';
import { lookupSession, newSessionStatement, rotateSession } from '../../src/lib/session-store';
import { activateUserStatements } from '../../src/lib/user-store';
import { authHarness, PRIVACY, publishConsent, publishSyntheticConsent, TERMS } from './support/auth-harness';
import { activeUser, at, browserBinding, count, DAY, db, HOUR, migrate, MIN, onboardedUser, T0, testKeys } from './support/identity-fixtures';

// OD-13 technical consent and the 0006 login issuance predicate against local D1.
let keys: IdentityKeys;
beforeAll(async () => {
  await migrate();
  keys = await testKeys();
});

const json = async (res: Response) => (await res.json()) as any;
const complete = { displayName: 'Consent Tester', acceptTerms: true, termsVersion: TERMS, acknowledgePrivacy: true, privacyVersion: PRIVACY };

describe('consent documents (immutable versions)', () => {
  it('refuses onboarding completion while no current versions exist', async () => {
    const h = await authHarness();
    const { browser } = await h.onboarding();
    const res = await h.request(browser, 'POST', '/onboarding/complete', { body: complete });
    expect(res.status).toBe(409);
    expect((await json(res)).error.type).toBe('consent_outdated');
    expect(await count('consent_records')).toBe(0);
    await publishSyntheticConsent();
    expect(await currentConsentVersions(db, T0, 'development')).toEqual({ terms: TERMS, privacy: PRIVACY });
  });

  it('never changes, deletes, replaces, backdates or reorders a published version', async () => {
    await expect(db.prepare("UPDATE consent_documents SET content_sha256 = ? WHERE document = 'terms'").bind('0'.repeat(64)).run()).rejects.toThrow(/consent_immutable/);
    await expect(db.prepare("DELETE FROM consent_documents WHERE document = 'terms'").run()).rejects.toThrow(/consent_immutable/);
    await expect(db.prepare("INSERT OR REPLACE INTO consent_documents VALUES ('terms', ?, ?, ?, ?)").bind(TERMS, '1'.repeat(64), iso(at(DAY)), iso(at(DAY))).run()).rejects.toThrow();
    await expect(publishConsent('terms', TERMS, at(DAY))).rejects.toThrow(/consent_immutable|UNIQUE constraint/);
    await expect(publishConsent('terms', 'backdated', at(-2 * DAY), T0)).rejects.toThrow(/consent_immutable/);
    await expect(publishConsent('terms', 'older', at(-2 * DAY))).rejects.toThrow(/consent_immutable/);
    await expect(db.prepare("INSERT INTO consent_documents VALUES ('cookies', 'x', ?, ?, ?)").bind('0'.repeat(64), iso(T0), iso(T0)).run()).rejects.toThrow();
    await expect(db.prepare("INSERT INTO consent_documents VALUES ('terms', 'bad version!', ?, ?, ?)").bind('0'.repeat(64), iso(at(DAY)), iso(at(DAY))).run()).rejects.toThrow();
  });
});

describe('consent records (forgery and atomicity)', () => {
  it('rejects records outside the owner activation: another user, a sealed or foreign operation, stale versions, wrong action', async () => {
    const victim = await activeUser(keys);
    const before = await count('consent_records', 'user_id = ?', victim.userId);
    expect(before).toBe(2);
    const attackerOp = newOperation('user.transition', 'user', victim.userId);
    const insert = (values: { user: string; op: string; doc?: string; version?: string; action?: string; time?: string }) =>
      db.prepare("INSERT INTO consent_records (id,user_id,document,version,action,method,operation_id,created_at) VALUES (?,?,?,?,?,'signup',?,?)")
        .bind(crypto.randomUUID(), values.user, values.doc ?? 'terms', values.version ?? TERMS, values.action ?? 'accepted', values.op, values.time ?? iso(T0)).run();
    await expect(insert({ user: victim.userId, op: attackerOp.id })).rejects.toThrow(/consent_invalid/);
    const sealed = await db.prepare('SELECT last_op AS op, updated_at AS t FROM users WHERE id = ?').bind(victim.userId).first<{ op: string; t: string }>();
    await expect(insert({ user: victim.userId, op: sealed!.op, time: sealed!.t })).rejects.toThrow(/consent_invalid/);
    await expect(insert({ user: victim.userId, op: sealed!.op, time: sealed!.t, doc: 'privacy', action: 'accepted' })).rejects.toThrow();
    expect(await count('consent_records', 'user_id = ?', victim.userId)).toBe(before);
  });

  it('rolls back activation, rotation and consent together when a version is stale or forged', async () => {
    for (const versions of [{ termsVersion: 'not-published', privacyVersion: PRIVACY }, { termsVersion: TERMS, privacyVersion: TERMS }]) {
      const u = await onboardedUser(keys);
      const activation = newOperation('user.transition', 'user', u.userId);
      const [activate, seal] = activateUserStatements(db, activation, { userId: u.userId, displayName: 'Rollback' }, T0);
      const result = await rotateSession(
        db, { sessionId: u.session.sessionId, userId: u.userId, token: u.session.token },
        { userId: u.userId, kind: 'customer', state: 'active', method: 'email_link', securityVersion: 1, proofAt: T0 }, T0,
        () => [activate!, ...consentRecordStatements(db, activation, { userId: u.userId, ...versions }, T0), seal!],
      );
      expect(result.ok).toBe(false);
      expect(await count('users', "id = ? AND status = 'onboarding' AND display_name IS NULL", u.userId)).toBe(1);
      expect(await count('consent_records', 'user_id = ?', u.userId)).toBe(0);
      expect(await lookupSession(db, u.session.token, T0)).not.toBeNull();
    }
  });

  it('keeps records append-only and refuses a second signup record per document', async () => {
    const h = await authHarness();
    const { browser, email } = await h.onboarding();
    expect((await h.complete(browser)).status).toBe(200);
    const row = await db.prepare("SELECT c.id, c.user_id AS u, c.operation_id AS op, c.created_at AS t FROM consent_records c JOIN users ON users.id = c.user_id WHERE users.email = ? AND c.document = 'terms'").bind(email).first<{ id: string; u: string; op: string; t: string }>();
    await expect(db.prepare("UPDATE consent_records SET version = 'x' WHERE id = ?").bind(row!.id).run()).rejects.toThrow(/consent_immutable/);
    await expect(db.prepare('DELETE FROM consent_records WHERE id = ?').bind(row!.id).run()).rejects.toThrow(/consent_immutable/);
    await expect(db.prepare("INSERT OR REPLACE INTO consent_records (id,user_id,document,version,action,method,operation_id,created_at) VALUES (?,?,'terms',?,'accepted','signup',?,?)")
      .bind(row!.id, row!.u, TERMS, row!.op, row!.t).run()).rejects.toThrow();
    expect(await count('consent_records', 'user_id = ?', row!.u)).toBe(2);
  });

  it('validates explicit acceptance and acknowledgement, and ignores no smuggled account', async () => {
    const h = await authHarness();
    const { browser } = await h.onboarding();
    for (const body of [
      { ...complete, acceptTerms: false },
      { ...complete, acknowledgePrivacy: undefined },
      { ...complete, acceptTerms: 'true' },
      { ...complete, userId: crypto.randomUUID() },
      { ...complete, displayName: '\u0000' },
      { ...complete, displayName: 'x'.repeat(51) },
    ]) {
      const res = await h.request(browser, 'POST', '/onboarding/complete', { body });
      expect(res.status, JSON.stringify(body)).toBe(422);
    }
    expect((await h.complete(browser)).status).toBe(200);
  });
});

describe('0006 login issuance predicate', () => {
  it('issues an active session only from a login proof consumed in the same batch for its owner', async () => {
    const a = await activeUser(keys);
    const b = await activeUser(keys);
    const standalone = await newSessionStatement(db, { userId: a.userId, kind: 'customer', state: 'active', method: 'email_link', securityVersion: 1, proofAt: at(MIN) }, at(MIN));
    await expect(standalone.statement.run()).rejects.toThrow(/session_user_ineligible/);
    const binding = await browserBinding();
    const issued = await issueAuthToken(db, keys.authToken, { purpose: 'login', userId: a.userId, securityVersion: 1, bindingHash: binding.hash }, at(MIN));
    if (!issued.ok) throw new Error('setup');
    // A's proof cannot mint a session for B, nor two sessions for A.
    const foreign = await newSessionStatement(db, { userId: b.userId, kind: 'customer', state: 'active', method: 'email_link', securityVersion: 1, proofAt: at(2 * MIN) }, at(2 * MIN));
    expect((await consumeAuthToken(db, keys.authToken, { purpose: 'login', token: issued.token, bindingHash: binding.hash, effects: () => [foreign.statement] }, at(2 * MIN))).ok).toBe(false);
    const one = await newSessionStatement(db, { userId: a.userId, kind: 'customer', state: 'active', method: 'email_link', securityVersion: 1, proofAt: at(2 * MIN) }, at(2 * MIN));
    const two = await newSessionStatement(db, { userId: a.userId, kind: 'customer', state: 'active', method: 'email_link', securityVersion: 1, proofAt: at(2 * MIN) }, at(2 * MIN));
    expect((await consumeAuthToken(db, keys.authToken, { purpose: 'login', token: issued.token, bindingHash: binding.hash, effects: () => [one.statement, two.statement] }, at(2 * MIN))).ok).toBe(false);
    const ok = await consumeAuthToken(db, keys.authToken, { purpose: 'login', token: issued.token, bindingHash: binding.hash, effects: () => [one.statement] }, at(2 * MIN));
    expect(ok.ok).toBe(true);
    expect(await lookupSession(db, one.token, at(2 * MIN))).not.toBeNull();
    expect(await lookupSession(db, foreign.token, at(2 * MIN))).toBeNull();
    // The sealed proof cannot back a later session, even at the identical instant.
    const later = await newSessionStatement(db, { userId: a.userId, kind: 'customer', state: 'active', method: 'email_link', securityVersion: 1, proofAt: at(2 * MIN) }, at(2 * MIN));
    expect((await runGuarded(db, [later.statement])).ok).toBe(false);
    // A security version change between issue and use voids the proof.
    const again = await issueAuthToken(db, keys.authToken, { purpose: 'login', userId: a.userId, securityVersion: 1, bindingHash: binding.hash }, at(3 * MIN));
    if (!again.ok) throw new Error('setup');
    await db.prepare('UPDATE users SET security_version = 2, updated_at = ? WHERE id = ?').bind(iso(at(3 * MIN)), a.userId).run();
    const stale = await newSessionStatement(db, { userId: a.userId, kind: 'customer', state: 'active', method: 'email_link', securityVersion: 1, proofAt: at(4 * MIN) }, at(4 * MIN));
    expect((await consumeAuthToken(db, keys.authToken, { purpose: 'login', token: again.token, bindingHash: binding.hash, effects: () => [stale.statement] }, at(4 * MIN))).ok).toBe(false);
  });

  it('keeps the 0005 onboarding paths and rejects onboarding sessions from login proofs', async () => {
    const u = await activeUser(keys);
    const binding = await browserBinding();
    const issued = await issueAuthToken(db, keys.authToken, { purpose: 'login', userId: u.userId, securityVersion: 1, bindingHash: binding.hash }, at(HOUR));
    if (!issued.ok) throw new Error('setup');
    const restricted = await newSessionStatement(db, { userId: u.userId, kind: 'customer', state: 'onboarding', method: 'email_link', securityVersion: 1, proofAt: at(HOUR) }, at(HOUR));
    expect((await consumeAuthToken(db, keys.authToken, { purpose: 'login', token: issued.token, bindingHash: binding.hash, effects: () => [restricted.statement] }, at(HOUR))).ok).toBe(false);
    expect((await onboardedUser(keys, at(HOUR))).session.ok).toBe(true);
  });
});

describe('consent version changes (route)', () => {
  it('refuses a stale version after a new one takes effect and records the current one', async () => {
    const h = await authHarness();
    h.tick(50 * MIN);
    const { browser, email } = await h.onboarding();
    await publishConsent('terms', 'synthetic-terms.2', at(55 * MIN), at(50 * MIN));
    h.tick(6 * MIN);
    const stale = await h.complete(browser);
    expect(stale.status).toBe(409);
    const view = await h.refresh(browser);
    expect(view.onboarding.documents).toEqual({ terms: 'synthetic-terms.2', privacy: PRIVACY });
    expect((await h.complete(browser, { termsVersion: 'synthetic-terms.2' })).status).toBe(200);
    expect(await count('consent_records', "version = 'synthetic-terms.2' AND user_id = (SELECT id FROM users WHERE email = ?)", email)).toBe(1);
  });
});

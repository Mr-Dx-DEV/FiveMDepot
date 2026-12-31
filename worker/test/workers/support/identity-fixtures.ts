import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { consentRecordStatements, publishConsentDocumentStatement } from '../../../src/lib/consent-store';
import { publishLegal } from './legal-fixtures';
import { guardStatement, newOperation, runGuarded } from '../../../src/lib/atomic-guard';
import { deletionRequestStatements, grantConfirmStatement, grantInsertStatement } from '../../../src/lib/account-store';
import { securityEventStatement } from '../../../src/lib/security-events';
import { consumeAuthToken, issueAuthToken } from '../../../src/lib/auth-token-store';
import { deriveIdentityKeys, randomToken, tokenDigest, type IdentityKeys } from '../../../src/lib/identity-crypto';
import { newSessionStatement, rotateSession } from '../../../src/lib/session-store';
import { activateUserStatements, createUserFromSignupStatement } from '../../../src/lib/user-store';

// Synthetic identities only (example.invalid). Every test file gets its own local D1.
export const testEnv = env as unknown as { DB: D1Database; REGISTER: D1Database; TEST_MIGRATIONS: D1Migration[]; TEST_REGISTER: D1Migration[]; TEST_FIXTURES: D1Migration[] };
export const db = testEnv.DB;
/** The decision register, a second database. */
export const registerDb = testEnv.REGISTER;
export const T0 = new Date('2026-12-14T10:00:00.000Z');
export const at = (ms: number) => new Date(T0.getTime() + ms);
export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export async function migrate() {
  await applyD1Migrations(db, testEnv.TEST_MIGRATIONS);
  await applyD1Migrations(registerDb, testEnv.TEST_REGISTER);
}

export async function testKeys(): Promise<IdentityKeys> {
  return deriveIdentityKeys(crypto.getRandomValues(new Uint8Array(32)), 'development');
}

export async function browserBinding() {
  const token = randomToken();
  return { token, hash: (await tokenDigest(token))! };
}

let seq = 0;
export const syntheticEmail = (label = 'user') => `${label}.${++seq}.${crypto.randomUUID().slice(0, 8)}@example.invalid`;

/** Signup proof -> onboarding account with verified mailbox -> onboarding session. */
export async function onboardedUser(keys: IdentityKeys, now = T0) {
  const email = syntheticEmail();
  const userId = crypto.randomUUID();
  const binding = await browserBinding();
  const issued = await issueAuthToken(db, keys.authToken, { purpose: 'signup', targetEmail: email, bindingHash: binding.hash }, now);
  if (!issued.ok) throw new Error('fixture: signup token ' + issued.code);
  const pending = await newSessionStatement(db, { userId, kind: 'customer', state: 'onboarding', method: 'email_link', securityVersion: 1, proofAt: now }, now);
  const consumed = await consumeAuthToken(
    db, keys.authToken,
    { purpose: 'signup', token: issued.token, bindingHash: binding.hash, effects: (op) => [createUserFromSignupStatement(db, op, { userId, email }, now), pending.statement] },
    now,
  );
  if (!consumed.ok) throw new Error('fixture: signup consume ' + consumed.code);
  const session = { ok: true as const, sessionId: pending.sessionId, token: pending.token };
  return { userId, email, binding, session };
}

/** Use explicit synthetic consent on the latest schema, and preserve historical migration tests. */
export async function fixtureActivation(userId: string, now: Date) {
  const current = await count('sqlite_master', "type='table' AND name='signup_activations'");
  if (current && !await count('consent_documents')) {
    const start = at(-DAY);
    for (const document of ['terms','privacy'] as const) {
      // Upgrade tests stop before 0031, so a version can stand here without its text.
      if (await count('sqlite_master', "type='table' AND name='legal_texts'")) await publishLegal(db, document, 'fixture.1', start);
      else await publishConsentDocumentStatement(db, { document, version: 'fixture.1', contentSha256: '0'.repeat(64), effectiveAt: start }, start).run();
    }
  }
  if (await count('sqlite_master', "type='table' AND name='legal_texts'") && !await count('legal_texts', "document='refunds'")) {
    for (const document of ['refunds', 'contact'] as const) await publishLegal(db, document, 'fixture.1', at(-DAY));
  }
  const inForce = (document: string) => db.prepare('SELECT version FROM consent_documents WHERE document = ? AND effective_at <= ? ORDER BY effective_at DESC LIMIT 1')
    .bind(document, now.toISOString()).first<string>('version');
  const versions = current ? { terms: await inForce('terms'), privacy: await inForce('privacy') } : null;
  return () => {
    const op = newOperation('user.transition', 'user', userId);
    const [activate, seal] = activateUserStatements(db, op, { userId, displayName: 'Synthetic User' }, now);
    const records = versions ? consentRecordStatements(db, op, { userId, termsVersion: versions.terms!, privacyVersion: versions.privacy! }, now) : [];
    return [activate!, ...records, seal!];
  };
}

/** Onboarding -> active with rotation to a full customer session. */
export async function activeUser(keys: IdentityKeys, now = T0) {
  const onboarded = await onboardedUser(keys, now);
  const rotated = await rotateSession(
    db, { token: onboarded.session.token, sessionId: onboarded.session.sessionId, userId: onboarded.userId },
    { userId: onboarded.userId, kind: 'customer', state: 'active', method: 'email_link', securityVersion: 1, proofAt: now },
    now,
    await fixtureActivation(onboarded.userId, now),
  );
  if (!rotated.ok) throw new Error('fixture: activation ' + rotated.code);
  return { ...onboarded, session: rotated, onboardingSession: onboarded.session };
}

export const count = async (table: string, where = '1=1', ...params: unknown[]) =>
  (await db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).bind(...params).first<number>('n')) ?? 0;

/**
 * An active account with an open (scheduled) deletion request, built through the same store
 * statements as the routes (reauth proof -> confirmed 'delete' grant -> sealed request), so every
 * lifecycle trigger applies. No mail is charged. 4G review round 1: deletion notices always name a
 * real request, so budget fixtures that need a critical notice use this.
 */
export async function scheduledDeletionUser(keys: IdentityKeys, now = T0) {
  const user = await activeUser(keys, now);
  const issued = await issueAuthToken(db, keys.authToken, {
    purpose: 'reauth', userId: user.userId, sessionId: user.session.sessionId, bindingHash: user.binding.hash, securityVersion: 1,
    requiredWrites: (tokenId) => [grantInsertStatement(db, tokenId, 'delete')],
  }, now);
  if (!issued.ok) throw new Error('fixture: reauth token ' + issued.code);
  const confirmed = await consumeAuthToken(db, keys.authToken, {
    purpose: 'reauth', token: issued.token, bindingHash: user.binding.hash, sessionId: user.session.sessionId,
    effects: (op) => [grantConfirmStatement(db, op, { userId: user.userId, sessionId: user.session.sessionId }, now)],
  }, now);
  if (!confirmed.ok) throw new Error('fixture: reauth confirm ' + confirmed.reason);
  const op = newOperation('user.transition', 'user', user.userId);
  const request = deletionRequestStatements(db, op, { userId: user.userId, sessionId: user.session.sessionId, bindingHash: user.binding.hash, securityVersion: 1 }, now);
  const result = await runGuarded(db, [
    ...request.statements,
    securityEventStatement(db, { event: 'deletion.requested', outcome: 'success', userId: user.userId, method: 'email_link', operationId: op.id }, now),
    guardStatement(db, op, now.toISOString()),
  ]);
  if (!result.ok) throw new Error('fixture: deletion request ' + result.code);
  return { ...user, requestId: request.requestId };
}

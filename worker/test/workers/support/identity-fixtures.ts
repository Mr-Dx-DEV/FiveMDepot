import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { consentRecordStatements, currentConsentVersions, publishConsentDocumentStatement } from '../../../src/lib/consent-store';
import { newOperation } from '../../../src/lib/atomic-guard';
import { consumeAuthToken, issueAuthToken } from '../../../src/lib/auth-token-store';
import { deriveIdentityKeys, randomToken, tokenDigest, type IdentityKeys } from '../../../src/lib/identity-crypto';
import { newSessionStatement, rotateSession } from '../../../src/lib/session-store';
import { activateUserStatements, createUserFromSignupStatement } from '../../../src/lib/user-store';

// Synthetic identities only (example.invalid). Every test file gets its own local D1.
export const testEnv = env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[]; TEST_FIXTURES: D1Migration[] };
export const db = testEnv.DB;
export const T0 = new Date('2026-12-14T10:00:00.000Z');
export const at = (ms: number) => new Date(T0.getTime() + ms);
export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

export async function migrate() {
  await applyD1Migrations(db, testEnv.TEST_MIGRATIONS);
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
      await publishConsentDocumentStatement(db, { document, version: 'fixture.1', contentSha256: '0'.repeat(64), effectiveAt: start }, start).run();
    }
  }
  const versions = current ? await currentConsentVersions(db, now) : null;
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

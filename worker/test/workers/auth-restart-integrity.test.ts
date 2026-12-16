import { beforeAll, describe, expect, it } from 'vitest';
import { consumeAuthToken, issueAuthToken } from '../../src/lib/auth-token-store';
import type { MockScript } from '../../src/lib/mailer';
import { createUserFromClaimedSignupStatement, releaseAbandonedSignupStatement } from '../../src/lib/user-store';
import { authHarness, publishSyntheticConsent, TEST_LIMITS } from './support/auth-harness';
import { activeUser, browserBinding, count, DAY, db, HOUR, migrate, MIN, syntheticEmail, T0, testKeys } from './support/identity-fixtures';
import { mockAuthorizationServer } from './support/mock-oauth';

// Phase 4F: an abandoned onboarding account is released only by the final, browser-bound mailbox
// verification that creates its replacement, in the same batch. Reissuing a proof removes nothing.

beforeAll(async () => {
  await migrate();
  await publishSyntheticConsent();
});

const RECOVERY = { target: [{ windowSeconds: 86_400, cap: 3 }], global: [{ windowSeconds: 86_400, cap: 500 }] };
let seq = 0;

async function setup() {
  const clock = { now: () => T0 };
  const as = await mockAuthorizationServer({ now: () => clock.now() });
  const oauthRule = { windowSeconds: 60, cap: 1000 };
  const set = { source: oauthRule, action: oauthRule, daily: oauthRule };
  const mail: { script: MockScript } = { script: 'accept' };
  const h = await authHarness({
    features: { google: true }, oauth: as.runtime, proofs: { resendMinMs: 60_000 }, mailScript: () => mail.script,
    limits: { ...TEST_LIMITS, recovery: RECOVERY, oauth: { start: set, callback: set } },
  });
  clock.now = h.now;
  return { h, as, mail };
}
type Setup = Awaited<ReturnType<typeof setup>>;
type B = Awaited<ReturnType<Setup['h']['browser']>>;

async function pendingProvider({ h, as }: Setup, b: B, subject: string) {
  const { url } = await h.oauthStart(b, 'google');
  const callback = await as.approve(url!, { subject });
  await h.navigate(b, callback.url);
}

/** An onboarding account whose session will lapse, with or without an adopted identity. */
async function abandoned(s: Setup, identity: boolean) {
  const email = syntheticEmail('abandoned');
  const b = await s.h.browser();
  if (identity) await pendingProvider(s, b, 'subject-' + crypto.randomUUID());
  await s.h.register(b, email);
  const [mail] = s.h.inbox(email);
  expect((await s.h.verify(b, s.h.tokenOf(mail!), identity ? 'google' : undefined)).status).toBe(200);
  const user = await db.prepare('SELECT id, onboarding_expires_at AS deadline FROM users WHERE email = ?').bind(email).first<{ id: string; deadline: string }>();
  return { email, userId: user!.id, deadline: user!.deadline };
}

/** Every record that belongs to an account. */
async function inventory(userId: string) {
  const rows = async (table: string, column: string) =>
    (await db.prepare(`SELECT * FROM ${table} WHERE ${column} = ? ORDER BY 1`).bind(userId).all()).results;
  return {
    users: await rows('users', 'id'),
    identities: await rows('oauth_identities', 'user_id'),
    sessions: await rows('sessions', 'user_id'),
    adoptions: await rows('oauth_transactions', 'adopted_user_id'),
    consents: await rows('consent_records', 'user_id'),
    proofs: await rows('auth_tokens', 'user_id'),
  };
}

const accountFor = (email: string) => db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id');
const liveProofs = (email: string) => count('auth_tokens', 'target_email = ? AND consumed_at IS NULL AND superseded_at IS NULL', email);

async function claim(s: Setup, b: B, token: string, email: string) {
  const res = await s.h.request(b, 'POST', '/proof/rebind', {
    body: { token, purpose: 'signup', email, turnstileToken: `ok:recovery:integrity${++seq}` },
  });
  await s.h.flush();
  return res;
}

/** A proof in one browser, a second browser that asked for the same address, both ready to recover. */
async function crossBrowser(s: Setup, email: string) {
  const first = await s.h.browser();
  await s.h.register(first, email);
  const [mail] = s.h.inbox(email);
  const second = await s.h.browser();
  await s.h.register(second, email);
  expect(s.h.inbox(email)).toHaveLength(0);
  return { first, second, token: s.h.tokenOf(mail!) };
}

/** An expired account and a live proof for its address in browser `b`. */
async function expiredWithProof(s: Setup, identity = true) {
  const old = await abandoned(s, identity);
  s.h.tick(DAY + MIN);
  const b = await s.h.browser();
  await s.h.register(b, old.email);
  const [mail] = s.h.inbox(old.email);
  return { ...old, b, token: s.h.tokenOf(mail!) };
}

describe('recovery reissue keeps the existing account', () => {
  const states = [['accept', 'accepted'], ['reject', 'rejected'], ['throw', 'unknown']] as const;
  it.each([
    ['an expired account with an identity', true, DAY + MIN],
    ['an expired email-only account', false, DAY + MIN],
    ['a lapsed, unexpired email-only account', false, HOUR + MIN],
  ] as const)('keeps every record of %s, whatever delivery reports, until a replacement is verified', async (_name, identity, wait) => {
    for (const [script, state] of states) {
      const s = await setup();
      const old = await abandoned(s, identity);
      s.h.tick(wait);
      const before = await inventory(old.userId);
      const { second, token } = await crossBrowser(s, old.email);
      s.mail.script = script;
      expect((await claim(s, second, token, old.email)).status).toBe(202);
      const sent = s.h.inbox(old.email);
      expect(await db.prepare("SELECT state FROM mail_deliveries WHERE class = 'recovery' ORDER BY rowid DESC LIMIT 1").first<string>('state')).toBe(state);
      expect(await inventory(old.userId)).toEqual(before);
      // Abandoned: the reissued proof expires unused and the account is still there.
      s.h.tick(HOUR);
      if (sent[0]) expect((await s.h.verify(second, s.h.tokenOf(sent[0]))).status).toBe(400);
      expect(await inventory(old.userId)).toEqual(before);
    }
  });

  it('replaces the account only when the reissued proof is verified, keeping spent proof metadata', async () => {
    const s = await setup();
    const old = await abandoned(s, true);
    s.h.tick(DAY + MIN);
    const { second, token } = await crossBrowser(s, old.email);
    await claim(s, second, token, old.email);
    const [fresh] = s.h.inbox(old.email);
    const spent = await count('auth_tokens', 'target_email = ?', old.email);
    expect((await s.h.verify(second, s.h.tokenOf(fresh!))).status).toBe(200);
    expect(await inventory(old.userId)).toEqual({ users: [], identities: [], sessions: [], adoptions: [], consents: [], proofs: [] });
    const replacement = await accountFor(old.email);
    expect(replacement).not.toBe(old.userId);
    expect(await count('oauth_identities', 'user_id = ?', replacement)).toBe(0);
    // Signup proofs are keyed by address, not by account: they stay as spent metadata.
    expect(await count('auth_tokens', 'target_email = ?', old.email)).toBe(spent);
    expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  });

  it('replaces a lapsed email-only account only on final verification', async () => {
    const s = await setup();
    const old = await abandoned(s, false);
    s.h.tick(HOUR + MIN);
    const b = await s.h.browser();
    await s.h.register(b, old.email);
    expect(await accountFor(old.email)).toBe(old.userId);
    const [mail] = s.h.inbox(old.email);
    expect((await s.h.verify(b, s.h.tokenOf(mail!))).status).toBe(200);
    expect(await count('users', 'id = ?', old.userId)).toBe(0);
    expect(await count('users', 'email = ?', old.email)).toBe(1);
  });

  it('resumes 1 ms before the onboarding deadline and replaces at it', async () => {
    for (const [offset, kept] of [[-1, true], [0, false]] as const) {
      const s = await setup();
      const old = await abandoned(s, true);
      s.h.tick(Date.parse(old.deadline) - s.h.now().getTime() - 10 * MIN);
      const b = await s.h.browser();
      await s.h.register(b, old.email);
      const [mail] = s.h.inbox(old.email);
      // The harness advances 1 ms per request.
      s.h.tick(Date.parse(old.deadline) - s.h.now().getTime() + offset - 1);
      expect((await s.h.verify(b, s.h.tokenOf(mail!))).status).toBe(200);
      expect((await accountFor(old.email)) === old.userId).toBe(kept);
    }
  });
});

describe('replacement is atomic', () => {
  it.each([
    ['the replacement account', 'BEFORE INSERT ON users'],
    ['the session record', "BEFORE INSERT ON security_events WHEN NEW.event = 'session.issued'"],
  ])('restores the old account and the proof when writing %s fails', async (_name, when) => {
    const s = await setup();
    const x = await expiredWithProof(s);
    const before = await inventory(x.userId);
    await db.prepare(`CREATE TRIGGER t_fail_replace ${when} BEGIN SELECT RAISE(ABORT, 'synthetic'); END`).run();
    try {
      expect((await s.h.verify(x.b, x.token)).status).not.toBe(200);
    } finally {
      await db.prepare('DROP TRIGGER t_fail_replace').run();
    }
    expect(await inventory(x.userId)).toEqual(before);
    expect(await liveProofs(x.email)).toBe(1);
    expect((await s.h.verify(x.b, x.token)).status).toBe(200);
    expect(await count('users', 'id = ?', x.userId)).toBe(0);
  });

  it('adopts a newly selected identity with the replacement, or leaves everything unchanged', async () => {
    const s = await setup();
    const old = await abandoned(s, true);
    s.h.tick(DAY + MIN);
    const b = await s.h.browser();
    await pendingProvider(s, b, 'replacement-' + crypto.randomUUID());
    await s.h.register(b, old.email);
    const [mail] = s.h.inbox(old.email);
    const token = s.h.tokenOf(mail!);
    const before = await inventory(old.userId);
    await db.prepare("CREATE TRIGGER t_fail_adopt BEFORE INSERT ON security_events WHEN NEW.event = 'session.issued' BEGIN SELECT RAISE(ABORT, 'synthetic'); END").run();
    try {
      expect((await s.h.verify(b, token, 'google')).status).not.toBe(200);
    } finally {
      await db.prepare('DROP TRIGGER t_fail_adopt').run();
    }
    expect(await inventory(old.userId)).toEqual(before);
    const results = await Promise.all([s.h.verify(b, token, 'google'), s.h.verify(b, token, 'google')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await count('users', 'email = ?', old.email)).toBe(1);
    expect(await count('users', 'id = ?', old.userId)).toBe(0);
    expect(await count('oauth_identities', 'user_id = ?', await accountFor(old.email))).toBe(1);
  });

  it.each(['resend', 'reissue'] as const)('keeps one account and one outcome when a %s races verification', async (other) => {
    for (let round = 0; round < 3; round++) {
      const s = await setup();
      const x = await expiredWithProof(s);
      let competing: () => Promise<unknown>;
      if (other === 'resend') {
        s.h.tick(MIN + 1);
        competing = () => s.h.register(x.b, x.email);
      } else {
        const claimant = await s.h.browser();
        await s.h.register(claimant, x.email);
        competing = () => claim(s, claimant, x.token, x.email);
      }
      const [, verified] = await Promise.all([competing(), s.h.verify(x.b, x.token)]);
      expect(await count('users', 'email = ?', x.email)).toBe(1);
      expect(await count('users', 'id = ?', x.userId)).toBe(verified.status === 200 ? 0 : 1);
      expect(await count('oauth_identities', 'user_id = ?', x.userId)).toBe(verified.status === 200 ? 0 : 1);
    }
  });

  it('keeps one outstanding proof and one new send when resend and recovery race', async () => {
    const s = await setup();
    const email = syntheticEmail('concurrent');
    const { first, second, token } = await crossBrowser(s, email);
    s.h.tick(MIN + 1);
    await Promise.all([s.h.register(first, email), claim(s, second, token, email)]);
    expect(s.h.inbox(email)).toHaveLength(1);
    expect(await liveProofs(email)).toBe(1);
  });

  it('never releases an active account, and replaces nothing without the release step', async () => {
    const keys = await testKeys();
    const issue = async (email: string) => {
      const binding = await browserBinding();
      const issued = await issueAuthToken(db, keys.authToken, { purpose: 'signup', targetEmail: email, bindingHash: binding.hash }, new Date(T0.getTime() + 2 * DAY));
      if (!issued.ok) throw new Error('fixture: ' + issued.code);
      return { token: issued.token, bindingHash: binding.hash };
    };
    const consume = (proof: { token: string; bindingHash: string }, release: boolean) => consumeAuthToken(db, keys.authToken, {
      purpose: 'signup', ...proof,
      ...(release ? { cleanup: (op) => [releaseAbandonedSignupStatement(db, op, new Date(T0.getTime() + 2 * DAY))] } : {}),
      effects: (op) => [createUserFromClaimedSignupStatement(db, op, crypto.randomUUID(), new Date(T0.getTime() + 2 * DAY))],
    }, new Date(T0.getTime() + 2 * DAY));

    const active = await activeUser(keys);
    const before = await inventory(active.userId);
    expect((await consume(await issue(active.email), true)).ok).toBe(false);
    expect(await inventory(active.userId)).toEqual(before);

    const s = await setup();
    const old = await abandoned(s, false);
    expect((await consume(await issue(old.email), false)).ok).toBe(false);
    expect(await accountFor(old.email)).toBe(old.userId);
    expect((await consume(await issue(syntheticEmail('nothing-to-release')), true)).ok).toBe(true);
  });
});

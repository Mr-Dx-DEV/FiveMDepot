import { beforeAll, describe, expect, it } from 'vitest';
import { authHarness, publishSyntheticConsent } from './support/auth-harness';
import { mockAuthorizationServer } from './support/mock-oauth';
import { count, DAY, db, HOUR, migrate, MIN, syntheticEmail, T0 } from './support/identity-fixtures';

// Phase 4F: E1/OQ1 interrupted onboarding, the masked-address contract (OQ5) and the
// interleavings the 4E reviewer asked to see tested directly.

beforeAll(async () => {
  await migrate();
  await publishSyntheticConsent();
});

const RECOVERY = { target: [{ windowSeconds: 86_400, cap: 3 }], global: [{ windowSeconds: 86_400, cap: 20 }] };
let recoverySeq = 0;

async function setup() {
  const clock = { now: () => T0 };
  const as = await mockAuthorizationServer({ now: () => clock.now() });
  const { TEST_LIMITS } = await import('./support/auth-harness');
  const oauthRule = { windowSeconds: 60, cap: 1000 };
  const set = { source: oauthRule, action: oauthRule, daily: oauthRule };
  const h = await authHarness({
    features: { google: true }, oauth: as.runtime, proofs: { resendMinMs: 60_000 },
    limits: { ...TEST_LIMITS, recovery: RECOVERY, oauth: { start: set, callback: set } },
  });
  clock.now = h.now;
  return { h, as };
}
type Setup = Awaited<ReturnType<typeof setup>>;
type B = Awaited<ReturnType<Setup['h']['browser']>>;

/** Put a pending provider identity in this browser through the mock round trip. */
async function pendingProvider({ h, as }: Setup, b: B, subject: string) {
  const { url } = await h.oauthStart(b, 'google');
  const callback = await as.approve(url!, { subject });
  await h.navigate(b, callback.url);
}

/** An onboarding account with an adopted identity whose only session is then lost. */
async function stranded(s: Setup) {
  const email = syntheticEmail('stranded');
  const subject = 'subject-' + crypto.randomUUID();
  const b = await s.h.browser();
  await pendingProvider(s, b, subject);
  await s.h.register(b, email);
  const [mail] = s.h.inbox(email);
  const res = await s.h.verify(b, s.h.tokenOf(mail!), 'google');
  expect((await res.json() as any).data.adoptedProvider).toBe('google');
  const user = await db.prepare('SELECT id, onboarding_expires_at AS deadline FROM users WHERE email = ?').bind(email).first<{ id: string; deadline: string }>();
  return { email, subject, userId: user!.id, deadline: user!.deadline };
}

const identitiesOf = (userId: string) => count('oauth_identities', 'user_id = ?', userId);

describe('interrupted onboarding (E1)', () => {
  it('stays silent while the lost session is live, then resumes the same account without attaching anything', async () => {
    const s = await setup();
    const { email, subject, userId, deadline } = await stranded(s);
    const other = await s.h.browser();
    await s.h.register(other, email);
    expect(s.h.inbox(email)).toHaveLength(0);
    s.h.tick(HOUR + MIN);
    const b = await s.h.browser();
    await pendingProvider(s, b, 'second-' + crypto.randomUUID());
    await s.h.register(b, email);
    const [mail] = s.h.inbox(email);
    expect(mail).toBeDefined();
    const res = await s.h.verify(b, s.h.tokenOf(mail!), 'google');
    expect(res.status).toBe(200);
    expect((await res.json() as any).data).toMatchObject({ state: 'onboarding', adoptedProvider: null });
    expect(await count('users', 'email = ?', email)).toBe(1);
    expect(await identitiesOf(userId)).toBe(1);
    expect(await db.prepare('SELECT onboarding_expires_at FROM users WHERE id = ?').bind(userId).first<string>('onboarding_expires_at')).toBe(deadline);
    expect(await count('security_events', "event = 'onboarding.resumed' AND user_id = ?", userId)).toBe(1);
    expect(await count('consent_records', 'user_id = ?', userId)).toBe(0);
    await s.h.refresh(b);
    expect((await s.h.complete(b)).status).toBe(200);
    expect(await count('consent_records', 'user_id = ?', userId)).toBe(2);
    // The identity adopted before the interruption signs in, and sends a link-free notice.
    s.h.notices(email);
    const again = await s.h.browser();
    await pendingProvider(s, again, subject);
    await s.h.flush();
    expect(s.h.notices(email)).toMatchObject([{ template: 'new-sign-in', notice: { method: 'google' } }]);
  });

  it('grants one session when the resume proof is submitted twice at once', async () => {
    const s = await setup();
    const { email, userId } = await stranded(s);
    s.h.tick(HOUR + MIN);
    const b = await s.h.browser();
    await s.h.register(b, email);
    const [mail] = s.h.inbox(email);
    const before = await count('sessions', 'user_id = ?', userId);
    const results = await Promise.all([s.h.verify(b, s.h.tokenOf(mail!)), s.h.verify(b, s.h.tokenOf(mail!))]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await count('sessions', 'user_id = ?', userId)).toBe(before + 1);
  });

  it('leaves the row and the proof untouched when a late step of the resume fails', async () => {
    const s = await setup();
    const { email, userId } = await stranded(s);
    s.h.tick(HOUR + MIN);
    const b = await s.h.browser();
    await s.h.register(b, email);
    const [mail] = s.h.inbox(email);
    const row = () => db.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
    const before = await row();
    await db.prepare("CREATE TRIGGER t_fail_resume BEFORE INSERT ON security_events WHEN NEW.event = 'session.issued' BEGIN SELECT RAISE(ABORT, 'synthetic'); END").run();
    try {
      expect((await s.h.verify(b, s.h.tokenOf(mail!))).status).not.toBe(200);
    } finally {
      await db.prepare('DROP TRIGGER t_fail_resume').run();
    }
    expect(await row()).toEqual(before);
    expect(await count('auth_tokens', 'target_email = ? AND consumed_at IS NULL AND superseded_at IS NULL', email)).toBe(1);
  });

  it('restarts an expired, never-activated account only on a fresh proof, releasing its records', async () => {
    const s = await setup();
    const { email, userId } = await stranded(s);
    s.h.tick(DAY + MIN);
    // Inventory before removal (OQ1): identity, session, adoption row; no consent or activation.
    expect(await identitiesOf(userId)).toBe(1);
    expect(await count('sessions', 'user_id = ?', userId)).toBe(1);
    expect(await count('oauth_transactions', 'adopted_user_id = ?', userId)).toBe(1);
    expect(await count('consent_records', 'user_id = ?', userId)).toBe(0);
    expect(await count('signup_activations', 'user_id = ?', userId)).toBe(0);
    const b = await s.h.browser();
    await s.h.register(b, email);
    // Requesting removes nothing.
    expect(await count('users', 'id = ?', userId)).toBe(1);
    const [mail] = s.h.inbox(email);
    expect((await s.h.verify(b, s.h.tokenOf(mail!))).status).toBe(200);
    for (const [table, column] of [['users', 'id'], ['oauth_identities', 'user_id'], ['sessions', 'user_id'], ['oauth_transactions', 'adopted_user_id']] as const) {
      expect(await count(table, column + ' = ?', userId)).toBe(0);
    }
    const fresh = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id');
    expect(fresh).not.toBe(userId);
    expect(await identitiesOf(fresh!)).toBe(0);
    expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  });

  it('never restarts or resumes an active account', async () => {
    const s = await setup();
    const { email } = await s.h.customer();
    s.h.tick(DAY + MIN);
    const b = await s.h.browser();
    await s.h.register(b, email);
    expect(s.h.inbox(email)).toHaveLength(0);
    expect(await count('users', "email = ? AND status = 'active'", email)).toBe(1);
  });
});

describe('proof inspection (OQ5)', () => {
  const inspect = async (s: Setup, b: B, token: string, purpose: 'signup' | 'login') => {
    const res = await s.h.request(b, 'POST', '/proof/inspect', { body: { token, purpose } });
    expect(res.status).toBe(200);
    return (await res.json() as any).data;
  };

  it('shows a masked address only to the bound browser, and consumes nothing', async () => {
    const s = await setup();
    const email = syntheticEmail('inspect');
    const b = await s.h.browser();
    await s.h.register(b, email);
    const [mail] = s.h.inbox(email);
    const token = s.h.tokenOf(mail!);
    expect(await inspect(s, b, token, 'signup')).toEqual({ usableHere: true, maskedEmail: 'i***@example.invalid', providerOffered: null });
    for (const [who, value, purpose] of [[await s.h.browser(), token, 'signup'], [b, token, 'login'], [b, 'A'.repeat(43), 'signup']] as const) {
      expect(await inspect(s, who, value, purpose)).toEqual({ usableHere: false });
    }
    expect((await s.h.verify(b, token)).status).toBe(200);
  });

  it('names the provider that could be attached, without choosing it', async () => {
    const s = await setup();
    const email = syntheticEmail('offer');
    const b = await s.h.browser();
    await pendingProvider(s, b, 'offer-' + crypto.randomUUID());
    await s.h.register(b, email);
    const [mail] = s.h.inbox(email);
    expect((await inspect(s, b, s.h.tokenOf(mail!), 'signup')).providerOffered).toBe('google');
    expect(await count('oauth_identities', 'user_id IN (SELECT id FROM users WHERE email = ?)', email)).toBe(0);
  });

  it('requires the binding CSRF token and the exact origin', async () => {
    const s = await setup();
    const b = await s.h.browser();
    const body = { token: 'A'.repeat(43), purpose: 'signup' };
    expect((await s.h.request(b, 'POST', '/proof/inspect', { body, csrf: null })).status).toBe(419);
    expect((await s.h.request(b, 'POST', '/proof/inspect', { body, origin: 'https://attacker.example' })).status).toBe(419);
    expect((await s.h.request(b, 'GET', '/proof/inspect')).status).toBe(404);
  });
});

describe('proof expiry and interleavings', () => {
  it.each([['signup', 30 * MIN], ['login', 15 * MIN]] as const)('accepts a %s proof 1 ms before expiry and refuses it from expiry on', async (purpose, ttl) => {
    const s = await setup();
    for (const [offset, status] of [[-1, 200], [0, 400], [1, 400]] as const) {
      const email = purpose === 'login' ? (await s.h.customer()).email : syntheticEmail('expiry');
      const b = await s.h.browser();
      const issuedAt = s.h.now().getTime();
      await (purpose === 'login' ? s.h.requestLink(b, email) : s.h.register(b, email));
      const [mail] = s.h.inbox(email);
      const column = purpose === 'login' ? 'user_id IN (SELECT id FROM users WHERE email = ?)' : 'target_email = ?';
      const expires = await db.prepare(`SELECT expires_at FROM auth_tokens WHERE ${column} AND purpose = ? AND consumed_at IS NULL`)
        .bind(email, purpose).first<string>('expires_at');
      expect(Date.parse(expires!) - issuedAt).toBeLessThanOrEqual(ttl + 10);
      // The harness advances 1 ms per request.
      s.h.tick(Date.parse(expires!) - s.h.now().getTime() + offset - 1);
      const res = purpose === 'login' ? await s.h.consume(b, s.h.tokenOf(mail!)) : await s.h.verify(b, s.h.tokenOf(mail!));
      expect(res.status).toBe(status);
    }
  });

  it('keeps a live proof at 59 s and replaces it at 60 s', async () => {
    const s = await setup();
    for (const [elapsed, sent] of [[59_000, 0], [60_000, 1]] as const) {
      const email = syntheticEmail('cooldown');
      const b = await s.h.browser();
      await s.h.register(b, email);
      const [first] = s.h.inbox(email);
      const issued = await db.prepare('SELECT created_at FROM auth_tokens WHERE target_email = ?').bind(email).first<string>('created_at');
      // The harness advances 1 ms per request.
      s.h.tick(Date.parse(issued!) + elapsed - s.h.now().getTime() - 1);
      await s.h.register(b, email);
      expect(s.h.inbox(email)).toHaveLength(sent);
      expect((await s.h.verify(b, s.h.tokenOf(first!))).status).toBe(sent ? 400 : 200);
    }
  });

  // If the cookie is lost too, this is the stranded case above: resumable once that session idles out.
  it('shows the outcome through GET /session when only the response body is lost', async () => {
    const s = await setup();
    const email = syntheticEmail('lost');
    const b = await s.h.browser();
    await s.h.register(b, email);
    const [mail] = s.h.inbox(email);
    expect((await s.h.verify(b, s.h.tokenOf(mail!))).status).toBe(200);
    const res = await s.h.request(b, 'GET', '/session');
    expect((await res.json() as any).data).toMatchObject({ state: 'onboarding' });
    // A signed-in browser holds the session CSRF token, which the public proof route refuses.
    await s.h.refresh(b);
    expect((await s.h.verify(b, s.h.tokenOf(mail!))).status).toBe(419);
    expect(await count('sessions', 'user_id IN (SELECT id FROM users WHERE email = ?)', email)).toBe(1);
  });

  it('lets only one side win when a rebind races consumption of the same proof', async () => {
    const s = await setup();
    const email = syntheticEmail('race');
    const holder = await s.h.browser();
    await s.h.register(holder, email);
    const [mail] = s.h.inbox(email);
    const claimant = await s.h.browser();
    await s.h.register(claimant, email); // records this browser's own request
    const rebind = s.h.request(claimant, 'POST', '/proof/rebind', {
      body: { token: s.h.tokenOf(mail!), purpose: 'signup', email, turnstileToken: `ok:recovery:race${++recoverySeq}` },
    }).then(() => s.h.flush());
    const [, consumed] = await Promise.all([rebind, s.h.verify(holder, s.h.tokenOf(mail!))]);
    const reissued = s.h.inbox(email).length;
    expect(reissued + (consumed.status === 200 ? 1 : 0)).toBe(1);
    expect(await count('users', 'email = ?', email)).toBe(consumed.status === 200 ? 1 : 0);
  });

  it('attaches a pending identity once when two explicit selections are submitted together', async () => {
    const s = await setup();
    const email = syntheticEmail('double');
    const b = await s.h.browser();
    await pendingProvider(s, b, 'double-' + crypto.randomUUID());
    await s.h.register(b, email);
    const [mail] = s.h.inbox(email);
    const results = await Promise.all([s.h.verify(b, s.h.tokenOf(mail!), 'google'), s.h.verify(b, s.h.tokenOf(mail!), 'google')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    expect(await count('oauth_identities', 'user_id IN (SELECT id FROM users WHERE email = ?)', email)).toBe(1);
  });
});

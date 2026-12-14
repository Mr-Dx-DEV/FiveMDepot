import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { sendNotice } from '../../src/identity/notices';
import type { AuthLimits } from '../../src/identity/runtime';
import { createLogger } from '../../src/lib/logger';
import type { MailSender } from '../../src/lib/mailer';
import { authHarness, publishSyntheticConsent, TEST_LIMITS } from './support/auth-harness';
import { count, db, MIN, migrate, scheduledDeletionUser, syntheticEmail, testKeys } from './support/identity-fixtures';

// Phase 4E email recovery (R1/R6/R8): bounded claimant recovery ("rebind"), the same-browser
// resend minimum, distinct routine and recovery budgets and unknown delivery outcomes.
// Capture transport only: no real mail is sent.

beforeAll(async () => {
  await migrate();
  await publishSyntheticConsent();
});
afterEach(() => vi.restoreAllMocks());

const RECOVERY = { target: [{ windowSeconds: 86_400, cap: 3 }], global: [{ windowSeconds: 86_400, cap: 20 }] };
const LIMITS: AuthLimits = { ...TEST_LIMITS, recovery: RECOVERY };
let seq = 0;
const recoveryChallenge = () => `ok:recovery:${++seq}`;

async function setup(options: { limits?: AuthLimits; resendMinMs?: number; mailer?: (m: MailSender) => MailSender } = {}) {
  const h = await authHarness({
    limits: options.limits ?? LIMITS,
    proofs: { resendMinMs: options.resendMinMs ?? 60_000 },
    ...(options.mailer ? { runtime: (rt) => ({ ...rt, mailer: options.mailer!(rt.mailer) }) } : {}),
  });
  // C2: the presenter states the address and must have requested a proof for it from this browser.
  const rebind = async (b: Awaited<ReturnType<typeof h.browser>>, token: string, purpose: 'signup' | 'login', email: string, turnstileToken = recoveryChallenge()) => {
    const res = await h.request(b, 'POST', '/proof/rebind', { body: { token, purpose, email, turnstileToken } });
    await h.flush();
    return res;
  };
  /** The claimant's own (refused) request from their browser, then recovery of the other browser's proof. */
  const claim = async (b: Awaited<ReturnType<typeof h.browser>>, token: string, purpose: 'signup' | 'login', email: string) => {
    await (purpose === 'signup' ? h.register(b, email) : h.requestLink(b, email));
    return rebind(b, token, purpose, email);
  };
  return { h, rebind, claim };
}

describe('bounded claimant recovery (first-claim denial)', () => {
  it('lets the mailbox holder recover a signup proof that another browser requested', async () => {
    const { h, claim } = await setup();
    const email = syntheticEmail('victim');
    const attacker = await h.browser();
    await h.register(attacker, email);
    const [squatted] = h.inbox(email);
    const victim = await h.browser();
    // The proof is bound to the attacker's browser: the victim cannot use it directly.
    expect((await h.verify(victim, h.tokenOf(squatted!))).status).toBe(400);
    const res = await claim(victim, h.tokenOf(squatted!), 'signup', email);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ data: { status: 'check_email' } });
    const [fresh] = h.inbox(email);
    expect(fresh).toBeDefined();
    expect(h.tokenOf(fresh!)).not.toBe(h.tokenOf(squatted!));
    // The old proof is spent for everyone; the new one works only in the victim's browser.
    expect((await h.verify(attacker, h.tokenOf(squatted!))).status).toBe(400);
    expect((await h.verify(attacker, h.tokenOf(fresh!))).status).toBe(400);
    expect((await h.verify(victim, h.tokenOf(fresh!))).status).toBe(200);
    expect(await count('security_events', "event = 'auth_token.rebound'")).toBeGreaterThanOrEqual(1);
  });

  it('recovers a login link requested in another browser without ever granting a session itself', async () => {
    const { h, claim } = await setup();
    const { email } = await h.customer();
    const other = await h.browser();
    await h.requestLink(other, email);
    const [link] = h.inbox(email);
    const mine = await h.browser();
    expect((await claim(mine, h.tokenOf(link!), 'login', email)).status).toBe(202);
    expect(mine.cookies.has('__Host-fd_session')).toBe(false);
    const [fresh] = h.inbox(email);
    expect((await h.consume(other, h.tokenOf(fresh!))).status).toBe(400);
    expect((await h.consume(mine, h.tokenOf(fresh!))).status).toBe(200);
  });

  it('answers the same neutral 202 and sends nothing for same-browser, spent, expired, superseded or unknown proofs', async () => {
    const { h, rebind, claim } = await setup();
    const email = syntheticEmail('neutral');
    const b = await h.browser();
    await h.register(b, email);
    const [mail] = h.inbox(email);
    const token = h.tokenOf(mail!);
    expect((await rebind(b, token, 'signup', email)).status).toBe(202);
    expect((await claim(await h.browser(), 'A'.repeat(43), 'signup', email)).status).toBe(202);
    expect((await claim(await h.browser(), token, 'login', email)).status).toBe(202);
    expect(h.inbox(email)).toHaveLength(0);
    h.tick(31 * MIN);
    expect((await claim(await h.browser(), token, 'signup', email)).status).toBe(202);
    expect(h.inbox(email).filter((m) => h.tokenOf(m) !== token)).toHaveLength(1); // the new browser's own fresh proof only
    // A recovered proof cannot be recovered again from yet another browser by replaying the old one.
    const email2 = syntheticEmail('once');
    await h.register(await h.browser(), email2);
    const [m2] = h.inbox(email2);
    expect((await claim(await h.browser(), h.tokenOf(m2!), 'signup', email2)).status).toBe(202);
    expect(h.inbox(email2)).toHaveLength(1);
    expect((await claim(await h.browser(), h.tokenOf(m2!), 'signup', email2)).status).toBe(202);
    expect(h.inbox(email2)).toHaveLength(0);
  });

  it('requires Turnstile, binding CSRF, exact Origin and a strict body; disabled without recovery limits', async () => {
    const { h, rebind } = await setup();
    const b = await h.browser();
    const e = syntheticEmail('strict');
    expect((await rebind(b, 'A'.repeat(43), 'signup', e, 'bad:recovery')).status).toBe(403);
    expect((await rebind(b, 'A'.repeat(43), 'signup', e, 'ok:register:x')).status).toBe(403);
    expect((await h.request(b, 'POST', '/proof/rebind', { body: { token: 'x', purpose: 'signup', email: e, turnstileToken: recoveryChallenge() }, csrf: null })).status).toBe(419);
    expect((await h.request(b, 'POST', '/proof/rebind', { body: { token: 'x', purpose: 'signup', email: e, turnstileToken: recoveryChallenge() }, origin: 'https://attacker.example' })).status).toBe(419);
    expect((await h.request(b, 'POST', '/proof/rebind', { body: { token: 'x', purpose: 'password', email: e, turnstileToken: recoveryChallenge() } })).status).toBe(422);
    // C2: the address is mandatory and must be well formed.
    expect((await h.request(b, 'POST', '/proof/rebind', { body: { token: 'x', purpose: 'signup', turnstileToken: recoveryChallenge() } })).status).toBe(422);
    expect((await rebind(b, 'A'.repeat(43), 'signup', 'not-an-address')).status).toBe(422);
    const off = await setup({ limits: TEST_LIMITS });
    const ob = await off.h.browser();
    expect((await off.rebind(ob, 'A'.repeat(43), 'signup', e)).status).toBe(404);
  });

  it('charges only the recovery reserve: routine exhaustion never blocks recovery, recovery caps bound abuse', async () => {
    const routineCap: AuthLimits = { ...LIMITS, routineMail: [{ windowSeconds: 86_400, cap: 1 }] };
    const { h, claim } = await setup({ limits: routineCap });
    const email = syntheticEmail('reserve');
    await h.register(await h.browser(), email);
    const [first] = h.inbox(email);
    // Routine budget is now spent: further routine mail is silently not sent.
    const other = syntheticEmail('routine');
    await h.register(await h.browser(), other);
    expect(h.inbox(other)).toHaveLength(0);
    // Recovery still works from its own reserve, at most `target` times per address per day.
    let token = h.tokenOf(first!);
    for (let i = 0; i < 3; i++) {
      expect((await claim(await h.browser(), token, 'signup', email)).status).toBe(202);
      const [next] = h.inbox(email);
      expect(next).toBeDefined();
      token = h.tokenOf(next!);
    }
    expect((await claim(await h.browser(), token, 'signup', email)).status).toBe(202);
    expect(h.inbox(email)).toHaveLength(0);
    // The capped attempt changed nothing: the last proof is still live (no denial by exhaustion).
    expect(await count('auth_tokens', 'consumed_at IS NULL AND superseded_at IS NULL AND target_email = ?', email)).toBe(1);
  });
});

describe('same-browser resend minimum (OD-15: 60 s)', () => {
  it('keeps a live proof for 60 s, then supersedes it; failed requests consume no mail budget', async () => {
    const mailCap: AuthLimits = { ...LIMITS, emailTarget: [{ windowSeconds: 3600, cap: 3 }] };
    const { h } = await setup({ limits: mailCap });
    const email = syntheticEmail('resend');
    const b = await h.browser();
    await h.register(b, email);
    const [first] = h.inbox(email);
    h.tick(30_000);
    await h.register(b, email);
    expect(h.inbox(email)).toHaveLength(0);
    h.tick(31_000);
    await h.register(b, email);
    const [second] = h.inbox(email);
    expect(second).toBeDefined();
    expect((await h.verify(b, h.tokenOf(first!))).status).toBe(400);
    // One refused (too early) + two sent: the per-address cap of 3 still has room for one more.
    h.tick(61_000);
    await h.register(b, email);
    expect(h.inbox(email)).toHaveLength(1);
    // Cross-browser replacement only after expiry: another browser cannot supersede a live proof.
    const third = syntheticEmail('cross');
    await h.register(b, third);
    const [live] = h.inbox(third);
    await h.register(await h.browser(), third);
    expect(h.inbox(third)).toHaveLength(0);
    expect((await h.verify(b, h.tokenOf(live!))).status).toBe(200);
  });
});

describe('unknown delivery outcome', () => {
  it('records an unknown outcome without retry, keeps the proof valid and allows a later resend', async () => {
    let fail = true;
    let attempts = 0;
    const logs: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(' ')));
    const { h } = await setup({
      mailer: (inner) => ({
        transport: 'capture',
        async send(m) {
          attempts++;
          if (fail) throw new Error('synthetic transport outage');
          return inner.send(m);
        },
      }),
    });
    const email = syntheticEmail('unknown');
    const b = await h.browser();
    expect((await h.register(b, email)).status).toBe(202);
    expect(attempts).toBe(1);
    expect(h.inbox(email)).toHaveLength(0);
    expect(logs.some((l) => l.includes('"outcome":"unknown"'))).toBe(true);
    expect(logs.join('\n')).not.toContain('synthetic transport outage');
    expect(await count('auth_tokens', 'target_email = ? AND consumed_at IS NULL AND superseded_at IS NULL', email)).toBe(1);
    fail = false;
    h.tick(61_000);
    await h.register(b, email);
    expect(attempts).toBe(2);
    const [mail] = h.inbox(email);
    expect((await h.verify(b, h.tokenOf(mail!))).status).toBe(200);
  });
});

describe('budgets and storage stay bounded', () => {
  it('stores proofs only as digests and keeps no raw recovery token', async () => {
    const { h, claim } = await setup();
    const email = syntheticEmail('digest');
    await h.register(await h.browser(), email);
    const [m] = h.inbox(email);
    await claim(await h.browser(), h.tokenOf(m!), 'signup', email);
    const [fresh] = h.inbox(email);
    const dump = JSON.stringify((await db.prepare('SELECT * FROM auth_tokens').all()).results)
      + JSON.stringify((await db.prepare('SELECT * FROM security_events').all()).results);
    expect(dump).not.toContain(h.tokenOf(m!));
    expect(dump).not.toContain(h.tokenOf(fresh!));
    // C2 request records hold neither the address nor any proof.
    const requests = JSON.stringify((await db.prepare('SELECT * FROM proof_requests').all()).results);
    expect(requests).not.toContain(email);
    expect(requests).not.toContain(email.split('@')[0]!);
  });
});

describe('OD-15 local policy values', () => {
  // Phase 4F (OQ6): one of the four routine minute slots is now held for critical notices, so
  // ordinary signup mail gets three. Recovery and the combined ceiling of five are unchanged.
  it('keeps recovery capacity beyond routine mail and the overall ceiling of five', async () => {
    const { OD15_LOCAL_LIMITS } = await import('../../src/identity/od15-policy');
    const { h, claim } = await setup({ limits: OD15_LOCAL_LIMITS });
    h.tick(90 * MIN);
    const proofs: string[] = [];
    const emails = Array.from({ length: 5 }, () => syntheticEmail('minute'));
    for (const email of emails) {
      expect((await h.register(await h.browser(), email)).status).toBe(202);
      const [message] = h.inbox(email);
      if (message) proofs.push(h.tokenOf(message));
    }
    expect(proofs).toHaveLength(3);
    const b = await h.browser();
    // Three ordinary plus the one recovery slot of this minute.
    expect((await claim(b, proofs[0]!, 'signup', emails[0]!)).status).toBe(202);
    expect(h.inbox(emails[0]!)).toHaveLength(1);
    expect((await claim(b, proofs[1]!, 'signup', emails[1]!)).status).toBe(202);
    expect(h.inbox(emails[1]!)).toHaveLength(0);
    // The critical category still owns the fifth combined slot; a sixth send is refused.
    const log = createLogger({ level: 'error' });
    const user = await scheduledDeletionUser(await testKeys());
    const notice = { template: 'deletion-scheduled', userId: user.userId, deletionRequestId: user.requestId } as const;
    await sendNotice(h.rt, log, notice);
    expect(h.notices(user.email)).toHaveLength(1);
    await sendNotice(h.rt, log, notice);
    expect(h.notices(user.email)).toHaveLength(0);
    h.tick(MIN);
    expect((await claim(b, proofs[1]!, 'signup', emails[1]!)).status).toBe(202);
    expect(h.inbox(emails[1]!)).toHaveLength(1);
  });

  it('encodes the accepted controlled-development ceilings and runs a full OAuth signup within them', async () => {
    const { OD15_LOCAL_LIMITS, OD15_LOCAL_PROOFS, OD15_D1_TRIAL_BUDGET } = await import('../../src/identity/od15-policy');
    expect(OD15_LOCAL_PROOFS).toEqual({ signupTtlMs: 30 * MIN, loginTtlMs: 15 * MIN, resendMinMs: 60_000 });
    expect(OD15_LOCAL_LIMITS.mail.map((r) => r.cap)).toEqual([5, 80, 2000]);
    expect(OD15_LOCAL_LIMITS.routineMail!.map((r) => [r.windowSeconds, r.cap])).toEqual([[60, 4], [86_400, 60], [30 * 86_400, 1500]]);
    expect(OD15_LOCAL_LIMITS.ordinaryMail!.map((r) => r.cap)).toEqual([3, 50, 1250]);
    expect(OD15_LOCAL_LIMITS.criticalMail!.map((r) => r.cap)).toEqual([1, 10, 250]);
    expect(OD15_LOCAL_LIMITS.recovery!.global.map((r) => r.cap)).toEqual([1, 20, 500]);
    expect(OD15_LOCAL_LIMITS.oauth!.start.source.cap).toBe(20);
    expect(OD15_LOCAL_LIMITS.oauth!.callback.source.cap).toBe(30);
    expect(OD15_D1_TRIAL_BUDGET).toMatchObject({ writesPerDay: 25_000, readsPerDay: 1_000_000 });
    const { mockAuthorizationServer } = await import('./support/mock-oauth');
    const clock = { now: () => new Date(0) };
    const as = await mockAuthorizationServer({ now: () => clock.now() });
    const h = await authHarness({ features: { google: true }, oauth: as.runtime, limits: OD15_LOCAL_LIMITS, proofs: OD15_LOCAL_PROOFS });
    clock.now = h.now;
    const b = await h.browser();
    const s = await h.oauthStart(b, 'google');
    const cb = await as.approve(s.url!, { subject: 'od15-' + crypto.randomUUID() });
    expect((await h.navigate(b, cb.url)).headers.get('location')).toBe('/auth?step=verify_email');
    const email = syntheticEmail('od15');
    await h.register(b, email);
    expect((await h.verify(b, h.tokenOf(h.inbox(email)[0]!))).status).toBe(200);
    expect((await h.complete(b)).status).toBe(200);
  });
});

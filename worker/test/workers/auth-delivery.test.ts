import { beforeAll, describe, expect, it } from 'vitest';
import { flushHeldNotices, routineReservations, sendNotice } from '../../src/identity/notices';
import { OD15_LOCAL_LIMITS } from '../../src/identity/od15-policy';
import type { AuthLimits } from '../../src/identity/runtime';
import { purgeExpiredIdentityRecords } from '../../src/lib/identity-retention';
import { createLogger } from '../../src/lib/logger';
import { deliveryStatement, recordDelivery, settleStaleDeliveries } from '../../src/lib/mail-delivery';
import { createCaptureMailer, deliver, renderMail, type MockScript } from '../../src/lib/mailer';
import { authHarness, ORIGIN, publishSyntheticConsent, TEST_LIMITS } from './support/auth-harness';
import { activeUser, count, DAY, db, migrate, MIN, scheduledDeletionUser, syntheticEmail, T0, testKeys, at } from './support/identity-fixtures';

// Phase 4F: delivery records, reconciliation, notices and the priority carve-out. Capture only.

beforeAll(async () => {
  await migrate();
  await publishSyntheticConsent();
});

const log = createLogger({ level: 'error' });
const stateOf = (id: string) => db.prepare('SELECT state FROM mail_deliveries WHERE id = ?').bind(id).first<string>('state');
const lastDelivery = () => db.prepare('SELECT id, template, class, state FROM mail_deliveries ORDER BY rowid DESC LIMIT 1')
  .first<{ id: string; template: string; class: string; state: string }>();

async function pendingRow(now = T0) {
  const id = crypto.randomUUID();
  await deliveryStatement(db, { id, template: 'magic-link', mailClass: 'routine' }, now).run();
  return id;
}

describe('delivery records', () => {
  it.each([['accept', 'accepted'], ['reject', 'rejected'], ['suppress', 'suppressed'], ['delay', 'delayed'], ['throw', 'unknown']] as const)(
    'records a %s transport result as %s, with one row per proof and the same neutral 202', async (script, state) => {
      const h = await authHarness({ mailScript: () => script as MockScript });
      const email = syntheticEmail('outcome');
      const before = await count('mail_deliveries');
      const res = await h.register(await h.browser(), email);
      expect(res.status).toBe(202);
      expect(await res.json()).toEqual({ data: { status: 'check_email' } });
      expect(await count('mail_deliveries')).toBe(before + 1);
      const row = await lastDelivery();
      expect(row).toMatchObject({ template: 'signup-verify', class: 'routine', state });
      expect(row!.id).toBe(await db.prepare('SELECT id FROM auth_tokens WHERE target_email = ?').bind(email).first<string>('id'));
      const dump = JSON.stringify((await db.prepare('SELECT * FROM mail_deliveries').all()).results);
      expect(dump).not.toContain(email);
      expect(dump).not.toContain('token=');
    });

  it('only moves forward, treats a repeated report as a no-op and keeps final states final', async () => {
    const id = await pendingRow();
    expect(await recordDelivery(db, id, 'delayed', at(1))).toBe(true);
    expect(await recordDelivery(db, id, 'accepted', at(2))).toBe(true);
    expect(await recordDelivery(db, id, 'accepted', at(3))).toBe(false);
    expect(await recordDelivery(db, id, 'delayed', at(4))).toBe(false);
    expect(await recordDelivery(db, id, 'unknown', at(5))).toBe(false);
    expect(await recordDelivery(db, id, 'suppressed', at(6))).toBe(true);
    expect(await recordDelivery(db, id, 'accepted', at(7))).toBe(false);
    expect(await stateOf(id)).toBe('suppressed');
    // The database refuses a backwards write even without the application filter.
    await expect(db.prepare("UPDATE mail_deliveries SET state = 'pending' WHERE id = ?").bind(id).run()).rejects.toThrow(/mail_delivery_invalid/);
    await expect(deliveryStatement(db, { id, template: 'magic-link', mailClass: 'routine' }, T0).run()).rejects.toThrow(/mail_delivery_invalid/);
  });

  it('turns an attempt that never reported into unknown after 60 s, and accepts a late report', async () => {
    const id = await pendingRow(at(DAY));
    await settleStaleDeliveries(db, at(DAY + MIN - 1));
    expect(await stateOf(id)).toBe('pending');
    await settleStaleDeliveries(db, at(DAY + MIN));
    expect(await stateOf(id)).toBe('unknown');
    expect(await recordDelivery(db, id, 'accepted', at(DAY + 2 * MIN))).toBe(true);
  });

  it('writes no proof when its delivery record cannot be written', async () => {
    const h = await authHarness();
    await db.prepare("CREATE TRIGGER t_no_delivery BEFORE INSERT ON mail_deliveries BEGIN SELECT RAISE(ABORT, 'synthetic'); END").run();
    try {
      const email = syntheticEmail('atomic');
      expect((await h.register(await h.browser(), email)).status).toBe(202);
      expect(await count('auth_tokens', 'target_email = ?', email)).toBe(0);
      expect(h.inbox(email)).toHaveLength(0);
    } finally {
      await db.prepare('DROP TRIGGER t_no_delivery').run();
    }
  });

  it('purges records with spent proof metadata after 7 days', async () => {
    const id = await pendingRow(at(-30 * DAY));
    const keep = await pendingRow(at(-6 * DAY));
    const held = crypto.randomUUID();
    await deliveryStatement(db, { id: held, template: 'deletion-scheduled', mailClass: 'critical', userId: crypto.randomUUID(), state: 'held' }, at(-30 * DAY)).run();
    expect((await purgeExpiredIdentityRecords(db, T0)).mailDeliveries).toBeGreaterThanOrEqual(1);
    expect(await stateOf(held)).toBe('held');
    // A held notice whose recipient no longer exists is closed, not sent.
    const h = await authHarness();
    expect(await flushHeldNotices(h.rt, log)).toBe(0);
    expect(await stateOf(held)).toBe('rejected');
    expect(await stateOf(id)).toBeNull();
    expect(await stateOf(keep)).toBe('pending');
  });
});

describe('capture templates', () => {
  it('rejects a notice with a link and a proof without one, and never sends on a hung transport', async () => {
    const mailer = createCaptureMailer({ origin: ORIGIN });
    const base = { to: 'a@example.invalid', idempotencyKey: crypto.randomUUID() };
    expect(await mailer.send({ ...base, template: 'new-sign-in', link: ORIGIN + '/auth/sign-in#token=' + 'A'.repeat(43), notice: { at: T0.toISOString() } })).toBe('rejected');
    expect(await mailer.send({ ...base, template: 'magic-link' })).toBe('rejected');
    expect(await mailer.send({ ...base, template: 'new-sign-in' })).toBe('rejected');
    expect(mailer.size).toBe(0);
    const hung = createCaptureMailer({ origin: ORIGIN, script: () => 'hang' });
    const { vi } = await import('vitest');
    vi.useFakeTimers();
    try {
      const outcome = deliver(hung, { ...base, template: 'new-sign-in', notice: { at: T0.toISOString() } });
      await vi.advanceTimersByTimeAsync(10_000);
      expect(await outcome).toBe('unknown');
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders [Dev] plain text, with a link only on proof mail', () => {
    for (const template of ['new-sign-in', 'deletion-scheduled', 'deletion-cancelled'] as const) {
      const out = renderMail({ to: 'a@example.invalid', template, notice: { at: T0.toISOString() }, idempotencyKey: 'x' });
      expect(out.subject.startsWith('[Dev] ')).toBe(true);
      expect(out.text).not.toMatch(/https?:/);
    }
  });
});

describe('notices and priority capacity', () => {
  it('sends a link-free new-sign-in notice only after a committed sign-in', async () => {
    const h = await authHarness();
    const { email } = await h.customer();
    await h.flush();
    expect(h.notices(email)).toHaveLength(0);
    await h.signIn(email);
    await h.flush();
    const [notice, ...rest] = h.notices(email);
    expect(rest).toHaveLength(0);
    expect(notice).toMatchObject({ template: 'new-sign-in', notice: { method: 'email_link' } });
    expect(notice!.link).toBeUndefined();
    const b = await h.browser();
    expect((await h.consume(b, 'A'.repeat(43))).status).toBe(400);
    await h.flush();
    expect(h.notices(email)).toHaveLength(0);
  });

  const TIGHT: AuthLimits = {
    ...TEST_LIMITS,
    mail: [{ windowSeconds: DAY / 1000, cap: 10 }],
    routineMail: [{ windowSeconds: DAY / 1000, cap: 3 }],
    ordinaryMail: [{ windowSeconds: DAY / 1000, cap: 2 }],
    criticalMail: [{ windowSeconds: DAY / 1000, cap: 1 }],
  };

  it('counts ordinary and critical apart inside the routine cap, holds a refused critical notice and sends it once', async () => {
    const user = await scheduledDeletionUser(await testKeys());
    const h = await authHarness({ limits: TIGHT });
    h.tick(10 * DAY);
    const send = (template: 'new-sign-in' | 'deletion-scheduled') => sendNotice(h.rt, log, template === 'new-sign-in'
      ? { template, userId: user.userId } : { template, userId: user.userId, deletionRequestId: user.requestId });
    await send('new-sign-in');
    await send('new-sign-in');
    await send('new-sign-in'); // third ordinary send: the ordinary category is spent
    expect(h.notices(user.email)).toHaveLength(2);
    await send('deletion-scheduled'); // uses the critical category
    expect(h.notices(user.email).map((m) => m.template)).toEqual(['deletion-scheduled']);
    await send('deletion-scheduled'); // routine cap fully spent: held, never attempted
    expect(h.notices(user.email)).toHaveLength(0);
    const held = await lastDelivery();
    expect(held).toMatchObject({ template: 'deletion-scheduled', class: 'critical', state: 'held' });
    expect(await flushHeldNotices(h.rt, log)).toBe(0);
    h.tick(DAY);
    const sent = await Promise.all([flushHeldNotices(h.rt, log), flushHeldNotices(h.rt, log)]);
    expect(sent[0] + sent[1]).toBe(1);
    expect(h.notices(user.email)).toHaveLength(1);
    expect(await stateOf(held!.id)).toBe('accepted');
    expect(await flushHeldNotices(h.rt, log)).toBe(0);
  });

  it('caps login notices per recipient, so one account cannot drain the shared budget', async () => {
    const noisy = await activeUser(await testKeys());
    const quiet = await activeUser(await testKeys());
    const h = await authHarness({ limits: { ...TEST_LIMITS, emailTarget: [{ windowSeconds: 86_400, cap: 2 }] } });
    h.tick(20 * DAY);
    for (let i = 0; i < 4; i++) await sendNotice(h.rt, log, { template: 'new-sign-in', userId: noisy.userId });
    expect(h.notices(noisy.email)).toHaveLength(2);
    await sendNotice(h.rt, log, { template: 'new-sign-in', userId: quiet.userId });
    expect(h.notices(quiet.email)).toHaveLength(1);
  });

  it('never charges the recovery reserve for a notice and charges each approved scope', () => {
    const caps = (c: 'ordinary' | 'critical') => routineReservations(OD15_LOCAL_LIMITS, c).map((r) => [r.subject, r.windowSeconds, r.cap]);
    const windows = [60, DAY / 1000, (30 * DAY) / 1000];
    const scope = (subject: string, values: number[]) => values.map((cap, i) => [subject, windows[i], cap]);
    const shared = [...scope('all', [5, 80, 2000]), ...scope('routine', [4, 60, 1500])];
    expect(caps('ordinary')).toEqual([...shared, ...scope('ordinary', [3, 50, 1250])]);
    expect(caps('critical')).toEqual([...shared, ...scope('critical', [1, 10, 250])]);
    expect(OD15_LOCAL_LIMITS.recovery!.global.map((r) => [r.windowSeconds, r.cap])).toEqual([[60, 1], [DAY / 1000, 20], [(30 * DAY) / 1000, 500]]);
  });
});

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { flushHeldNotices, recoveryReservations, routineReservations, sendNotice } from '../../src/identity/notices';
import { OD15_LOCAL_LIMITS } from '../../src/identity/od15-policy';
import type { AuthLimits } from '../../src/identity/runtime';
import { createLogger } from '../../src/lib/logger';
import { reserve, type Reservation } from '../../src/lib/rate-limit';
import { authHarness } from './support/auth-harness';
import { activeUser, at, count, DAY, db, migrate, MIN, scheduledDeletionUser, syntheticEmail, T0, testKeys } from './support/identity-fixtures';

// Phase 4F (OQ6): ordinary, critical and recovery mail are counted apart under the approved local
// ceilings (per minute / day / 30 days): ordinary 3/50/1250, critical 1/10/250, routine aggregate
// 4/60/1500, recovery 1/20/500, combined 5/80/2000.

beforeAll(async () => {
  await migrate();
});

const log = createLogger({ level: 'error' });
type Category = 'ordinary' | 'critical' | 'recovery';

/** Real reservation builders and limiter, with a private key so each test has its own buckets. */
async function budget(limits: AuthLimits = OD15_LOCAL_LIMITS) {
  const key = (await testKeys()).rateLimit;
  const spend = async (category: Category, now: Date, extra: Reservation[] = []) => {
    const reservations = category === 'recovery' ? recoveryReservations(limits, syntheticEmail('target')) : routineReservations(limits, category);
    return (await reserve(db, key, { environment: 'development', action: 'auth.mail', reservations: [...extra, ...reservations] }, now)).admitted;
  };
  const admitted = async (category: Category, attempts: number, now: Date) => {
    let n = 0;
    for (let i = 0; i < attempts; i++) n += Number(await spend(category, now));
    return n;
  };
  return { spend, admitted };
}

const MONTH = 30 * DAY;
const monthStart = new Date(Math.ceil(T0.getTime() / MONTH) * MONTH);

describe('independent mail categories', () => {
  it.each([
    [['critical', 'ordinary', 'recovery']],
    [['ordinary', 'recovery', 'critical']],
    [['recovery', 'ordinary', 'critical']],
  ] as const)('gives each category its own minute capacity in the order %s', async (order) => {
    const b = await budget();
    const got: Record<string, number> = {};
    for (const category of order) got[category] = await b.admitted(category, 6, T0);
    expect(got).toEqual({ ordinary: 3, critical: 1, recovery: 1 });
    expect(await b.admitted('ordinary', 6, at(MIN))).toBe(3);
  });

  it('admits exactly the category caps under concurrent reservations', async () => {
    const b = await budget();
    const many = (category: Category) => Array.from({ length: 6 }, async () => [category, await b.spend(category, T0)] as const);
    const results = await Promise.all([...many('ordinary'), ...many('critical'), ...many('recovery')]);
    const n = (category: Category) => results.filter(([c, ok]) => c === category && ok).length;
    expect([n('ordinary'), n('critical'), n('recovery')]).toEqual([3, 1, 1]);
  });

  it('holds every daily and 30-day ceiling', async () => {
    const b = await budget();
    const totals = { ordinary: 0, critical: 0, recovery: 0 };
    for (let day = 0; day < 25; day++) {
      for (let minute = 0; minute < 20; minute++) {
        const now = new Date(monthStart.getTime() + day * DAY + minute * MIN);
        if (minute < 17) totals.ordinary += await b.admitted('ordinary', 3, now);
        if (minute < 10) totals.critical += await b.admitted('critical', 1, now);
        totals.recovery += await b.admitted('recovery', 1, now);
      }
      // Each day cap: 50, 10 and 20. A later minute of the same day has nothing left.
      const later = new Date(monthStart.getTime() + day * DAY + 30 * MIN);
      for (const category of ['ordinary', 'critical', 'recovery'] as const) expect(await b.spend(category, later)).toBe(false);
    }
    expect(totals).toEqual({ ordinary: 1250, critical: 250, recovery: 500 });
    for (const category of ['ordinary', 'critical', 'recovery'] as const) {
      expect(await b.spend(category, new Date(monthStart.getTime() + 26 * DAY))).toBe(false);
      expect(await b.spend(category, new Date(monthStart.getTime() + MONTH))).toBe(true);
    }
  }, 180_000);

  it.each(['routineMail', 'mail'] as const)('consumes nothing from a category when the %s aggregate refuses it', async (aggregate) => {
    const b = await budget({
      ...OD15_LOCAL_LIMITS,
      [aggregate]: [{ windowSeconds: 60, cap: 1 }],
      criticalMail: [{ windowSeconds: DAY / 1000, cap: 1 }],
    });
    expect(await b.spend('ordinary', T0)).toBe(true);
    expect(await b.admitted('critical', 3, T0)).toBe(0);
    expect(await b.spend('critical', at(MIN))).toBe(true);
  });

  it('consumes nothing when the per-address cap refuses a send', async () => {
    const b = await budget();
    const address: Reservation = { dimension: 'email_target', subject: syntheticEmail('same'), windowSeconds: 60, cap: 1 };
    expect(await b.spend('ordinary', T0, [address])).toBe(true);
    expect(await b.spend('ordinary', T0, [address])).toBe(false);
    expect(await b.admitted('ordinary', 4, T0)).toBe(2);
  });
});

describe('notices under the approved ceilings', () => {
  // A held notice is flushed before the next send and would take that send's critical slot.
  beforeEach(async () => {
    await db.prepare('DELETE FROM mail_deliveries').run();
  });

  const notify = async (h: Awaited<ReturnType<typeof authHarness>>, template: 'new-sign-in' | 'deletion-scheduled') => {
    // A deletion notice always reports a real request (4G review round 1).
    if (template === 'new-sign-in') {
      const user = await activeUser(await testKeys());
      await sendNotice(h.rt, log, { template, userId: user.userId });
      return h.notices(user.email).length;
    }
    const user = await scheduledDeletionUser(await testKeys());
    await sendNotice(h.rt, log, { template, userId: user.userId, deletionRequestId: user.requestId });
    return h.notices(user.email).length;
  };

  it('sends one critical notice a minute even with no other traffic', async () => {
    const h = await authHarness({ limits: OD15_LOCAL_LIMITS });
    const user = await scheduledDeletionUser(await testKeys());
    for (let i = 0; i < 4; i++) await sendNotice(h.rt, log, { template: 'deletion-scheduled', userId: user.userId, deletionRequestId: user.requestId });
    expect(h.notices(user.email)).toHaveLength(1);
  });

  it('keeps all three ordinary slots after a critical notice', async () => {
    const h = await authHarness({ limits: OD15_LOCAL_LIMITS });
    h.tick(DAY);
    const got = [];
    for (const template of ['deletion-scheduled', 'new-sign-in', 'new-sign-in', 'new-sign-in', 'new-sign-in'] as const) got.push(await notify(h, template));
    expect(got).toEqual([1, 1, 1, 1, 0]);
  });

  it('charges no budget when the delivery record cannot be written', async () => {
    const h = await authHarness({ limits: OD15_LOCAL_LIMITS });
    h.tick(2 * DAY);
    await db.prepare("CREATE TRIGGER t_no_notice BEFORE INSERT ON mail_deliveries BEGIN SELECT RAISE(ABORT, 'synthetic'); END").run();
    try {
      await expect(notify(h, 'deletion-scheduled')).rejects.toThrow(/synthetic/);
    } finally {
      await db.prepare('DROP TRIGGER t_no_notice').run();
    }
    expect(await notify(h, 'deletion-scheduled')).toBe(1);
  });

  it('sends one held notice per critical slot when flushes run together', async () => {
    const h = await authHarness({ limits: OD15_LOCAL_LIMITS });
    h.tick(3 * DAY);
    const held = () => count('mail_deliveries', "state = 'held'");
    for (let i = 0; i < 3; i++) await notify(h, 'deletion-scheduled');
    expect(await held()).toBe(2);
    h.tick(MIN);
    const sent = await Promise.all([flushHeldNotices(h.rt, log), flushHeldNotices(h.rt, log), flushHeldNotices(h.rt, log)]);
    expect(sent.reduce((a, b) => a + b, 0)).toBe(1);
    expect(await held()).toBe(1);
    h.tick(MIN);
    expect(await flushHeldNotices(h.rt, log)).toBe(1);
    expect(await held()).toBe(0);
  });
});

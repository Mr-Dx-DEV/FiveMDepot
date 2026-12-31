/** One owner's queue: what waits too long comes back as a task, once. Nothing expires or is decided by time (MP32A contract D, F and L). */
import { beforeAll, expect, it } from 'vitest';
import { caseStatements, remind, resolveBy, respondBy } from '../../src/lib/commerce-cases';
import { one, sale } from './support/commerce-data';
import { count, db, migrate } from './support/identity-fixtures';

const DAY = 86_400_000;
/** A Friday, so the two working days end on Tuesday. */
const START = new Date('2026-12-04T10:00:00.000Z');
const CASES = 45;
const after = (days: number) => new Date(START.getTime() + days * DAY);
const state = async () => JSON.stringify([
  (await db.prepare('SELECT id, status, outcome, settled_at FROM recovery_cases ORDER BY id').all()).results,
  (await db.prepare('SELECT case_id, transaction_id, released_at FROM commerce_holds ORDER BY case_id').all()).results,
]);
const tasks = (kind: string) => count('commerce_issues', 'kind = ?', kind);
/** The job as the schedule runs it, until it finds nothing more. */
async function runs(now: Date) {
  const found: number[] = [];
  do found.push((await remind(db, now)).overdue); while (found.at(-1));
  return found;
}

beforeAll(async () => {
  await migrate();
  for (let i = 0; i < CASES; i++) {
    const tx = `tbx-queue-${i}`;
    await db.batch(caseStatements(db, {
      subject: `payment:${tx}`, transactionId: tx, nextAction: 'Read this payment from Tebex', source: 'check', actor: 'operator', hold: true,
      items: [{ code: 'order_missing', entity: 'payment', entityId: tx, detail: 'Synthetic' }],
    }, START.toISOString()));
  }
});

it('gives an answer two working days and a solution fourteen days', () => {
  expect(respondBy(START).toISOString()).toBe('2026-12-08T10:00:00.000Z');
  expect(resolveBy(START).toISOString()).toBe('2026-12-18T10:00:00.000Z');
});

it('a queue larger than one run is worked off in portions, and every case is named exactly once', async () => {
  const before = await state();
  expect(await runs(after(3))).toEqual([0]);
  expect(await runs(after(5))).toEqual([20, 20, 5, 0]);
  expect(await tasks('case_overdue')).toBe(CASES);
  expect(await count('case_events', `kind = 'overdue'`)).toBe(CASES);
  const named = (await db.prepare(`SELECT COUNT(DISTINCT c.id) AS n FROM recovery_cases c JOIN commerce_issues i ON i.kind = 'case_overdue' AND instr(i.note, c.reference) > 0`).first<number>('n'));
  expect(named).toBe(CASES);
  expect(await runs(after(6))).toEqual([0]);
  // The reminder moves no case, no hold and no date.
  expect(await state()).toBe(before);
});

it('reminds again after the second date, and a year later every claim still stands', async () => {
  await db.prepare(`UPDATE commerce_issues SET status = 'resolved' WHERE kind = 'case_overdue'`).run();
  expect(await runs(after(15))).toEqual([20, 20, 5, 0]);
  expect(await count('commerce_issues', `kind = 'case_overdue' AND status = 'open'`)).toBe(CASES);
  expect(await runs(after(365))).toEqual([0]);
  expect(await count('recovery_cases', `status = 'open'`)).toBe(CASES);
  expect(await count('commerce_holds', 'released_at IS NULL')).toBe(CASES);
});

it('an approved refund that Tebex does not report becomes a task after seven days and stays approved only', async () => {
  const [waiting, paidBack, denied] = [await sale(), await sale(), await sale()];
  const decided = START.toISOString();
  for (const [s, status] of [[waiting, 'approved'], [paidBack, 'approved'], [denied, 'denied']] as const) {
    await s.event('payment.completed');
    await db.prepare(`INSERT INTO refund_requests (id, order_id, user_id, reason) VALUES (?, ?, ?, 'Synthetic request')`).bind(crypto.randomUUID(), (await s.order())!.id, s.userId).run();
    await db.prepare('UPDATE refund_requests SET status = ?, decided_by = ?, decided_at = ? WHERE order_id = ?').bind(status, s.userId, decided, (await s.order())!.id).run();
  }
  await paidBack.event('payment.refunded');
  expect((await remind(db, after(6.9))).refunds).toBe(0);
  expect((await remind(db, after(7.1))).refunds).toBe(1);
  expect((await remind(db, after(8))).refunds).toBe(0);
  const id = (await waiting.order())!.id;
  expect(await one(`SELECT order_id, status FROM commerce_issues WHERE kind = 'refund_unconfirmed'`)).toEqual({ order_id: id, status: 'open' });
  // Time is no proof of a refund: the order stays paid and nobody is told that money came back.
  expect((await waiting.order())!.status).toBe('paid');
  expect(await count('email_outbox', `user_id = ? AND template = 'order_refunded'`, waiting.userId)).toBe(0);
});

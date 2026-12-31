/** 0030 on populated databases: one that stopped at 0028 and one that has the rejected 0029 (MP32A contract B). */
import { applyD1Migrations } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { sale } from './support/commerce-data';
import { count, db, testEnv } from './support/identity-fixtures';
import { emptyDatabase } from './support/database-copy';

const migrations = testEnv.TEST_MIGRATIONS;
const split = migrations.findIndex((m) => m.name === '0030_recovery_cases.sql');
const AT = '2026-12-02T10:00:00.000Z';
const FACTS = { price: { minor: 999, currency: 'USD' }, paid: { minor: 999, currency: 'USD' }, tax: null, gateway: null, status: 1, recurring: false, coupons: 0, cards: 0, lines: [] };
/** What the rejected file did, for a database that already has it. Only its trigger and its rewrite. */
const REJECTED = {
  name: '0029_recorded_restrictions.sql', queries: [
    `UPDATE refund_requests SET decided_at = a.created_at FROM activity_log a WHERE a.entity_id = refund_requests.id AND a.action = 'commerce.refund.decision'`,
    `CREATE TRIGGER orders_restricted_buyer BEFORE UPDATE OF user_id ON orders WHEN OLD.user_id IS NULL AND NEW.user_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM commerce_issues i WHERE i.order_id = OLD.id AND i.kind = 'restore_buyer_restricted')
      BEGIN SELECT RAISE(ABORT, 'order_attribution_fixed'); END`],
};

type Sale = Awaited<ReturnType<typeof sale>>;
async function row(status: string, op: string, over: { access?: string; user?: null; completion?: boolean; recovery?: string; refunds?: string } = {}) {
  const s = await sale({ registered: false });
  const [id, line] = [crypto.randomUUID(), crypto.randomUUID()];
  await db.batch([
    db.prepare(`INSERT INTO orders (id, transaction_id, checkout_id, user_id, status, currency, total_minor, last_event_at, last_op) VALUES (?, ?, ?, ?, ?, 'USD', 999, ?, ?)`)
      .bind(id, s.tx, over.user === null ? null : s.checkoutId, over.user === null ? null : s.userId, status, AT, op),
    db.prepare(`INSERT INTO order_lines (id, order_id, package_id, product_id, title_snap, paid_minor) VALUES (?, ?, ?, ?, 'Sample', 999)`).bind(line, id, s.packageId, s.productId),
    db.prepare('INSERT INTO order_evidence (order_id, revision, completion, recovery, pending_refunds) VALUES (?, 1, ?, ?, ?)')
      .bind(id, over.completion === false ? null : JSON.stringify(FACTS), over.recovery ?? null, over.refunds ?? '[]'),
    ...(over.access ? [db.prepare(`INSERT INTO entitlements (id, user_id, product_id, order_line_id, status, revoked_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), s.userId, s.productId, line, over.access, over.access === 'revoked' ? AT : null)] : []),
  ]);
  return { ...s, id };
}
const TABLES = ['orders', 'order_lines', 'order_evidence', 'order_disputes', 'refund_requests', 'activity_log', 'commerce_issues', 'checkouts', 'products', 'users', 'commerce_state', 'webhook_events'];
const dump = async (tables = TABLES) => Promise.all(tables.map(async (t) => (await db.prepare(`SELECT * FROM ${t} ORDER BY 1`).all()).results));
const standing = async (s: Sale) => db.prepare('SELECT shown, held FROM order_standing WHERE transaction_id = ?').bind(s.tx).first();
const codes = async (s: Sale) => (await db.prepare(`SELECT i.code FROM case_items i JOIN recovery_cases c ON c.id = i.case_id WHERE c.transaction_id = ? ORDER BY 1`)
  .bind(s.tx).all<{ code: string }>()).results.map((r) => r.code);

beforeEach(emptyDatabase);

it('leaves 0029 out of the chain and reserves its number', () => {
  expect(migrations.map((m) => m.name.slice(0, 4))).toEqual([...Array.from({ length: 28 }, (_, i) => String(i + 1).padStart(4, '0')), '0030', '0031', '0032']);
});

describe.each([['0028', []], ['the rejected 0029', [REJECTED]]] as const)('from %s', (_name, extra) => {
  const until = [...migrations.slice(0, split), ...extra];

  it('keeps every row and time, holds only what is doubtful and replays empty', async () => {
    await applyD1Migrations(db, until);
    const paid = await row('paid', 'payment.completed', { access: 'active' });
    const refunded = await row('refunded', 'payment.refunded', { access: 'revoked' });
    const lost = await row('charged_back', 'payment.dispute.lost', { access: 'revoked' });
    const byStaff = await row('refunded', 'admin_status_change', { access: 'revoked' });
    const chargedByStaff = await row('charged_back', 'admin_status_change', { access: 'revoked' });
    const waiting = await row('review', 'payment.completed', { access: 'suspended', recovery: 'decide' });
    const pending = await row('review', 'payment.refunded', { completion: false, user: null, refunds: JSON.stringify([JSON.stringify([{ minor: 300, currency: 'USD' }, { minor: 300, currency: 'USD' }])]) });
    const restricted = await row('review', 'payment.completed', { user: null });
    await db.batch([
      db.prepare(`INSERT INTO commerce_issues (id, kind, order_id, transaction_id, status, note) VALUES (?, 'restore_buyer_restricted', ?, ?, 'open', 'Synthetic')`).bind(crypto.randomUUID(), restricted.id, restricted.tx),
      ...['order_refunded', 'order_confirmation'].map((t) => db.prepare('INSERT INTO email_outbox (id, dedupe_key, template, user_id) VALUES (?, ?, ?, ?)')
        .bind(crypto.randomUUID(), `${t}:${byStaff.id}`, t, byStaff.userId)),
      // The times of the two clocks, 3 ms and exactly 10 s apart. Neither is touched (MP30B finding 7).
      ...[[paid, '2026-12-03T00:00:00.003Z'], [refunded, '2026-12-03T00:00:10.000Z']].flatMap(([s, at]) => {
        const id = crypto.randomUUID(); const o = s as typeof paid;
        return [
          db.prepare(`INSERT INTO refund_requests (id, order_id, user_id, reason, status, decided_by, decided_at) VALUES (?, ?, ?, 'Synthetic request', 'denied', ?, ?)`).bind(id, o.id, o.userId, o.userId, at),
          db.prepare(`INSERT INTO activity_log (id, user_id, actor_type, action, entity_type, entity_id, details, created_at) VALUES (?, ?, 'admin', 'commerce.refund.decision', 'refund_request', ?, '{"decision":"denied"}', '2026-12-03T00:00:00.000Z')`)
            .bind(crypto.randomUUID(), o.userId, id)];
      }),
    ]);
    const before = await dump();

    await applyD1Migrations(db, [...until, migrations[split]!]);
    expect(await dump()).toEqual(before);
    for (const s of [paid, refunded, lost]) expect(await codes(s)).toEqual([]);
    expect([await standing(paid), await paid.access()]).toEqual([{ shown: 'paid', held: 0 }, ['active']]);
    expect([await standing(refunded), await standing(lost)]).toEqual([{ shown: 'refunded', held: 0 }, { shown: 'charged_back', held: 0 }]);
    // What staff closed was never proved by Tebex, so it is not shown as a refund or chargeback any more.
    for (const s of [byStaff, chargedByStaff]) expect([await standing(s), await codes(s), await s.access()]).toEqual([{ shown: 'on_hold', held: 1 }, ['closed_without_tebex'], ['revoked']]);
    expect([await standing(waiting), await codes(waiting)]).toEqual([{ shown: 'on_hold', held: 1 }, ['restore_unfinished']]);
    expect(await codes(restricted)).toEqual(['restore_buyer_restricted']);
    expect(await count('payment_evidence', `transaction_id = ? AND type = 'payment.refunded' AND price_minor = 300`, pending.tx)).toBe(1);
    expect((await db.prepare(`SELECT template, status FROM email_outbox WHERE user_id = ? ORDER BY 1`).bind(byStaff.userId).all()).results)
      .toEqual([{ template: 'order_confirmation', status: 'failed' }, { template: 'order_refunded', status: 'failed' }]);

    // The guard of 0029 and more than it: nobody else becomes the buyer of a restricted or held order.
    for (const s of [restricted, pending]) {
      await expect(db.prepare('UPDATE orders SET user_id = ?, checkout_id = ? WHERE id = ?').bind(paid.userId, paid.checkoutId, s.id).run()).rejects.toThrow('order_attribution_fixed');
      await expect(db.prepare('UPDATE orders SET user_id = ? WHERE id = ?').bind(paid.userId, s.id).run()).rejects.toThrow('order_attribution_fixed');
    }
    expect(await count('sqlite_master', `name = 'orders_restricted_buyer'`)).toBe(0);

    const schema = async () => (await db.prepare(`SELECT type, name, sql FROM sqlite_master WHERE name NOT GLOB '_cf_*' ORDER BY 1, 2`).all()).results;
    const [upgraded, after] = [await schema(), await dump([...TABLES, 'recovery_cases', 'case_items', 'commerce_holds', 'payment_evidence'])];
    await applyD1Migrations(db, [...until, migrations[split]!]);
    expect([await schema(), await dump([...TABLES, 'recovery_cases', 'case_items', 'commerce_holds', 'payment_evidence'])]).toEqual([upgraded, after]);
    expect(await count('d1_migrations')).toBe(until.length + 1);
    expect((await db.prepare('PRAGMA quick_check').all()).results).toEqual([{ quick_check: 'ok' }]);
    expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  });

  it('a failure near its end leaves nothing behind, and no moment without a buyer guard', async () => {
    await applyD1Migrations(db, until);
    const s = await row('refunded', 'admin_status_change', { access: 'revoked' });
    const schema = async () => (await db.prepare(`SELECT type, name, sql FROM sqlite_master WHERE name NOT GLOB '_cf_*' ORDER BY 1, 2`).all()).results;
    const before = [await schema(), await dump()];
    await db.prepare('CREATE TABLE recovery_runs (x)').run();
    await expect(applyD1Migrations(db, [...until, migrations[split]!])).rejects.toThrow();
    await db.prepare('DROP TABLE recovery_runs').run();
    expect([await schema(), await dump()]).toEqual(before);
    await applyD1Migrations(db, [...until, migrations[split]!]);
    expect(await codes(s)).toEqual(['closed_without_tebex']);
    const queries = migrations[split]!.queries;
    expect(queries.findIndex((q) => /CREATE TRIGGER orders_buyer_proof/.test(q))).toBeLessThan(queries.findIndex((q) => /DROP TRIGGER IF EXISTS orders_restricted_buyer/.test(q)));
  });
});

/** 0021 on a database that already holds 0020 commerce rows (C-15). */
import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { recordPaymentEvent } from '../../src/lib/commerce-store';
import { SYNCED_AT } from './support/commerce-fixtures';
import { activeUser, count, db, testEnv, testKeys } from './support/identity-fixtures';

it('keeps every 0020 row, replays cleanly and guards the old rows', async () => {
  const before = testEnv.TEST_MIGRATIONS.findIndex((m) => m.name === '0021_commerce_guards.sql');
  expect(before).toBe(20);
  await applyD1Migrations(db, testEnv.TEST_MIGRATIONS.slice(0, before));
  const { userId } = await activeUser(await testKeys());
  const [productId, checkoutId, paid, refunded, paidLine, refundedLine] = Array.from({ length: 6 }, () => crypto.randomUUID());
  await db.batch([
    db.prepare(`INSERT INTO products (id, slug, title, description, rights_status, status, published_at, price_cents)
      VALUES (?, 'upgrade', 'Upgrade', '', 'verified', 'published', ?, 999)`).bind(productId, SYNCED_AT),
    db.prepare(`INSERT INTO checkouts (id, order_ref, user_id, fingerprint, expires_at) VALUES (?, ?, ?, 'fp', '2099-01-01T00:00:00.000Z')`)
      .bind(checkoutId, crypto.randomUUID(), userId),
    ...[[paid, 'TX-UP-PAID', 'paid'], [refunded, 'TX-UP-REFUNDED', 'refunded']].map((o) =>
      db.prepare(`INSERT INTO orders (id, transaction_id, checkout_id, user_id, status, currency, total_minor, last_event_at, last_op)
        VALUES (?, ?, ?, ?, ?, 'USD', 999, ?, 'payment.completed')`).bind(o[0], o[1], checkoutId, userId, o[2], SYNCED_AT)),
    ...[[paidLine, paid], [refundedLine, refunded]].map((l) =>
      db.prepare(`INSERT INTO order_lines (id, order_id, package_id, product_id, title_snap, paid_minor) VALUES (?, ?, 'pkg', ?, 'Upgrade', 999)`)
        .bind(l[0], l[1], productId)),
    ...[[paidLine, 'active'], [refundedLine, 'revoked']].map((e) =>
      db.prepare(`INSERT INTO entitlements (id, user_id, product_id, order_line_id, status) VALUES (?, ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), userId, productId, e[0], e[1])),
  ]);
  const tables = ['checkouts', 'orders', 'order_lines', 'entitlements'];
  const dump = async () => Promise.all(tables.map(async (t) => (await db.prepare(`SELECT * FROM ${t} ORDER BY id`).all()).results));
  const old = await dump();

  await applyD1Migrations(db, testEnv.TEST_MIGRATIONS);
  await applyD1Migrations(db, testEnv.TEST_MIGRATIONS);
  expect(await dump()).toEqual(old);
  expect(await count('d1_migrations')).toBe(testEnv.TEST_MIGRATIONS.length);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(await db.prepare('SELECT data_epoch FROM commerce_state').first('data_epoch')).toBe('initial');

  await expect(db.prepare(`UPDATE orders SET status = 'paid' WHERE id = ?`).bind(refunded).run()).rejects.toThrow('order_status_terminal');
  await expect(db.prepare(`UPDATE entitlements SET status = 'active' WHERE order_line_id = ?`).bind(refundedLine).run()).rejects.toThrow(/entitlement_/);
  await recordPaymentEvent(db, {
    eventId: 'evt-upgrade', type: 'payment.refunded', payloadHash: 'a'.repeat(64),
    subject: { transaction_id: 'TX-UP-PAID', price: { amount: '9.99', currency: 'USD' } },
  });
  expect(await count('entitlements', `status = 'active'`)).toBe(0);
});

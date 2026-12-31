import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { SYNCED_AT } from './support/commerce-fixtures';
import { count, db, testEnv } from './support/identity-fixtures';

it('upgrades populated 0023 without inventing dispute dates or releasing a refund hold', async () => {
  const migrations = testEnv.TEST_MIGRATIONS;
  const before = migrations.findIndex((m) => m.name === '0024_order_evidence.sql');
  expect(before).toBe(23);
  await applyD1Migrations(db, migrations.slice(0, before));
  const id = crypto.randomUUID();
  await db.batch([
    db.prepare(`INSERT INTO orders (id, transaction_id, status, currency, total_minor, last_event_at, last_op)
      VALUES (?, 'TX-legacy-open', 'disputed', 'USD', 999, ?, 'payment.dispute.opened')`).bind(id, SYNCED_AT),
    db.prepare(`INSERT INTO commerce_issues (id, kind, order_id, status) VALUES (?, 'refund_unclear', ?, 'open')`)
      .bind(crypto.randomUUID(), id),
  ]);
  await applyD1Migrations(db, migrations);
  await applyD1Migrations(db, migrations);
  expect(await db.prepare('SELECT completion, undated_open, refund_hold FROM order_evidence WHERE order_id = ?').bind(id).first())
    .toEqual({ completion: null, undated_open: 1, refund_hold: 1 });
  expect(await count('order_disputes', 'order_id = ?', id)).toBe(0);
  expect((await db.prepare('PRAGMA quick_check').all()).results).toEqual([{ quick_check: 'ok' }]);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});

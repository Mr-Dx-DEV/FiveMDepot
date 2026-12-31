/** 0022 on a database that already holds 0021 commerce rows and a signed-in staff owner. */
import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { authHarness, PRIVACY, publishSyntheticConsent, TERMS } from './support/auth-harness';
import { SYNCED_AT } from './support/commerce-fixtures';
import { sale } from './support/commerce-data';
import { count, DAY, db, T0, testEnv } from './support/identity-fixtures';
import { sampleText } from './support/legal-fixtures';
import { legalTextStatement } from '../../src/lib/legal-store';
import { staffClient } from './support/staff-harness';

it('keeps every 0021 row and staff session, rolls back when it fails late, and replays cleanly', async () => {
  const before = testEnv.TEST_MIGRATIONS.findIndex((m) => m.name === '0022_commerce_operations.sql');
  expect(before).toBe(21);
  await applyD1Migrations(db, testEnv.TEST_MIGRATIONS.slice(0, before));
  await publishSyntheticConsent();
  const t = await staffClient(await authHarness());
  const owner = await t.owner();
  const browser = await t.active(owner);
  const s = await sale({ registered: false });
  // Written as 0021 held it. The payment writer of today needs the newest schema.
  const [orderId, lineId] = [crypto.randomUUID(), crypto.randomUUID()];
  await db.batch([
    db.prepare(`INSERT INTO orders (id, transaction_id, checkout_id, user_id, status, currency, total_minor, last_event_at, last_op)
      VALUES (?, ?, ?, ?, 'paid', 'USD', ?, ?, 'payment.completed')`).bind(orderId, s.tx, s.checkoutId, s.userId, s.minor, SYNCED_AT),
    db.prepare(`INSERT INTO order_lines (id, order_id, package_id, product_id, title_snap, paid_minor) VALUES (?, ?, ?, ?, 'Package', ?)`)
      .bind(lineId, orderId, s.packageId, s.productId, s.minor),
    db.prepare(`INSERT INTO entitlements (id, user_id, product_id, order_line_id, status) VALUES (?, ?, ?, ?, 'active')`)
      .bind(crypto.randomUUID(), s.userId, s.productId, lineId),
    db.prepare(`INSERT INTO email_outbox (id, dedupe_key, template, user_id) VALUES (?, ?, 'order_confirmation', ?)`)
      .bind(crypto.randomUUID(), `order_confirmation:${orderId}`, s.userId),
  ]);
  const issue = crypto.randomUUID();
  await db.prepare(`INSERT INTO commerce_issues (id, kind, status, created_at) VALUES (?, 'reconcile_mismatch', 'open', ?)`).bind(issue, SYNCED_AT).run();
  const tables = ['checkouts', 'orders', 'order_lines', 'entitlements', 'email_outbox', 'users', 'sessions', 'staff_members', 'staff_credentials', 'activity_log'];
  const dump = async () => Promise.all(tables.map(async (name) => (await db.prepare(`SELECT * FROM ${name} ORDER BY 1`).all()).results));
  const old = await dump();

  // A name that is already taken stops the migration near its end. Nothing of it may remain.
  await db.prepare('CREATE TABLE downloads (x)').run();
  await expect(applyD1Migrations(db, testEnv.TEST_MIGRATIONS)).rejects.toThrow();
  expect(await count('sqlite_master', `name IN ('staff_confirmations', 'product_rights', 'commerce_checks')`)).toBe(0);
  expect((await browser.ok()).state).toBe('active');
  await db.prepare('DROP TABLE downloads').run();

  await applyD1Migrations(db, testEnv.TEST_MIGRATIONS);
  await applyD1Migrations(db, testEnv.TEST_MIGRATIONS);
  expect(await dump()).toEqual(old);
  expect(await count('d1_migrations')).toBe(testEnv.TEST_MIGRATIONS.length);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect((await db.prepare('PRAGMA quick_check').all()).results).toEqual([{ quick_check: 'ok' }]);
  // The session from before the upgrade can confirm a commerce action and still do its old work.
  expect(await browser.ok(await browser.signed('issue.resolve', owner.first, issue))).toMatchObject({ confirmed: true });
  // 0023 starts empty, and an order from before it takes dispute events in any order.
  expect(await count('order_disputes')).toBe(0);
  for (const [type, date] of [['payment.dispute.won', '2026-12-03T00:00:00Z'], ['payment.dispute.opened', '2026-12-02T00:00:00Z']] as const) await s.event(type, {}, date);
  expect([(await s.order())!.status, await s.access()]).toEqual(['paid', ['active']]);
  // Versions from before 0031 are fingerprints only. Sign-up stays closed until exactly their texts are added.
  await expect(t.h.customer()).rejects.toThrow(/complete 409/);
  const before0031 = new Date(T0.getTime() - DAY);
  for (const [document, version] of [['terms', TERMS], ['privacy', PRIVACY]] as const) {
    const add = (body: string) => legalTextStatement(db, { document, version, body, approval: 'Synthetic test approval', synthetic: false, effectiveAt: before0031 }, before0031).then((s) => s.run());
    await expect(add('Another text')).rejects.toThrow(/legal_text_immutable/);
    await add(sampleText(document, version));
  }
  const member = (await t.h.customer()).email;
  const uid = (await db.prepare('SELECT id FROM users WHERE email = ?').bind(member).first<string>('id'))!;
  expect(await browser.ok(await browser.signed('suspend', owner.first, uid))).toEqual({ ok: true });
});

import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { count, db, testEnv } from './support/identity-fixtures';

const migrations = testEnv.TEST_MIGRATIONS;
const snapshot = async () => (await db.batch(
  ['site_settings', 'activity_log', 'categories', 'tags', 'tag_groups', 'category_tags', 'products', 'product_tags']
    .map(name => db.prepare(`SELECT * FROM ${name} ORDER BY 1, 2`)),
)).map(r => r.results);

it('reproduces the 0004 NULL date bypass and refuses to upgrade unexplained identity data', async () => {
  // 0001-0005 unchanged; 4D adds 0006 after them (sequential numbering per the 4C review).
  expect(migrations.slice(0, 5).map(m => m.name)).toEqual(['0001_platform.sql', '0002_platform_integrity.sql',
    '0003_catalogue.sql', '0004_identity_core.sql', '0005_identity_guards.sql']);
  expect(migrations.map(m => m.name).slice(5)).toEqual(['0006_identity_consent_login.sql', '0007_activation_guards.sql',
    '0008_oauth_transactions.sql', '0009_rebind_provenance.sql', '0010_mail_deliveries.sql',
    '0011_delivery_times_and_restart.sql', '0012_account_lifecycle.sql', '0013_proof_request_times.sql',
    '0014_lifecycle_seals.sql', '0015_purged_owner_invariants.sql',
    '0016_oauth_identity_provenance.sql', '0017_staff_security.sql', '0018_staff_authority.sql',
    '0019_scheduler_audit.sql', '0020_commerce.sql', '0021_commerce_guards.sql', '0022_commerce_operations.sql',
    '0023_order_disputes.sql', '0024_order_evidence.sql', '0025_order_recovery.sql', '0026_recovery_closure.sql', '0027_recovery_evidence.sql', '0028_decision_evidence.sql', '0030_recovery_cases.sql', '0031_legal_texts.sql',
    '0032_agency_enquiries.sql']);
  await applyD1Migrations(db, migrations.slice(0, 3));
  for (const f of testEnv.TEST_FIXTURES) await db.batch(f.queries.map(q => db.prepare(q)));
  const before = await snapshot();
  await applyD1Migrations(db, migrations.slice(0, 4));
  const id = crypto.randomUUID();
  await db.prepare("INSERT INTO users (id,status,onboarding_expires_at) VALUES (?, 'onboarding','zzz')").bind(id).run();
  await expect(applyD1Migrations(db, migrations.slice(0, 5))).rejects.toThrow(/CHECK/);
  expect(await count('d1_migrations')).toBe(4);
  expect(await count('sqlite_master', "name = 'identity_preflight'")).toBe(0);
  await db.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
  await applyD1Migrations(db, migrations.slice(0, 5));
  await applyD1Migrations(db, migrations.slice(0, 5));
  expect(await count('d1_migrations')).toBe(5);
  expect(await snapshot()).toEqual(before);
  await applyD1Migrations(db, migrations.slice(0, 6));
  await applyD1Migrations(db, migrations.slice(0, 6));
  expect(await count('d1_migrations')).toBe(6);
  expect(await snapshot()).toEqual(before);
  await applyD1Migrations(db, migrations.slice(0, 7));
  await applyD1Migrations(db, migrations.slice(0, 7));
  expect(await count('d1_migrations')).toBe(7);
  expect(await snapshot()).toEqual(before);
  await applyD1Migrations(db, migrations.slice(0, 8));
  await applyD1Migrations(db, migrations.slice(0, 8));
  expect(await count('d1_migrations')).toBe(8);
  expect(await snapshot()).toEqual(before);
  // Phase 4E review correction: 0009 is additive on top of an applied 0008 (populated upgrade).
  await applyD1Migrations(db, migrations.slice(0, 9));
  await applyD1Migrations(db, migrations.slice(0, 9));
  expect(await count('d1_migrations')).toBe(9);
  expect(await snapshot()).toEqual(before);
  // Phase 4F: 0010 is additive on top of an applied 0009, then the review correction 0011.
  await applyD1Migrations(db, migrations.slice(0, 10));
  await applyD1Migrations(db, migrations.slice(0, 10));
  expect(await count('d1_migrations')).toBe(10);
  expect(await snapshot()).toEqual(before);
  await applyD1Migrations(db, migrations.slice(0, 11));
  await applyD1Migrations(db, migrations.slice(0, 11));
  expect(await count('d1_migrations')).toBe(11);
  expect(await snapshot()).toEqual(before);
  // Phase 4G: 0012 (account lifecycle) and 0013 (proof request time correction) on top of 0011.
  await applyD1Migrations(db, migrations.slice(0, 12));
  await applyD1Migrations(db, migrations.slice(0, 12));
  expect(await count('d1_migrations')).toBe(12);
  expect(await snapshot()).toEqual(before);
  await applyD1Migrations(db, migrations.slice(0, 13));
  await applyD1Migrations(db, migrations.slice(0, 13));
  expect(await count('d1_migrations')).toBe(13);
  expect(await snapshot()).toEqual(before);
  // Phase 4G review corrections: 0014 (lifecycle seals and hold ordering) on top of 0013.
  await applyD1Migrations(db, migrations.slice(0, 14));
  await applyD1Migrations(db, migrations.slice(0, 14));
  expect(await count('d1_migrations')).toBe(14);
  expect(await snapshot()).toEqual(before);
  // 0015 (purged-owner invariants and the deleted-owner delivery guard) on top of 0014.
  await applyD1Migrations(db, migrations.slice(0, 15));
  await applyD1Migrations(db, migrations.slice(0, 15));
  expect(await count('d1_migrations')).toBe(15);
  expect(await snapshot()).toEqual(before);
  for (const boundary of [16, 17, 18, 19]) {
    await applyD1Migrations(db, migrations.slice(0, boundary));
    await applyD1Migrations(db, migrations.slice(0, boundary));
    expect(await count('d1_migrations')).toBe(boundary);
    expect(await snapshot()).toEqual(before);
  }
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});

import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { purgeDeletionRequest, setDeletionHold } from '../../src/lib/account-store';
import { authHarness, publishSyntheticConsent, type Browser } from './support/auth-harness';
import { count, db, testEnv } from './support/identity-fixtures';

// Phase 4G review corrections: 0014 upgrades a populated 0013 that holds every lifecycle state
// (open, held, cancelled and purged requests, linked notices, exports) without changing any row,
// replays as a no-op, and the lifecycle keeps working on the upgraded database. Local D1 only.

const migrations = testEnv.TEST_MIGRATIONS;
const TABLES: Record<string, string> = {
  deletion_requests: 'id, user_id, requested_at, purge_after, request_op, cancelled_at, cancel_op, hold, hold_changed_at, purged_at, purge_op',
  deletion_notices: '*', reauth_grants: '*', account_exports: '*', notification_preferences: '*', users: '*', sessions: '*',
  auth_tokens: '*', auth_operations: '*', security_events: '*', mail_deliveries: '*', consent_records: '*',
};
const snapshot = async () => Promise.all(Object.entries(TABLES).map(async ([t, cols]) => (await db.prepare(`SELECT ${cols} FROM ${t} ORDER BY 1`).all()).results));
type H = Awaited<ReturnType<typeof authHarness>>;
const acct = (h: H, b: Browser | null, method: string, path: string, o: Parameters<H['request']>[3] = {}) =>
  h.request(b, method, path, { ...o, base: '/api/v2/account' });
const userId = async (email: string) => (await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id'))!;

async function grant(h: H, b: Browser, email: string, action: 'export' | 'delete' | 'deletion_cancel') {
  await h.flush();
  h.inbox(email);
  expect((await acct(h, b, 'POST', '/reauth', { body: { action } })).status).toBe(202);
  await h.flush();
  const [mail] = h.inbox(email);
  expect((await acct(h, b, 'POST', '/reauth/confirm', { body: { token: h.tokenOf(mail!) } })).status).toBe(200);
}

async function scheduled(h: H) {
  const { browser, email } = await h.customer();
  await grant(h, browser, email, 'delete');
  expect((await acct(h, browser, 'POST', '/deletion')).status).toBe(202);
  await h.flush();
  const uid = await userId(email);
  const request = (await db.prepare('SELECT id, purge_after AS purgeAfter FROM deletion_requests WHERE user_id = ? AND cancelled_at IS NULL AND purged_at IS NULL')
    .bind(uid).first<{ id: string; purgeAfter: string }>())!;
  await h.flush();
  h.inbox(email);
  const grace = await h.signIn(email);
  return { email, uid, request, grace };
}

it('upgrades a populated 0013 with every lifecycle state through 0014 and keeps the lifecycle working', async () => {
  expect(migrations.map((m) => m.name).slice(13)).toEqual(['0014_lifecycle_seals.sql', '0015_purged_owner_invariants.sql']);
  await applyD1Migrations(db, migrations.slice(0, 13));
  await publishSyntheticConsent();
  const h = await authHarness();

  const open = await scheduled(h);
  const held = await scheduled(h);
  expect(await setDeletionHold(db, held.request.id, true, h.now())).toBe(true);
  const cancelled = await scheduled(h);
  await grant(h, cancelled.grace, cancelled.email, 'deletion_cancel');
  expect((await acct(h, cancelled.grace, 'POST', '/deletion/cancel')).status).toBe(200);
  const purged = await scheduled(h);
  expect((await purgeDeletionRequest(db, purged.request.id, new Date(Date.parse(purged.request.purgeAfter)))).ok).toBe(true);
  const exporter = await h.customer();
  await grant(h, exporter.browser, exporter.email, 'export');
  expect((await acct(h, exporter.browser, 'POST', '/export')).status).toBe(200);
  await h.flush();
  expect(await count('deletion_requests')).toBe(4);

  const populated = await snapshot();
  await applyD1Migrations(db, migrations.slice(0, 14)); // the historical 0014 step on its own
  await applyD1Migrations(db, migrations.slice(0, 14));
  expect(await count('d1_migrations')).toBe(14);
  expect(await snapshot()).toEqual(populated);
  await applyD1Migrations(db, migrations); // then the full upgrade (0015 accepts the fully cleaned purge)
  await applyD1Migrations(db, migrations);
  expect(await count('d1_migrations')).toBe(15);
  expect(await snapshot()).toEqual(populated);
  expect(await count('sqlite_master', "name = 'lifecycle_preflight'")).toBe(0);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');

  // Upgraded rows behave: restricted where open, normal where cancelled, gone where purged.
  expect((await acct(h, open.grace, 'GET', '/profile')).status).toBe(403);
  expect((await acct(h, cancelled.grace, 'GET', '/profile')).status).toBe(200);
  await expect(db.prepare('UPDATE deletion_requests SET purged_at = purge_after, purge_op = ? WHERE id = ?')
    .bind(crypto.randomUUID(), open.request.id).run()).rejects.toThrow(/FOREIGN KEY constraint failed|internal error/);
  expect((await acct(h, open.grace, 'GET', '/profile')).status).toBe(403);

  // The full lifecycle still completes after the upgrade.
  await grant(h, open.grace, open.email, 'deletion_cancel');
  expect((await acct(h, open.grace, 'POST', '/deletion/cancel')).status).toBe(200);
  expect((await acct(h, open.grace, 'GET', '/profile')).status).toBe(200);
  const due = new Date(Date.parse(held.request.purgeAfter) + 60_000);
  expect((await purgeDeletionRequest(db, held.request.id, due)).ok).toBe(false);
  expect(await setDeletionHold(db, held.request.id, false, due)).toBe(true);
  expect((await purgeDeletionRequest(db, held.request.id, new Date(due.getTime() + 1))).ok).toBe(true);
  const again = await scheduled(h);
  expect((await acct(h, again.grace, 'GET', '/profile')).status).toBe(403);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
}, 30_000);

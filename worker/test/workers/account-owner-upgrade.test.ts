import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { flushHeldNotices } from '../../src/identity/notices';
import { purgeDeletionRequest, purgeStatements } from '../../src/lib/account-store';
import { newOperation } from '../../src/lib/atomic-guard';
import { createLogger } from '../../src/lib/logger';
import { deliveryStatement } from '../../src/lib/mail-delivery';
import { authHarness, publishSyntheticConsent, type Browser } from './support/auth-harness';
import { count, db, testEnv } from './support/identity-fixtures';

// Phase 4G review round 1 (Codex diagnostics codex-r1-0/1/2 as permanent tests). On a populated
// 0013 database:
//  - a purge that kept owner-linked mail deliveries passes 0014 but 0015 refuses as a whole
//    (schema, rows and ledger unchanged at 14); once an operator removes the residual rows 0015
//    applies, replays as a no-op and keeps every other row;
//  - an unlinked held deletion notice of an account without any request is never sent, before any
//    budget is charged;
//  - linked scheduled and cancelled notices still reach the account with login alerts off;
//  - after 0015 no delivery can be recorded for a deleted account. Local D1 only.

const migrations = testEnv.TEST_MIGRATIONS.slice(0, 15);
const log = createLogger({ level: 'error' });
const TABLES = ['deletion_requests', 'deletion_notices', 'reauth_grants', 'account_exports', 'notification_preferences', 'users', 'sessions',
  'auth_tokens', 'auth_operations', 'security_events', 'mail_deliveries', 'consent_records', 'rate_limit_counters'];
const COLUMNS: Record<string, string> = {
  deletion_requests: 'id, user_id, requested_at, purge_after, request_op, cancelled_at, cancel_op, hold, hold_changed_at, purged_at, purge_op',
};
const snapshot = async () => Promise.all(TABLES.map(async (t) => (await db.prepare(`SELECT ${COLUMNS[t] ?? '*'} FROM ${t} ORDER BY 1`).all()).results));
const schema = async () => (await db.prepare('SELECT name, sql FROM sqlite_master ORDER BY name').all()).results;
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
  h.inbox(email);
  return { email, uid, request };
}

it('refuses 0015 over a 0013 purge that kept deliveries, then upgrades cleanly and never sends unlinked notices', async () => {
  expect(migrations.map((m) => m.name).slice(13, 15)).toEqual(['0014_lifecycle_seals.sql', '0015_purged_owner_invariants.sql']);
  await applyD1Migrations(db, migrations.slice(0, 13));
  await publishSyntheticConsent();
  const h = await authHarness();

  // Valid lifecycle rows: an open request and a fully cleaned purge.
  const open = await scheduled(h);
  const clean = await scheduled(h);
  expect((await purgeDeletionRequest(db, clean.request.id, new Date(clean.request.purgeAfter))).ok).toBe(true);
  expect(await count('mail_deliveries', 'user_id = ?', clean.uid)).toBe(0);

  // codex-r1-0: a 0013 purge with every regular part except the delivery cleanup.
  const residual = await scheduled(h);
  await h.flush();
  const p = purgeStatements(db, newOperation('user.transition', 'user', residual.uid), residual.request.id, residual.uid, new Date(residual.request.purgeAfter));
  await db.batch([p.claim, ...p.cleanup.slice(0, -1), p.tombstone, p.event, p.seal]);
  expect(await count('mail_deliveries', 'user_id = ?', residual.uid)).toBeGreaterThan(0);

  // codex-r1-1: an eligible account with no request and an unlinked held "scheduled" notice.
  const quiet = await h.customer();
  await h.flush();
  const quietId = await userId(quiet.email);
  h.notices(quiet.email);
  expect(await count('deletion_requests', 'user_id = ?', quietId)).toBe(0);
  const unlinked = crypto.randomUUID();
  await deliveryStatement(db, { id: unlinked, template: 'deletion-scheduled', mailClass: 'critical', userId: quietId, state: 'held' }, h.now()).run();

  // 0014 accepts it (its preflight checks ledger and tombstone only); 0015 refuses as a whole.
  await applyD1Migrations(db, migrations.slice(0, 14));
  expect(await count('d1_migrations')).toBe(14);
  const before = await schema();
  const rows = await snapshot();
  await expect(applyD1Migrations(db, migrations)).rejects.toThrow(/CHECK constraint/);
  expect(await schema()).toEqual(before);
  expect(await snapshot()).toEqual(rows);
  expect(await count('d1_migrations')).toBe(14);
  expect(await count('sqlite_master', "name IN ('purged_owner_preflight', 'mail_deliveries_deleted_owner')")).toBe(0);

  // An operator removes the residual rows (never automatic); 0015 then applies and replays empty.
  await db.prepare('DELETE FROM mail_deliveries WHERE user_id = ?').bind(residual.uid).run();
  const cleaned = await snapshot();
  await applyD1Migrations(db, migrations);
  await applyD1Migrations(db, migrations);
  expect(await count('d1_migrations')).toBe(15);
  expect(await snapshot()).toEqual(cleaned);
  expect(await count('sqlite_master', "name = 'purged_owner_preflight'")).toBe(0);
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');

  // The unlinked held notice is closed before any budget and never sent.
  const spent = async () => (await db.prepare('SELECT COALESCE(SUM(count), 0) AS n FROM rate_limit_counters').first<number>('n')) ?? 0;
  const budget = await spent();
  await flushHeldNotices(h.rt, log);
  expect(h.notices(quiet.email)).toEqual([]);
  expect(await db.prepare('SELECT state FROM mail_deliveries WHERE id = ?').bind(unlinked).first('state')).toBe('rejected');
  expect(await spent()).toBe(budget);

  // No delivery for a deleted account after 0015.
  for (const uid of [clean.uid, residual.uid]) {
    await expect(deliveryStatement(db, { id: crypto.randomUUID(), template: 'deletion-scheduled', mailClass: 'critical', userId: uid }, h.now()).run())
      .rejects.toThrow(/mail_delivery_invalid/);
  }
  expect(await openStillScheduled(open.uid)).toBe(true);

  // codex-r1-2 (positive control): both linked critical notices still arrive with login alerts off.
  const { browser, email } = await h.customer();
  expect((await acct(h, browser, 'PATCH', '/notifications', { body: { loginAlerts: false } })).status).toBe(200);
  await grant(h, browser, email, 'delete');
  h.notices(email);
  expect((await acct(h, browser, 'POST', '/deletion')).status).toBe(202);
  await h.flush();
  h.inbox(email);
  const graceSession = await h.signIn(email);
  await grant(h, graceSession, email, 'deletion_cancel');
  expect((await acct(h, graceSession, 'POST', '/deletion/cancel')).status).toBe(200);
  await h.flush();
  expect(h.notices(email).map((x) => x.template)).toEqual(['deletion-scheduled', 'deletion-cancelled']);
});

async function openStillScheduled(uid: string) {
  return (await count('deletion_requests', 'user_id = ? AND cancelled_at IS NULL AND purged_at IS NULL', uid)) === 1;
}

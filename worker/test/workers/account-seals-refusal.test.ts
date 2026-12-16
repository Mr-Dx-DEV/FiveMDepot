import { applyD1Migrations } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { authHarness, publishSyntheticConsent, type Browser } from './support/auth-harness';
import { count, db, testEnv } from './support/identity-fixtures';

// Phase 4G review corrections: on a 0013 database, the reviewer's bare completion marker (a purge
// marker with no operation, tombstone or cleanup) still commits. The application now fails closed
// on that inconsistent row (the grace restriction stays), and 0014 refuses to apply over it as a
// whole: schema, rows and migration ledger unchanged. Nothing repairs it silently. Local D1 only.

const migrations = testEnv.TEST_MIGRATIONS;
const schema = async () => (await db.prepare('SELECT name, sql FROM sqlite_master ORDER BY name').all()).results;
type H = Awaited<ReturnType<typeof authHarness>>;
const acct = (h: H, b: Browser | null, method: string, path: string, o: Parameters<H['request']>[3] = {}) =>
  h.request(b, method, path, { ...o, base: '/api/v2/account' });

it('fails closed on an inconsistent lifecycle row and refuses to upgrade over it', async () => {
  await applyD1Migrations(db, migrations.slice(0, 13));
  await publishSyntheticConsent();
  const h = await authHarness();
  const { browser, email } = await h.customer();
  await h.flush();
  h.inbox(email);
  expect((await acct(h, browser, 'POST', '/reauth', { body: { action: 'delete' } })).status).toBe(202);
  await h.flush();
  const [mail] = h.inbox(email);
  expect((await acct(h, browser, 'POST', '/reauth/confirm', { body: { token: h.tokenOf(mail!) } })).status).toBe(200);
  expect((await acct(h, browser, 'POST', '/deletion')).status).toBe(202);
  await h.flush();
  h.inbox(email);
  const grace = await h.signIn(email);
  const uid = (await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id'))!;
  expect((await acct(h, grace, 'GET', '/profile')).status).toBe(403);

  // The 0012 bypass the review demonstrated (no public route writes this).
  await db.prepare('UPDATE deletion_requests SET purged_at = purge_after, purge_op = ? WHERE user_id = ?').bind(crypto.randomUUID(), uid).run();
  expect(await db.prepare('SELECT status FROM users WHERE id = ?').bind(uid).first('status')).toBe('active');
  // Read-side fail-closed: still restricted, status still reported as scheduled.
  expect((await acct(h, grace, 'GET', '/profile')).status).toBe(403);
  expect(((await (await acct(h, grace, 'GET', '/deletion')).json()) as any).data.status).toBe('scheduled');
  expect((await acct(h, grace, 'PATCH', '/notifications', { body: { loginAlerts: false } })).status).toBe(403);

  const before = await schema();
  await expect(applyD1Migrations(db, migrations)).rejects.toThrow(/CHECK constraint/);
  expect(await schema()).toEqual(before);
  expect(await count('d1_migrations')).toBe(13);
  expect(await count('sqlite_master', "name = 'lifecycle_preflight'")).toBe(0);
  expect((await acct(h, grace, 'GET', '/profile')).status).toBe(403);
});

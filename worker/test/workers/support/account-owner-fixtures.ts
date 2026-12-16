import { expect } from 'vitest';
import { purgeStatements } from '../../../src/lib/account-store';
import { newOperation } from '../../../src/lib/atomic-guard';
import type { authHarness, Browser } from './auth-harness';
import { db } from './identity-fixtures';

// Shared helpers for the 0015 purged-owner refusal and upgrade tests (Phase 4G round 1 closure).

export type H = Awaited<ReturnType<typeof authHarness>>;
export const acct = (h: H, b: Browser | null, method: string, path: string, o: Parameters<H['request']>[3] = {}) =>
  h.request(b, method, path, { ...o, base: '/api/v2/account' });
export const userId = async (email: string) => (await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id'))!;
export const schema = async () => (await db.prepare('SELECT name, sql FROM sqlite_master ORDER BY name').all()).results;
export const rows = async () => (await db.batch(['users', 'sessions', 'auth_tokens', 'reauth_grants', 'notification_preferences',
  'account_exports', 'mail_deliveries', 'auth_operations', 'deletion_requests'].map(t =>
  db.prepare(`SELECT * FROM ${t} ORDER BY 1`)))).map(result => result.results);

export async function grant(h: H, b: Browser, email: string, action: 'export' | 'delete' | 'deletion_cancel') {
  await h.flush();
  h.inbox(email);
  expect((await acct(h, b, 'POST', '/reauth', { body: { action } })).status).toBe(202);
  await h.flush();
  const [mail] = h.inbox(email);
  expect((await acct(h, b, 'POST', '/reauth/confirm', { body: { token: h.tokenOf(mail!) } })).status).toBe(200);
}

/** A customer with a scheduled deletion (optionally with an export or a preference first). */
export async function scheduled(h: H, setup: { preference?: boolean; exported?: boolean } = {}) {
  const { browser, email } = await h.customer();
  if (setup.preference) expect((await acct(h, browser, 'PATCH', '/notifications', { body: { loginAlerts: false } })).status).toBe(200);
  if (setup.exported) {
    await grant(h, browser, email, 'export');
    expect((await acct(h, browser, 'POST', '/export')).status).toBe(200);
  }
  await grant(h, browser, email, 'delete');
  expect((await acct(h, browser, 'POST', '/deletion')).status).toBe(202);
  await h.flush();
  const uid = await userId(email);
  const request = (await db.prepare('SELECT id, purge_after AS purgeAfter FROM deletion_requests WHERE user_id = ? AND purged_at IS NULL')
    .bind(uid).first<{ id: string; purgeAfter: string }>())!;
  return { uid, browser, email, requestId: request.id, purgeAfter: new Date(request.purgeAfter) };
}

// purgeStatements cleanup order: oauth_transactions, reauth_grants, auth_tokens, sessions,
// oauth_identities, notification_preferences, account_exports, mail_deliveries.
export const CLEANUP = { grants: 1, proofs: 2, sessions: 3, preferences: 5, exports: 6, deliveries: 7 } as const;

/** The batch purgeDeletionRequest runs, minus the cleanup statements whose index is in `keep`. */
export function purgeBatch(uid: string, requestId: string, purgeAfter: Date, keep: readonly number[]) {
  const p = purgeStatements(db, newOperation('user.transition', 'user', uid), requestId, uid, purgeAfter);
  return db.batch([p.claim, ...p.cleanup.filter((_, i) => !keep.includes(i)), p.tombstone, p.event, p.seal]);
}

/**
 * Historical 4G migration rehearsals only. Refuse on every staff schema, including
 * 0017. Current holds require an owner ceremony in staff-store and a storage guard.
 */
export async function setDeletionHold(db: D1Database, requestId: string, hold: boolean, now: Date): Promise<boolean> {
  const at = now.toISOString();
  const res = await db
    .prepare(`UPDATE deletion_requests SET hold = ?, hold_changed_at = ?
      WHERE id = ? AND cancelled_at IS NULL AND purged_at IS NULL AND hold <> ?
        AND NOT EXISTS (SELECT 1 FROM sqlite_master WHERE name = 'staff_members')
        AND requested_at <= ? AND (hold_changed_at IS NULL OR hold_changed_at < ?)`)
    .bind(hold ? 1 : 0, at, requestId, hold ? 1 : 0, at, at)
    .run();
  return res.meta.changes === 1;
}

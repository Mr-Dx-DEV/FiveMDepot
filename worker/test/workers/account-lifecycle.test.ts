import { staffHoldFixture } from './support/staff-harness';
import { beforeAll, describe, expect, it } from 'vitest';
import { syntheticIdentity } from './support/oauth-identity-fixtures';
import { ACCOUNT_POLICY } from '../../src/domain/identity-policy';
import { flushHeldNotices, sendNotice } from '../../src/identity/notices';
import { purgeDeletionRequest, purgeDueDeletions, purgeExpiredAccountRecords } from '../../src/lib/account-store';
import { createLogger } from '../../src/lib/logger';
import { deliveryStatement } from '../../src/lib/mail-delivery';
import { lookupSession } from '../../src/lib/session-store';
import { authHarness, freshIp, publishSyntheticConsent, TEST_LIMITS, type Browser } from './support/auth-harness';
import { count, DAY, db, HOUR, migrate, MIN, scheduledDeletionUser, testKeys } from './support/identity-fixtures';

// Phase 4G deletion lifecycle (OQ8, OD-12): reauthenticated request, restricted 14-day grace,
// authenticated cancellation, holds, local unscheduled final deletion, retention and notices.
beforeAll(async () => {
  await migrate();
  await publishSyntheticConsent();
});

type H = Awaited<ReturnType<typeof authHarness>>;
const log = createLogger({ level: 'error' });
const json = async (res: Response) => (await res.json()) as any;
const acct = (h: H, b: Browser | null, method: string, path: string, o: Parameters<H['request']>[3] = {}) =>
  h.request(b, method, path, { ...o, base: '/api/v2/account' });
const userId = async (email: string) => (await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id'))!;
const openRequest = (uid: string) =>
  db.prepare('SELECT id, requested_at AS requestedAt, purge_after AS purgeAfter FROM deletion_requests WHERE user_id = ? AND cancelled_at IS NULL AND purged_at IS NULL')
    .bind(uid).first<{ id: string; requestedAt: string; purgeAfter: string }>();

async function signInFresh(h: H, email: string) {
  await h.flush();
  h.inbox(email);
  return h.signIn(email);
}

async function grant(h: H, b: Browser, email: string, action: 'export' | 'delete' | 'deletion_cancel') {
  await h.flush();
  h.inbox(email);
  expect((await acct(h, b, 'POST', '/reauth', { body: { action } })).status).toBe(202);
  await h.flush();
  const [mail] = h.inbox(email);
  expect((await acct(h, b, 'POST', '/reauth/confirm', { body: { token: h.tokenOf(mail!) } })).status).toBe(200);
}

/** Customer with a scheduled deletion, plus a fresh restricted session in the grace period. */
async function scheduled(h: H, withIdentity = false) {
  const { browser, email } = await h.customer();
  const uid = await userId(email);
  if (withIdentity) await syntheticIdentity(uid, 'google', 'purge-sub-' + uid.slice(0, 8), h.now());
  await grant(h, browser, email, 'delete');
  const res = await acct(h, browser, 'POST', '/deletion');
  expect(res.status).toBe(202);
  await h.flush();
  const request = (await openRequest(uid))!;
  const grace = await signInFresh(h, email);
  return { email, uid, request, first: browser, grace, response: res };
}

/** Spends the critical notice slot with a valid linked notice of another account. */
async function fillCritical(h: H) {
  const filler = await scheduledDeletionUser(await testKeys(), h.now());
  await sendNotice(h.rt, log, { template: 'deletion-scheduled', userId: filler.userId, deletionRequestId: filler.requestId });
  expect(h.notices(filler.email).map((m) => m.template)).toEqual(['deletion-scheduled']);
}

describe('deletion request', () => {
  it('needs a delete grant, then schedules 14 days out and ends every session and proof', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    const b = await signInFresh(h, email);
    expect((await json(await acct(h, a, 'POST', '/deletion'))).error.type).toBe('reauthentication_required');
    await grant(h, a, email, 'export');
    expect((await acct(h, a, 'POST', '/deletion')).status).toBe(403); // an export grant is not a delete grant

    await grant(h, a, email, 'delete');
    await acct(h, b, 'POST', '/reauth', { body: { action: 'export' } }); // outstanding proof of another session
    await h.flush();
    const pendingProof = h.inbox(email)[0]!;
    const before = h.now();
    const res = await acct(h, a, 'POST', '/deletion');
    expect(res.status).toBe(202);
    const body = (await json(res)).data;
    expect(body.status).toBe('scheduled');
    expect(Date.parse(body.purgeAfter) - Date.parse(body.requestedAt)).toBe(ACCOUNT_POLICY.deletionGraceMs);
    expect(Date.parse(body.requestedAt)).toBeGreaterThanOrEqual(before.getTime());
    expect(res.headers.getSetCookie()[0]).toMatch(/^__Host-fd_session=; .*Max-Age=0$/);
    for (const x of [a, b]) expect((await acct(h, x, 'GET', '/deletion')).status).toBe(401);
    const c = await signInFresh(h, email);
    expect((await acct(h, c, 'POST', '/reauth/confirm', { body: { token: h.tokenOf(pendingProof) } })).status).toBe(400);

    await h.flush();
    const scheduledNotices = h.notices(email).filter((m) => m.template === 'deletion-scheduled');
    expect(scheduledNotices).toHaveLength(1);
    const [notice] = scheduledNotices;
    expect(notice?.notice).toEqual({ at: body.requestedAt, purgeAfter: body.purgeAfter });
    const uid = await userId(email);
    expect(await db.prepare('SELECT status FROM users WHERE id = ?').bind(uid).first('status')).toBe('active');
    expect(await count('security_events', "user_id = ? AND event = 'deletion.requested'", uid)).toBe(1);
  });

  it('refuses a second request and a delete grant while one is open', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    expect((await json(await acct(h, s.grace, 'POST', '/reauth', { body: { action: 'delete' } }))).error.type).toBe('reauth_action_unavailable');
    expect((await json(await acct(h, s.grace, 'POST', '/deletion'))).error.type).toBe('account_pending_deletion');
    await expect(db.prepare(`INSERT INTO deletion_requests (id, user_id, requested_at, purge_after, request_op)
      VALUES (?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), s.uid, h.now().toISOString(), new Date(h.now().getTime() + 14 * DAY).toISOString(), crypto.randomUUID()).run())
      .rejects.toThrow(/deletion_request_invalid/);
    expect(await count('deletion_requests', 'user_id = ?', s.uid)).toBe(1);
  });

  it('lets exactly one of two concurrent requests win with two delete grants', async () => {
    const h = await authHarness();
    const { browser: a, email } = await h.customer();
    const b = await signInFresh(h, email);
    await grant(h, a, email, 'delete');
    await grant(h, b, email, 'delete');
    const statuses = (await Promise.all([acct(h, a, 'POST', '/deletion'), acct(h, b, 'POST', '/deletion')])).map((r) => r.status).sort();
    expect(statuses[0]).toBe(202);
    expect(statuses[1]).not.toBe(202);
    expect(await count('deletion_requests', 'user_id = ?', await userId(email))).toBe(1);
  });

  it('rejects an unverified or onboarding account', async () => {
    const h = await authHarness();
    const { browser } = await h.onboarding();
    expect((await acct(h, browser, 'POST', '/deletion')).status).toBe(403);
    expect((await acct(h, browser, 'GET', '/deletion')).status).toBe(403);
  });
});

describe('restricted grace period', () => {
  it('allows only status, cancel, export, reauth, logout and logout-all', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    const view = (await json(await h.request(s.grace, 'GET', '/session'))).data;
    expect(view.allowedActions).toEqual(['session.read', 'session.logout', 'session.logout_all', 'account.reauth', 'account.export', 'account.deletion_status', 'account.deletion_cancel']);
    expect(view.pendingDeletion).toEqual({ requestedAt: s.request.requestedAt, purgeAfter: s.request.purgeAfter });
    expect((await json(await acct(h, s.grace, 'GET', '/deletion'))).data).toEqual({
      status: 'scheduled', requestedAt: s.request.requestedAt, purgeAfter: s.request.purgeAfter, canCancel: true,
    });
    const blocked: [string, string, unknown?][] = [
      ['GET', '/profile'], ['PATCH', '/profile', { displayName: 'New' }], ['GET', '/identities'], ['GET', '/security-events'],
      ['GET', '/sessions'], ['POST', '/sessions/revoke-others'], ['DELETE', '/sessions/' + crypto.randomUUID()],
      ['GET', '/notifications'], ['PATCH', '/notifications', { loginAlerts: false }],
    ];
    for (const [method, path, body] of blocked) {
      const res = await acct(h, s.grace, method, path, body === undefined ? {} : { body });
      expect([method, path, res.status]).toEqual([method, path, 403]);
      expect((await json(res)).error.type).toBe('account_pending_deletion');
    }
    await grant(h, s.grace, s.email, 'export');
    expect((await acct(h, s.grace, 'POST', '/export')).status).toBe(200);
    expect((await h.request(s.grace, 'POST', '/logout')).status).toBe(204);
  });

  it('enforces the grace restrictions in D1 as well', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    await expect(db.prepare("UPDATE users SET display_name = 'Bypass' WHERE id = ?").bind(s.uid).run()).rejects.toThrow(/account_pending_deletion/);
    await expect(db.prepare("INSERT INTO notification_preferences (user_id, login_alerts, updated_at) VALUES (?, 0, ?)").bind(s.uid, h.now().toISOString()).run())
      .rejects.toThrow(/account_pending_deletion/);
    await expect(db.prepare("UPDATE users SET status = 'deleted' WHERE id = ?").bind(s.uid).run()).rejects.toThrow(/account_purge_invalid/);
    await expect(db.prepare('DELETE FROM deletion_requests WHERE id = ?').bind(s.request.id).run()).rejects.toThrow(/deletion_request_immutable/);
    await expect(db.prepare("UPDATE deletion_requests SET purge_after = '2027-01-01T00:00:00.000Z' WHERE id = ?").bind(s.request.id).run())
      .rejects.toThrow();
    await expect(db.prepare('UPDATE deletion_requests SET cancelled_at = ?, cancel_op = ? WHERE id = ?')
      .bind(h.now().toISOString(), crypto.randomUUID(), s.request.id).run()).rejects.toThrow(/deletion_request_immutable/);
  });
});

describe('cancellation', () => {
  it('needs a fresh sign-in and a cancel grant, restores access and revives nothing', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    const firstToken = s.first.cookies.get('__Host-fd_session');
    expect((await json(await acct(h, s.grace, 'POST', '/deletion/cancel'))).error.type).toBe('reauthentication_required');
    await grant(h, s.grace, s.email, 'deletion_cancel');
    h.notices(s.email);
    const res = await acct(h, s.grace, 'POST', '/deletion/cancel');
    expect(res.status).toBe(200);
    expect((await json(res)).data).toEqual({ status: 'none' });
    expect(await openRequest(s.uid)).toBeNull();
    expect((await acct(h, s.grace, 'GET', '/profile')).status).toBe(200);
    expect((await acct(h, s.grace, 'GET', '/deletion').then(json)).data).toEqual({ status: 'none' });
    expect(firstToken === undefined || (await lookupSession(db, firstToken, h.now())) === null).toBe(true);
    expect((await acct(h, s.first, 'GET', '/profile')).status).toBe(401);
    await h.flush();
    const cancelled = h.notices(s.email).filter((m) => m.template === 'deletion-cancelled');
    expect(cancelled).toHaveLength(1);
    expect(await count('security_events', "user_id = ? AND event = 'deletion.cancelled'", s.uid)).toBe(1);
    expect((await json(await acct(h, s.grace, 'POST', '/deletion/cancel'))).error.type).toBe('forbidden');
  });

  it('refuses cancellation of a purged request and a purge of a cancelled one (race)', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    const due = new Date(Date.parse(s.request.purgeAfter));
    h.tick(due.getTime() - h.now().getTime() - 2 * MIN);
    const b = await signInFresh(h, s.email);
    await grant(h, b, s.email, 'deletion_cancel');
    h.tick(2 * MIN);
    const [cancel, purge] = await Promise.all([acct(h, b, 'POST', '/deletion/cancel'), purgeDeletionRequest(db, s.request.id, h.now())]);
    const cancelled = cancel.status === 200;
    expect(cancelled !== purge.ok).toBe(true);
    const row = await db.prepare('SELECT cancelled_at, purged_at FROM deletion_requests WHERE id = ?').bind(s.request.id).first<any>();
    expect((row.cancelled_at === null) !== (row.purged_at === null)).toBe(true);
    const status = await db.prepare('SELECT status FROM users WHERE id = ?').bind(s.uid).first('status');
    expect(status).toBe(cancelled ? 'active' : 'deleted');
  });
});

describe('final deletion (local, unscheduled)', () => {
  it('is not due one millisecond before the grace ends and purges at the boundary', async () => {
    const h = await authHarness();
    const s = await scheduled(h, true);
    const due = Date.parse(s.request.purgeAfter);
    expect(await purgeDeletionRequest(db, s.request.id, new Date(due - 1))).toEqual({ ok: false, reason: 'not_due', code: null });
    const consentBefore = await count('consent_records', 'user_id = ?', s.uid);
    const eventsBefore = await count('security_events', 'user_id = ?', s.uid);
    const result = await purgeDeletionRequest(db, s.request.id, new Date(due));
    expect(result.ok).toBe(true);
    const user = await db.prepare('SELECT status, email, email_verified_at, display_name, deleted_at FROM users WHERE id = ?').bind(s.uid).first<any>();
    expect(user).toEqual({ status: 'deleted', email: null, email_verified_at: null, display_name: null, deleted_at: new Date(due).toISOString() });
    for (const table of ['sessions', 'auth_tokens', 'oauth_identities', 'reauth_grants', 'notification_preferences', 'account_exports', 'mail_deliveries']) {
      expect([table, await count(table, 'user_id = ?', s.uid)]).toEqual([table, 0]);
    }
    expect(await count('consent_records', 'user_id = ?', s.uid)).toBe(consentBefore);
    expect(await count('security_events', 'user_id = ?', s.uid)).toBe(eventsBefore + 1);
    expect(await count('security_events', "user_id = ? AND event = 'account.purged'", s.uid)).toBe(1);
    expect(await db.prepare('SELECT purged_at FROM deletion_requests WHERE id = ?').bind(s.request.id).first('purged_at')).toBe(new Date(due).toISOString());
    expect((await acct(h, s.grace, 'GET', '/deletion')).status).toBe(401);
    // Final: no second purge, no reactivation, and the address is free for a new, unrelated account.
    expect((await purgeDeletionRequest(db, s.request.id, new Date(due + DAY))).ok).toBe(false);
    await expect(db.prepare("UPDATE users SET status = 'active' WHERE id = ?").bind(s.uid).run()).rejects.toThrow(/user_status_transition/);
    await expect(db.prepare('UPDATE deletion_requests SET hold = 1, hold_changed_at = ? WHERE id = ?').bind(new Date(due + 1).toISOString(), s.request.id).run())
      .rejects.toThrow(/deletion_request_immutable/);
    h.tick(due - h.now().getTime() + MIN);
    const again = await h.customer(s.email);
    expect(await userId(again.email)).not.toBe(s.uid);
  });

  it('skips held requests until the hold is lifted and purges only due, open ones', async () => {
    const h = await authHarness();
    const holds = await staffHoldFixture();
    const held = await scheduled(h);
    const other = await scheduled(h);
    const due = new Date(Date.parse(other.request.purgeAfter) + MIN);
    expect(await holds.change(held.request.id, true, h.now())).toBe(true);
    expect(await holds.change(held.request.id, true, h.now())).toBe(false);
    expect((await purgeDeletionRequest(db, held.request.id, due)).ok).toBe(false);
    const first = await purgeDueDeletions(db, due);
    expect(first.failed).toBe(0);
    expect(await db.prepare('SELECT status FROM users WHERE id = ?').bind(held.uid).first('status')).toBe('active');
    expect(await db.prepare('SELECT status FROM users WHERE id = ?').bind(other.uid).first('status')).toBe('deleted');
    expect(await holds.change(held.request.id, false, new Date(due.getTime() + 1))).toBe(true);
    await purgeDueDeletions(db, new Date(due.getTime() + 2));
    expect(await db.prepare('SELECT status FROM users WHERE id = ?').bind(held.uid).first('status')).toBe('deleted');
    await expect(purgeDueDeletions(db, due, 0)).rejects.toThrow(/purge limit/);
  });

  it('rolls back completely when any part of the purge fails', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    const due = new Date(Date.parse(s.request.purgeAfter));
    await db.prepare("CREATE TRIGGER t_block_purge BEFORE DELETE ON notification_preferences BEGIN SELECT RAISE(ABORT, 'synthetic'); END").run();
    await db.prepare("CREATE TRIGGER t_block_event BEFORE INSERT ON security_events WHEN NEW.event = 'account.purged' BEGIN SELECT RAISE(ABORT, 'synthetic'); END").run();
    try {
      const sessions = await count('sessions', 'user_id = ?', s.uid);
      const r = await purgeDeletionRequest(db, s.request.id, due);
      expect(r.ok).toBe(false);
      expect(await count('sessions', 'user_id = ?', s.uid)).toBe(sessions);
      expect(await db.prepare('SELECT status FROM users WHERE id = ?').bind(s.uid).first('status')).toBe('active');
      expect(await db.prepare('SELECT purged_at FROM deletion_requests WHERE id = ?').bind(s.request.id).first('purged_at')).toBeNull();
    } finally {
      await db.prepare('DROP TRIGGER t_block_purge').run();
      await db.prepare('DROP TRIGGER t_block_event').run();
    }
    expect((await purgeDeletionRequest(db, s.request.id, due)).ok).toBe(true);
  });

  it('keeps export reservations seven days and purges them afterwards', async () => {
    const h = await authHarness();
    const { browser, email } = await h.customer();
    await grant(h, browser, email, 'export');
    expect((await acct(h, browser, 'POST', '/export')).status).toBe(200);
    const uid = await userId(email);
    expect((await purgeExpiredAccountRecords(db, new Date(h.now().getTime() + 7 * DAY - MIN))).exports).toBe(0);
    expect(await count('account_exports', 'user_id = ?', uid)).toBe(1);
    await purgeExpiredAccountRecords(db, new Date(h.now().getTime() + 7 * DAY + MIN));
    expect(await count('account_exports', 'user_id = ?', uid)).toBe(0);
  });
});

describe('deletion notices: mandatory, fresh and never stale', () => {
  const tight = { ...TEST_LIMITS, criticalMail: [{ windowSeconds: 3600, cap: 1 }] };

  it('ignores the login-alert opt-out for deletion notices', async () => {
    const h = await authHarness();
    const { browser, email } = await h.customer();
    expect((await acct(h, browser, 'PATCH', '/notifications', { body: { loginAlerts: false } })).status).toBe(200);
    await grant(h, browser, email, 'delete');
    h.notices(email);
    await acct(h, browser, 'POST', '/deletion');
    await h.flush();
    expect(h.notices(email).map((m) => m.template)).toEqual(['deletion-scheduled']);
  });

  it('withdraws a held scheduled notice on cancellation and sends the cancellation instead', async () => {
    const h = await authHarness({ limits: tight });
    h.tick(400 * DAY);
    const s = await (async () => {
      const { browser, email } = await h.customer();
      await grant(h, browser, email, 'delete');
      await fillCritical(h); // takes the critical slot
      await acct(h, browser, 'POST', '/deletion');
      await h.flush();
      return { email, uid: await userId(email) };
    })();
    const held = () => db.prepare("SELECT state FROM mail_deliveries WHERE user_id = ? AND template = 'deletion-scheduled'").bind(s.uid).first('state');
    expect(await held()).toBe('held');
    expect(await count('deletion_notices', "kind = 'scheduled' AND delivery_id IN (SELECT id FROM mail_deliveries WHERE user_id = ?)", s.uid)).toBe(1);
    const grace = await signInFresh(h, s.email);
    await grant(h, grace, s.email, 'deletion_cancel');
    expect((await acct(h, grace, 'POST', '/deletion/cancel')).status).toBe(200);
    await h.flush();
    expect(await held()).toBe('rejected');
    h.notices(s.email);
    h.tick(HOUR);
    await flushHeldNotices(h.rt, log);
    expect(h.notices(s.email).map((m) => m.template)).toEqual(['deletion-cancelled']);
    expect(await held()).toBe('rejected');
  });

  it('drops a held cancellation notice once a newer request exists, and dates notices from the request', async () => {
    const h = await authHarness({ limits: tight });
    h.tick(800 * DAY);
    const { browser, email } = await h.customer();
    const uid = await userId(email);
    await grant(h, browser, email, 'delete');
    await acct(h, browser, 'POST', '/deletion');
    await h.flush();
    const first = (await openRequest(uid))!;
    const grace = await signInFresh(h, email);
    await grant(h, grace, email, 'deletion_cancel');
    expect((await acct(h, grace, 'POST', '/deletion/cancel')).status).toBe(200);
    await h.flush(); // the critical slot is spent: the cancellation notice is held
    expect(await db.prepare("SELECT state FROM mail_deliveries WHERE user_id = ? AND template = 'deletion-cancelled'").bind(uid).first('state')).toBe('held');
    h.tick(5 * MIN);
    await grant(h, grace, email, 'delete');
    expect((await acct(h, grace, 'POST', '/deletion')).status).toBe(202);
    await h.flush();
    h.notices(email);
    h.tick(HOUR);
    await flushHeldNotices(h.rt, log);
    await flushHeldNotices(h.rt, log);
    const sent = h.notices(email);
    expect(sent.map((m) => m.template)).toEqual(['deletion-scheduled']);
    const second = (await openRequest(uid))!;
    expect(second.id).not.toBe(first.id);
    expect(sent[0]!.notice).toEqual({ at: second.requestedAt, purgeAfter: second.purgeAfter });
    expect(await db.prepare("SELECT state FROM mail_deliveries WHERE user_id = ? AND template = 'deletion-cancelled'").bind(uid).first('state')).toBe('rejected');
  });

  it('never sends a held notice after purge or once the account is no longer eligible', async () => {
    const h = await authHarness({ limits: tight });
    h.tick(1200 * DAY);
    await fillCritical(h); // takes the critical slot
    const purged = await scheduled(h); // its scheduled notice is held
    const suspended = await scheduledDeletionUser(await testKeys(), h.now());
    const suspendedId = suspended.userId;
    await sendNotice(h.rt, log, { template: 'deletion-scheduled', userId: suspendedId, deletionRequestId: suspended.requestId }); // held
    expect(await count('mail_deliveries', "state = 'held' AND user_id IN (?, ?)", purged.uid, suspendedId)).toBe(2);

    expect((await purgeDeletionRequest(db, purged.request.id, new Date(Date.parse(purged.request.purgeAfter)))).ok).toBe(true);
    expect(await count('mail_deliveries', 'user_id = ?', purged.uid)).toBe(0);
    await db.prepare("UPDATE users SET status = 'suspended', updated_at = ? WHERE id = ?").bind(h.now().toISOString(), suspendedId).run();
    h.notices(purged.email);
    h.notices(suspended.email);
    h.tick(HOUR);
    await flushHeldNotices(h.rt, log);
    expect([...h.notices(purged.email), ...h.notices(suspended.email)]).toEqual([]);
    expect(await db.prepare('SELECT state FROM mail_deliveries WHERE user_id = ?').bind(suspendedId).first('state')).toBe('rejected');
  });

  it('never sends, records or charges an unlinked deletion notice (4G review round 1)', async () => {
    const h = await authHarness();
    const { email } = await h.customer();
    const uid = await userId(email);
    h.notices(email);
    const spent = async () => (await db.prepare('SELECT COALESCE(SUM(count), 0) AS n FROM rate_limit_counters').first<number>('n')) ?? 0;
    const budget = await spent();
    const send = sendNotice as (rt: typeof h.rt, l: typeof log, n: { template: string; userId: string; deletionRequestId?: string }) => Promise<void>;
    for (const template of ['deletion-scheduled', 'deletion-cancelled']) {
      for (const deletionRequestId of [undefined, '']) await send(h.rt, log, { template, userId: uid, ...(deletionRequestId === undefined ? {} : { deletionRequestId }) });
    }
    expect(h.notices(email)).toEqual([]);
    expect(await count('mail_deliveries', 'user_id = ?', uid)).toBe(0);
    expect(await spent()).toBe(budget);
  });

  it('refuses a link to another account or the wrong kind of delivery', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    const other = await h.customer();
    // A pending delivery of another account (written directly: the service never sends an unlinked
    // deletion notice), and a login notice of this account.
    await deliveryStatement(db, { id: crypto.randomUUID(), template: 'deletion-scheduled', mailClass: 'critical', userId: await userId(other.email) }, h.now()).run();
    await sendNotice(h.rt, log, { template: 'new-sign-in', userId: s.uid });
    const foreign = await db.prepare("SELECT id FROM mail_deliveries WHERE user_id = ? AND template = 'deletion-scheduled'").bind(await userId(other.email)).first<string>('id');
    const wrongKind = await db.prepare("SELECT id FROM mail_deliveries WHERE user_id = ? AND template = 'new-sign-in'").bind(s.uid).first<string>('id');
    for (const delivery of [foreign, wrongKind]) {
      expect(delivery).toBeTruthy();
      await expect(db.prepare("INSERT INTO deletion_notices (delivery_id, request_id, kind) VALUES (?, ?, 'scheduled')").bind(delivery, s.request.id).run())
        .rejects.toThrow(/mail_delivery_invalid/);
    }
    const own = await db.prepare("SELECT id FROM mail_deliveries WHERE user_id = ? AND template = 'deletion-scheduled'").bind(s.uid).first<string>('id');
    await expect(db.prepare("UPDATE deletion_notices SET kind = 'cancelled' WHERE delivery_id = ?").bind(own).run()).rejects.toThrow();
  });
});

describe('access after a request', () => {
  it('lets the account sign in only into the restricted state and never past purge', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    const view = (await json(await h.request(s.grace, 'GET', '/session'))).data;
    expect(view.state).toBe('active');
    expect(view.allowedActions).not.toContain('customer.profile');
    const due = Date.parse(s.request.purgeAfter);
    expect((await purgeDeletionRequest(db, s.request.id, new Date(due))).ok).toBe(true);
    h.tick(due - h.now().getTime() + MIN);
    const b: Browser = { cookies: new Map(), csrf: null, ip: freshIp() };
    await h.refresh(b);
    await h.requestLink(b, s.email);
    await h.flush();
    expect(h.inbox(s.email)).toEqual([]);
  });
});

import { staffHoldFixture } from './support/staff-harness';
import { beforeAll, describe, expect, it } from 'vitest';
import { iso } from '../../src/domain/identity-policy';
import { eligibilityGuard, flushHeldNotices } from '../../src/identity/notices';
import {
  deletionCancelStatements, deletionRequestStatements, purgeDeletionRequest, purgeStatements,
} from '../../src/lib/account-store';
import { guardStatement, newOperation, runGuarded } from '../../src/lib/atomic-guard';
import { tokenDigest } from '../../src/lib/identity-crypto';
import { purgeExpiredIdentityRecords } from '../../src/lib/identity-retention';
import { createLogger } from '../../src/lib/logger';
import { deliveryStatement } from '../../src/lib/mail-delivery';
import { securityEventStatement } from '../../src/lib/security-events';
import { BINDING_COOKIE, SESSION_COOKIE } from '../../src/lib/session-cookie';
import { lookupSession } from '../../src/lib/session-store';
import { authHarness, publishSyntheticConsent, TEST_LIMITS, type Browser } from './support/auth-harness';
import { count, DAY, db, HOUR, migrate, MIN, scheduledDeletionUser, testKeys } from './support/identity-fixtures';

// Phase 4G independent-review corrections (migration 0014 and the matching application changes):
//   1. lifecycle integrity: request, cancellation and purge cannot commit without their sealed
//      operation and every required effect; the grace restriction never lifts on a partial write;
//   2. hold ordering: strictly newer changes only, no purge at or before the last change;
//   3. output contract: customer-visible events pass an explicit event, key and value allowlist;
//   plus the reviewer decisions: logout-all during the grace period and claim-time notice checks.
// Synthetic data only (example.invalid), local D1, capture mail.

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
const request = (id: string) => db.prepare('SELECT * FROM deletion_requests WHERE id = ?').bind(id).first<Record<string, unknown>>();
const statusOf = (uid: string) => db.prepare('SELECT status FROM users WHERE id = ?').bind(uid).first<string>('status');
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

async function scheduled(h: H) {
  const { browser, email } = await h.customer();
  await grant(h, browser, email, 'delete');
  expect((await acct(h, browser, 'POST', '/deletion')).status).toBe(202);
  await h.flush();
  const uid = await userId(email);
  const req = (await openRequest(uid))!;
  const grace = await signInFresh(h, email);
  return { email, uid, request: req, grace };
}

/** The bound actor of a browser's live session (what the routes pass to the statement builders). */
async function actorOf(h: H, b: Browser) {
  const s = (await lookupSession(db, b.cookies.get(SESSION_COOKIE), h.now()))!;
  return { userId: s.userId, sessionId: s.sessionId, bindingHash: (await tokenDigest(b.cookies.get(BINDING_COOKIE)))!, securityVersion: s.securityVersion };
}

// A deferred foreign key fails at commit. Local workerd D1 reports that as an opaque internal error
// (the known inputGateBroken diagnostic, also seen with the 0005 claim guard); hosted D1 may name the
// constraint. Either way the write is refused and rolled back, which every caller re-checks below.
const DEFERRED_FK = /FOREIGN KEY constraint failed|internal error/;
const missingSeal = (r: { ok: boolean; code?: string | null }) => {
  expect(r.ok).toBe(false);
  expect([null, 'foreign_key']).toContain(r.code ?? null);
};

/** The grace restriction still holds: profile denied, deletion status scheduled, account active. */
async function stillRestricted(h: H, s: Awaited<ReturnType<typeof scheduled>>) {
  expect((await acct(h, s.grace, 'GET', '/profile')).status).toBe(403);
  expect((await json(await acct(h, s.grace, 'GET', '/deletion'))).data.status).toBe('scheduled');
  expect(await statusOf(s.uid)).toBe('active');
  expect((await openRequest(s.uid))?.id).toBe(s.request.id);
}

describe('finding 1: lifecycle transitions commit only when complete', () => {
  it('rejects a bare completion marker and keeps the grace restriction (reviewer assertion)', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    await stillRestricted(h, s);
    await expect(db.prepare('UPDATE deletion_requests SET purged_at = purge_after, purge_op = ? WHERE id = ?')
      .bind(crypto.randomUUID(), s.request.id).run()).rejects.toThrow(DEFERRED_FK);
    await expect(db.prepare('UPDATE deletion_requests SET cancelled_at = ?, cancel_op = ? WHERE id = ?')
      .bind(h.now().toISOString(), crypto.randomUUID(), s.request.id).run()).rejects.toThrow(/deletion_request_immutable/);
    // An existing, unrelated operation cannot be borrowed as the seal either.
    const borrowed = await db.prepare('SELECT id FROM auth_operations ORDER BY created_at LIMIT 1').first<string>('id');
    await expect(db.prepare('UPDATE deletion_requests SET purged_at = purge_after, purge_op = ? WHERE id = ?')
      .bind(borrowed, s.request.id).run()).rejects.toThrow(/deletion_request_immutable/);
    expect((await request(s.request.id))!.purged_at).toBeNull();
    await stillRestricted(h, s);
  });

  it('refuses a request without its seal, without its event, or sealed before its marker', async () => {
    const h = await authHarness();
    const { browser, email } = await h.customer();
    const uid = await userId(email);
    await grant(h, browser, email, 'delete');
    h.tick(1);
    const actor = await actorOf(h, browser);
    const now = h.now();
    const event = (opId: string) => securityEventStatement(db, { event: 'deletion.requested', outcome: 'success', userId: uid, operationId: opId }, now);

    let op = newOperation('user.transition', 'user', uid);
    let req = deletionRequestStatements(db, op, actor, now);
    missingSeal(await runGuarded(db, [...req.statements, event(op.id)]));

    op = newOperation('user.transition', 'user', uid);
    req = deletionRequestStatements(db, op, actor, now);
    expect(await runGuarded(db, [...req.statements, guardStatement(db, op, iso(now))])).toMatchObject({ ok: false, code: 'deletion_transition_invalid' });

    op = newOperation('user.transition', 'user', uid);
    req = deletionRequestStatements(db, op, actor, now);
    const [use, insert, raise] = req.statements;
    expect(await runGuarded(db, [use!, raise!, event(op.id), guardStatement(db, op, iso(now)), insert!])).toMatchObject({ ok: false, code: 'deletion_request_invalid' });

    // Every attempt rolled back (grant included); the normal route still succeeds with that grant.
    expect(await count('deletion_requests', 'user_id = ?', uid)).toBe(0);
    expect(await count('reauth_grants', 'user_id = ? AND used_at IS NOT NULL', uid)).toBe(0);
    expect((await acct(h, browser, 'POST', '/deletion')).status).toBe(202);
    expect(await count('deletion_requests', 'user_id = ?', uid)).toBe(1);
  });

  it('refuses a cancellation without its seal, its event or the withdrawal of held notices', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    await grant(h, s.grace, s.email, 'deletion_cancel');
    // A held scheduled notice of this request (as when the critical budget was spent). Created after
    // the grant so that no flush in between sends it.
    const held = crypto.randomUUID();
    await db.batch([
      deliveryStatement(db, { id: held, template: 'deletion-scheduled', mailClass: 'critical', userId: s.uid, state: 'held' }, h.now()),
      db.prepare("INSERT INTO deletion_notices (delivery_id, request_id, kind) VALUES (?, ?, 'scheduled')").bind(held, s.request.id),
    ]);
    h.tick(1);
    const actor = await actorOf(h, s.grace);
    const now = h.now();
    const event = (opId: string, name: 'deletion.cancelled' | 'deletion.requested' = 'deletion.cancelled') =>
      securityEventStatement(db, { event: name, outcome: 'success', userId: s.uid, operationId: opId }, now);
    const attempt = async (parts: (op: ReturnType<typeof newOperation>, c: ReturnType<typeof deletionCancelStatements>) => D1PreparedStatement[], optional = true) => {
      const op = newOperation('user.transition', 'user', s.uid);
      const c = deletionCancelStatements(db, op, actor, now);
      return runGuarded(db, parts(op, c), optional ? new Set([c.withdraw]) : new Set());
    };

    missingSeal(await attempt((op, c) => [...c.statements, event(op.id)]));
    expect(await attempt((op, c) => [...c.statements, guardStatement(db, op, iso(now))])).toMatchObject({ ok: false, code: 'deletion_transition_invalid' });
    expect(await attempt((op, c) => [...c.statements, event(op.id, 'deletion.requested'), guardStatement(db, op, iso(now))]))
      .toMatchObject({ ok: false, code: 'deletion_transition_invalid' });
    expect(await attempt((op, c) => [...c.statements.filter((x) => x !== c.withdraw), event(op.id), guardStatement(db, op, iso(now))]))
      .toMatchObject({ ok: false, code: 'deletion_transition_invalid' });
    await stillRestricted(h, s);
    expect(await db.prepare('SELECT state FROM mail_deliveries WHERE id = ?').bind(held).first('state')).toBe('held');

    expect((await acct(h, s.grace, 'POST', '/deletion/cancel')).status).toBe(200);
    expect(await db.prepare('SELECT state FROM mail_deliveries WHERE id = ?').bind(held).first('state')).toBe('rejected');
    expect((await acct(h, s.grace, 'GET', '/profile')).status).toBe(200);
  });

  it('refuses a purge with a missing seal, wrong owner, incomplete cleanup or missing final event', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    const other = await scheduled(h);
    await grant(h, s.grace, s.email, 'export');
    expect((await acct(h, s.grace, 'POST', '/export')).status).toBe(200); // an export reservation to remove
    expect(await count('account_exports', 'user_id = ?', s.uid)).toBe(1);
    expect(await count('mail_deliveries', 'user_id = ?', s.uid)).toBeGreaterThan(0);
    const due = new Date(Math.max(Date.parse(s.request.purgeAfter), Date.parse(other.request.purgeAfter)));
    type P = ReturnType<typeof purgeStatements>;
    const attempt = (build: (p: P, op: ReturnType<typeof newOperation>) => D1PreparedStatement[], owner = s.uid) => {
      const op = newOperation('user.transition', 'user', owner);
      const p = purgeStatements(db, op, s.request.id, s.uid, due);
      return runGuarded(db, build(p, op), new Set(p.cleanup));
    };
    const without = (p: P, table: string) => p.cleanup.filter((_, i) => i !== ['oauth_transactions', 'reauth_grants', 'auth_tokens', 'sessions',
      'oauth_identities', 'notification_preferences', 'account_exports', 'mail_deliveries'].indexOf(table));

    const failures = [
      await attempt((p) => [p.claim, ...p.cleanup, p.tombstone, p.event]), // missing seal
      await attempt((p) => [p.seal, p.claim, ...p.cleanup, p.tombstone, p.event]), // seal first
      await attempt((p) => [p.claim, ...p.cleanup, p.tombstone, p.seal]), // missing final event
      await attempt((p) => [p.claim, ...without(p, 'account_exports'), p.tombstone, p.event, p.seal]), // export reservation left
      await attempt((p) => [p.claim, ...without(p, 'mail_deliveries'), p.tombstone, p.event, p.seal]), // deliveries left
      await attempt((p) => [p.claim, ...without(p, 'sessions'), p.tombstone, p.event, p.seal]), // sessions left
      await attempt((p) => [p.claim, ...p.cleanup, p.event, p.seal]), // no tombstone
      // Wrong owner: the claim is this request's, the tombstone and seal another account's.
      await attempt((p, op) => [p.claim, ...p.cleanup, purgeStatements(db, op, other.request.id, other.uid, due).tombstone, p.event, p.seal], other.uid),
    ];
    for (const f of failures) expect(f.ok).toBe(false);
    missingSeal(failures[0]!);
    expect(failures.slice(2, 6).map((f) => !f.ok && f.code)).toEqual(['account_purge_invalid', 'account_purge_invalid', 'account_purge_invalid', 'account_purge_invalid']);
    // Grace access after every rollback: still restricted, nothing removed, other account untouched.
    await stillRestricted(h, s);
    await stillRestricted(h, other);
    expect(await count('account_exports', 'user_id = ?', s.uid)).toBe(1);

    expect((await purgeDeletionRequest(db, s.request.id, due)).ok).toBe(true);
    for (const table of ['sessions', 'auth_tokens', 'oauth_identities', 'reauth_grants', 'notification_preferences', 'account_exports', 'mail_deliveries']) {
      expect([table, await count(table, 'user_id = ?', s.uid)]).toEqual([table, 0]);
    }
    expect(await statusOf(s.uid)).toBe('deleted');
    await stillRestricted(h, other);
  });

  it('settles a cancellation racing a due purge into exactly one complete transition', async () => {
    const h = await authHarness();
    for (let round = 0; round < 3; round++) {
      const s = await scheduled(h);
      const due = Date.parse(s.request.purgeAfter);
      h.tick(due - h.now().getTime() - 2 * MIN);
      const b = await signInFresh(h, s.email);
      await grant(h, b, s.email, 'deletion_cancel');
      h.tick(2 * MIN);
      const at = h.now();
      // Alternate which side starts first.
      const [cancel, purge] = round % 2
        ? await Promise.all([acct(h, b, 'POST', '/deletion/cancel'), purgeDeletionRequest(db, s.request.id, at)])
        : await (async () => { const p = purgeDeletionRequest(db, s.request.id, at); const c = acct(h, b, 'POST', '/deletion/cancel'); return [await c, await p] as const; })();
      const row = (await request(s.request.id))!;
      const cancelled = cancel.status === 200;
      expect(cancelled !== purge.ok).toBe(true);
      expect((row.cancelled_at === null) !== (row.purged_at === null)).toBe(true);
      expect(await statusOf(s.uid)).toBe(cancelled ? 'active' : 'deleted');
      const op = (cancelled ? row.cancel_op : row.purge_op) as string;
      expect(await count('auth_operations', 'id = ? AND target_id = ?', op, s.uid)).toBe(1);
      expect(await count('security_events', 'operation_id = ? AND event = ?', op, cancelled ? 'deletion.cancelled' : 'account.purged')).toBe(1);
      expect((await acct(h, b, 'GET', '/profile')).status).toBe(cancelled ? 200 : 401);
    }
  });
});

describe('finding 2: hold ordering', () => {
  let holds: Awaited<ReturnType<typeof staffHoldFixture>>;
  beforeAll(async () => { holds = await staffHoldFixture(); });
  it('applies only strictly newer hold changes and never purges at or before the last change', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    const id = s.request.id;
    const t = Date.parse(s.request.requestedAt);
    const due = Date.parse(s.request.purgeAfter);
    const hold = async () => (({ hold, hold_changed_at }) => ({ hold, at: hold_changed_at }))((await request(id))! as { hold: number; hold_changed_at: string | null });

    expect(await holds.change(id, true, new Date(t - 1))).toBe(false); // before the request
    expect(await holds.change(id, true, new Date(t + 2000))).toBe(true);
    expect(await holds.change(id, false, new Date(t + 1000))).toBe(false); // stale release (reviewer assertion)
    expect(await holds.change(id, false, new Date(t + 2000))).toBe(false); // equal instant
    expect(await hold()).toEqual({ hold: 1, at: new Date(t + 2000).toISOString() });
    for (const stale of [t + 1000, t + 2000]) {
      await expect(db.prepare('UPDATE deletion_requests SET hold = 0, hold_changed_at = ? WHERE id = ?').bind(new Date(stale).toISOString(), id).run())
        .rejects.toThrow(/deletion_request_immutable/);
    }
    await expect(db.prepare('UPDATE deletion_requests SET hold = 0, hold_changed_at = NULL WHERE id = ?').bind(id).run()).rejects.toThrow(/deletion_request_immutable/);
    expect(await hold()).toEqual({ hold: 1, at: new Date(t + 2000).toISOString() });

    // Released after the grace ended: a purge at or before the release instant is refused.
    expect(await holds.change(id, false, new Date(due + 5000))).toBe(true);
    expect(await purgeDeletionRequest(db, id, new Date(due + 1000))).toEqual({ ok: false, reason: 'not_due', code: null });
    expect(await purgeDeletionRequest(db, id, new Date(due + 5000))).toEqual({ ok: false, reason: 'not_due', code: null });
    for (const early of [due + 1000, due + 5000]) {
      await expect(db.prepare('UPDATE deletion_requests SET purged_at = ?, purge_op = ? WHERE id = ?').bind(new Date(early).toISOString(), crypto.randomUUID(), id).run())
        .rejects.toThrow(/deletion_request_immutable/);
    }
    await stillRestricted(h, s);
    expect((await purgeDeletionRequest(db, id, new Date(due + 5001))).ok).toBe(true);
  });

  it('keeps concurrent hold, release and due purge consistent', async () => {
    const h = await authHarness();
    for (let round = 0; round < 4; round++) {
      const s = await scheduled(h);
      const due = Date.parse(s.request.purgeAfter);
      if (round % 2) expect(await holds.change(s.request.id, true, new Date(due - MIN))).toBe(true);
      const at = new Date(due + round);
      const change = await holds.prepare(s.request.id, round % 2 === 0, at);
      const [changed, purge] = await Promise.all([change(), purgeDeletionRequest(db, s.request.id, at)]);
      const row = (await request(s.request.id))! as { hold: number; hold_changed_at: string | null; purged_at: string | null };
      // At most one of the two applied, and a purge never coexists with a hold or predates a change.
      expect(changed && purge.ok).toBe(false);
      if (purge.ok) {
        expect(row.hold).toBe(0);
        expect(row.hold_changed_at === null || row.hold_changed_at < row.purged_at!).toBe(true);
        expect(await statusOf(s.uid)).toBe('deleted');
      } else {
        expect(row.purged_at).toBeNull();
        expect(await statusOf(s.uid)).toBe('active');
        await stillRestricted(h, s);
      }
    }
  });
});

describe('finding 3: customer-visible event output contract', () => {
  it('omits any event outside the public event, key and value allowlist from both outputs', async () => {
    const h = await authHarness();
    const { browser, email } = await h.customer();
    const uid = await userId(email);
    const add = (event: string, details: unknown, outcome = 'success', method: string | null = 'email_link') =>
      db.prepare('INSERT INTO security_events (id, user_id, event, outcome, method, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), uid, event, outcome, method, details === null ? null : JSON.stringify(details), h.now().toISOString()).run();
    h.tick(1);
    await add('profile.updated', { internal: 'synthetic-extra-key' }); // unknown key
    await add('profile.updated', { field: 'synthetic-extra-value' }); // disallowed value
    await add('profile.updated', { field: 'display_name', setting: 'on' }); // key not public for this event
    await add('preferences.updated', { field: 'login_alerts', setting: 'on', count: 7 }); // numeric extra
    await add('profile.updated', { field: ['display_name'] }); // non-string value
    await add('synthetic.unknown', null); // unknown event name
    await add('rate_limit.blocked', { dimension: 'account' }, 'blocked', null); // internal-only event
    await add('csrf.rejected', null, 'blocked', null); // internal-only event
    h.tick(1);
    await add('profile.updated', { field: 'display_name' }); // valid control
    const control = { event: 'profile.updated', outcome: 'success', method: 'email_link', details: { field: 'display_name' }, at: h.now().toISOString() };

    const listed = await acct(h, browser, 'GET', '/security-events');
    expect(listed.status).toBe(200);
    const listedText = await listed.clone().text();
    const events = (await json(listed)).data.events as Record<string, unknown>[];
    await grant(h, browser, email, 'export');
    const exported = await acct(h, browser, 'POST', '/export');
    expect(exported.status).toBe(200);
    const exportText = await exported.text();
    const exportEvents = (JSON.parse(exportText) as { securityEvents: Record<string, unknown>[] }).securityEvents;

    for (const text of [listedText, exportText]) {
      for (const leaked of ['synthetic-extra', 'synthetic.unknown', 'rate_limit', 'csrf.rejected', 'dimension', 'internal', '"count"']) {
        expect([leaked, text.includes(leaked)]).toEqual([leaked, false]);
      }
    }
    for (const list of [events, exportEvents]) {
      expect(list.filter((e) => e.event === 'profile.updated')).toEqual([control]);
      for (const e of list) {
        expect(Object.keys(e).sort()).toEqual(['at', 'details', 'event', 'method', 'outcome']);
        expect(['success', 'failure', 'blocked', 'info']).toContain(e.outcome);
      }
      expect(list.map((e) => e.event)).toContain('session.issued'); // normal history still shown
    }
  });
});

describe('reviewer decision: logout-all during the grace period', () => {
  it('ends every grace session with CSRF, Origin, audit and cookie clearing, and nothing else opens', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    const second = await signInFresh(h, s.email);
    for (const b of [s.grace, second]) expect((await json(await acct(h, b, 'GET', '/deletion'))).data.status).toBe('scheduled');

    expect((await h.request(s.grace, 'POST', '/logout-all', { csrf: null })).status).toBe(419);
    expect((await h.request(s.grace, 'POST', '/logout-all', { origin: 'https://evil.example' })).status).toBe(419);
    for (const [method, path] of [['GET', '/sessions'], ['POST', '/sessions/revoke-others'], ['DELETE', '/sessions/' + crypto.randomUUID()]] as const) {
      expect((await acct(h, s.grace, method, path)).status).toBe(403);
    }
    const before = await count('security_events', "user_id = ? AND event = 'session.revoked' AND details = ?", s.uid, '{"reason":"logout_all"}');
    const res = await h.request(s.grace, 'POST', '/logout-all');
    expect(res.status).toBe(204);
    expect(res.headers.getSetCookie()[0]).toMatch(/^__Host-fd_session=; .*Max-Age=0$/);
    for (const b of [s.grace, second]) expect((await acct(h, b, 'GET', '/deletion')).status).toBe(401);
    expect(await count('security_events', "user_id = ? AND event = 'session.revoked' AND details = ?", s.uid, '{"reason":"logout_all"}')).toBe(before + 1);

    // The deletion stays scheduled; a new sign-in is restricted again.
    const third = await signInFresh(h, s.email);
    expect((await acct(h, third, 'GET', '/profile')).status).toBe(403);
    expect((await openRequest(s.uid))?.id).toBe(s.request.id);
  });
});

describe('reviewer residual: notice eligibility is rechecked when the notice is claimed', () => {
  const tight = { ...TEST_LIMITS, criticalMail: [{ windowSeconds: 3600, cap: 1 }] };

  /** A runtime whose next batch first lets `change` commit (a concurrent writer between read and claim). */
  function racing(h: H, change: () => Promise<unknown>) {
    let fired = false;
    const raced = new Proxy(db, {
      get(target, prop) {
        if (prop === 'batch') {
          return async (statements: D1PreparedStatement[]) => {
            if (!fired) {
              fired = true;
              await change();
            }
            return target.batch(statements);
          };
        }
        const value = Reflect.get(target, prop) as unknown;
        return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
      },
    });
    return { ...h.rt, db: raced };
  }

  it('does not send a held cancellation notice when a new request commits before the claim', async () => {
    const h = await authHarness({ limits: tight });
    h.tick(2000 * DAY);
    const s = await scheduled(h);
    await grant(h, s.grace, s.email, 'deletion_cancel');
    expect((await acct(h, s.grace, 'POST', '/deletion/cancel')).status).toBe(200);
    await h.flush(); // the critical slot is spent: the cancellation notice is held
    const cancelledNotice = () => db.prepare("SELECT state FROM mail_deliveries WHERE user_id = ? AND template = 'deletion-cancelled'").bind(s.uid).first('state');
    expect(await cancelledNotice()).toBe('held');
    h.tick(HOUR);
    await grant(h, s.grace, s.email, 'delete');
    h.notices(s.email);
    const sent = await flushHeldNotices(racing(h, () => acct(h, s.grace, 'POST', '/deletion')), log);
    expect(sent).toBe(0);
    expect(h.notices(s.email)).toEqual([]);
    expect(await openRequest(s.uid)).not.toBeNull();
    expect(await cancelledNotice()).toBe('held'); // the lost claim changed nothing ...
    await flushHeldNotices(h.rt, log);
    expect(await cancelledNotice()).toBe('rejected'); // ... and the next pass sees it is stale
    expect(h.notices(s.email).map((m) => m.template)).not.toContain('deletion-cancelled');
  });

  it('does not send a held notice to an account suspended before the claim, nor an immediate one', async () => {
    const h = await authHarness({ limits: tight });
    h.tick(3000 * DAY);
    const filler = await scheduledDeletionUser(await testKeys(), h.now());
    const { sendNotice } = await import('../../src/identity/notices');
    await sendNotice(h.rt, log, { template: 'deletion-scheduled', userId: filler.userId, deletionRequestId: filler.requestId }); // takes the slot
    const s = await scheduled(h); // its scheduled notice is held
    const held = () => db.prepare("SELECT state FROM mail_deliveries WHERE user_id = ? AND template = 'deletion-scheduled'").bind(s.uid).first('state');
    expect(await held()).toBe('held');
    h.tick(HOUR);
    h.notices(s.email);
    const suspend = () => db.prepare("UPDATE users SET status = 'suspended', updated_at = ? WHERE id = ?").bind(h.now().toISOString(), s.uid).run();
    expect(await flushHeldNotices(racing(h, suspend), log)).toBe(0);
    expect(h.notices(s.email)).toEqual([]);
    await flushHeldNotices(h.rt, log);
    expect(await held()).toBe('rejected');

    // Immediate path: an opt-out that commits between the read and the claim suppresses the notice.
    const other = await h.customer();
    const oid = await userId(other.email);
    h.tick(HOUR);
    h.notices(other.email);
    const optOut = () => db.prepare('INSERT INTO notification_preferences (user_id, login_alerts, updated_at) VALUES (?, 0, ?)').bind(oid, h.now().toISOString()).run();
    await sendNotice(racing(h, optOut), log, { template: 'new-sign-in', userId: oid, method: 'email_link' });
    expect(h.notices(other.email)).toEqual([]);
    expect(await count('mail_deliveries', "user_id = ? AND template = 'new-sign-in' AND created_at >= ?", oid, h.now().toISOString())).toBe(0);
  });

  it('passes the guard only for a still-eligible recipient and a still-current request', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    const g = (o: Partial<Parameters<typeof eligibilityGuard>[1]>) => db.batch([eligibilityGuard(db, {
      userId: s.uid, to: s.email, template: 'deletion-scheduled', requestId: s.request.id, at: s.request.requestedAt, ...o,
    })]);
    await expect(g({})).resolves.toBeTruthy();
    for (const wrong of [{ to: 'other@example.invalid' }, { at: new Date(0).toISOString() }, { template: 'deletion-cancelled' as const },
      { requestId: crypto.randomUUID() }, { userId: crypto.randomUUID() }]) {
      await expect(g(wrong)).rejects.toThrow(/NOT NULL constraint failed: auth_operations.target_id/);
    }
    expect(await count('auth_operations', "id = '00000000-0000-0000-0000-000000000000'")).toBe(0);
  });
});

describe('retention keeps the lifecycle ledger', () => {
  it('never purges an operation that a deletion request references', async () => {
    const h = await authHarness();
    const s = await scheduled(h);
    expect((await purgeDeletionRequest(db, s.request.id, new Date(Date.parse(s.request.purgeAfter)))).ok).toBe(true);
    const row = (await request(s.request.id))! as { request_op: string; purge_op: string };
    const far = new Date(Date.parse(s.request.purgeAfter) + 5000 * DAY);
    const counts = await purgeExpiredIdentityRecords(db, far, 1000);
    expect(counts.securityEvents).toBeGreaterThan(0);
    for (const op of [row.request_op, row.purge_op]) expect(await count('auth_operations', 'id = ?', op)).toBe(1);
    await expect(db.prepare('DELETE FROM auth_operations WHERE id = ?').bind(row.purge_op).run()).rejects.toThrow(DEFERRED_FK);
    expect(await count('auth_operations', 'id = ?', row.purge_op)).toBe(1);
    expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
    expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');
  });
});

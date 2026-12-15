import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { normalizeDisplayName } from '../domain/display-name';
import { ACCOUNT_POLICY, iso } from '../domain/identity-policy';
import {
  collectAccountExport, deletionCancelStatements, deletionRequestStatements, exportReservationStatements, grantConfirmStatement,
  grantInsertStatement, loginAlertsEnabled, ownSecurityEvents, setLoginAlertsStatement, type GrantAction,
} from '../lib/account-store';
import { guardStatement, newOperation, runGuarded, type GuardFailure } from '../lib/atomic-guard';
import { authTokenDigest, consumeAuthToken, issueAuthToken } from '../lib/auth-token-store';
import { checkRequestOrigin } from '../lib/csrf';
import { ApiError, MESSAGES } from '../lib/errors';
import { deliveryStatement, settleStaleDeliveries } from '../lib/mail-delivery';
import { reservationStatements } from '../lib/rate-limit';
import { securityEventStatement } from '../lib/security-events';
import { clearIdentityCookie, SESSION_COOKIE } from '../lib/session-cookie';
import { revokeOtherSessions, revokeOwnSession } from '../lib/session-store';
import { validJson } from '../lib/validation';
import { routineReservations, sendNotice } from './notices';
import {
  maskEmail, boundRequestBody, csrf, csrfFailed, defer, limit, loadRequestAuth, notFound, reauthRequired, requireAction, rule, runtimeGate,
  sendProof, unavailable, withCookies, type AuthContext, type AuthEnv, type RuntimeResolver,
} from './routes';
import { recipientAllowed, type IdentityRuntimeFactory } from './runtime';

// Phase 4G customer account API (local, synthetic, disabled by default): AUTH_API_DESIGN §6 as
// corrected by PHASE4G_SPEC and owner decisions OQ4 and OQ8-OQ11. Mounted only by the test harness
// at /api/v2/account; the shipping Worker answers 404. Every route: exact Origin (strict same-origin
// read check on GET), a live full customer session, deny-by-default actions with the deletion-grace
// restriction, session CSRF and strict JSON on writes, no-store responses (app hardening), own rows
// filtered in SQL and 404 for another account's resource.
//
// Deliberately absent: email change (OQ11, activation disabled), unlinking and linking from here
// (OQ10, E4), passwords, passkeys, avatar upload, device and country metadata (OQ9).

const TOKEN_MESSAGE = 'This link is invalid or has expired. Request a new one.';
const profileRequest = z.strictObject({ displayName: z.string().max(200) });
const notificationsRequest = z.strictObject({ loginAlerts: z.boolean() });
const reauthRequest = z.strictObject({ action: z.enum(['export', 'delete', 'deletion_cancel']) });
const confirmRequest = z.strictObject({ token: z.string().max(256) });
const sessionId = z.uuid();

const conflict = (type: 'reauth_pending' | 'reauth_action_unavailable' | 'deletion_already_requested' | 'deletion_not_requested', message: string) =>
  new ApiError(409, type, message);
const exportLimited = () => new ApiError(429, 'export_limited', 'You can download your data once every 24 hours.');

/** A write that answers without a body accepts none. */
const bodyless: MiddlewareHandler<AuthEnv> = async (c, next) => {
  if (c.req.raw.body) {
    const text = await c.req.raw.clone().text();
    if (text.length && text.trim() !== '{}') throw new ApiError(422, 'validation_failed', MESSAGES.validation);
  }
  await next();
};

/** Same-browser binding is part of every grant (issue, confirm and use). */
function bindingOf(c: AuthContext): string {
  const hash = c.var.auth.bindingHash;
  if (!hash) throw csrfFailed();
  return hash;
}

function guardFailure(reason: GuardFailure, code: string | null): never {
  if (code === 'account_export_limited') throw exportLimited();
  if (reason === 'lost' || code === 'reauth_grant_invalid') throw reauthRequired();
  if (code === 'account_pending_deletion' || code === 'deletion_request_invalid' || code?.startsWith('unique:') || code === 'unique')
    throw conflict('deletion_already_requested', 'A deletion request is already open for this account.');
  throw unavailable();
}

export function accountRoutes(factory: IdentityRuntimeFactory, resolve?: RuntimeResolver): Hono<AuthEnv> {
  const r = new Hono<AuthEnv>();

  r.use('*', runtimeGate(factory, resolve));

  // Exact Origin on writes; the strict same-origin check on reads. No query strings. Bounded bodies.
  r.use('*', async (c, next) => {
    const request = c.req.raw;
    if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(request.method)) throw notFound();
    if (new URL(request.url).search) throw new ApiError(400, 'bad_request', 'Unexpected query');
    const read = request.method === 'GET';
    if (!read && checkRequestOrigin(request, c.var.rt.origin)) throw csrfFailed();
    await boundRequestBody(c);
    await loadRequestAuth(c, read);
    if (!c.var.auth.session) throw new ApiError(401, 'unauthenticated', 'Please sign in to continue.');
    await next();
  });

  // ------------------------------------------------------------------ profile (spec §3)

  r.get('/profile', requireAction('customer.profile'), async (c) => {
    const { rt, auth } = c.var;
    const s = auth.session!;
    const at = iso(auth.now);
    const [user, providers, live] = await rt.db.batch([
      rt.db.prepare(`SELECT display_name AS displayName, email, email_verified_at AS emailVerifiedAt, created_at AS createdAt
        FROM users WHERE id = ? AND status = 'active'`).bind(s.userId),
      rt.db.prepare('SELECT provider, linked_at AS linkedAt FROM oauth_identities WHERE user_id = ? ORDER BY linked_at').bind(s.userId),
      rt.db.prepare(`SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND kind = 'customer' AND revoked_at IS NULL
        AND created_at <= ? AND idle_expires_at > ? AND absolute_expires_at > ? AND security_version = ?`).bind(s.userId, at, at, at, s.securityVersion),
    ]);
    const row = user?.results[0] as { displayName: string; email: string; emailVerifiedAt: string | null; createdAt: string } | undefined;
    if (!row) throw unavailable();
    return c.json({ data: {
      displayName: row.displayName,
      // OD-16: the client draws initials from this text locally. No external avatar service.
      initialsSource: row.displayName,
      email: row.email,
      emailVerified: row.emailVerifiedAt !== null,
      memberSince: row.createdAt,
      providers: (providers?.results ?? []) as { provider: string; linkedAt: string }[],
      security: {
        activeSessions: (live?.results[0] as { n: number } | undefined)?.n ?? 0,
        loginAlerts: await loginAlertsEnabled(rt.db, s.userId),
        currentMethod: s.method,
      },
    } });
  });

  r.patch('/profile', csrf('session'), requireAction('customer.profile'), validJson(profileRequest), async (c) => {
    const { rt, auth } = c.var;
    const s = auth.session!;
    await limit(c, 'account.profile', [rule('account', s.userId, rt.limits.account)]);
    const displayName = normalizeDisplayName(c.req.valid('json').displayName);
    if (!displayName) throw new ApiError(422, 'validation_failed', MESSAGES.validation, { displayName: 'Enter a name of 1 to 50 characters' });
    const now = rt.clock();
    const at = iso(now);
    const result = await runGuarded(rt.db, [
      rt.db.prepare(`UPDATE users SET display_name = ?, updated_at = ? WHERE id = ? AND status = 'active' AND security_version = ? AND updated_at <= ?`)
        .bind(displayName, at, s.userId, s.securityVersion, at),
      securityEventStatement(rt.db, { event: 'profile.updated', outcome: 'success', userId: s.userId, method: s.method, details: { field: 'display_name' } }, now),
    ]);
    if (!result.ok) {
      if (result.code === 'account_pending_deletion') throw new ApiError(403, 'account_pending_deletion', 'This account is scheduled for deletion.');
      throw result.reason === 'lost' ? new ApiError(401, 'unauthenticated', 'Please sign in to continue.') : unavailable();
    }
    return c.json({ data: { displayName, initialsSource: displayName } });
  });

  // ------------------------------------------------------------------ identities (spec §4, OQ10)

  r.get('/identities', requireAction('customer.profile'), async (c) => {
    const { rt, auth } = c.var;
    const { results } = await rt.db.prepare('SELECT provider, linked_at AS linkedAt FROM oauth_identities WHERE user_id = ? ORDER BY linked_at')
      .bind(auth.session!.userId).all<{ provider: string; linkedAt: string }>();
    return c.json({ data: {
      identities: results.map((i) => ({ provider: i.provider, linkedAt: i.linkedAt, canUnlink: false, reason: 'unlinking_disabled' })),
      linking: { available: false, reason: 'linking_disabled' },
    } });
  });

  // ------------------------------------------------------------------ security events (spec §3)

  r.get('/security-events', requireAction('customer.profile'), async (c) => {
    const { rt, auth } = c.var;
    return c.json({ data: { events: await ownSecurityEvents(rt.db, auth.session!.userId, ACCOUNT_POLICY.securityEventsShown) } });
  });

  // ------------------------------------------------------------------ sessions (spec §5, OQ9)

  r.get('/sessions', requireAction('customer.sessions'), async (c) => {
    const { rt, auth } = c.var;
    const s = auth.session!;
    const at = iso(auth.now);
    const { results } = await rt.db
      .prepare(`SELECT id, primary_method AS method, created_at AS createdAt, last_seen_at AS lastSeenAt,
          idle_expires_at AS idleExpiresAt, absolute_expires_at AS absoluteExpiresAt
        FROM sessions WHERE user_id = ? AND kind = 'customer' AND state = 'active' AND revoked_at IS NULL
          AND created_at <= ? AND idle_expires_at > ? AND absolute_expires_at > ? AND security_version = ?
        ORDER BY created_at DESC LIMIT 50`)
      .bind(s.userId, at, at, at, s.securityVersion)
      .all<{ id: string; method: string; createdAt: string; lastSeenAt: string; idleExpiresAt: string; absoluteExpiresAt: string }>();
    return c.json({ data: { sessions: results.map((row) => ({ ...row, current: row.id === s.sessionId })) } });
  });

  r.delete('/sessions/:id', csrf('session'), requireAction('customer.sessions'), bodyless, async (c) => {
    const { rt, auth } = c.var;
    const s = auth.session!;
    const target = sessionId.safeParse(c.req.param('id'));
    if (!target.success) throw notFound();
    await limit(c, 'account.sessions', [rule('account', s.userId, rt.limits.account)]);
    const now = rt.clock();
    const result = await revokeOwnSession(rt.db, { sessionId: target.data, userId: s.userId }, now, (opId) => [
      securityEventStatement(rt.db, { event: 'session.revoked', outcome: 'success', userId: s.userId, method: s.method, operationId: opId, details: { reason: 'user_revoked' } }, now),
    ]);
    if (!result.ok) {
      if (result.reason === 'lost') throw notFound();
      throw unavailable();
    }
    const current = target.data === s.sessionId;
    return withCookies(c.body(null, 204), current ? [clearIdentityCookie(SESSION_COOKIE)] : []);
  });

  r.post('/sessions/revoke-others', csrf('session'), requireAction('customer.sessions'), bodyless, async (c) => {
    const { rt, auth } = c.var;
    const s = auth.session!;
    await limit(c, 'account.sessions', [rule('account', s.userId, rt.limits.account)]);
    const result = await revokeOtherSessions(rt.db, { sessionId: s.sessionId, userId: s.userId, token: auth.sessionToken, method: s.method }, rt.clock());
    if (!result.ok) throw result.reason === 'lost' ? new ApiError(401, 'unauthenticated', 'Please sign in to continue.') : unavailable();
    return c.json({ data: { revoked: result.revoked } });
  });

  // ------------------------------------------------------------------ notifications (spec §8, OQ4)

  const notificationView = (loginAlerts: boolean) => ({
    loginAlerts: { enabled: loginAlerts, locked: false },
    // Mandatory security notices: returned as locked, never stored, never switchable.
    securityNotices: { enabled: true, locked: true },
  });

  r.get('/notifications', requireAction('customer.notifications'), async (c) =>
    c.json({ data: notificationView(await loginAlertsEnabled(c.var.rt.db, c.var.auth.session!.userId)) }));

  r.patch('/notifications', csrf('session'), requireAction('customer.notifications'), validJson(notificationsRequest), async (c) => {
    const { rt, auth } = c.var;
    const s = auth.session!;
    await limit(c, 'account.notifications', [rule('account', s.userId, rt.limits.account)]);
    const { loginAlerts } = c.req.valid('json');
    const now = rt.clock();
    const result = await runGuarded(rt.db, [
      setLoginAlertsStatement(rt.db, s.userId, loginAlerts, now),
      securityEventStatement(rt.db, { event: 'preferences.updated', outcome: 'success', userId: s.userId, method: s.method, details: { field: 'login_alerts', setting: loginAlerts ? 'on' : 'off' } }, now),
    ]);
    if (!result.ok) {
      if (result.code === 'account_pending_deletion') throw new ApiError(403, 'account_pending_deletion', 'This account is scheduled for deletion.');
      throw unavailable();
    }
    return c.json({ data: notificationView(loginAlerts) });
  });

  // ------------------------------------------------------------------ reauthentication (spec §2)

  // Email is the only method while providers are off. A recent sign-in never counts.
  r.post('/reauth', csrf('session'), requireAction('account.reauth'), validJson(reauthRequest), async (c) => {
    const { rt, auth, log } = c.var;
    const s = auth.session!;
    const { action } = c.req.valid('json') as { action: GrantAction };
    const bindingHash = bindingOf(c);
    if ((action === 'delete' && auth.pendingDeletion) || (action === 'deletion_cancel' && !auth.pendingDeletion)) {
      throw conflict('reauth_action_unavailable', 'This action is not available for your account right now.');
    }
    if (!rt.limits.emailTarget.length || !rt.limits.mail.length) throw unavailable();
    await limit(c, 'account.reauth', [rule('account', s.userId, rt.limits.account)]);
    const email = await rt.db.prepare("SELECT email FROM users WHERE id = ? AND status = 'active' AND email_verified_at IS NOT NULL")
      .bind(s.userId).first<string>('email');
    if (!email || !recipientAllowed(rt, email)) throw unavailable();
    const now = rt.clock();
    await settleStaleDeliveries(rt.db, now);
    const issued = await issueAuthToken(rt.db, rt.keys.authToken, {
      purpose: 'reauth', userId: s.userId, sessionId: s.sessionId, bindingHash, securityVersion: s.securityVersion,
      ttlMs: rt.proofs.loginTtlMs, minReplaceMs: rt.proofs.resendMinMs ?? 0,
      requiredWrites: async (tokenId) => [
        ...await reservationStatements(rt.db, rt.keys.rateLimit, { environment: rt.environment, action: 'auth.mail', reservations: [
          ...rt.limits.emailTarget.map((l) => rule('email_target', email, l)),
          ...routineReservations(rt.limits, 'ordinary'),
        ] }, now),
        deliveryStatement(rt.db, { id: tokenId, template: 'reauth-confirm', mailClass: 'routine', userId: s.userId }, now),
        grantInsertStatement(rt.db, tokenId, action),
        securityEventStatement(rt.db, { event: 'reauth.requested', outcome: 'success', userId: s.userId, method: 'email_link', details: { action } }, now),
      ],
    }, now);
    if (!issued.ok) {
      log.info('account.reauth_rejected', { action, reason: issued.reason });
      if (issued.code === 'check:rate_limit_cap') throw new ApiError(429, 'rate_limited', 'Too many attempts. Please wait and try again.');
      if (issued.code === 'auth_token_invalid' || issued.code === 'reauth_grant_invalid')
        throw conflict('reauth_pending', 'A confirmation email is already on its way. Use it, or wait a minute and try again.');
      throw unavailable();
    }
    defer(rt, log, 'reauth', () => sendProof(rt, log, email, 'reauth-confirm', issued, 'routine'));
    return c.json({ data: { status: 'check_email', action, expiresAt: iso(now.getTime() + rt.proofs.loginTtlMs) } }, 202);
  });

  // Confirmation in the requesting session and browser. Consumes the proof, marks the grant. No new session.
  // Read-only proof preview, including restricted deletion grace. No grant is issued here.
  r.post('/reauth/inspect', csrf('session'), requireAction('account.reauth'), validJson(confirmRequest), async c => {
    const { rt, auth } = c.var;
    const s = auth.session!;
    await limit(c, 'account.reauth_confirm', [rule('account', s.userId, rt.limits.account)]);
    const digest = await authTokenDigest(rt.keys.authToken, 'reauth', c.req.valid('json').token);
    const at = iso(rt.clock());
    const row = digest && await rt.db.prepare(`SELECT u.email, g.action FROM reauth_grants g
      JOIN auth_tokens t ON t.id=g.token_id JOIN users u ON u.id=g.user_id
      WHERE t.token_hash=? AND t.purpose='reauth' AND t.consumed_at IS NULL AND t.superseded_at IS NULL
      AND g.user_id=? AND g.session_id=? AND g.binding_hash=? AND g.security_version=u.security_version
      AND g.created_at<=? AND g.expires_at>? AND g.confirmed_at IS NULL AND g.used_at IS NULL`)
      .bind(digest, s.userId, s.sessionId, bindingOf(c), at, at).first<{email:string; action:GrantAction}>();
    return c.json({ data: row ? { usableHere: true, maskedEmail: maskEmail(row.email), action: row.action } : { usableHere: false } });
  });

  r.post('/reauth/confirm', csrf('session'), requireAction('account.reauth'), validJson(confirmRequest), async (c) => {
    const { rt, auth, log } = c.var;
    const s = auth.session!;
    const { token } = c.req.valid('json');
    const bindingHash = bindingOf(c);
    await limit(c, 'account.reauth_confirm', [rule('account', s.userId, rt.limits.account)]);
    const now = rt.clock();
    const result = await consumeAuthToken(rt.db, rt.keys.authToken, {
      purpose: 'reauth', token, bindingHash, sessionId: s.sessionId,
      effects: (op) => [
        grantConfirmStatement(rt.db, op, { userId: s.userId, sessionId: s.sessionId }, now),
        securityEventStatement(rt.db, { event: 'reauth.confirmed', outcome: 'success', userId: s.userId, method: 'email_link', operationId: op.id }, now, op.id),
      ],
    }, now);
    if (!result.ok) {
      log.info('account.reauth_confirm_rejected', { reason: result.reason === 'unavailable' ? 'unavailable' : 'invalid' });
      if (result.reason === 'unavailable') throw unavailable();
      throw new ApiError(400, 'invalid_or_expired_token', TOKEN_MESSAGE);
    }
    const action = await rt.db.prepare('SELECT action FROM reauth_grants WHERE confirm_op = ?').bind(result.operationId).first<string>('action');
    return c.json({ data: { action, usableUntil: iso(now.getTime() + ACCOUNT_POLICY.reauthGrantUseMs) } });
  });

  // ------------------------------------------------------------------ export (spec §7)

  r.post('/export', csrf('session'), requireAction('account.export'), bodyless, async (c) => {
    const { rt, auth } = c.var;
    const s = auth.session!;
    const bindingHash = bindingOf(c);
    const now = rt.clock();
    const data = await collectAccountExport(rt.db, s.userId, s.sessionId, now);
    if (!data) throw unavailable();
    const result = await runGuarded(rt.db, exportReservationStatements(rt.db, { userId: s.userId, sessionId: s.sessionId, bindingHash }, now));
    if (!result.ok) guardFailure(result.reason, result.code);
    const body = JSON.stringify(data, null, 2);
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < body.length; i += 16_384) controller.enqueue(encoder.encode(body.slice(i, i + 16_384)));
        controller.close();
      },
    });
    return new Response(stream, { status: 200, headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="fivemdepot-account-export.json"',
    } });
  });

  // ------------------------------------------------------------------ deletion lifecycle (spec §9, OQ8)

  r.get('/deletion', requireAction('account.deletion_status'), (c) => {
    const pending = c.var.auth.pendingDeletion;
    return c.json({ data: pending
      ? { status: 'scheduled', requestedAt: pending.requestedAt, purgeAfter: pending.purgeAfter, canCancel: true }
      : { status: 'none' } });
  });

  r.post('/deletion', csrf('session'), requireAction('account.deletion_request'), bodyless, async (c) => {
    const { rt, auth, log } = c.var;
    const s = auth.session!;
    const bindingHash = bindingOf(c);
    const now = rt.clock();
    const op = newOperation('user.transition', 'user', s.userId);
    const request = deletionRequestStatements(rt.db, op, { userId: s.userId, sessionId: s.sessionId, bindingHash, securityVersion: s.securityVersion }, now);
    const result = await runGuarded(rt.db, [
      ...request.statements,
      securityEventStatement(rt.db, { event: 'deletion.requested', outcome: 'success', userId: s.userId, method: s.method, operationId: op.id }, now),
      guardStatement(rt.db, op, iso(now)),
    ]);
    if (!result.ok) guardFailure(result.reason, result.code);
    defer(rt, log, 'notice', () => sendNotice(rt, log, { template: 'deletion-scheduled', userId: s.userId, deletionRequestId: request.requestId }));
    // Every session, this one included, ended with the security version.
    return withCookies(c.json({ data: { status: 'scheduled', requestedAt: iso(now), purgeAfter: request.purgeAfter } }, 202),
      [clearIdentityCookie(SESSION_COOKIE)]);
  });

  r.post('/deletion/cancel', csrf('session'), requireAction('account.deletion_cancel'), bodyless, async (c) => {
    const { rt, auth, log } = c.var;
    const s = auth.session!;
    const pending = auth.pendingDeletion;
    if (!pending) throw conflict('deletion_not_requested', 'There is no deletion request to cancel.');
    const bindingHash = bindingOf(c);
    const now = rt.clock();
    const op = newOperation('user.transition', 'user', s.userId);
    const cancel = deletionCancelStatements(rt.db, op, { userId: s.userId, sessionId: s.sessionId, bindingHash, securityVersion: s.securityVersion }, now);
    const result = await runGuarded(rt.db, [
      ...cancel.statements,
      securityEventStatement(rt.db, { event: 'deletion.cancelled', outcome: 'success', userId: s.userId, method: s.method, operationId: op.id }, now),
      guardStatement(rt.db, op, iso(now)),
    ], new Set([cancel.withdraw]));
    if (!result.ok) guardFailure(result.reason, result.code);
    defer(rt, log, 'notice', () => sendNotice(rt, log, { template: 'deletion-cancelled', userId: s.userId, deletionRequestId: pending.id }));
    return c.json({ data: { status: 'none' } });
  });

  return r;
}

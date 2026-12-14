import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { isActionAllowed, type AuthAction } from '../domain/auth-state';
import { normalizeDisplayName } from '../domain/display-name';
import { SESSION_POLICY } from '../domain/identity-policy';
import { normalizeEmail } from '../domain/email-address';
import { safeReturnTo } from '../domain/safe-redirect';
import { newOperation } from '../lib/atomic-guard';
import { authTokenDigest, consumeAuthToken, issueAuthToken } from '../lib/auth-token-store';
import { consentRecordStatements, currentConsentVersions } from '../lib/consent-store';
import { checkRequestOrigin, createCsrfToken, CSRF_HEADER, CSRF_MESSAGE, isExactOrigin, verifyCsrfToken } from '../lib/csrf';
import { ApiError, MESSAGES } from '../lib/errors';
import { randomToken, sha256Hex, tokenDigest } from '../lib/identity-crypto';
import type { Logger } from '../lib/logger';
import { proofLink } from '../lib/mailer';
import { reservationStatements, reserve, sourceSubject, type RateDimension, type Reservation } from '../lib/rate-limit';
import { securityEventStatement } from '../lib/security-events';
import { BINDING_COOKIE, clearIdentityCookie, readIdentityCookie, serializeIdentityCookie, SESSION_COOKIE } from '../lib/session-cookie';
import {
  lookupSession, newSessionStatement, revokeAllSessionsForBearer, revokeCurrentSession, rotateSession, touchSession, type SessionContext,
} from '../lib/session-store';
import { verifyTurnstile } from '../lib/turnstile';
import { activateUserStatements, createUserFromClaimedSignupStatement } from '../lib/user-store';
import { validJson } from '../lib/validation';
import type { IdentityRuntime, IdentityRuntimeFactory, LimitRule } from './runtime';

// Phase 4D authentication API (local, synthetic, disabled by default). AUTH_API_DESIGN §2-4 as
// amended by the R1-R11 corrections: passwordless only, signup intent carries no profile or
// consent (collected after mailbox proof), Google/Discord routes belong to 4E.
//
// Every unsafe request: exact Origin, context-bound X-CSRF-Token (pre-auth binding cookie or the
// live session), JSON only, 4 KiB bodies, strict schemas. Private outcomes answer a neutral 202
// and do their work after the response. Proofs are consumed only by POST, in one guarded D1
// batch with the session they grant; cookies are set only after that batch committed.

export const AUTH_BODY_LIMIT = 4096;
const JSON_TYPE = /^application\/([\w.-]+\+)?json$/i;
const TOKEN_MESSAGE = 'This link is invalid or has expired. Request a new one.';

interface RequestAuth {
  now: Date;
  session: SessionContext | null;
  /** The presented session token, kept only when it resolved to a live session. */
  sessionToken: string | null;
  staleSession: boolean;
  bindingToken: string | null;
  bindingHash: string | null;
}

type AuthEnv = { Bindings: AppEnv['Bindings']; Variables: AppEnv['Variables'] & { rt: IdentityRuntime; auth: RequestAuth } };
type AuthContext = Context<AuthEnv>;

const ALL_ACTIONS: readonly AuthAction[] = [
  'session.read', 'session.logout', 'onboarding.prove_email', 'onboarding.complete_profile', 'staff.mfa_challenge',
  'staff.enroll_factor', 'staff.recovery_step', 'customer.profile', 'customer.orders', 'customer.link_identity',
  'customer.sessions', 'staff.admin',
];

const notFound = () => new ApiError(404, 'not_found', MESSAGES.notFound);
const unavailable = () => new ApiError(503, 'service_unavailable', MESSAGES.unavailable);
const unauthenticated = () => new ApiError(401, 'unauthenticated', 'Please sign in to continue.');
const forbidden = () => new ApiError(403, 'forbidden', 'This action is not available for your session.');
const csrfFailed = () => new ApiError(419, 'csrf_failed', CSRF_MESSAGE);
const turnstileFailed = () => new ApiError(403, 'turnstile_failed', 'The security check failed. Please try again.');
const consentOutdated = () => new ApiError(409, 'consent_outdated', 'The Terms or Privacy Policy changed. Review the current versions and try again.');

const mailRequest = z.strictObject({ email: z.string().max(320), turnstileToken: z.string().min(1).max(2048) });
const tokenRequest = z.strictObject({ token: z.string().max(256) });
const consumeRequest = z.strictObject({ token: z.string().max(256), returnTo: z.string().max(512).optional() });
const onboardingRequest = z.strictObject({
  displayName: z.string().max(200),
  acceptTerms: z.literal(true),
  termsVersion: z.string().min(1).max(40),
  acknowledgePrivacy: z.literal(true),
  privacyVersion: z.string().min(1).max(40),
});

function withCookies(res: Response, cookies: readonly string[]): Response {
  for (const value of cookies) res.headers.append('Set-Cookie', value);
  return res;
}

const rule = (dimension: RateDimension, subject: string, limit: LimitRule): Reservation => ({
  dimension, subject, windowSeconds: limit.windowSeconds, cap: limit.cap, ...(limit.coverAdjacent ? { coverAdjacent: true } : {}),
});

function sourceOf(c: AuthContext) {
  const source = sourceSubject(c.req.header('CF-Connecting-IP'));
  if (!source) throw unavailable();
  return source;
}

/** Loud limits answer 429 (or 503 when storage is unavailable); silent ones only say no. */
async function limit(c: AuthContext, action: string, reservations: Reservation[]): Promise<void> {
  const { rt, auth } = c.var;
  const result = await reserve(rt.db, rt.keys.rateLimit, { environment: rt.environment, action, reservations }, auth.now);
  if (result.admitted) return;
  c.var.log.warn('auth.limited', { action, reason: result.reason });
  if (result.reason === 'limited') throw new ApiError(429, 'rate_limited', 'Too many attempts. Please wait and try again.');
  throw unavailable();
}

const publicAttempt = (c: AuthContext): Reservation[] => [
  rule('source', sourceOf(c), c.var.rt.limits.source),
  rule('action', 'all', c.var.rt.limits.action),
];

/**
 * Admission for a mail-producing request: source and action limits (429), Managed-Turnstile-shaped
 * verification and challenge replay protection. Silent caps commit with issuance later.
 */
async function admitMailRequest(c: AuthContext, action: 'register' | 'magic_link', token: string): Promise<void> {
  const { rt, auth } = c.var;
  if (!rt.limits.emailTarget.length || !rt.limits.mail.length) throw unavailable();
  await limit(c, 'auth.' + action, publicAttempt(c));
  const expected = { hostname: new URL(rt.origin).hostname, action, now: auth.now };
  const verdict = await verifyTurnstile(rt.turnstile, { token, remoteIp: c.req.header('CF-Connecting-IP') ?? null, idempotencyKey: crypto.randomUUID() }, expected);
  if (verdict !== 'pass') {
    c.var.log.warn('auth.turnstile_rejected', { action });
    throw turnstileFailed();
  }
  // First use wins atomically, even if a transport would accept a replay (paired windows cover
  // the whole 300 s token life).
  const replay = await reserve(rt.db, rt.keys.rateLimit, {
    environment: rt.environment, action: 'auth.turnstile',
    reservations: [{ dimension: 'action', subject: 'token:' + (await sha256Hex(token)), windowSeconds: 600, cap: 1, coverAdjacent: true }],
  }, auth.now);
  if (!replay.admitted) {
    c.var.log.warn('auth.turnstile_rejected', { action, reason: replay.reason });
    if (replay.reason === 'unavailable') throw unavailable();
    throw turnstileFailed();
  }
}

// Charge the shared mail budget only if the proof and its issue event commit.
// Collisions and ineligible recipients cannot drain another claimant's mail quota.
async function mailWrites(rt: IdentityRuntime, email: string, now: Date, userId: string | null) {
  const reservations = [
    ...rt.limits.emailTarget.map((l) => rule('email_target', email, l)),
    ...rt.limits.mail.map((l) => rule('global_cost', 'all', l)),
  ];
  return [
    ...await reservationStatements(rt.db, rt.keys.rateLimit, { environment: rt.environment, action: 'auth.mail', reservations }, now),
    securityEventStatement(rt.db, {
      event: 'auth_token.issued', outcome: 'success', method: 'email_link', userId, details: { purpose: userId ? 'login' : 'signup' },
    }, now),
  ];
}

/** Deferred work never throws into the runtime and never logs addresses or tokens. */
function defer(rt: IdentityRuntime, log: Logger, task: string, work: () => Promise<void>) {
  rt.defer(() => work().catch(() => log.error('auth.deferred_failed', { task })));
}

async function signupIntent(rt: IdentityRuntime, log: Logger, email: string, bindingHash: string, now: Date) {
  // Eligibility only. Migration 0007 releases abandoned rows upon proof, never on request.
  if (!email.endsWith('@example.invalid') || rt.clock().getTime() >= now.getTime() + rt.proofs.signupTtlMs) return;
  const at = now.toISOString();
  if (await rt.db.prepare(`SELECT 1 AS n FROM users u WHERE u.email = ? AND (
    u.status <> 'onboarding' OR EXISTS (SELECT 1 FROM oauth_identities WHERE user_id = u.id)
    OR (u.onboarding_expires_at > ? AND EXISTS (SELECT 1 FROM sessions WHERE user_id = u.id
      AND revoked_at IS NULL AND idle_expires_at > ? AND absolute_expires_at > ?)))`).bind(email, at, at, at).first('n')) return;
  const issued = await issueAuthToken(rt.db, rt.keys.authToken, {
    purpose: 'signup', targetEmail: email, bindingHash, ttlMs: rt.proofs.signupTtlMs,
    requiredWrites: await mailWrites(rt, email, now, null),
  }, now);
  if (!issued.ok) return;
  const outcome = await rt.mailer.send({ to: email, template: 'signup-verify', link: proofLink(rt.origin, 'signup-verify', issued.token), idempotencyKey: issued.tokenId });
  log.info('auth.mail', { template: 'signup-verify', outcome });
}

async function loginIntent(rt: IdentityRuntime, log: Logger, email: string, bindingHash: string, now: Date) {
  if (!email.endsWith('@example.invalid') || rt.clock().getTime() >= now.getTime() + rt.proofs.loginTtlMs) return;
  const user = await rt.db
    .prepare("SELECT id, security_version AS securityVersion FROM users WHERE email = ? AND status = 'active' AND email_verified_at IS NOT NULL AND updated_at < ?")
    .bind(email, now.toISOString())
    .first<{ id: string; securityVersion: number }>();
  if (!user) return;
  const issued = await issueAuthToken(rt.db, rt.keys.authToken, {
    purpose: 'login', userId: user.id, securityVersion: user.securityVersion, bindingHash, ttlMs: rt.proofs.loginTtlMs,
    requiredWrites: await mailWrites(rt, email, now, user.id),
  }, now);
  if (!issued.ok) return;
  const outcome = await rt.mailer.send({ to: email, template: 'magic-link', link: proofLink(rt.origin, 'magic-link', issued.token), idempotencyKey: issued.tokenId });
  log.info('auth.mail', { template: 'magic-link', outcome });
}

interface UserRow {
  displayName: string | null;
  emailVerifiedAt: string | null;
  onboardingExpiresAt: string | null;
}

/** Minimal server state: no account existence, ids, addresses or tokens. */
async function sessionView(rt: IdentityRuntime, session: SessionContext | null, csrf: string, now: Date) {
  const methods = { signup: rt.features.signup, magicLink: rt.features.magicLink, google: false, discord: false, password: false, passkey: false };
  if (!session) return { state: 'anonymous', user: null, session: null, onboarding: null, allowedActions: ['session.read'], methods, csrf };
  const user = await rt.db
    .prepare('SELECT display_name AS displayName, email_verified_at AS emailVerifiedAt, onboarding_expires_at AS onboardingExpiresAt FROM users WHERE id = ?')
    .bind(session.userId)
    .first<UserRow>();
  if (!user) throw unavailable();
  const context = { kind: session.kind, state: session.state };
  return {
    state: session.state,
    user: { displayName: user.displayName, emailVerified: user.emailVerifiedAt !== null },
    session: { kind: session.kind, method: session.method, idleExpiresAt: session.idleExpiresAt, absoluteExpiresAt: session.absoluteExpiresAt },
    onboarding: session.state === 'onboarding' ? { expiresAt: user.onboardingExpiresAt, documents: await currentConsentVersions(rt.db, now) } : null,
    allowedActions: ALL_ACTIONS.filter((a) => isActionAllowed(context, a)),
    methods,
    csrf,
  };
}

/** After a committed grant only: answer with the new state, CSRF and the host-only cookie. */
async function granted(c: AuthContext, token: string, extra: Record<string, unknown> = {}) {
  const { rt } = c.var;
  const now = rt.clock();
  const session = await lookupSession(rt.db, token, now);
  if (!session) throw unavailable();
  const csrf = await createCsrfToken(rt.keys.csrf, 'session:' + session.sessionId);
  const view = await sessionView(rt, session, csrf, now);
  return withCookies(c.json({ data: { ...view, ...extra } }, 200), [serializeIdentityCookie(SESSION_COOKIE, token)]);
}

function tokenFailure(c: AuthContext, purpose: 'signup' | 'login', reason: string): never {
  c.var.log.info('auth.token_rejected', { purpose, reason: reason === 'unavailable' ? 'unavailable' : 'invalid' });
  if (reason === 'unavailable') throw unavailable();
  throw new ApiError(400, 'invalid_or_expired_token', TOKEN_MESSAGE);
}

const feature = (name: 'signup' | 'magicLink'): MiddlewareHandler<AuthEnv> => async (c, next) => {
  if (!c.var.rt.features[name]) throw notFound();
  await next();
};

/**
 * R7: exact Origin first, then (for session routes) a live session, then the X-CSRF-Token bound
 * to that context, then JSON-only bodies. Anonymous flows bind to the pre-auth browser cookie.
 */
function csrf(kind: 'binding' | 'session'): MiddlewareHandler<AuthEnv> {
  return async (c, next) => {
    const { rt, auth, log } = c.var;
    if (kind === 'binding' && auth.session) throw csrfFailed();
    if (kind === 'session' && !auth.session) throw unauthenticated();
    const binding = kind === 'session' ? 'session:' + auth.session!.sessionId : auth.bindingHash ? 'bind:' + auth.bindingHash : null;
    if (!(await verifyCsrfToken(rt.keys.csrf, binding, c.req.header(CSRF_HEADER) ?? null))) {
      log.warn('auth.csrf_rejected', { reason: 'token' });
      throw csrfFailed();
    }
    const type = c.req.header('Content-Type');
    if ((type !== undefined || c.req.raw.body) && !JSON_TYPE.test(type?.split(';')[0]?.trim() ?? '')) {
      throw new ApiError(415, 'unsupported_media_type', 'Send the request body as application/json');
    }
    await next();
  };
}

/** R4: deny by default. Each restricted state may perform only its listed actions. */
const requireAction = (action: AuthAction): MiddlewareHandler<AuthEnv> => async (c, next) => {
  const session = c.var.auth.session;
  if (!session) throw unauthenticated();
  if (!isActionAllowed({ kind: session.kind, state: session.state }, action)) throw forbidden();
  await next();
};

export function identityRoutes(factory: IdentityRuntimeFactory): Hono<AuthEnv> {
  const r = new Hono<AuthEnv>();

  // Environment isolation: only a development runtime whose origin equals SITE_ORIGIN, else 404.
  r.use('*', async (c, next) => {
    const config = c.var.config;
    const rt = factory(c.env);
    if (!rt || rt.environment !== 'development' || config.environment !== 'development' || !isExactOrigin(rt.origin) || rt.origin !== config.siteOrigin) {
      throw notFound();
    }
    if (rt.origin !== 'http://localhost:8787' || rt.mailer.transport !== 'capture' || rt.turnstile.transport !== 'mock') throw notFound();
    c.set('rt', rt);
    await next();
  });

  // Bound actual bytes even when the declared size is missing or inconsistent.
  r.use('*', async (c, next) => {
    const request = c.req.raw;
    if (request.method !== 'POST' && !(c.req.path === '/api/v2/auth/session' && ['GET', 'HEAD'].includes(request.method))) throw notFound();
    if (new URL(request.url).search) throw new ApiError(400, 'bad_request', 'Unexpected query');
    if (request.method === 'POST' && checkRequestOrigin(request, c.var.rt.origin)) throw csrfFailed();
    if (request.body) {
      const large = () => new ApiError(413, 'payload_too_large', 'The request body is too large');
      if (Number(request.headers.get('content-length')) > AUTH_BODY_LIMIT) throw large();
      const bytes = new Uint8Array(AUTH_BODY_LIMIT);
      const reader = request.body.getReader();
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (size + value.length > AUTH_BODY_LIMIT) {
          void reader.cancel().catch(() => {});
          throw large();
        }
        bytes.set(value, size);
        size += value.length;
      }
      c.req.raw = new Request(request, { body: bytes.subarray(0, size) });
    }
    await next();
  });

  // Authoritative session state on every request (primary D1 read, no cache), sliding idle.
  r.use('*', async (c, next) => {
    const rt = c.var.rt;
    const now = rt.clock();
    const header = c.req.header('Cookie');
    const sessionToken = readIdentityCookie(header, SESSION_COOKIE);
    const bindingToken = readIdentityCookie(header, BINDING_COOKIE);
    let session = sessionToken ? await lookupSession(rt.db, sessionToken, now) : null;
    if (c.req.path === '/api/v2/auth/session') {
      const origin = c.req.header('Origin');
      const site = c.req.header('Sec-Fetch-Site');
      if (new URL(c.req.url).origin !== rt.origin || (origin !== undefined && origin !== rt.origin)
        || (site !== undefined && site !== 'same-origin')) throw csrfFailed();
      if (session && c.req.method === 'GET' && now.getTime() - Date.parse(session.lastSeenAt) >= SESSION_POLICY.touchIntervalMs) {
        await touchSession(rt.db, session, now);
        session = await lookupSession(rt.db, sessionToken, now);
      }
    }
    c.set('auth', {
      now, session, sessionToken: session ? sessionToken : null, staleSession: sessionToken !== null && !session,
      bindingToken, bindingHash: bindingToken ? await tokenDigest(bindingToken) : null,
    });
    await next();
  });

  // AUTH-4: state, allowed actions, enabled methods and the CSRF token for this context.
  r.get('/session', async (c) => {
    const { rt, auth } = c.var;
    const cookies: string[] = [];
    let bindingHash = auth.bindingHash;
    if (!auth.bindingToken) {
      const fresh = randomToken();
      cookies.push(serializeIdentityCookie(BINDING_COOKIE, fresh));
      bindingHash = await tokenDigest(fresh);
    }
    if (auth.staleSession) cookies.push(clearIdentityCookie(SESSION_COOKIE));
    const csrfToken = await createCsrfToken(rt.keys.csrf, auth.session ? 'session:' + auth.session.sessionId : 'bind:' + bindingHash);
    return withCookies(c.json({ data: await sessionView(rt, auth.session, csrfToken, auth.now) }, 200), cookies);
  });

  // Registration initiation: address and challenge only. Always 202, mail after the response.
  r.post('/register', feature('signup'), csrf('binding'), validJson(mailRequest), async (c) => {
    const { rt, auth, log } = c.var;
    const body = c.req.valid('json');
    const email = normalizeEmail(body.email);
    if (!email) throw new ApiError(422, 'validation_failed', MESSAGES.validation, { email: 'Enter a valid email address' });
    await admitMailRequest(c, 'register', body.turnstileToken);
    defer(rt, log, 'signup', () => signupIntent(rt, log, email, auth.bindingHash!, auth.now));
    return c.json({ data: { status: 'check_email' } }, 202);
  });

  // Mailbox proof, same browser, deliberate POST: verified onboarding account + restricted session.
  r.post('/verify-email', feature('signup'), csrf('binding'), validJson(tokenRequest), async (c) => {
    const { rt, auth } = c.var;
    const { token } = c.req.valid('json');
    await limit(c, 'auth.verify', publicAttempt(c));
    const now = rt.clock();
    const userId = crypto.randomUUID();
    const pending = await newSessionStatement(rt.db, { userId, kind: 'customer', state: 'onboarding', method: 'email_link', securityVersion: 1, proofAt: now }, now);
    const result = await consumeAuthToken(rt.db, rt.keys.authToken, {
      purpose: 'signup', token, bindingHash: auth.bindingHash,
      effects: (op) => [
        createUserFromClaimedSignupStatement(rt.db, op, userId, now),
        pending.statement,
        securityEventStatement(rt.db, { event: 'auth_token.consumed', outcome: 'success', userId, method: 'email_link', operationId: op.id, details: { purpose: 'signup' } }, now, op.id),
        securityEventStatement(rt.db, { event: 'session.issued', outcome: 'success', userId, method: 'email_link', operationId: op.id, details: { kind: 'customer', state: 'onboarding' } }, now, op.id),
      ],
    }, now);
    if (!result.ok) tokenFailure(c, 'signup', result.reason);
    return granted(c, pending.token);
  });

  // Login initiation (passwordless email link). Always 202, mail after the response.
  r.post('/magic-link', feature('magicLink'), csrf('binding'), validJson(mailRequest), async (c) => {
    const { rt, auth, log } = c.var;
    const body = c.req.valid('json');
    const email = normalizeEmail(body.email);
    if (!email) throw new ApiError(422, 'validation_failed', MESSAGES.validation, { email: 'Enter a valid email address' });
    await admitMailRequest(c, 'magic_link', body.turnstileToken);
    defer(rt, log, 'login', () => loginIntent(rt, log, email, auth.bindingHash!, auth.now));
    return c.json({ data: { status: 'check_email' } }, 202);
  });

  // Login proof, same browser, deliberate POST: one fresh full session per proof.
  r.post('/magic-link/consume', feature('magicLink'), csrf('binding'), validJson(consumeRequest), async (c) => {
    const { rt, auth } = c.var;
    const body = c.req.valid('json');
    await limit(c, 'auth.consume', publicAttempt(c));
    const digest = await authTokenDigest(rt.keys.authToken, 'login', body.token);
    const owner = digest
      ? await rt.db.prepare("SELECT user_id AS userId, security_version AS securityVersion FROM auth_tokens WHERE token_hash = ? AND purpose = 'login'")
        .bind(digest).first<{ userId: string | null; securityVersion: number | null }>()
      : null;
    if (!owner?.userId || !owner.securityVersion) tokenFailure(c, 'login', 'lost');
    const now = rt.clock();
    const userId = owner.userId;
    const grant = await newSessionStatement(rt.db, { userId, kind: 'customer', state: 'active', method: 'email_link', securityVersion: owner.securityVersion, proofAt: now }, now);
    const result = await consumeAuthToken(rt.db, rt.keys.authToken, {
      purpose: 'login', token: body.token, bindingHash: auth.bindingHash,
      effects: (op) => [
        grant.statement,
        securityEventStatement(rt.db, { event: 'auth_token.consumed', outcome: 'success', userId, method: 'email_link', operationId: op.id, details: { purpose: 'login' } }, now, op.id),
        securityEventStatement(rt.db, { event: 'session.issued', outcome: 'success', userId, method: 'email_link', operationId: op.id, details: { kind: 'customer', state: 'active' } }, now, op.id),
      ],
    }, now);
    if (!result.ok) tokenFailure(c, 'login', result.reason);
    return granted(c, grant.token, { next: safeReturnTo(body.returnTo) });
  });

  // Verified onboarding completion: fresh profile + current consent, activation and rotation.
  r.post('/onboarding/complete', feature('signup'), csrf('session'), requireAction('onboarding.complete_profile'), validJson(onboardingRequest), async (c) => {
    const { rt, auth } = c.var;
    const session = auth.session!;
    const body = c.req.valid('json');
    await limit(c, 'auth.onboarding', [rule('account', session.userId, rt.limits.account)]);
    const displayName = normalizeDisplayName(body.displayName);
    if (!displayName) throw new ApiError(422, 'validation_failed', MESSAGES.validation, { displayName: 'Enter a name of 1 to 50 characters' });
    const now = rt.clock();
    const current = await currentConsentVersions(rt.db, now);
    if (!current.terms || !current.privacy || current.terms !== body.termsVersion || current.privacy !== body.privacyVersion) throw consentOutdated();
    const activation = newOperation('user.transition', 'user', session.userId);
    const [activate, seal] = activateUserStatements(rt.db, activation, { userId: session.userId, displayName }, now);
    if (!activate || !seal) throw unavailable();
    const consents = consentRecordStatements(rt.db, activation, { userId: session.userId, termsVersion: current.terms, privacyVersion: current.privacy }, now);
    const rotated = await rotateSession(
      rt.db,
      { sessionId: session.sessionId, userId: session.userId, token: auth.sessionToken },
      { userId: session.userId, kind: 'customer', state: 'active', method: session.method, securityVersion: session.securityVersion, proofAt: new Date(session.proofAt) },
      now,
      (sessionOp) => [
        activate, ...consents, seal,
        securityEventStatement(rt.db, { event: 'user.activated', outcome: 'success', userId: session.userId, method: session.method, operationId: activation.id }, now),
        securityEventStatement(rt.db, { event: 'consent.recorded', outcome: 'success', userId: session.userId, operationId: activation.id }, now),
        securityEventStatement(rt.db, { event: 'session.rotated', outcome: 'success', userId: session.userId, method: session.method, operationId: sessionOp, details: { state: 'active' } }, now),
      ],
    );
    if (!rotated.ok) {
      c.var.log.info('auth.onboarding_rejected', { reason: rotated.reason });
      if (rotated.code === 'consent_invalid') throw consentOutdated();
      if (rotated.reason === 'unavailable') throw unavailable();
      throw unauthenticated();
    }
    return granted(c, rotated.token);
  });

  // Bodyless by default. Accept the legacy ignored userId hint only on logout-all.
  const logoutBody = (all: boolean): MiddlewareHandler<AuthEnv> => async (c, next) => {
    if (c.req.raw.body) {
      const data: unknown = await c.req.json().catch(() => { throw new ApiError(400, 'bad_request', 'Bad request'); });
      const schema = all ? z.strictObject({ userId: z.uuid().optional() }) : z.strictObject({});
      if (!schema.safeParse(data).success) throw new ApiError(422, 'validation_failed', MESSAGES.validation);
    }
    await next();
  };

  // AUTH-3: revoke the presented session. Any live state may log out.
  r.post('/logout', csrf('session'), requireAction('session.logout'), logoutBody(false), async (c) => {
    const { rt, auth } = c.var;
    const session = auth.session!;
    const result = await revokeCurrentSession(rt.db, { sessionId: session.sessionId, userId: session.userId, token: auth.sessionToken }, auth.now, (opId) => [
      securityEventStatement(rt.db, { event: 'session.revoked', outcome: 'success', userId: session.userId, method: session.method, operationId: opId, details: { reason: 'logout' } }, auth.now),
    ]);
    if (!result.ok) throw result.reason === 'lost' ? unauthenticated() : unavailable();
    return withCookies(c.body(null, 204), [clearIdentityCookie(SESSION_COOKIE)]);
  });

  // Revoke every session and outstanding proof of the bearer's own account (full sessions only).
  r.post('/logout-all', csrf('session'), requireAction('customer.sessions'), logoutBody(true), async (c) => {
    const { rt, auth } = c.var;
    const session = auth.session!;
    await limit(c, 'auth.logout_all', [rule('account', session.userId, rt.limits.account)]);
    const now = rt.clock();
    const result = await revokeAllSessionsForBearer(
      rt.db, { sessionId: session.sessionId, userId: session.userId, token: auth.sessionToken, securityVersion: session.securityVersion }, now,
      (opId) => [securityEventStatement(rt.db, { event: 'session.revoked', outcome: 'success', userId: session.userId, method: session.method, operationId: opId, details: { reason: 'logout_all' } }, now)],
    );
    if (!result.ok) throw result.reason === 'lost' ? unauthenticated() : unavailable();
    return withCookies(c.body(null, 204), [clearIdentityCookie(SESSION_COOKIE)]);
  });

  return r;
}

import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { isActionAllowed, type AuthAction } from '../domain/auth-state';
import { normalizeDisplayName } from '../domain/display-name';
import { SESSION_POLICY } from '../domain/identity-policy';
import { normalizeEmail } from '../domain/email-address';
import { safeReturnTo } from '../domain/safe-redirect';
import { openDeletionRequest, type OpenDeletion } from '../lib/account-store';
import { classifyDbError, newOperation } from '../lib/atomic-guard';
import { authTokenDigest, consumeAuthToken, issueAuthToken, proofRequestStatement, rebindAuthToken } from '../lib/auth-token-store';
import { startTransaction } from '../lib/oauth-provider';
import { adoptPendingStatements, findPendingSignup, newTransactionStatements } from '../lib/oauth-store';
import type { OAuthProvider } from '../domain/oauth';
import { consentRecordStatements, currentConsentVersions } from '../lib/consent-store';
import { checkRequestOrigin, createCsrfToken, CSRF_HEADER, CSRF_MESSAGE, isExactOrigin, verifyCsrfToken } from '../lib/csrf';
import { ApiError, MESSAGES } from '../lib/errors';
import { randomToken, sha256Hex, tokenDigest } from '../lib/identity-crypto';
import type { Logger } from '../lib/logger';
import { deliveryStatement, recordDelivery, settleStaleDeliveries, stateOfOutcome, type MailClass } from '../lib/mail-delivery';
import { deliver, proofLink, type ProofTemplate } from '../lib/mailer';
import { reservationStatements, reserve, sourceSubject, type RateDimension, type Reservation } from '../lib/rate-limit';
import { securityEventStatement } from '../lib/security-events';
import { BINDING_COOKIE, clearIdentityCookie, readIdentityCookie, serializeIdentityCookie, SESSION_COOKIE } from '../lib/session-cookie';
import {
  lookupSession, newSessionStatement, revokeAllSessionsForBearer, revokeCurrentSession, rotateSession, touchSession, type SessionContext,
} from '../lib/session-store';
import { verifyTurnstile } from '../lib/turnstile';
import {
  activateUserStatements, createUserFromClaimedSignupStatement, releaseAbandonedSignupStatement, resumeOnboardingStatement,
} from '../lib/user-store';
import { validJson } from '../lib/validation';
import { recoveryReservations, routineReservations, sendNotice } from './notices';
import { recipientAllowed, type IdentityRuntime, type IdentityRuntimeFactory, type LimitRule, type OAuthLimits } from './runtime';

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

export interface RequestAuth {
  now: Date;
  session: SessionContext | null;
  /** The presented session token, kept only when it resolved to a live session. */
  sessionToken: string | null;
  staleSession: boolean;
  bindingToken: string | null;
  bindingHash: string | null;
  /** Phase 4G: open deletion request of the session's account (restricted grace), or null. */
  pendingDeletion: OpenDeletion | null;
}

export type AuthEnv = { Bindings: AppEnv['Bindings']; Variables: AppEnv['Variables'] & { rt: IdentityRuntime; auth: RequestAuth } };
export type AuthContext = Context<AuthEnv>;

const ALL_ACTIONS: readonly AuthAction[] = [
  'session.read', 'session.logout', 'session.logout_all', 'onboarding.prove_email', 'onboarding.complete_profile', 'staff.mfa_challenge',
  'staff.enroll_factor', 'staff.recovery_step', 'customer.profile', 'customer.orders', 'customer.link_identity',
  'customer.sessions', 'customer.notifications', 'account.reauth', 'account.export', 'account.deletion_status',
  'account.deletion_request', 'account.deletion_cancel', 'staff.admin',
];

export const notFound = () => new ApiError(404, 'not_found', MESSAGES.notFound);
export const unavailable = () => new ApiError(503, 'service_unavailable', MESSAGES.unavailable);
export const unauthenticated = () => new ApiError(401, 'unauthenticated', 'Please sign in to continue.');
const forbidden = () => new ApiError(403, 'forbidden', 'This action is not available for your session.');
const pendingDeletionDenied = () => new ApiError(403, 'account_pending_deletion', 'This account is scheduled for deletion. Cancel the deletion to use it again.');
export const csrfFailed = () => new ApiError(419, 'csrf_failed', CSRF_MESSAGE);
const turnstileFailed = () => new ApiError(403, 'turnstile_failed', 'The security check failed. Please try again.');
export const reauthRequired = () => new ApiError(403, 'reauthentication_required', 'Please sign in again to continue.');
const consentOutdated = () => new ApiError(409, 'consent_outdated', 'The Terms or Privacy Policy changed. Review the current versions and try again.');

const mailRequest = z.strictObject({ email: z.string().max(320), turnstileToken: z.string().min(1).max(2048) });
const oauthStartRequest = z.strictObject({ returnTo: z.string().max(512).optional() });
const rebindRequest = z.strictObject({
  token: z.string().max(256), purpose: z.enum(['signup', 'login']), email: z.string().max(320), turnstileToken: z.string().min(1).max(2048),
});

/** Fresh local authentication required before linking (API design: "Recent", 10 minutes). */
const RECENT_PROOF_MS = 10 * 60_000;
export const OAUTH_PROVIDERS: readonly OAuthProvider[] = ['google', 'discord'];

// Provider sign-in records the local exchange time, not a verified reauthentication time.
// A rotated mailbox session retains the original proof time.
export function hasRecentLinkProof(session: SessionContext | null, now: Date): boolean {
  if (session?.method !== 'email_link') return false;
  const age = now.getTime() - Date.parse(session.proofAt);
  return age >= 0 && age <= RECENT_PROOF_MS;
}

/** Enabled only with its flag, a configured client, a mock transport and explicit OAuth limits. */
export function oauthProviderEnabled(rt: IdentityRuntime, provider: OAuthProvider): boolean {
  return rt.features[provider] === true && !!rt.oauth?.clients[provider]?.clientId && !!rt.oauth.clients[provider]?.clientSecret
    && rt.oauth.transport.kind === 'mock' && !!rt.limits.oauth;
}

export type WaitUntil = Pick<ExecutionContext, 'waitUntil'>;
export type RuntimeResolver = (
  factory: IdentityRuntimeFactory, env: unknown, config: { environment: string; siteOrigin?: string }, ctx?: WaitUntil | null,
) => IdentityRuntime | null | Promise<IdentityRuntime | null>;

/** Hono throws on `executionCtx` when the caller supplied none (app.request() in local tests). */
export function executionContext(c: { readonly executionCtx: WaitUntil }): WaitUntil | null {
  try {
    return c.executionCtx;
  } catch {
    return null;
  }
}

/** Shared isolation gate for every identity entry point (JSON API and OAuth callback). */
export async function resolveRuntime(factory: IdentityRuntimeFactory, env: unknown, config: { environment: string; siteOrigin?: string }): Promise<IdentityRuntime | null> {
  const rt = await factory(env);
  if (!rt || rt.environment !== 'development' || config.environment !== 'development' || !isExactOrigin(rt.origin) || rt.origin !== config.siteOrigin) return null;
  if (rt.origin !== 'http://localhost:8787' || rt.mailer.transport !== 'capture' || rt.turnstile.transport !== 'mock') return null;
  if (rt.oauth && rt.oauth.transport.kind !== 'mock') return null;
  return rt;
}

export const oauthReservations = (source: string, limits: OAuthLimits): Reservation[] => [
  rule('source', source, limits.source),
  rule('action', 'all', limits.action),
  rule('action', 'daily', limits.daily),
];
/** C3: adoption of a pending provider identity requires the claimant's explicit selection. */
const verifyRequest = z.strictObject({ token: z.string().max(256), adoptProvider: z.enum(['google', 'discord']).optional() });
const consumeRequest = z.strictObject({ token: z.string().max(256), returnTo: z.string().max(512).optional() });
const inspectRequest = z.strictObject({ token: z.string().max(256), purpose: z.enum(['signup', 'login']) });
const onboardingRequest = z.strictObject({
  displayName: z.string().max(200),
  acceptTerms: z.literal(true),
  termsVersion: z.string().min(1).max(40),
  acknowledgePrivacy: z.literal(true),
  privacyVersion: z.string().min(1).max(40),
});

export function withCookies(res: Response, cookies: readonly string[]): Response {
  for (const value of cookies) res.headers.append('Set-Cookie', value);
  return res;
}

export const rule = (dimension: RateDimension, subject: string, limit: LimitRule): Reservation => ({
  dimension, subject, windowSeconds: limit.windowSeconds, cap: limit.cap, ...(limit.coverAdjacent ? { coverAdjacent: true } : {}),
});

function sourceOf(c: AuthContext) {
  const source = sourceSubject(c.req.header('CF-Connecting-IP'));
  if (!source) throw unavailable();
  return source;
}

/** Loud limits answer 429 (or 503 when storage is unavailable); silent ones only say no. */
export async function limit(c: AuthContext, action: string, reservations: Reservation[]): Promise<void> {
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
async function admitMailRequest(c: AuthContext, action: 'register' | 'magic_link' | 'recovery', token: string): Promise<void> {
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

/**
 * C2: remember that this browser asked for a proof for this address, before any eligibility check
 * (so the record reveals nothing about accounts). Only a keyed digest is stored. Best effort: a
 * failed record only disables later recovery for this request.
 */
async function recordRequest(rt: IdentityRuntime, log: Logger, purpose: 'signup' | 'login', email: string, bindingHash: string, now: Date) {
  try {
    const ttlMs = purpose === 'signup' ? rt.proofs.signupTtlMs : rt.proofs.loginTtlMs;
    const statement = await proofRequestStatement(rt.db, rt.keys.authToken, { purpose, email, bindingHash, ttlMs }, now);
    if (statement) await statement.run();
  } catch {
    log.warn('auth.request_unrecorded', { purpose });
  }
}

// Charge the shared mail budget only if the proof, its delivery record and issue event commit.
// Collisions and ineligible recipients cannot drain another claimant's mail quota.
const mailWrites = (rt: IdentityRuntime, email: string, now: Date, userId: string | null, template: ProofTemplate) => async (tokenId: string) => {
  const reservations = [
    ...rt.limits.emailTarget.map((l) => rule('email_target', email, l)),
    ...routineReservations(rt.limits, 'ordinary'),
  ];
  return [
    ...await reservationStatements(rt.db, rt.keys.rateLimit, { environment: rt.environment, action: 'auth.mail', reservations }, now),
    deliveryStatement(rt.db, { id: tokenId, template, mailClass: 'routine', userId }, now),
    securityEventStatement(rt.db, {
      event: 'auth_token.issued', outcome: 'success', method: 'email_link', userId, details: { purpose: userId ? 'login' : 'signup' },
    }, now),
  ];
};

/** One capture attempt for a committed proof, then its delivery record. Never retried. */
export async function sendProof(rt: IdentityRuntime, log: Logger, email: string, template: ProofTemplate, proof: { token: string; tokenId: string }, mailClass: MailClass) {
  const outcome = await deliver(rt.mailer, { to: email, template, link: proofLink(rt.origin, template, proof.token), idempotencyKey: proof.tokenId });
  await recordDelivery(rt.db, proof.tokenId, stateOfOutcome(outcome), rt.clock());
  log.info('auth.mail', { template, outcome, ...(mailClass === 'recovery' ? { recovery: true } : {}) });
}

/** Deferred work never throws into the runtime and never logs addresses or tokens. */
export function defer(rt: IdentityRuntime, log: Logger, task: string, work: () => Promise<void>) {
  rt.defer(() => work().catch(() => log.error('auth.deferred_failed', { task })));
}

async function signupIntent(rt: IdentityRuntime, log: Logger, email: string, bindingHash: string, now: Date) {
  // Eligibility only. Abandoned rows are released on final verification, never on request or reissue.
  if (!recipientAllowed(rt, email) || rt.clock().getTime() >= now.getTime() + rt.proofs.signupTtlMs) return;
  await recordRequest(rt, log, 'signup', email, bindingHash, now);
  const at = now.toISOString();
  // E1/OQ1: an onboarding row may get a new proof unless a live session still holds it. That
  // covers a stranded row with an adopted identity (resumed) and an expired one (restarted).
  if (await rt.db.prepare(`SELECT 1 AS n FROM users u WHERE u.email = ? AND (
    u.status <> 'onboarding'
    OR (u.onboarding_expires_at > ? AND EXISTS (SELECT 1 FROM sessions WHERE user_id = u.id
      AND revoked_at IS NULL AND idle_expires_at > ? AND absolute_expires_at > ?)))`).bind(email, at, at, at).first('n')) return;
  await settleStaleDeliveries(rt.db, now);
  const issued = await issueAuthToken(rt.db, rt.keys.authToken, {
    purpose: 'signup', targetEmail: email, bindingHash, ttlMs: rt.proofs.signupTtlMs, minReplaceMs: rt.proofs.resendMinMs,
    requiredWrites: mailWrites(rt, email, now, null, 'signup-verify'),
  }, now);
  if (!issued.ok) return;
  await sendProof(rt, log, email, 'signup-verify', issued, 'routine');
}

async function loginIntent(rt: IdentityRuntime, log: Logger, email: string, bindingHash: string, now: Date) {
  if (!recipientAllowed(rt, email) || rt.clock().getTime() >= now.getTime() + rt.proofs.loginTtlMs) return;
  await recordRequest(rt, log, 'login', email, bindingHash, now);
  const user = await rt.db
    .prepare("SELECT id, security_version AS securityVersion FROM users WHERE email = ? AND status = 'active' AND email_verified_at IS NOT NULL AND updated_at < ?")
    .bind(email, now.toISOString())
    .first<{ id: string; securityVersion: number }>();
  if (!user) return;
  await settleStaleDeliveries(rt.db, now);
  const issued = await issueAuthToken(rt.db, rt.keys.authToken, {
    purpose: 'login', userId: user.id, securityVersion: user.securityVersion, bindingHash, ttlMs: rt.proofs.loginTtlMs,
    minReplaceMs: rt.proofs.resendMinMs, requiredWrites: mailWrites(rt, email, now, user.id, 'magic-link'),
  }, now);
  if (!issued.ok) return;
  await sendProof(rt, log, email, 'magic-link', issued, 'routine');
}

/**
 * Bounded claimant recovery (deferred after the neutral 202). Consumes a live proof that another
 * browser requested and mails a fresh one, bound to this browser, to the same mailbox. Charged to
 * the recovery reserve only. Invalid, same-browser, expired or spent proofs do nothing, and so does
 * a presenter that did not enter this address and request a proof for it from this browser (C2).
 */
async function rebindIntent(rt: IdentityRuntime, log: Logger, purpose: 'signup' | 'login', token: string, claimed: string, bindingHash: string) {
  if (!rt.limits.recovery) return;
  const digest = await authTokenDigest(rt.keys.authToken, purpose, token);
  if (!digest) return;
  const row = await rt.db
    .prepare('SELECT t.user_id AS userId, t.target_email AS targetEmail, u.email AS userEmail FROM auth_tokens t LEFT JOIN users u ON u.id = t.user_id WHERE t.token_hash = ? AND t.purpose = ?')
    .bind(digest, purpose)
    .first<{ userId: string | null; targetEmail: string | null; userEmail: string | null }>();
  const email = purpose === 'signup' ? row?.targetEmail : row?.userEmail;
  if (!row || !email || !recipientAllowed(rt, email) || email !== claimed) return;
  const now = rt.clock();
  const reservations = recoveryReservations(rt.limits, email);
  const template: ProofTemplate = purpose === 'signup' ? 'signup-verify' : 'magic-link';
  await settleStaleDeliveries(rt.db, now);
  const result = await rebindAuthToken(rt.db, rt.keys.authToken, {
    purpose, token, bindingHash, email, ttlMs: purpose === 'signup' ? rt.proofs.signupTtlMs : rt.proofs.loginTtlMs,
    requiredWrites: async (op, tokenId) => [
      ...await reservationStatements(rt.db, rt.keys.rateLimit, { environment: rt.environment, action: 'auth.recovery_mail', reservations }, now),
      deliveryStatement(rt.db, { id: tokenId, template, mailClass: 'recovery', userId: row.userId }, now),
      securityEventStatement(rt.db, {
        event: 'auth_token.rebound', outcome: 'success', userId: row.userId, method: 'email_link', operationId: op.id,
        details: { purpose, reason: 'cross_browser' },
      }, now, op.id),
    ],
  }, now);
  if (!result.ok) {
    log.info('auth.rebind_rejected', { purpose, reason: result.reason === 'unavailable' ? 'unavailable' : 'invalid' });
    return;
  }
  await sendProof(rt, log, email, template, result, 'recovery');
}

/**
 * E1: the onboarding account a signup proof may resume instead of creating one. Only a row that
 * holds an adopted identity (others are replaced by releaseAbandonedSignupStatement), still inside its
 * deadline and with no live session. Nothing is attached or transferred.
 */
async function resumableAccount(db: D1Database, proofHash: string, now: Date): Promise<string | null> {
  const at = now.toISOString();
  return db
    .prepare(`SELECT u.id AS id FROM auth_tokens t JOIN users u ON u.email = t.target_email
      WHERE t.token_hash = ? AND t.purpose = 'signup' AND u.status = 'onboarding' AND u.onboarding_expires_at > ?
        AND EXISTS (SELECT 1 FROM oauth_identities WHERE user_id = u.id)
        AND NOT EXISTS (SELECT 1 FROM sessions WHERE user_id = u.id AND revoked_at IS NULL AND idle_expires_at > ? AND absolute_expires_at > ?)`)
    .bind(proofHash, at, at, at)
    .first<string>('id');
}

/** OQ5: enough for the claimant to recognise their own address, not to learn someone's. */
export function maskEmail(email: string): string {
  return email.slice(0, 1) + '***' + email.slice(email.indexOf('@'));
}

interface UserRow {
  displayName: string | null;
  emailVerifiedAt: string | null;
  onboardingExpiresAt: string | null;
}

/** Minimal server state: no account existence, ids, addresses or tokens. */
async function sessionView(rt: IdentityRuntime, session: SessionContext | null, csrf: string, now: Date, pending: OpenDeletion | null = null, providerEnabled: (rt: IdentityRuntime, provider: OAuthProvider) => boolean = oauthProviderEnabled) {
  const methods = {
    signup: rt.features.signup, magicLink: rt.features.magicLink, google: providerEnabled(rt, 'google'),
    discord: providerEnabled(rt, 'discord'), password: false, passkey: false,
  };
  if (!session) return { state: 'anonymous', user: null, session: null, onboarding: null, allowedActions: ['session.read'], methods, csrf };
  const user = await rt.db
    .prepare('SELECT display_name AS displayName, email_verified_at AS emailVerifiedAt, onboarding_expires_at AS onboardingExpiresAt FROM users WHERE id = ?')
    .bind(session.userId)
    .first<UserRow>();
  if (!user) throw unavailable();
  const context = { kind: session.kind, state: session.state, pendingDeletion: pending !== null };
  const canLink = rt.features.oauthLink && (methods.google || methods.discord) && hasRecentLinkProof(session, now);
  return {
    state: session.state,
    user: { displayName: user.displayName, emailVerified: user.emailVerifiedAt !== null },
    session: { kind: session.kind, method: session.method, idleExpiresAt: session.idleExpiresAt, absoluteExpiresAt: session.absoluteExpiresAt },
    onboarding: session.state === 'onboarding' ? { expiresAt: user.onboardingExpiresAt, documents: await currentConsentVersions(rt.db, now, rt.environment) } : null,
    allowedActions: ALL_ACTIONS.filter((a) => isActionAllowed(context, a) && (a !== 'customer.link_identity' || canLink)),
    methods,
    csrf,
    pendingDeletion: pending ? { requestedAt: pending.requestedAt, purgeAfter: pending.purgeAfter } : null,
  };
}

/** After a committed grant only: answer with the new state, CSRF and the host-only cookie. */
async function granted(c: AuthContext, token: string, extra: Record<string, unknown> = {}, providerEnabled: (rt: IdentityRuntime, provider: OAuthProvider) => boolean = oauthProviderEnabled) {
  const { rt } = c.var;
  const now = rt.clock();
  const session = await lookupSession(rt.db, token, now);
  if (!session) throw unavailable();
  const csrf = await createCsrfToken(rt.keys.csrf, 'session:' + session.sessionId);
  const pending = session.state === 'active' ? await openDeletionRequest(rt.db, session.userId) : null;
  const view = await sessionView(rt, session, csrf, now, pending, providerEnabled);
  return withCookies(c.json({ data: { ...view, ...extra } }, 200), [serializeIdentityCookie(SESSION_COOKIE, token)]);
}

function tokenFailure(c: AuthContext, purpose: 'signup' | 'login', reason: string): never {
  c.var.log.info('auth.token_rejected', { purpose, reason: reason === 'unavailable' ? 'unavailable' : 'invalid' });
  if (reason === 'unavailable') throw unavailable();
  throw new ApiError(400, 'invalid_or_expired_token', TOKEN_MESSAGE);
}

const feature = (name: 'signup' | 'magicLink' | 'oauthLink'): MiddlewareHandler<AuthEnv> => async (c, next) => {
  if (!c.var.rt.features[name]) throw notFound();
  await next();
};

/**
 * R7: exact Origin first, then (for session routes) a live session, then the X-CSRF-Token bound
 * to that context, then JSON-only bodies. Anonymous flows bind to the pre-auth browser cookie.
 */
export function csrf(kind: 'binding' | 'session'): MiddlewareHandler<AuthEnv> {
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

/**
 * R4: deny by default. Each restricted state may perform only its listed actions. Phase 4G: an
 * account in its deletion grace is restricted further (status, cancel, export, reauth, logout, logout-all).
 */
export const requireAction = (action: AuthAction): MiddlewareHandler<AuthEnv> => async (c, next) => {
  const { session, pendingDeletion } = c.var.auth;
  if (!session) throw unauthenticated();
  const base = { kind: session.kind, state: session.state };
  if (!isActionAllowed({ ...base, pendingDeletion: pendingDeletion !== null }, action)) {
    throw pendingDeletion && isActionAllowed(base, action) ? pendingDeletionDenied() : forbidden();
  }
  await next();
};

/** Shared isolation gate (development runtime only, else 404). */
export const runtimeGate = (factory: IdentityRuntimeFactory, resolve: RuntimeResolver = resolveRuntime): MiddlewareHandler<AuthEnv> => async (c, next) => {
  const rt = await resolve(factory, c.env, c.var.config, executionContext(c));
  if (!rt) throw notFound();
  c.set('rt', rt);
  await next();
};

/** Bound actual bytes even when the declared size is missing or inconsistent. */
export async function boundRequestBody(c: AuthContext): Promise<void> {
  const request = c.req.raw;
  if (!request.body) return;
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

/**
 * Authoritative session state (primary D1 read, no cache). `readPath` requests get the strict
 * same-origin read check and the sliding idle refresh.
 */
export async function loadRequestAuth(c: AuthContext, readPath: boolean): Promise<void> {
  const rt = c.var.rt;
  const now = rt.clock();
  const header = c.req.header('Cookie');
  const sessionToken = readIdentityCookie(header, SESSION_COOKIE);
  const bindingToken = readIdentityCookie(header, BINDING_COOKIE);
  let session = sessionToken ? await lookupSession(rt.db, sessionToken, now) : null;
  if (readPath) {
    const origin = c.req.header('Origin');
    const site = c.req.header('Sec-Fetch-Site');
    if (new URL(c.req.url).origin !== rt.origin || (origin !== undefined && origin !== rt.origin)
      || (site !== undefined && site !== 'same-origin')) throw csrfFailed();
    if (session && c.req.method === 'GET' && now.getTime() - Date.parse(session.lastSeenAt) >= SESSION_POLICY.touchIntervalMs) {
      await touchSession(rt.db, session, now);
      session = await lookupSession(rt.db, sessionToken, now);
    }
  }
  const pendingDeletion = session?.state === 'active' ? await openDeletionRequest(rt.db, session.userId) : null;
  c.set('auth', {
    now, session, sessionToken: session ? sessionToken : null, staleSession: sessionToken !== null && !session,
    bindingToken, bindingHash: bindingToken ? await tokenDigest(bindingToken) : null, pendingDeletion,
  });
}

export function identityRoutes(factory: IdentityRuntimeFactory, resolve?: RuntimeResolver, providerEnabled: (rt: IdentityRuntime, provider: OAuthProvider) => boolean = oauthProviderEnabled): Hono<AuthEnv> {
  const r = new Hono<AuthEnv>();

  // Environment isolation: only a development runtime whose origin equals SITE_ORIGIN, else 404.
  r.use('*', runtimeGate(factory, resolve));

  // Bound actual bytes even when the declared size is missing or inconsistent.
  r.use('*', async (c, next) => {
    const request = c.req.raw;
    if (request.method !== 'POST' && !(c.req.path === '/api/v2/auth/session' && ['GET', 'HEAD'].includes(request.method))) throw notFound();
    if (new URL(request.url).search) throw new ApiError(400, 'bad_request', 'Unexpected query');
    if (request.method === 'POST' && checkRequestOrigin(request, c.var.rt.origin)) throw csrfFailed();
    await boundRequestBody(c);
    await next();
  });

  // Authoritative session state on every request (primary D1 read, no cache), sliding idle.
  r.use('*', async (c, next) => {
    await loadRequestAuth(c, c.req.path === '/api/v2/auth/session');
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
    return withCookies(c.json({ data: await sessionView(rt, auth.session, csrfToken, auth.now, auth.pendingDeletion, providerEnabled) }, 200), cookies);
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
  r.post('/verify-email', feature('signup'), csrf('binding'), validJson(verifyRequest), async (c) => {
    const { rt, auth } = c.var;
    const { token, adoptProvider } = c.req.valid('json');
    await limit(c, 'auth.verify', publicAttempt(c));
    const now = rt.clock();
    const signupHash = await authTokenDigest(rt.keys.authToken, 'signup', token);
    const resumeId = signupHash ? await resumableAccount(rt.db, signupHash, now) : null;
    const userId = resumeId ?? crypto.randomUUID();
    // R1: a provider identity waiting in THIS browser is adopted only by this browser's own mailbox
    // proof (never a rebound one, C1) and only when the claimant explicitly selected that provider
    // in this request (C3). Otherwise verification continues email-only (adoptedProvider: null).
    const proofHash = rt.oauth && adoptProvider && !resumeId ? signupHash : null;
    const identity = auth.bindingHash && proofHash ? await findPendingSignup(rt.db, auth.bindingHash, proofHash, now) : null;
    const adopt = identity && identity.provider === adoptProvider && providerEnabled(rt, identity.provider) ? identity : null;
    const pending = await newSessionStatement(rt.db, { userId, kind: 'customer', state: 'onboarding', method: 'email_link', securityVersion: 1, proofAt: now }, now);
    const result = await consumeAuthToken(rt.db, rt.keys.authToken, {
      purpose: 'signup', token, bindingHash: auth.bindingHash,
      cleanup: (op) => (resumeId ? [] : [releaseAbandonedSignupStatement(rt.db, op, now)]),
      effects: (op) => [
        resumeId
          ? resumeOnboardingStatement(rt.db, op, resumeId, now)
          : createUserFromClaimedSignupStatement(rt.db, op, userId, now),
        ...(resumeId ? [securityEventStatement(rt.db, { event: 'onboarding.resumed', outcome: 'success', userId, method: 'email_link', operationId: op.id }, now, op.id)] : []),
        ...(adopt ? [
          ...adoptPendingStatements(rt.db, { transactionId: adopt.id, userId, provider: adopt.provider, subject: adopt.subject }, now),
          securityEventStatement(rt.db, { event: 'oauth.identity_adopted', outcome: 'success', userId, method: adopt.provider, operationId: op.id, details: { provider: adopt.provider, selection: 'explicit' } }, now, op.id),
        ] : []),
        pending.statement,
        securityEventStatement(rt.db, { event: 'auth_token.consumed', outcome: 'success', userId, method: 'email_link', operationId: op.id, details: { purpose: 'signup' } }, now, op.id),
        securityEventStatement(rt.db, { event: 'session.issued', outcome: 'success', userId, method: 'email_link', operationId: op.id, details: { kind: 'customer', state: 'onboarding' } }, now, op.id),
      ],
    }, now);
    if (!result.ok) tokenFailure(c, 'signup', result.reason);
    return granted(c, pending.token, { adoptedProvider: adopt?.provider ?? null }, providerEnabled);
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
    defer(rt, c.var.log, 'notice', () => sendNotice(rt, c.var.log, { template: 'new-sign-in', userId, method: 'email_link' }));
    return granted(c, grant.token, { next: safeReturnTo(body.returnTo) }, providerEnabled);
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
    const current = await currentConsentVersions(rt.db, now, rt.environment);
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
    return granted(c, rotated.token, {}, providerEnabled);
  });

  // Phase 4E: start an OAuth round trip. Exact Origin + binding CSRF POST, JSON answer with the
  // authorization URL (the page navigates there). Nothing reaches a provider from the server here.
  const oauthStart = async (c: AuthContext, intent: 'login' | 'link') => {
    const { rt, auth } = c.var;
    const provider = c.req.param('provider') as OAuthProvider | undefined;
    if (!provider || !(OAUTH_PROVIDERS as readonly string[]).includes(provider) || !providerEnabled(rt, provider)) throw notFound();
    if (intent === 'link' && !rt.features.oauthLink) throw notFound();
    const body = (c.req as unknown as { valid(target: 'json'): z.infer<typeof oauthStartRequest> }).valid('json');
    await limit(c, 'auth.oauth_start', oauthReservations(sourceOf(c), rt.limits.oauth!.start));
    if (!auth.bindingHash) throw csrfFailed();
    const now = rt.clock();
    const session = intent === 'link' ? auth.session! : null;
    if (session && !hasRecentLinkProof(session, now)) throw reauthRequired();
    const started = await startTransaction({
      provider, intent, clientId: rt.oauth!.clients[provider]!.clientId, origin: rt.origin, redirectUri: rt.origin + '/auth/' + provider + '/callback',
      bindingHash: auth.bindingHash, sessionId: session?.sessionId ?? null, returnTo: body.returnTo ?? '/account', now: now.getTime(),
    });
    const { statements } = await newTransactionStatements(rt.db, rt.keys.oauthSeal, started.transaction,
      { codeVerifier: started.codeVerifier, nonce: started.nonce }, session?.userId ?? null);
    try {
      const results = await rt.db.batch(statements);
      if (results.at(-1)?.meta.changes !== 1) throw unavailable();
    } catch (error) {
      if (error instanceof ApiError) throw error;
      const { code } = classifyDbError(error);
      c.var.log.warn('auth.oauth_start_rejected', { provider, intent, reason: code === 'oauth_transaction_invalid' ? 'stale_proof' : 'unavailable' });
      if (intent === 'link' && code === 'oauth_transaction_invalid') throw reauthRequired();
      throw unavailable();
    }
    c.var.log.info('auth.oauth_started', { provider, intent });
    return c.json({ data: { authorizationUrl: started.authorizationUrl.toString() } }, 200);
  };

  r.post('/oauth/:provider/start', csrf('binding'), validJson(oauthStartRequest), (c) => oauthStart(c, 'login'));
  r.post('/oauth/:provider/link', feature('oauthLink'), csrf('session'), requireAction('customer.link_identity'), validJson(oauthStartRequest), (c) => oauthStart(c, 'link'));

  // Bounded claimant recovery: a proof requested by another browser, presented by the mailbox
  // holder, becomes a fresh proof for this browser mailed to the same address. Neutral 202 after admission.
  r.post('/proof/rebind', csrf('binding'), validJson(rebindRequest), async (c) => {
    const { rt, auth, log } = c.var;
    const body = c.req.valid('json');
    if (!rt.features[body.purpose === 'signup' ? 'signup' : 'magicLink'] || !rt.limits.recovery?.target.length || !rt.limits.recovery.global.length) throw notFound();
    const email = normalizeEmail(body.email);
    if (!email) throw new ApiError(422, 'validation_failed', MESSAGES.validation, { email: 'Enter a valid email address' });
    await admitMailRequest(c, 'recovery', body.turnstileToken);
    defer(rt, log, 'rebind', () => rebindIntent(rt, log, body.purpose, body.token, email, auth.bindingHash!));
    return c.json({ data: { status: 'check_email' } }, 202);
  });

  // OQ5 / C4: what a confirmation page may show before the deliberate POST. Never consumes and
  // answers only the browser the proof is bound to; every other case looks the same.
  // Discloses data to a token holder: flagged for independent review before any exposure.
  r.post('/proof/inspect', csrf('binding'), validJson(inspectRequest), async (c) => {
    const { rt, auth } = c.var;
    const { token, purpose } = c.req.valid('json');
    if (!rt.features[purpose === 'signup' ? 'signup' : 'magicLink']) throw notFound();
    await limit(c, 'auth.inspect', publicAttempt(c));
    const now = rt.clock();
    const at = now.toISOString();
    const digest = await authTokenDigest(rt.keys.authToken, purpose, token);
    const email = digest && auth.bindingHash
      ? await rt.db.prepare(`SELECT COALESCE(t.target_email, u.email) AS email FROM auth_tokens t LEFT JOIN users u ON u.id = t.user_id
          WHERE t.token_hash = ? AND t.purpose = ? AND t.binding_hash = ? AND t.consumed_at IS NULL AND t.superseded_at IS NULL
            AND t.created_at <= ? AND t.expires_at > ?
            AND (t.user_id IS NULL OR (u.status = 'active' AND u.security_version = t.security_version))`)
        .bind(digest, purpose, auth.bindingHash, at, at).first<string>('email')
      : null;
    if (!email) return c.json({ data: { usableHere: false } }, 200);
    const pending = purpose === 'signup' && rt.oauth && !(await resumableAccount(rt.db, digest!, now))
      ? await findPendingSignup(rt.db, auth.bindingHash!, digest!, now)
      : null;
    const providerOffered = pending && providerEnabled(rt, pending.provider) ? pending.provider : null;
    return c.json({ data: { usableHere: true, maskedEmail: maskEmail(email), providerOffered } }, 200);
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

  // Revoke every session and outstanding proof of the bearer's own account (full sessions only,
  // including the restricted deletion grace: 4G review decision, risk-reducing only).
  r.post('/logout-all', csrf('session'), requireAction('session.logout_all'), logoutBody(true), async (c) => {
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

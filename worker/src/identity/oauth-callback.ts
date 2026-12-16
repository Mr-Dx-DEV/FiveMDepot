import { Hono, type Context } from 'hono';
import type { AppEnv } from '../app';
import { checkOAuthCallback, decideProviderSignIn, type OAuthProvider, type ProviderIdentity } from '../domain/oauth';
import { runGuarded } from '../lib/atomic-guard';
import { sha256Hex, tokenDigest } from '../lib/identity-crypto';
import { exchangeAuthorizationCode } from '../lib/oauth-provider';
import {
  claimTransaction, completeTransactionStatement, createIdentityStatement, findTransaction, OAUTH_PENDING_SIGNUP_MAX_MS, oauthSealStatement,
  transactionView, type TransactionOutcome, type TransactionRow,
} from '../lib/oauth-store';
import { reserve, sourceSubject } from '../lib/rate-limit';
import { securityEventStatement } from '../lib/security-events';
import { BINDING_COOKIE, readIdentityCookie, serializeIdentityCookie, SESSION_COOKIE } from '../lib/session-cookie';
import { lookupSession, newSessionStatement, type SessionContext } from '../lib/session-store';
import { executionContext, hasRecentLinkProof, OAUTH_PROVIDERS, oauthProviderEnabled, oauthReservations, resolveRuntime, type RuntimeResolver } from './routes';
import type { IdentityRuntime, IdentityRuntimeFactory } from './runtime';
import { sendNotice } from './notices';

// Phase 4E OAuth redirect endpoint: GET /auth/{google|discord}/callback (local, synthetic,
// disabled by default). A separate router because the provider redirects a top-level browser
// navigation here: no Origin or CSRF header exists, so the request is authenticated by the
// single-use state (digest lookup), the __Host- browser binding cookie, the provider, the
// session (link) and the lifetime, all checked BEFORE the transaction is claimed. The claim
// clears the sealed PKCE verifier and nonce, so a code or state can never be exchanged twice.
// Every outcome is a 303 to a fixed internal path; provider text never reaches the page or logs.

type CallbackEnv = { Bindings: AppEnv['Bindings']; Variables: AppEnv['Variables'] & { rt: IdentityRuntime } };
type CallbackContext = Context<CallbackEnv>;

const MAX_URL = 4096;
const STATE = /^[A-Za-z0-9_-]{43}$/;

/** Bounded, public error slugs for /auth?error=… (never provider text). */
export type CallbackError =
  | 'cancelled' | 'invalid_request' | 'expired' | 'try_again' | 'account_exists' | 'identity_in_use' | 'already_linked'
  | 'account_unavailable' | 'signup_disabled' | 'reauthenticate' | 'rate_limited';

function redirect(location: string, cookies: readonly string[] = []): Response {
  const headers = new Headers({ Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 303, headers });
}

const failure = (code: CallbackError) => redirect('/auth?error=' + code);

function securityEvent(rt: IdentityRuntime, event: 'oauth.rejected' | 'oauth.failed', provider: OAuthProvider, reason: string, now: Date) {
  // Best effort, outside any batch: failure records never block the user-facing answer.
  return securityEventStatement(rt.db, { event, outcome: 'failure', method: provider, details: { provider, reason } }, now)
    .run().then(() => undefined, () => undefined);
}

export function oauthCallbackRoutes(factory: IdentityRuntimeFactory, resolve: RuntimeResolver = resolveRuntime, providerEnabled = oauthProviderEnabled): Hono<CallbackEnv> {
  const r = new Hono<CallbackEnv>();

  r.get('/:provider/callback', async (c) => {
    const rt = await resolve(factory, c.env, c.var.config, executionContext(c));
    const provider = c.req.param('provider') as OAuthProvider;
    if (!rt || !(OAUTH_PROVIDERS as readonly string[]).includes(provider) || !providerEnabled(rt, provider)) return c.notFound();
    c.set('rt', rt);
    try {
      return await handleCallback(c, rt, provider);
    } catch {
      // A storage failure can be indeterminate. Never repeat an exchange or a write.
      c.var.log.warn('auth.oauth_callback_failed', { provider, reason: 'unavailable' });
      return failure('try_again');
    }
  });
  return r;
}

async function handleCallback(c: CallbackContext, rt: IdentityRuntime, provider: OAuthProvider): Promise<Response> {
  const log = c.var.log;
  const url = new URL(c.req.url);
  if (url.origin !== rt.origin || c.req.url.length > MAX_URL) return failure('invalid_request');
  const now = rt.clock();
  const source = sourceSubject(c.req.header('CF-Connecting-IP'));
  if (!source) return failure('try_again');
  const admitted = await reserve(rt.db, rt.keys.rateLimit, {
    environment: rt.environment, action: 'auth.oauth_callback', reservations: oauthReservations(source, rt.limits.oauth!.callback),
  }, now);
  if (!admitted.admitted) {
    log.warn('auth.limited', { action: 'auth.oauth_callback', reason: admitted.reason });
    return failure(admitted.reason === 'limited' ? 'rate_limited' : 'try_again');
  }

  const params = url.searchParams;
  const states = params.getAll('state');
  const state = states.length === 1 && STATE.test(states[0]!) ? states[0]! : null;
  const stateHash = state ? await sha256Hex(state) : null;
  const row = stateHash ? await findTransaction(rt.db, stateHash) : null;
  const header = c.req.header('Cookie');
  const bindingToken = readIdentityCookie(header, BINDING_COOKIE);
  const bindingHash = bindingToken ? await tokenDigest(bindingToken) : null;
  const sessionToken = readIdentityCookie(header, SESSION_COOKIE);
  const session = sessionToken ? await lookupSession(rt.db, sessionToken, now) : null;

  // All binding checks happen before the claim: a forged or cross-browser callback cannot burn
  // the victim's transaction, and nothing is exchanged for it.
  const checked = await checkOAuthCallback(row ? transactionView(row) : null, {
    provider, params, stateHash, bindingHash, sessionId: session?.sessionId ?? null, now: now.getTime(),
  });
  if (!checked.ok && checked.reason !== 'cancelled' && checked.reason !== 'provider_error') {
    log.info('auth.oauth_callback_rejected', { provider, reason: checked.reason });
    await securityEvent(rt, 'oauth.rejected', provider, 'invalid', now);
    if (checked.reason === 'expired') return failure('expired');
    return failure('invalid_request');
  }
  // Both configured clients require the response issuer, including on cancellation.
  // Keep the existing retry response for a code with missing Google issuer.
  if (!params.has('iss')) return failure(checked.ok ? 'try_again' : 'invalid_request');
  const tx = row!;
  const claim = await claimTransaction(rt.db, rt.keys.oauthSeal, tx, { bindingHash: bindingHash!, sessionId: session?.sessionId ?? null }, now);
  if (!claim.ok) {
    log.info('auth.oauth_callback_rejected', { provider, reason: claim.reason });
    // 'unsealed': claimed but the sealed secrets did not open; the row stays claimed and expires.
    return failure(claim.reason === 'replayed' ? 'invalid_request' : 'try_again');
  }

  if (!checked.ok) {
    const cancelled = checked.reason === 'cancelled';
    const result = await finish(rt, tx, claim, cancelled ? 'rejected' : 'failed', now,
      { reason: cancelled ? 'cancelled' : 'exchange_failed' });
    return failure(cancelled && result.ok ? 'cancelled' : 'try_again');
  }

  const client = rt.oauth!.clients[provider]!;
  const exchanged = await exchangeAuthorizationCode({
    provider, client: { ...client, redirectUri: tx.redirectUri }, transport: rt.oauth!.transport, callback: params, state: state!,
    codeVerifier: claim.codeVerifier, nonce: claim.nonce, now: rt.clock().getTime(),
  });
  if (!exchanged.ok) {
    log.warn('auth.oauth_exchange_failed', { provider, reason: exchanged.reason });
    await finish(rt, tx, claim, 'failed', rt.clock(), { reason: exchanged.reason === 'signature' ? 'signature' : exchanged.reason === 'cancelled' ? 'cancelled' : exchanged.reason === 'invalid_id_token' || exchanged.reason === 'claims' ? 'invalid_id_token' : exchanged.reason === 'profile_failed' ? 'profile_failed' : 'exchange_failed' });
    return failure(exchanged.reason === 'cancelled' ? 'cancelled' : 'try_again');
  }
  return resolveIdentity(c, rt, tx, claim, exchanged.identity, session);
}

type Claimed = { claimOp: string; claimedAt: string };

/** Terminal outcome without a grant ('rejected' or 'failed'). Best effort; expiry purges leftovers. */
async function finish(rt: IdentityRuntime, tx: TransactionRow, claim: Claimed, outcome: 'rejected' | 'failed', now: Date, details: { reason: string } = { reason: 'unsealed' }) {
  const opId = crypto.randomUUID();
  return runGuarded(rt.db, [
    completeTransactionStatement(rt.db, { id: tx.id, claimOp: claim.claimOp, opId, outcome }, now),
    securityEventStatement(rt.db, {
      event: outcome === 'rejected' ? 'oauth.rejected' : 'oauth.failed', outcome: 'failure', method: tx.provider, operationId: opId,
      details: { provider: tx.provider, intent: tx.intent, reason: details.reason },
    }, now),
    oauthSealStatement(rt.db, { opId, kind: 'complete', actorUserId: null }, now),
  ]);
}

async function resolveIdentity(
  c: CallbackContext, rt: IdentityRuntime, tx: TransactionRow, claim: Claimed, identity: ProviderIdentity,
  session: SessionContext | null,
): Promise<Response> {
  const log = c.var.log;
  const now = rt.clock();
  if (identity.provider !== tx.provider) return failure('invalid_request');
  const owner = await rt.db
    .prepare(`SELECT i.id AS identityId, u.id AS userId, u.status AS status, u.email_verified_at AS verifiedAt, u.security_version AS securityVersion
              FROM oauth_identities i JOIN users u ON u.id = i.user_id WHERE i.provider = ? AND i.provider_subject = ?`)
    .bind(identity.provider, identity.subject)
    .first<{ identityId: string; userId: string; status: string; verifiedAt: string | null; securityVersion: number }>();
  // A provider address is only a collision signal, and only when the provider says it is verified.
  const emailOwner = !owner && identity.emailVerified && identity.email
    ? (await rt.db.prepare('SELECT id FROM users WHERE email = ?').bind(identity.email).first<{ id: string }>())?.id ?? null
    : null;
  const decision = decideProviderSignIn({ intent: tx.intent, identityOwner: owner?.userId ?? null, emailOwner, sessionUserId: tx.intent === 'link' ? session?.userId ?? null : null });

  const reject = async (code: CallbackError, reason: string) => {
    await finish(rt, tx, claim, 'rejected', now, { reason });
    log.info('auth.oauth_rejected', { provider: tx.provider, intent: tx.intent, reason });
    return failure(code);
  };
  const opId = crypto.randomUUID();
  const completed = (outcome: TransactionOutcome, extra: { identityId?: string; providerSubject?: string; pendingExpiresAt?: Date } = {}) =>
    completeTransactionStatement(rt.db, { id: tx.id, claimOp: claim.claimOp, opId, outcome, ...extra }, now);

  switch (decision.action) {
    case 'sign_in': {
      if (!owner || owner.status !== 'active' || !owner.verifiedAt) return reject('account_unavailable', 'account_unavailable');
      const grant = await newSessionStatement(rt.db, {
        userId: owner.userId, kind: 'customer', state: 'active', method: tx.provider, securityVersion: owner.securityVersion, proofAt: now,
      }, now);
      const result = await runGuarded(rt.db, [
        completed('signed_in', { identityId: owner.identityId }),
        grant.statement,
        securityEventStatement(rt.db, { event: 'oauth.signed_in', outcome: 'success', userId: owner.userId, method: tx.provider, operationId: opId, details: { provider: tx.provider } }, now),
        securityEventStatement(rt.db, { event: 'session.issued', outcome: 'success', userId: owner.userId, method: tx.provider, operationId: opId, details: { kind: 'customer', state: 'active' } }, now),
        oauthSealStatement(rt.db, { opId, kind: 'complete', actorUserId: owner.userId }, now),
      ]);
      if (!result.ok) {
        log.warn('auth.oauth_grant_failed', { provider: tx.provider, reason: result.reason });
        return failure('try_again');
      }
      log.info('auth.oauth_signed_in', { provider: tx.provider });
      rt.defer(() => sendNotice(rt, log, { template: 'new-sign-in', userId: owner.userId, method: tx.provider })
        .catch(() => log.error('auth.deferred_failed', { task: 'notice' })));
      // Fresh session token from this batch only (no fixation: login callbacks refuse any live session).
      return redirect(tx.returnTo, [serializeIdentityCookie(SESSION_COOKIE, grant.token)]);
    }
    case 'start_onboarding': {
      if (!rt.features.signup) return reject('signup_disabled', 'signup_disabled');
      const pendingExpiresAt = new Date(now.getTime() + Math.min(OAUTH_PENDING_SIGNUP_MAX_MS, rt.proofs.signupTtlMs));
      const result = await runGuarded(rt.db, [
        completed('pending_signup', { providerSubject: identity.subject, pendingExpiresAt }),
        securityEventStatement(rt.db, { event: 'oauth.signup_pending', outcome: 'info', method: tx.provider, operationId: opId, details: { provider: tx.provider } }, now),
        oauthSealStatement(rt.db, { opId, kind: 'complete', actorUserId: null }, now),
      ]);
      if (!result.ok) return failure('try_again');
      // No account, session or identity yet: the mailbox proof in this browser adopts it (R1).
      return redirect('/auth?step=verify_email');
    }
    case 'link': {
      if (!rt.features.oauthLink) return reject('invalid_request', 'invalid');
      if (!hasRecentLinkProof(session, now)) return reject('reauthenticate', 'stale_proof');
      const identityId = crypto.randomUUID();
      const result = await runGuarded(rt.db, [
        completed('linked', { identityId, providerSubject: identity.subject }),
        createIdentityStatement(rt.db, { identityId, opId, userId: decision.userId, provider: tx.provider, subject: identity.subject }, now),
        securityEventStatement(rt.db, { event: 'oauth.linked', outcome: 'success', userId: decision.userId, method: tx.provider, operationId: opId, details: { provider: tx.provider } }, now),
        oauthSealStatement(rt.db, { opId, kind: 'complete', actorUserId: decision.userId }, now),
      ]);
      if (!result.ok) {
        log.warn('auth.oauth_link_failed', { provider: tx.provider, reason: result.reason });
        // Same provider already linked to this account, or a concurrent link won the race.
        return reject(result.reason === 'conflict' ? 'already_linked' : 'try_again', result.reason === 'conflict' ? 'already_linked' : 'invalid');
      }
      log.info('auth.oauth_linked', { provider: tx.provider });
      return redirect(tx.returnTo);
    }
    case 'reject': {
      const map = {
        account_exists_sign_in_first: ['account_exists', 'account_exists'],
        identity_in_use: ['identity_in_use', 'identity_in_use'],
        already_linked: ['already_linked', 'already_linked'],
        unauthenticated: ['reauthenticate', 'invalid'],
      } as const;
      const [code, reason] = map[decision.code];
      return reject(code, reason);
    }
  }
}

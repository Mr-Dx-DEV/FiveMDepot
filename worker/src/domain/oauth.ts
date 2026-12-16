import { normalizeEmail } from './email-address';
import { decodeToken, sha256Hex } from '../lib/identity-crypto';

// R5 shared OAuth foundations (Phase 4D, pure, no I/O). Provider traffic, the
// oauth_transactions table and the /auth/{provider}/start|callback routes belong to 4E.
// This module decides whether a callback belongs to the transaction this browser started, whether
// provider claims are acceptable, and what an identity may do. It never links by email.
// ID token signature, JWKS and token exchange stay with the reviewed library (oauth4webapi, 4E):
// claims reaching validateGoogleClaims must come from a signature-verified ID token.

export type OAuthProvider = 'google' | 'discord';
export type OAuthIntent = 'login' | 'link';

export const OAUTH_TRANSACTION_TTL_MS = 10 * 60_000;
export const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'] as const;
export const DISCORD_ISSUER = 'https://discord.com';

/** Server-side record of one authorization request (4E persists it; 4D keeps it in memory). */
export interface OAuthTransaction {
  provider: OAuthProvider;
  intent: OAuthIntent;
  /** SHA-256 of the state value. The raw state travels only in the provider round trip. */
  stateHash: string;
  /** SHA-256 of the initiating browser's binding cookie. */
  bindingHash: string;
  /** The signed-in session for link intents; null for login. */
  sessionId: string | null;
  redirectUri: string;
  returnTo: string;
  nonceHash: string | null;
  createdAt: number;
  expiresAt: number;
  consumed: boolean;
}

export type CallbackFailure =
  | 'ambiguous' | 'cancelled' | 'provider_error' | 'malformed' | 'provider_mismatch' | 'state_mismatch' | 'binding_mismatch'
  | 'session_mismatch' | 'replayed' | 'expired' | 'issuer_mismatch';

const CODE = /^[\x21-\x7e]{1,2048}$/;
const SINGLE = ['state', 'code', 'iss', 'error', 'error_description', 'error_uri', 'scope', 'authuser', 'prompt', 'hd'];

/**
 * Checks a callback against its stored transaction before any code exchange. `stateHash` is the
 * digest of the presented state; the caller found `tx` by that digest. Repeated parameters, a
 * different browser, provider, session or issuer, a consumed or expired transaction all fail.
 */
export async function checkOAuthCallback(
  tx: OAuthTransaction | null,
  input: { provider: OAuthProvider; params: URLSearchParams; stateHash: string | null; bindingHash: string | null; sessionId: string | null; now: number },
): Promise<{ ok: true; code: string } | { ok: false; reason: CallbackFailure }> {
  // Snapshot before awaiting Web Crypto. The lookup digest alone is not callback evidence.
  const params = new URLSearchParams(input.params);
  for (const name of SINGLE) if (params.getAll(name).length > 1) return { ok: false, reason: 'ambiguous' };
  const code = params.get('code');
  if (!tx || !input.stateHash || tx.stateHash !== input.stateHash) return { ok: false, reason: 'state_mismatch' };
  const state = params.get('state');
  if (!state || !decodeToken(state) || await sha256Hex(state) !== tx.stateHash) return { ok: false, reason: 'state_mismatch' };
  if (tx.provider !== input.provider) return { ok: false, reason: 'provider_mismatch' };
  if (!input.bindingHash || tx.bindingHash !== input.bindingHash) return { ok: false, reason: 'binding_mismatch' };
  if (tx.consumed) return { ok: false, reason: 'replayed' };
  if (![input.now, tx.createdAt, tx.expiresAt].every(Number.isSafeInteger)
      || tx.expiresAt - tx.createdAt > OAUTH_TRANSACTION_TTL_MS || input.now >= tx.expiresAt || input.now < tx.createdAt) return { ok: false, reason: 'expired' };
  if (tx.intent === 'login' && (tx.sessionId !== null || input.sessionId !== null)) return { ok: false, reason: 'session_mismatch' };
  if (tx.intent === 'link' && (!tx.sessionId || tx.sessionId !== input.sessionId)) return { ok: false, reason: 'session_mismatch' };
  // RFC 9207: an issuer in the response must be the expected one; Discord must send it.
  const iss = params.get('iss');
  if (tx.provider === 'discord' && iss !== DISCORD_ISSUER) return { ok: false, reason: 'issuer_mismatch' };
  if (tx.provider === 'google' && iss !== null && iss !== GOOGLE_ISSUERS[0]) return { ok: false, reason: 'issuer_mismatch' };
  const error = params.get('error');
  if (error !== null) {
    if (code !== null || !/^[a-zA-Z0-9_.-]{1,128}$/.test(error)) return { ok: false, reason: 'malformed' };
    return { ok: false, reason: error === 'access_denied' ? 'cancelled' : 'provider_error' };
  }
  if (params.has('error_description') || params.has('error_uri')) return { ok: false, reason: 'malformed' };
  if (!code || !CODE.test(code)) return { ok: false, reason: 'malformed' };
  return { ok: true, code };
}

export interface ProviderIdentity {
  provider: OAuthProvider;
  /** Immutable provider subject (Google `sub`, Discord user `id`). The only link key. */
  subject: string;
  /** Normalised by the caller before any use; informational only, never a link key. */
  email: string | null;
  emailVerified: boolean;
}

export type ClaimFailure = 'issuer' | 'audience' | 'authorized_party' | 'expired' | 'not_yet_valid' | 'nonce' | 'subject' | 'shape';

const SUBJECT = /^[\x21-\x7e]{1,255}$/;
const SKEW_S = 60;

/** Google ID token claims after signature verification (OpenID Connect Core §3.1.3.7). */
export function validateGoogleClaims(
  claims: unknown,
  expected: { clientId: string; nonce: string; now: number },
): { ok: true; identity: ProviderIdentity } | { ok: false; reason: ClaimFailure } {
  if (typeof claims !== 'object' || claims === null || Array.isArray(claims)) return { ok: false, reason: 'shape' };
  const c = claims as Record<string, unknown>;
  if (typeof c.iss !== 'string' || !(GOOGLE_ISSUERS as readonly string[]).includes(c.iss)) return { ok: false, reason: 'issuer' };
  const aud = typeof c.aud === 'string' ? [c.aud] : Array.isArray(c.aud) && c.aud.every((a) => typeof a === 'string') ? (c.aud as string[]) : null;
  if (!aud || !aud.includes(expected.clientId)) return { ok: false, reason: 'audience' };
  if ((aud.length > 1 || c.azp !== undefined) && c.azp !== expected.clientId) return { ok: false, reason: 'authorized_party' };
  if (!expected.clientId || !Number.isSafeInteger(expected.now)) return { ok: false, reason: 'shape' };
  const nowS = Math.floor(expected.now / 1000);
  if (typeof c.exp !== 'number' || !Number.isFinite(c.exp) || c.exp <= nowS) return { ok: false, reason: 'expired' };
  if (typeof c.iat !== 'number' || !Number.isFinite(c.iat) || c.iat > nowS + SKEW_S) return { ok: false, reason: 'not_yet_valid' };
  if (c.iat >= c.exp || (c.nbf !== undefined && (typeof c.nbf !== 'number' || !Number.isFinite(c.nbf)
      || c.nbf > nowS + SKEW_S || c.nbf >= c.exp))) return { ok: false, reason: 'not_yet_valid' };
  if (typeof c.nonce !== 'string' || c.nonce.length === 0 || c.nonce !== expected.nonce) return { ok: false, reason: 'nonce' };
  if (typeof c.sub !== 'string' || !SUBJECT.test(c.sub)) return { ok: false, reason: 'subject' };
  const email = typeof c.email === 'string' ? normalizeEmail(c.email) : null;
  return { ok: true, identity: { provider: 'google', subject: c.sub, email, emailVerified: email !== null && c.email_verified === true } };
}

/** Discord `GET /users/@me` object (identify + email scopes). IDs are decimal strings. */
export function validateDiscordUser(user: unknown): { ok: true; identity: ProviderIdentity } | { ok: false; reason: ClaimFailure } {
  if (typeof user !== 'object' || user === null || Array.isArray(user)) return { ok: false, reason: 'shape' };
  const u = user as Record<string, unknown>;
  if (typeof u.id !== 'string' || !/^[1-9][0-9]{0,19}$/.test(u.id) || BigInt(u.id) > 18446744073709551615n) return { ok: false, reason: 'subject' };
  const email = typeof u.email === 'string' ? normalizeEmail(u.email) : null;
  return { ok: true, identity: { provider: 'discord', subject: u.id, email, emailVerified: email !== null && u.verified === true } };
}

export type SignInDecision =
  | { action: 'sign_in'; userId: string }
  | { action: 'start_onboarding'; requiresMailboxProof: true }
  | { action: 'link'; userId: string; requiresFreshProof: true }
  | { action: 'reject'; code: 'account_exists_sign_in_first' | 'identity_in_use' | 'already_linked' | 'unauthenticated' };

/**
 * Linking policy (R1, R5, H1). The provider subject is the only key. A matching address never
 * signs anyone in or links anything: it asks the person to sign in first and link explicitly.
 * A new identity starts restricted onboarding and still needs local mailbox proof.
 */
export function decideProviderSignIn(input: {
  intent: OAuthIntent;
  /** User already holding this provider + subject, if any. */
  identityOwner: string | null;
  /** User holding the same normalised address, if any (collision signal only). */
  emailOwner: string | null;
  /** Live full customer session for link intents. */
  sessionUserId: string | null;
}): SignInDecision {
  if (input.intent === 'login') {
    if (input.identityOwner) return { action: 'sign_in', userId: input.identityOwner };
    if (input.emailOwner) return { action: 'reject', code: 'account_exists_sign_in_first' };
    return { action: 'start_onboarding', requiresMailboxProof: true };
  }
  if (!input.sessionUserId) return { action: 'reject', code: 'unauthenticated' };
  if (input.identityOwner === input.sessionUserId) return { action: 'reject', code: 'already_linked' };
  if (input.identityOwner) return { action: 'reject', code: 'identity_in_use' };
  return { action: 'link', userId: input.sessionUserId, requiresFreshProof: true };
}

import { iso } from '../domain/identity-policy';
import type { OAuthIntent, OAuthProvider, OAuthTransaction } from '../domain/oauth';
import { openSecret, sealSecret } from './identity-crypto';

// Phase 4E OAuth transaction store (migration 0008). D1 keeps the state digest, the browser
// binding digest and an AES-256-GCM sealed blob with the PKCE verifier and nonce. The callback
// claims a row once (compare-and-set, secrets cleared) before the code exchange, then writes the
// single terminal outcome in one guarded batch sealed by oauth_operations. No provider tokens.

export const OAUTH_EXCHANGE_WINDOW_MS = 120_000;
/** Pending provider identity waits at most as long as a signup proof (OD-15: 30 minutes). */
export const OAUTH_PENDING_SIGNUP_MAX_MS = 30 * 60_000;

export interface TransactionRow {
  id: string;
  stateHash: string;
  provider: OAuthProvider;
  intent: OAuthIntent;
  bindingHash: string;
  userId: string | null;
  sessionId: string | null;
  redirectUri: string;
  returnTo: string;
  sealed: string | null;
  createdAt: string;
  expiresAt: string;
  claimedAt: string | null;
}

/** Additional data binding a sealed blob to its row, provider, state and browser. */
const sealContext = (t: { id: string; provider: string; stateHash: string; bindingHash: string }) =>
  ['oauth-tx/v1', t.id, t.provider, t.stateHash, t.bindingHash].join('|');

/**
 * Prepared statements for a new transaction. Older unclaimed round trips of the same browser are
 * abandoned first (one live start per browser bounds storage; a second tab simply starts over).
 * Link transactions carry the account and session they were started from.
 */
export async function newTransactionStatements(
  db: D1Database,
  key: CryptoKey,
  tx: OAuthTransaction,
  secrets: { codeVerifier: string; nonce: string | null },
  ownerUserId: string | null = null,
) {
  if ((tx.intent === 'link') !== (ownerUserId !== null && tx.sessionId !== null)) throw new Error('invalid transaction owner');
  const id = crypto.randomUUID();
  const sealed = await sealSecret(key, JSON.stringify({ v: secrets.codeVerifier, n: secrets.nonce }), sealContext({ id, ...tx }));
  return {
    id,
    statements: [
      db.prepare('DELETE FROM oauth_transactions WHERE binding_hash = ? AND claimed_at IS NULL').bind(tx.bindingHash),
      db
        .prepare(
          `INSERT INTO oauth_transactions (id, state_hash, provider, intent, binding_hash, user_id, session_id, redirect_uri,
             return_to, sealed, created_at, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, tx.stateHash, tx.provider, tx.intent, tx.bindingHash, ownerUserId, tx.sessionId, tx.redirectUri, tx.returnTo,
          sealed, iso(tx.createdAt), iso(tx.expiresAt)),
    ],
  };
}

export async function findTransaction(db: D1Database, stateHash: string): Promise<TransactionRow | null> {
  return db
    .prepare(
      `SELECT id, state_hash AS stateHash, provider, intent, binding_hash AS bindingHash, user_id AS userId, session_id AS sessionId,
         redirect_uri AS redirectUri, return_to AS returnTo, sealed, created_at AS createdAt, expires_at AS expiresAt,
         claimed_at AS claimedAt
       FROM oauth_transactions WHERE state_hash = ?`,
    )
    .bind(stateHash)
    .first<TransactionRow>();
}

/** Pure view for domain/oauth.checkOAuthCallback. */
export function transactionView(row: TransactionRow): OAuthTransaction {
  return {
    provider: row.provider, intent: row.intent, stateHash: row.stateHash, bindingHash: row.bindingHash, sessionId: row.sessionId,
    redirectUri: row.redirectUri, returnTo: row.returnTo, nonceHash: null, createdAt: Date.parse(row.createdAt),
    expiresAt: Date.parse(row.expiresAt), consumed: row.claimedAt !== null,
  };
}

/**
 * Single-use claim before the code exchange. Compare-and-set on the exact sealed value that was
 * read, the browser binding and the session: concurrent callbacks see exactly one winner. Returns
 * the decrypted secrets only to the winner; the row keeps no verifier afterwards.
 */
export async function claimTransaction(
  db: D1Database,
  key: CryptoKey,
  row: TransactionRow,
  input: { bindingHash: string; sessionId: string | null },
  now: Date,
): Promise<{ ok: true; claimOp: string; claimedAt: string; codeVerifier: string; nonce: string | null } | { ok: false; reason: 'replayed' | 'unsealed' | 'unavailable' }> {
  if (!row.sealed) return { ok: false, reason: 'replayed' };
  const claimOp = crypto.randomUUID();
  const at = iso(now);
  let changes: number;
  try {
    const res = await db
      .prepare(
        `UPDATE oauth_transactions SET claimed_at = ?, claim_op = ?, sealed = NULL
         WHERE id = ? AND sealed = ? AND claimed_at IS NULL AND binding_hash = ? AND session_id IS ?
           AND created_at <= ? AND expires_at > ?`,
      )
      .bind(at, claimOp, row.id, row.sealed, input.bindingHash, input.sessionId, at, at)
      .run();
    changes = res.meta.changes;
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  if (changes !== 1) return { ok: false, reason: 'replayed' };
  const opened = await openSecret(key, row.sealed, sealContext(row));
  let secrets: { v?: unknown; n?: unknown } | null;
  try {
    secrets = opened ? (JSON.parse(opened) as { v?: unknown; n?: unknown }) : null;
  } catch {
    secrets = null;
  }
  if (!secrets || typeof secrets.v !== 'string' || !(secrets.n === null || typeof secrets.n === 'string')
    || (row.provider === 'google') !== (typeof secrets.n === 'string')) {
    return { ok: false, reason: 'unsealed' };
  }
  return { ok: true, claimOp, claimedAt: at, codeVerifier: secrets.v, nonce: secrets.n as string | null };
}

export type TransactionOutcome = 'signed_in' | 'linked' | 'pending_signup' | 'rejected' | 'failed';

/** The terminal write. Must be the first statement of its guarded batch (the claim). */
export function completeTransactionStatement(
  db: D1Database,
  input: {
    id: string; claimOp: string; opId: string; outcome: TransactionOutcome;
    identityId?: string | null; providerSubject?: string | null; pendingExpiresAt?: Date | null;
  },
  now: Date,
) {
  const at = iso(now);
  return db
    .prepare(
      `UPDATE oauth_transactions SET completed_at = ?, completed_op = ?, outcome = ?, identity_id = ?, provider_subject = ?,
         pending_expires_at = ?, linked_subject = ?
       WHERE id = ? AND claim_op = ? AND completed_at IS NULL`,
    )
    .bind(at, input.opId, input.outcome, input.identityId ?? null, input.outcome === 'linked' ? null : input.providerSubject ?? null,
      input.pendingExpiresAt ? iso(input.pendingExpiresAt) : null, input.outcome === 'linked' ? input.providerSubject ?? null : null,
      input.id, input.claimOp);
}

/** E3: used only between a winning adoption/link and its seal in the same batch. */
export function createIdentityStatement(
  db: D1Database,
  input: { identityId: string; opId: string; userId: string; provider: OAuthProvider; subject: string },
  now: Date,
) {
  return db.prepare(`INSERT INTO oauth_identities (id, user_id, provider, provider_subject, linked_at, creation_op)
    VALUES (?, ?, ?, ?, ?, ?)`)
    .bind(input.identityId, input.userId, input.provider, input.subject, iso(now), input.opId);
}

/** Seal: last statement of the batch. NULL transaction (lost claim) aborts everything. */
export function oauthSealStatement(db: D1Database, input: { opId: string; kind: 'complete' | 'adopt'; actorUserId: string | null }, now: Date) {
  const column = input.kind === 'complete' ? 'completed_op' : 'adopted_op';
  return db
    .prepare(
      `INSERT INTO oauth_operations (id, kind, transaction_id, actor_user_id, created_at)
       VALUES (?, ?, (SELECT id FROM oauth_transactions WHERE ${column} = ?), ?, ?)`,
    )
    .bind(input.opId, input.kind, input.opId, input.actorUserId, iso(now));
}

/**
 * Only consider signups pending when this mailbox proof was requested, and only for a proof this
 * browser requested itself: a rebound proof never adopts (review F1/C1, enforced again by 0009).
 * The caller adopts only on the claimant's explicit selection of this provider (C3). A later tab
 * cannot replace that choice. Count candidates before testing their current status
 * so expiry or adoption never turns an ambiguous request into an implicit choice.
 */
export async function findPendingSignup(db: D1Database, bindingHash: string, proofHash: string, now: Date) {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.provider, t.provider_subject AS subject,
              (t.completed_at < p.created_at AND t.adopted_at IS NULL AND t.pending_expires_at > ?
               AND NOT EXISTS (SELECT 1 FROM oauth_identities i
                 WHERE i.provider = t.provider AND i.provider_subject = t.provider_subject)) AS eligible
       FROM auth_tokens p JOIN oauth_transactions t ON t.binding_hash = p.binding_hash
       WHERE p.token_hash = ? AND p.purpose = 'signup' AND p.binding_hash = ?
         AND p.consumed_at IS NULL AND p.superseded_at IS NULL AND p.rebound_from IS NULL
         AND t.outcome = 'pending_signup' AND t.completed_at <= p.created_at AND t.pending_expires_at > p.created_at
         AND (t.adopted_at IS NULL OR t.adopted_at >= p.created_at)
       LIMIT 2`,
    )
    .bind(iso(now), proofHash, bindingHash)
    .all<{ id: string; provider: OAuthProvider; subject: string; eligible: number }>();
  const candidate = results[0];
  return results.length === 1 && candidate?.eligible === 1 ? candidate : null;
}

/**
 * Adoption inside the signup proof consumption batch: mark the pending transaction, bind the
 * identity to the new onboarding account and seal. Migration 0008 requires the same browser and a
 * signup proof consumed by the same unsealed operation at this instant.
 */
export function adoptPendingStatements(
  db: D1Database,
  input: { transactionId: string; userId: string; provider: OAuthProvider; subject: string },
  now: Date,
) {
  const at = iso(now);
  const opId = crypto.randomUUID();
  return [
    db
      .prepare(
        `UPDATE oauth_transactions SET adopted_at = ?, adopted_op = ?, adopted_user_id = ?
         WHERE id = ? AND outcome = 'pending_signup' AND adopted_at IS NULL AND pending_expires_at > ?`,
      )
      .bind(at, opId, input.userId, input.transactionId, at),
    createIdentityStatement(db, { ...input, identityId: crypto.randomUUID(), opId }, now),
    oauthSealStatement(db, { opId, kind: 'adopt', actorUserId: input.userId }, now),
  ];
}

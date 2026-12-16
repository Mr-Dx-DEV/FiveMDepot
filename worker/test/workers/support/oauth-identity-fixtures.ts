import type { OAuthProvider } from '../../../src/domain/oauth';
import { sha256Hex } from '../../../src/lib/identity-crypto';
import { completeTransactionStatement, createIdentityStatement, oauthSealStatement } from '../../../src/lib/oauth-store';
import { browserBinding, db, MIN } from './identity-fixtures';

/** Synthetic callback after a single winning claim. No disabled route is enabled. */
export async function claimedLink(userId: string, provider: OAuthProvider, subject: string, now: Date) {
  const id = crypto.randomUUID();
  const claimOp = crypto.randomUUID();
  const opId = crypto.randomUUID();
  const identityId = crypto.randomUUID();
  const at = now.toISOString();
  await db.batch([
    db.prepare(`INSERT INTO oauth_transactions (id, state_hash, provider, intent, binding_hash, user_id, session_id,
      redirect_uri, return_to, sealed, created_at, expires_at)
      SELECT ?, ?, ?, 'link', ?, user_id, id, ?, '/account', ?, ?, ? FROM sessions
      WHERE user_id = ? AND kind = 'customer' AND state = 'active' AND revoked_at IS NULL LIMIT 1`)
      .bind(id, await sha256Hex(id), provider, (await browserBinding()).hash,
        'http://localhost:8787/auth/' + provider + '/callback', 'S'.repeat(60), at,
        new Date(now.getTime() + 10 * MIN).toISOString(), userId),
    db.prepare('UPDATE oauth_transactions SET claimed_at = ?, claim_op = ?, sealed = NULL WHERE id = ?')
      .bind(at, claimOp, id),
  ]);
  const identity = { opId, identityId, userId, provider, subject };
  const complete = completeTransactionStatement(db, { id, claimOp, opId, outcome: 'linked', identityId, providerSubject: subject }, now);
  const insert = createIdentityStatement(db, identity, now);
  const seal = oauthSealStatement(db, { opId, kind: 'complete', actorUserId: userId }, now);
  return { id, claimOp, identity, complete, insert, seal };
}

export async function syntheticIdentity(userId: string, provider: OAuthProvider, subject: string, now: Date) {
  const link = await claimedLink(userId, provider, subject, now);
  await db.batch([link.complete, link.insert, link.seal]);
  return link.identity.identityId;
}

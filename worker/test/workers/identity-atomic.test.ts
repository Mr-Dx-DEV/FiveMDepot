import { beforeAll, describe, expect, it } from 'vitest';
import { iso } from '../../src/domain/identity-policy';
import { findOperation, guardStatement, newOperation, runGuarded } from '../../src/lib/atomic-guard';
import { consumeAuthToken, issueAuthToken } from '../../src/lib/auth-token-store';
import { securityEventStatement } from '../../src/lib/security-events';
import { issueSession, lookupSession, rotateSession } from '../../src/lib/session-store';
import { activateUserStatements, bumpSecurityVersionStatement, createUserFromSignupStatement, verifyEmailStatement } from '../../src/lib/user-store';
import { activeUser, at, browserBinding, count, db, HOUR, MIN, migrate, onboardedUser, syntheticEmail, T0, testKeys } from './support/identity-fixtures';
import type { IdentityKeys } from '../../src/lib/identity-crypto';

// R1, R2 and R10 against real local D1 batches: a zero-row guard, a lost race or a failing late
// effect must leave no partial state, no session and no success record.
let keys: IdentityKeys;
beforeAll(async () => {
  await migrate();
  keys = await testKeys();
});

async function signupToken(email = syntheticEmail()) {
  const binding = await browserBinding();
  const issued = await issueAuthToken(db, keys.authToken, { purpose: 'signup', targetEmail: email, bindingHash: binding.hash }, T0);
  if (!issued.ok) throw new Error(String(issued.code));
  return { email, binding, ...issued };
}

describe('guarded batches (R2)', () => {
  it('aborts the whole batch when the conditional claim changed zero rows', async () => {
    const op = newOperation('session.revoke', 'session');
    const before = await count('security_events');
    const result = await runGuarded(db, [
      db.prepare("UPDATE sessions SET revoked_at = ?, revoke_reason = 'logout', revoked_op = ? WHERE id = ?").bind(iso(T0), op.id, crypto.randomUUID()),
      guardStatement(db, op, iso(T0)),
      securityEventStatement(db, { event: 'session.revoked', outcome: 'success' }, T0),
    ]);
    expect(result).toEqual({ ok: false, reason: 'lost', code: 'guard_lost' });
    expect(await count('auth_operations', 'id = ?', op.id)).toBe(0);
    expect(await count('security_events')).toBe(before); // the unconditional success record rolled back too
  });

  it('rolls back a won claim when a late effect fails (audit failure injection)', async () => {
    const t = await signupToken();
    const result = await consumeAuthToken(db, keys.authToken, {
      purpose: 'signup', token: t.token, bindingHash: t.binding.hash,
      effects: (op) => [
        createUserFromSignupStatement(db, op, { userId: crypto.randomUUID(), email: t.email }, T0),
        db.prepare("INSERT INTO security_events (id, event, outcome, created_at) VALUES (?, 'BAD EVENT', 'success', ?)").bind(crypto.randomUUID(), iso(T0)),
      ],
    }, T0);
    expect(result.ok).toBe(false);
    expect(await count('auth_tokens', 'id = ? AND consumed_at IS NULL', t.tokenId)).toBe(1);
    expect(await count('users', 'email = ?', t.email)).toBe(0);
    // The untouched proof still works once.
    const retry = await consumeAuthToken(db, keys.authToken, { purpose: 'signup', token: t.token, bindingHash: t.binding.hash }, T0);
    expect(retry.ok).toBe(true);
  });

  it('gives exactly one winner, one account, one operation and one audit row under a race', async () => {
    const t = await signupToken();
    const attempt = () =>
      consumeAuthToken(db, keys.authToken, {
        purpose: 'signup', token: t.token, bindingHash: t.binding.hash,
        effects: (op) => [
          createUserFromSignupStatement(db, op, { userId: crypto.randomUUID(), email: t.email }, T0),
          securityEventStatement(db, { event: 'auth_token.consumed', outcome: 'success', operationId: op.id, details: { purpose: 'signup' } }, T0, op.id),
        ],
      }, T0);
    const results = await Promise.all(Array.from({ length: 8 }, attempt));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.reason === 'lost')).toBe(true);
    const winner = results.find((r) => r.ok);
    expect(await count('users', 'email = ?', t.email)).toBe(1);
    expect(await count('auth_operations', "kind = 'auth_token.consume' AND target_id = ?", t.tokenId)).toBe(1);
    expect(await count('security_events', 'operation_id = ?', winner!.ok ? winner!.operationId : '')).toBe(1);
  });

  it('rejects a replayed operation id and reconciles a lost response without re-running it (R10)', async () => {
    const { userId, session } = await activeUser(keys);
    const op = newOperation('session.revoke', 'session', userId);
    const claim = () => db.prepare("UPDATE sessions SET revoked_at = ?, revoke_reason = 'logout', revoked_op = ? WHERE id = ? AND revoked_at IS NULL")
      .bind(iso(T0), op.id, session.ok ? session.sessionId : '');
    expect((await runGuarded(db, [claim(), guardStatement(db, op, iso(T0))])).ok).toBe(true);
    expect(await runGuarded(db, [claim(), guardStatement(db, op, iso(T0))])).toMatchObject({ ok: false });
    expect(await findOperation(db, op)).toMatchObject({ targetId: session.ok ? session.sessionId : '' });
    expect(await findOperation(db, { ...op, actorUserId: crypto.randomUUID() })).toBeNull(); // bound to the actor
    expect(await findOperation(db, { ...op, kind: 'session.rotate' })).toBeNull();
  });
});

describe('proof consumption', () => {
  it('denies expired (equality included), superseded, wrong-browser, wrong-purpose and malformed proofs', async () => {
    const t = await signupToken();
    const consume = (over: Partial<Parameters<typeof consumeAuthToken>[2]>, now = T0) =>
      consumeAuthToken(db, keys.authToken, { purpose: 'signup', token: t.token, bindingHash: t.binding.hash, ...over }, now);
    expect((await consume({}, at(24 * HOUR))).ok).toBe(false); // expires_at == now
    expect((await consume({ bindingHash: (await browserBinding()).hash })).ok).toBe(false);
    expect((await consume({ bindingHash: null })).ok).toBe(false);
    expect((await consume({ purpose: 'login' })).ok).toBe(false);
    expect(await consume({ token: t.token + 'x' })).toEqual({ ok: false, reason: 'malformed', code: null });
    const again = await issueAuthToken(db, keys.authToken, { purpose: 'signup', targetEmail: t.email, bindingHash: t.binding.hash }, T0);
    expect(again.ok).toBe(true);
    expect((await consume({})).ok).toBe(false); // superseded by the resend
    expect(await count('auth_tokens', 'target_email = ? AND consumed_at IS NULL AND superseded_at IS NULL', t.email)).toBe(1);
  });

  it('never stores raw proofs or session tokens (only digests)', async () => {
    const t = await signupToken();
    const { session } = await activeUser(keys);
    const dump = JSON.stringify((await db.batch([db.prepare('SELECT * FROM auth_tokens'), db.prepare('SELECT * FROM sessions')])).map((r) => r.results));
    expect(dump.includes(t.token)).toBe(false);
    expect(dump.includes(session.token)).toBe(false);
  });
});

describe('verified identity before activation (R1)', () => {
  it('requires a proof consumed by the same operation for the same address and user', async () => {
    // Provider-first account without mailbox proof.
    const userId = crypto.randomUUID();
    await db.prepare("INSERT INTO users (id, status, onboarding_expires_at, created_at, updated_at) VALUES (?, 'onboarding', ?, ?, ?)")
      .bind(userId, iso(at(HOUR)), iso(T0), iso(T0)).run();
    const forged = newOperation('user.transition', 'user', userId);
    expect(await runGuarded(db, [verifyEmailStatement(db, forged, { userId, email: syntheticEmail() }, T0)]))
      .toMatchObject({ ok: false, code: 'email_proof_required' });
    // Activation without proof aborts, even with a display name.
    expect(await runGuarded(db, activateUserStatements(db, newOperation('user.transition', 'user', userId), { userId, displayName: 'Mallory' }, T0)))
      .toMatchObject({ ok: false });

    const binding = await browserBinding();
    const email = syntheticEmail('verify');
    const issued = await issueAuthToken(db, keys.authToken, { purpose: 'email_verify', userId, targetEmail: email, bindingHash: binding.hash, securityVersion: 1 }, T0);
    expect(issued.ok).toBe(true);
    // A proof for one address cannot verify another.
    const wrong = await consumeAuthToken(db, keys.authToken, {
      purpose: 'email_verify', token: issued.ok ? issued.token : '', bindingHash: binding.hash,
      effects: (op) => [verifyEmailStatement(db, op, { userId, email: syntheticEmail('other') }, T0)],
    }, T0);
    expect(wrong).toMatchObject({ ok: false, code: 'email_proof_required' });
    const right = await consumeAuthToken(db, keys.authToken, {
      purpose: 'email_verify', token: issued.ok ? issued.token : '', bindingHash: binding.hash,
      effects: (op) => [verifyEmailStatement(db, op, { userId, email }, T0)],
    }, T0);
    expect(right.ok).toBe(true);
    expect(await count('users', "id = ? AND email = ? AND email_verified_at IS NOT NULL AND status = 'onboarding'", userId, email)).toBe(1);
    // Replaying the spent proof's operation id later cannot re-verify (time-bound to the claim).
    await db.prepare('UPDATE users SET email = NULL, email_verified_at = NULL, last_op = ? WHERE id = ?').bind(crypto.randomUUID(), userId).run();
    const replay = { ...forged, id: right.ok ? right.operationId : '' };
    expect(await runGuarded(db, [verifyEmailStatement(db, replay, { userId, email }, at(MIN))]))
      .toMatchObject({ ok: false, code: 'email_proof_required' });
  });

  it('cannot reuse another user\'s or another address\'s signup proof, and a taken address fails atomically', async () => {
    const existing = await activeUser(keys);
    const t = await signupToken(existing.email); // attacker pre-signup on an existing address
    const userId = crypto.randomUUID();
    const result = await consumeAuthToken(db, keys.authToken, {
      purpose: 'signup', token: t.token, bindingHash: t.binding.hash,
      effects: (op) => [createUserFromSignupStatement(db, op, { userId, email: existing.email }, T0)],
    }, T0);
    expect(result).toMatchObject({ ok: false, code: 'unique:users.email' });
    expect(await count('users', 'id = ?', userId)).toBe(0);
    expect(await count('users', "id = ? AND status = 'active'", existing.userId)).toBe(1); // untouched, not merged
    expect(await count('auth_tokens', 'id = ? AND consumed_at IS NULL', t.tokenId)).toBe(1);
  });

  it('rotates onboarding to an active session in one batch, and a stale rotation issues nothing', async () => {
    const o = await onboardedUser(keys);
    const next = { userId: o.userId, kind: 'customer' as const, state: 'active' as const, method: 'email_link' as const, securityVersion: 1, proofAt: T0 };
    const activate = () => activateUserStatements(db, newOperation('user.transition', 'user', o.userId), { userId: o.userId, displayName: 'Synthetic' }, T0);
    const [a, b] = await Promise.all([
      rotateSession(db, { token: o.session.token, sessionId: o.session.ok ? o.session.sessionId : '', userId: o.userId }, next, T0, activate),
      rotateSession(db, { token: o.session.token, sessionId: o.session.ok ? o.session.sessionId : '', userId: o.userId }, next, T0, activate),
    ]);
    expect([a, b].filter((r) => r.ok)).toHaveLength(1);
    expect(await count('sessions', "user_id = ? AND state = 'active'", o.userId)).toBe(1);
    expect(await lookupSession(db, o.session.ok ? o.session.token : '', T0)).toBeNull(); // old cookie dead
    const won = [a, b].find((r) => r.ok);
    expect(await lookupSession(db, won?.ok ? won.token : '', T0)).toMatchObject({ state: 'active', userId: o.userId });
  });
});

describe('immediate revocation', () => {
  it('status changes and security-version bumps end sessions and outstanding proofs', async () => {
    const u = await activeUser(keys);
    const token = u.session.ok ? u.session.token : '';
    const login = await issueAuthToken(db, keys.authToken, { purpose: 'login', userId: u.userId, bindingHash: u.binding.hash, securityVersion: 1 }, T0);
    expect(login.ok).toBe(true);
    await db.prepare("UPDATE users SET status = 'suspended' WHERE id = ?").bind(u.userId).run();
    expect(await lookupSession(db, token, T0)).toBeNull();
    expect(await count('auth_tokens', 'id = ? AND superseded_at IS NOT NULL', login.ok ? login.tokenId : '')).toBe(1);
    expect(await issueSession(db, { userId: u.userId, kind: 'customer', state: 'active', method: 'google', securityVersion: 1, proofAt: T0 }, T0))
      .toMatchObject({ ok: false, code: 'session_user_ineligible' });

    const v = await activeUser(keys);
    await bumpSecurityVersionStatement(db, v.userId, T0).run();
    expect(await lookupSession(db, v.session.ok ? v.session.token : '', T0)).toBeNull();
    expect(await count('sessions', "user_id = ? AND revoke_reason = 'security_version'", v.userId)).toBe(1);
    // A proof issued under the old version cannot be consumed after the bump.
    expect(await issueAuthToken(db, keys.authToken, { purpose: 'login', userId: v.userId, bindingHash: v.binding.hash, securityVersion: 1 }, at(MIN)))
      .toMatchObject({ ok: false, code: 'auth_token_user_ineligible' });
  });
});

import { beforeAll, describe, expect, it } from 'vitest';
import { iso } from '../../src/domain/identity-policy';
import { classifyDbError, runGuarded } from '../../src/lib/atomic-guard';
import { openSecret, sealSecret, sha256Hex } from '../../src/lib/identity-crypto';
import { purgeExpiredIdentityRecords } from '../../src/lib/identity-retention';
import { exchangeAuthorizationCode, startTransaction } from '../../src/lib/oauth-provider';
import { claimTransaction, completeTransactionStatement, findTransaction, newTransactionStatements, oauthSealStatement } from '../../src/lib/oauth-store';
import { newSessionStatement } from '../../src/lib/session-store';
import { activeUser, at, browserBinding, count, DAY, db, MIN, migrate, T0, testKeys } from './support/identity-fixtures';
import { GOOGLE_CLIENT, mockAuthorizationServer } from './support/mock-oauth';

// Phase 4E migration 0008 and OAuth primitives, below the HTTP layer: D1 guards must hold even
// when application code is wrong (defense in depth), and sealed secrets must be context-bound.

let keys: Awaited<ReturnType<typeof testKeys>>;
beforeAll(async () => {
  await migrate();
  keys = await testKeys();
});

async function newTx(o: { provider?: 'google' | 'discord'; now?: Date; intent?: 'login' | 'link'; sessionId?: string; userId?: string } = {}) {
  const binding = (await browserBinding()).hash;
  const now = o.now ?? T0;
  const started = await startTransaction({
    provider: o.provider ?? 'google', intent: o.intent ?? 'login', clientId: GOOGLE_CLIENT.clientId,
    redirectUri: `http://localhost:8787/auth/${o.provider ?? 'google'}/callback`, bindingHash: binding, sessionId: o.sessionId ?? null,
    returnTo: '/account', now: now.getTime(),
  });
  const { id, statements } = await newTransactionStatements(db, keys.oauthSeal, started.transaction,
    { codeVerifier: started.codeVerifier, nonce: started.nonce }, o.userId ?? null);
  return { id, statements, started, binding };
}

describe('sealed transaction secrets (AES-256-GCM, HKDF purpose oauth-seal/v1)', () => {
  it('opens only with the same key and context; tampering or relocation fails closed', async () => {
    const sealed = await sealSecret(keys.oauthSeal, 'verifier', 'ctx-a');
    expect(await openSecret(keys.oauthSeal, sealed, 'ctx-a')).toBe('verifier');
    expect(await openSecret(keys.oauthSeal, sealed, 'ctx-b')).toBeNull();
    expect(await openSecret(keys.oauthSeal, sealed.slice(0, -2) + (sealed.endsWith('AA') ? 'BB' : 'AA'), 'ctx-a')).toBeNull();
    expect(await openSecret((await testKeys()).oauthSeal, sealed, 'ctx-a')).toBeNull();
    expect(await openSecret(keys.oauthSeal, 42, 'ctx-a')).toBeNull();
    expect(await sealSecret(keys.oauthSeal, 'verifier', 'ctx-a')).not.toBe(sealed);
    await expect(sealSecret(keys.oauthSeal, 'v', '')).rejects.toThrow();
  });
});

describe('migration 0008 guards', () => {
  it('stores a fresh, unclaimed, sealed transaction and refuses forged or over-long ones', async () => {
    const t = await newTx();
    await db.batch(t.statements);
    const row = await findTransaction(db, t.started.transaction.stateHash);
    expect(row).toMatchObject({ provider: 'google', intent: 'login', claimedAt: null });
    expect(row!.sealed).toMatch(/^[A-Za-z0-9_-]+$/);
    const insert = (over: Record<string, unknown>) => {
      const base: Record<string, unknown> = {
        id: crypto.randomUUID(), state_hash: 'a'.repeat(64), provider: 'google', intent: 'login', binding_hash: 'b'.repeat(64),
        redirect_uri: 'http://localhost:8787/auth/google/callback', return_to: '/account', sealed: 'S'.repeat(60),
        created_at: iso(T0), expires_at: iso(T0.getTime() + 10 * MIN), ...over,
      };
      const cols = Object.keys(base);
      return db.prepare(`INSERT INTO oauth_transactions (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).bind(...Object.values(base)).run();
    };
    await expect(insert({ expires_at: iso(T0.getTime() + 10 * MIN + 1) })).rejects.toThrow();
    await expect(insert({ redirect_uri: 'http://localhost:8787/auth/discord/callback' })).rejects.toThrow();
    await expect(insert({ redirect_uri: 'https://attacker.example/auth/google/callback?x=1' })).rejects.toThrow();
    await expect(insert({ return_to: '//attacker.example' })).rejects.toThrow();
    await expect(insert({ sealed: null })).rejects.toThrow();
    await expect(insert({ state_hash: t.started.transaction.stateHash })).rejects.toThrow();
    await expect(insert({ claimed_at: iso(T0), claim_op: crypto.randomUUID(), sealed: null })).rejects.toThrow();
    await expect(insert({ intent: 'link' })).rejects.toThrow();
    await expect(insert({ provider_subject: 'x' })).rejects.toThrow();
    // Binding columns are immutable.
    await expect(db.prepare('UPDATE oauth_transactions SET binding_hash = ? WHERE id = ?').bind('c'.repeat(64), t.id).run()).rejects.toThrow(/oauth_transaction_invalid/);
    await expect(db.prepare('UPDATE oauth_transactions SET return_to = ? WHERE id = ?').bind('/x', t.id).run()).rejects.toThrow(/oauth_transaction_invalid/);
    await expect(db.prepare("UPDATE oauth_transactions SET provider = 'discord' WHERE id = ?").bind(t.id).run()).rejects.toThrow();
  });

  it('allows link transactions only for a live, fresh, full session of the same account', async () => {
    const u = await activeUser(keys);
    const fresh = await newTx({ intent: 'link', sessionId: u.session.sessionId, userId: u.userId, now: at(MIN) });
    await db.batch(fresh.statements);
    const stale = await newTx({ intent: 'link', sessionId: u.session.sessionId, userId: u.userId, now: at(11 * MIN) });
    await expect(db.batch(stale.statements)).rejects.toThrow(/oauth_transaction_invalid/);
    const other = await activeUser(keys);
    const wrong = await newTx({ intent: 'link', sessionId: u.session.sessionId, userId: other.userId, now: at(MIN) });
    await expect(db.batch(wrong.statements)).rejects.toThrow();
  });

  it('claims once (compare-and-set), clears the secrets and refuses concurrent or late claims', async () => {
    const t = await newTx();
    await db.batch(t.statements);
    const row = (await findTransaction(db, t.started.transaction.stateHash))!;
    const claims = await Promise.all([1, 2, 3].map(() => claimTransaction(db, keys.oauthSeal, row, { bindingHash: t.binding, sessionId: null }, at(1000))));
    const winners = claims.filter((c) => c.ok);
    expect(winners).toHaveLength(1);
    expect(winners[0]).toMatchObject({ codeVerifier: t.started.codeVerifier, nonce: t.started.nonce });
    expect((await findTransaction(db, row.stateHash))!.sealed).toBeNull();
    const late = await newTx();
    await db.batch(late.statements);
    const lateRow = (await findTransaction(db, late.started.transaction.stateHash))!;
    expect(await claimTransaction(db, keys.oauthSeal, lateRow, { bindingHash: 'f'.repeat(64), sessionId: null }, at(1000))).toMatchObject({ ok: false });
    expect(await claimTransaction(db, keys.oauthSeal, lateRow, { bindingHash: late.binding, sessionId: null }, at(10 * MIN))).toMatchObject({ ok: false });
    await expect(db.prepare('UPDATE oauth_transactions SET claimed_at = ?, claim_op = ?, sealed = NULL WHERE id = ?')
      .bind(iso(at(10 * MIN)), crypto.randomUUID(), lateRow.id).run()).rejects.toThrow(/oauth_transaction_invalid/);
  });

  it('issues an OAuth session only with a completed, unsealed sign-in of an identity the user owns', async () => {
    const u = await activeUser(keys);
    const now = at(2000);
    const lone = await newSessionStatement(db, { userId: u.userId, kind: 'customer', state: 'active', method: 'google', securityVersion: 1, proofAt: now }, now);
    await expect(lone.statement.run()).rejects.toThrow(/session_user_ineligible/);

    const identityId = crypto.randomUUID();
    await db.prepare("INSERT INTO oauth_identities (id, user_id, provider, provider_subject, linked_at) VALUES (?, ?, 'google', ?, ?)")
      .bind(identityId, u.userId, 'schema-' + crypto.randomUUID(), iso(T0)).run();
    const t = await newTx();
    await db.batch(t.statements);
    const row = (await findTransaction(db, t.started.transaction.stateHash))!;
    const claim = await claimTransaction(db, keys.oauthSeal, row, { bindingHash: t.binding, sessionId: null }, at(1000));
    if (!claim.ok) throw new Error('claim');
    const opId = crypto.randomUUID();
    // Wrong method (discord) or wrong security version: refused even inside the operation.
    for (const bad of [{ method: 'discord' as const, v: 1 }, { method: 'google' as const, v: 2 }]) {
      const s = await newSessionStatement(db, { userId: u.userId, kind: 'customer', state: 'active', method: bad.method, securityVersion: bad.v, proofAt: now }, now);
      const r = await runGuarded(db, [
        completeTransactionStatement(db, { id: row.id, claimOp: claim.claimOp, opId, outcome: 'signed_in', identityId }, now), s.statement,
        oauthSealStatement(db, { opId, kind: 'complete', actorUserId: u.userId }, now),
      ]);
      expect(r).toMatchObject({ ok: false });
    }
    const good = await newSessionStatement(db, { userId: u.userId, kind: 'customer', state: 'active', method: 'google', securityVersion: 1, proofAt: now }, now);
    const ok = await runGuarded(db, [
      completeTransactionStatement(db, { id: row.id, claimOp: claim.claimOp, opId, outcome: 'signed_in', identityId }, now), good.statement,
      oauthSealStatement(db, { opId, kind: 'complete', actorUserId: u.userId }, now),
    ]);
    expect(ok.ok).toBe(true);
    // Once sealed, the same completion cannot mint another session.
    const again = await newSessionStatement(db, { userId: u.userId, kind: 'customer', state: 'active', method: 'google', securityVersion: 1, proofAt: now }, now);
    await expect(again.statement.run()).rejects.toThrow(/session_user_ineligible/);
    // Completion is terminal.
    await expect(completeTransactionStatement(db, { id: row.id, claimOp: claim.claimOp, opId: crypto.randomUUID(), outcome: 'failed' }, at(3000)).run())
      .resolves.toMatchObject({ meta: { changes: 0 } });
  });

  it('reports a lost claim as lost and refuses a seal for nothing', async () => {
    const opId = crypto.randomUUID();
    try {
      await oauthSealStatement(db, { opId, kind: 'complete', actorUserId: null }, T0).run();
      expect.unreachable();
    } catch (error) {
      expect(classifyDbError(error)).toEqual({ reason: 'lost', code: 'guard_lost' });
    }
  });

  it('refuses adoption without a same-browser signup proof consumed in the same operation', async () => {
    const t = await newTx();
    await db.batch(t.statements);
    const row = (await findTransaction(db, t.started.transaction.stateHash))!;
    const claim = await claimTransaction(db, keys.oauthSeal, row, { bindingHash: t.binding, sessionId: null }, at(1000));
    if (!claim.ok) throw new Error('claim');
    const opId = crypto.randomUUID();
    const subject = 'pending-' + crypto.randomUUID();
    expect((await runGuarded(db, [
      completeTransactionStatement(db, { id: row.id, claimOp: claim.claimOp, opId, outcome: 'pending_signup', providerSubject: subject, pendingExpiresAt: at(31 * MIN) }, at(2000)),
      oauthSealStatement(db, { opId, kind: 'complete', actorUserId: null }, at(2000)),
    ])).ok).toBe(false); // pending window above 30 minutes
    expect((await runGuarded(db, [
      completeTransactionStatement(db, { id: row.id, claimOp: claim.claimOp, opId, outcome: 'pending_signup', providerSubject: subject, pendingExpiresAt: at(20 * MIN) }, at(2000)),
      oauthSealStatement(db, { opId, kind: 'complete', actorUserId: null }, at(2000)),
    ])).ok).toBe(true);
    const u = await activeUser(keys);
    await expect(db.prepare('UPDATE oauth_transactions SET adopted_at = ?, adopted_op = ?, adopted_user_id = ? WHERE id = ?')
      .bind(iso(at(3000)), crypto.randomUUID(), u.userId, row.id).run()).rejects.toThrow(/oauth_transaction_invalid/);
  });

  it('purges expired, finished and abandoned round trips but keeps live ones', async () => {
    const live = await newTx({ now: at(40 * DAY) });
    await db.batch(live.statements);
    const before = await count('oauth_transactions');
    const purged = await purgeExpiredIdentityRecords(db, at(40 * DAY + 1000), 1000);
    expect(purged.oauthTransactions).toBeGreaterThan(0);
    // Link transactions also leave with their purged sessions (ON DELETE CASCADE).
    expect(await count('oauth_transactions')).toBeLessThanOrEqual(before - purged.oauthTransactions);
    expect(await count('oauth_transactions', 'id = ?', live.id)).toBe(1);
    expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  });
});

describe('authorization code exchange (oauth4webapi)', () => {
  it('rejects a wrong PKCE verifier, a non-mock transport and a state mismatch', async () => {
    const as = await mockAuthorizationServer({ now: () => T0 });
    const started = await startTransaction({
      provider: 'google', intent: 'login', clientId: GOOGLE_CLIENT.clientId, redirectUri: 'http://localhost:8787/auth/google/callback',
      bindingHash: 'a'.repeat(64), sessionId: null, returnTo: '/', now: T0.getTime(),
    });
    const base = { provider: 'google' as const, client: { ...GOOGLE_CLIENT, redirectUri: 'http://localhost:8787/auth/google/callback' }, nonce: started.nonce, now: T0.getTime() };
    const cb1 = await as.approve(started.authorizationUrl.toString(), { subject: 'pkce' });
    const params = (u: string) => new URL('http://localhost:8787' + u).searchParams;
    expect(await exchangeAuthorizationCode({ ...base, transport: as.transport, callback: params(cb1.url), state: started.state, codeVerifier: 'B'.repeat(43) }))
      .toEqual({ ok: false, reason: 'exchange_failed' });
    const cb2 = await as.approve(started.authorizationUrl.toString(), { subject: 'pkce' });
    expect(await exchangeAuthorizationCode({ ...base, transport: { ...as.transport, kind: 'live' as never }, callback: params(cb2.url), state: started.state, codeVerifier: started.codeVerifier }))
      .toEqual({ ok: false, reason: 'exchange_failed' });
    expect(await exchangeAuthorizationCode({ ...base, transport: as.transport, callback: params(cb2.url), state: 'C'.repeat(43), codeVerifier: started.codeVerifier }))
      .toEqual({ ok: false, reason: 'invalid_response' });
    const ok = await exchangeAuthorizationCode({ ...base, transport: as.transport, callback: params(cb2.url), state: started.state, codeVerifier: started.codeVerifier });
    expect(ok).toMatchObject({ ok: true, identity: { provider: 'google', subject: 'pkce' } });
    expect(await sha256Hex(started.state)).toBe(started.transaction.stateHash);
  });
});

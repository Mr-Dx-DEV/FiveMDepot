import { beforeAll, describe, expect, it } from 'vitest';
import { isActionAllowed, isFullyAuthorized, type AuthAction } from '../../src/domain/auth-state';
import { SESSION_POLICY, touchWindow } from '../../src/domain/identity-policy';
import { decodeToken, randomToken, sha256Hex, tokenDigest } from '../../src/lib/identity-crypto';
import { lookupSession, revokeAllSessions, revokeSession, rotateSession, touchSession } from '../../src/lib/session-store';
import { BINDING_COOKIE, clearIdentityCookie, readIdentityCookie, serializeIdentityCookie, SESSION_COOKIE } from '../../src/lib/session-cookie';
import { activeUser, at, count, DAY, db, HOUR, MIN, migrate, onboardedUser, T0, testKeys } from './support/identity-fixtures';
import type { IdentityKeys } from '../../src/lib/identity-crypto';

let keys: IdentityKeys;
beforeAll(async () => {
  await migrate();
  keys = await testKeys();
});

describe('session tokens and cookies', () => {
  it('issues 256-bit canonical tokens and stores only their SHA-256 digest', async () => {
    const tokens = new Set(Array.from({ length: 64 }, randomToken));
    expect(tokens.size).toBe(64);
    for (const t of tokens) expect(decodeToken(t)?.length).toBe(32);
    const t = [...tokens][0]!;
    expect(await tokenDigest(t)).toBe(await sha256Hex(decodeToken(t)!));
    expect(await tokenDigest(t)).toMatch(/^[0-9a-f]{64}$/);
    for (const bad of ['', t + '=', t.slice(1), t.slice(0, 42) + '+', t.slice(0, 42) + 'B', 'A'.repeat(44), null, 42]) {
      expect(await tokenDigest(bad)).toBeNull();
    }
  });

  it('serializes host-only, Secure, HttpOnly, SameSite=Lax, Path=/ cookies without persistence or Domain', () => {
    const t = randomToken();
    const cookie = serializeIdentityCookie(SESSION_COOKIE, t);
    expect(cookie === `__Host-fd_session=${t}; Path=/; Secure; HttpOnly; SameSite=Lax`).toBe(true);
    expect(/Domain|Expires|Max-Age/i.test(cookie)).toBe(false);
    expect(clearIdentityCookie(SESSION_COOKIE)).toMatch(/^__Host-fd_session=; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=0$/);
    expect(() => serializeIdentityCookie(SESSION_COOKIE, 'x;Domain=evil')).toThrow();
  });

  it('reads cookies strictly and fails closed on duplicates or malformed values', () => {
    const t = randomToken();
    expect(readIdentityCookie(`a=1; __Host-fd_session=${t}`, SESSION_COOKIE) === t).toBe(true);
    expect(readIdentityCookie(`__Host-fd_session=${t}; __Host-fd_session=${randomToken()}`, SESSION_COOKIE)).toBeNull();
    expect(readIdentityCookie(`fd_session=${t}; __host-fd_session=${t}`, SESSION_COOKIE)).toBeNull();
    expect(readIdentityCookie('__Host-fd_session=garbage', SESSION_COOKIE)).toBeNull();
    expect(readIdentityCookie(`__Host-fd_bind=${t}`, SESSION_COOKIE)).toBeNull();
    expect(readIdentityCookie(`__Host-fd_bind=${t}`, BINDING_COOKIE)).toBe(t);
    expect(readIdentityCookie(null, SESSION_COOKIE)).toBeNull();
  });
});

describe('session lifecycle', () => {
  it('applies OD-6 customer limits: idle 24 h, absolute 7 d, expiry equality denies', async () => {
    const u = await activeUser(keys);
    const token = u.session.ok ? u.session.token : '';
    const live = await lookupSession(db, token, T0);
    expect(live).toMatchObject({ kind: 'customer', state: 'active', userId: u.userId });
    expect(Date.parse(live!.idleExpiresAt) - T0.getTime()).toBe(SESSION_POLICY.customer.idleMs);
    expect(Date.parse(live!.absoluteExpiresAt) - T0.getTime()).toBe(7 * DAY);
    expect(await lookupSession(db, token, at(DAY - 1))).not.toBeNull();
    expect(await lookupSession(db, token, at(DAY))).toBeNull();
  });

  it('touches at most every five minutes, slides idle expiry, and never passes the absolute limit', async () => {
    const u = await activeUser(keys);
    const token = u.session.ok ? u.session.token : '';
    let s = (await lookupSession(db, token, T0))!;
    expect(await touchSession(db, s, at(4 * MIN))).toBe(false);
    for (let day = 0.5; day < 7; day += 0.5) {
      s = (await lookupSession(db, token, at(day * DAY)))!;
      expect(s).not.toBeNull();
      expect(await touchSession(db, s, at(day * DAY))).toBe(true);
    }
    expect(s.absoluteExpiresAt).toBe(new Date(T0.getTime() + 7 * DAY).toISOString());
    expect(await lookupSession(db, token, at(7 * DAY))).toBeNull();
    // A stale context (another tab touched first) loses the compare-and-set.
    expect(await touchSession(db, s, at(6.6 * DAY))).toBe(false);
  });

  it('cannot revive an idle-expired session, even with a direct update', async () => {
    const u = await activeUser(keys);
    const id = u.session.ok ? u.session.sessionId : '';
    const expired = { kind: 'customer' as const, state: 'active' as const, lastSeenAt: T0.toISOString(), idleExpiresAt: at(DAY).toISOString(), absoluteExpiresAt: at(7 * DAY).toISOString() };
    expect(touchWindow(expired, at(DAY))).toBeNull();
    await expect(db.prepare('UPDATE sessions SET last_seen_at = ?, idle_expires_at = ? WHERE id = ?').bind(at(DAY + MIN).toISOString(), at(2 * DAY).toISOString(), id).run())
      .rejects.toThrow(/session_immutable/);
    await expect(db.prepare('UPDATE sessions SET absolute_expires_at = ? WHERE id = ?').bind(at(8 * DAY).toISOString(), id).run()).rejects.toThrow(/session_immutable/);
    await expect(db.prepare("UPDATE sessions SET state = 'onboarding' WHERE id = ?").bind(id).run()).rejects.toThrow(/session_immutable/);
  });

  it('revokes immediately, scopes by user, keeps revoked rows final and supports logout everywhere', async () => {
    const u = await activeUser(keys);
    const other = await activeUser(keys);
    const id = u.session.ok ? u.session.sessionId : '';
    expect((await revokeSession(db, { sessionId: id, userId: other.userId, reason: 'user_revoked' }, T0)).ok).toBe(false);
    expect(await lookupSession(db, u.session.ok ? u.session.token : '', T0)).not.toBeNull();
    expect((await revokeSession(db, { sessionId: id, userId: u.userId, reason: 'logout' }, T0)).ok).toBe(true);
    expect(await lookupSession(db, u.session.ok ? u.session.token : '', T0)).toBeNull();
    expect((await revokeSession(db, { sessionId: id, userId: u.userId, reason: 'logout' }, T0)).ok).toBe(false);
    await expect(db.prepare('UPDATE sessions SET revoked_at = NULL, revoke_reason = NULL WHERE id = ?').bind(id).run()).rejects.toThrow(/session_immutable/);
    expect(await revokeAllSessions(db, other.userId, 'logout_all', T0)).toBe(1);
    expect(await lookupSession(db, other.session.ok ? other.session.token : '', T0)).toBeNull();
  });

  it('a late touch cannot resurrect a session revoked in between (logout race)', async () => {
    const u = await activeUser(keys);
    const ctx = (await lookupSession(db, u.session.ok ? u.session.token : '', at(10 * MIN)))!;
    await revokeSession(db, { sessionId: ctx.sessionId, userId: u.userId, reason: 'logout' }, at(10 * MIN));
    expect(await touchSession(db, ctx, at(10 * MIN))).toBe(false);
    expect(await count('sessions', 'id = ? AND revoked_at IS NOT NULL', ctx.sessionId)).toBe(1);
  });

  it('rotation from a revoked, expired or foreign session issues nothing', async () => {
    const u = await activeUser(keys);
    const next = { userId: u.userId, kind: 'customer' as const, state: 'active' as const, method: 'google' as const, securityVersion: 1, proofAt: T0 };
    const before = await count('sessions', 'user_id = ?', u.userId);
    expect((await rotateSession(db, { token: u.onboardingSession.token, sessionId: u.onboardingSession.ok ? u.onboardingSession.sessionId : '', userId: u.userId }, next, T0)).ok).toBe(false);
    expect((await rotateSession(db, { token: u.session.token, sessionId: u.session.ok ? u.session.sessionId : '', userId: u.userId }, next, at(DAY))).ok).toBe(false);
    await expect(rotateSession(db, { token: u.session.token, sessionId: u.session.ok ? u.session.sessionId : '', userId: crypto.randomUUID() }, next, T0)).rejects.toThrow();
    expect(await count('sessions', 'user_id = ?', u.userId)).toBe(before);
  });
});

describe('restricted authorization states (R4)', () => {
  it('limits onboarding sessions to 15 min idle / 1 h absolute and to onboarding actions only', async () => {
    const o = await onboardedUser(keys);
    const ctx = await lookupSession(db, o.session.ok ? o.session.token : '', T0);
    expect(ctx).toMatchObject({ state: 'onboarding' });
    expect(Date.parse(ctx!.idleExpiresAt) - T0.getTime()).toBe(15 * MIN);
    expect(Date.parse(ctx!.absoluteExpiresAt) - T0.getTime()).toBe(HOUR);
    expect(isFullyAuthorized(ctx)).toBe(false);
    expect(isActionAllowed(ctx, 'onboarding.complete_profile')).toBe(true);
    for (const a of ['customer.profile', 'customer.orders', 'customer.link_identity', 'staff.admin'] as AuthAction[]) expect(isActionAllowed(ctx, a)).toBe(false);
  });

  it('denies by default across every state and never lets staff reach customer actions', () => {
    expect(isActionAllowed(null, 'session.read')).toBe(true);
    expect(isActionAllowed(null, 'session.logout')).toBe(false);
    expect(isActionAllowed({ kind: 'staff', state: 'mfa_pending' }, 'staff.admin')).toBe(false);
    expect(isActionAllowed({ kind: 'staff', state: 'recovery' }, 'staff.admin')).toBe(false);
    expect(isActionAllowed({ kind: 'staff', state: 'active' }, 'customer.profile')).toBe(false);
    expect(isActionAllowed({ kind: 'customer', state: 'active' }, 'staff.admin')).toBe(false);
    expect(isActionAllowed({ kind: 'customer', state: 'recovery' }, 'session.read')).toBe(false);
    expect(isActionAllowed({ kind: 'customer', state: 'active' }, 'customer.orders')).toBe(true);
  });
});

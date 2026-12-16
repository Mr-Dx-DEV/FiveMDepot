import { applyD1Migrations } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { iso } from '../../src/domain/identity-policy';
import { classifyDbError } from '../../src/lib/atomic-guard';
import { activeUser, count, db, DAY, HOUR, MIN, onboardedUser, T0, testEnv, testKeys } from './support/identity-fixtures';

// Migration 0004 against isolated local D1: upgrade from 0003 with catalogue data, atomic
// failure, replay, then schema constraints and triggers. Synthetic data only.
const migrations = testEnv.TEST_MIGRATIONS.slice(0, 4); // Preserve all original 0004 checks. See identity-review for 0005.
const IDENTITY_TABLES = ['auth_operations', 'auth_tokens', 'oauth_identities', 'rate_limit_counters', 'security_events', 'sessions', 'users'];
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'ok';
  } catch (error) {
    return classifyDbError(error).code;
  }
};
const snapshot = () =>
  db.batch(['site_settings', 'activity_log', 'categories', 'tags', 'tag_groups', 'category_tags', 'products', 'product_tags']
    .map((t) => db.prepare(`SELECT * FROM ${t} ORDER BY 1`))).then((r) => r.map((x) => x.results));

describe('0004 identity migration', () => {
  it('rolls back atomically when it cannot apply, leaving 0001-0003 data untouched', async () => {
    expect(migrations.map((m) => m.name)).toContain('0004_identity_core.sql');
    await applyD1Migrations(db, migrations.slice(0, 3));
    for (const f of testEnv.TEST_FIXTURES) await db.batch(f.queries.map((q) => db.prepare(q)));
    await db.prepare("INSERT INTO activity_log(id,actor_type,action) VALUES ('pre-0004','system','before-0004')").run();
    // A conflicting object makes the middle of 0004 fail: nothing of it may remain.
    await db.prepare('CREATE TABLE sessions (x INTEGER)').run();
    await expect(applyD1Migrations(db, migrations)).rejects.toThrow(/already exists/);
    expect(await count('d1_migrations')).toBe(3);
    expect(await count('sqlite_master', "name IN ('users','auth_tokens') OR type = 'trigger'")).toBe(0);
    await db.prepare('DROP TABLE sessions').run();
  });

  it('upgrades a populated 0003 database, preserves the catalogue and replays as a no-op', async () => {
    const before = await snapshot();
    expect((before[6] ?? []).length).toBeGreaterThan(0);
    await applyD1Migrations(db, migrations);
    await applyD1Migrations(db, migrations);
    expect(await snapshot()).toEqual(before);
    expect(await count('d1_migrations')).toBe(4);
    const tables = await db.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name IN (${IDENTITY_TABLES.map(() => '?').join(',')}) ORDER BY name`)
      .bind(...IDENTITY_TABLES).all<{ name: string }>();
    expect(tables.results.map((r) => r.name)).toEqual(IDENTITY_TABLES);
    expect(await count('sqlite_master', "type = 'trigger'")).toBe(19);
    expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
    expect(await db.prepare('PRAGMA quick_check').first('quick_check')).toBe('ok');
  });

  it('uses the indexes the guards and purges depend on', async () => {
    const plan = async (sql: string) => JSON.stringify((await db.prepare('EXPLAIN QUERY PLAN ' + sql).all()).results);
    expect(await plan("SELECT id FROM sessions WHERE token_hash = 'x'")).toMatch(/ux_sessions_token|sqlite_autoindex_sessions/);
    expect(await plan("SELECT id FROM auth_tokens WHERE consumed_op = 'x'")).toMatch(/ux_auth_tokens_consumed_op/);
    expect(await plan("SELECT id FROM users WHERE email = 'x'")).toMatch(/ux_users_email/);
    expect(await plan("SELECT 1 FROM rate_limit_counters WHERE expires_at <= 'x'")).toMatch(/idx_rate_limit_expiry/);
  });
});

describe('users constraints', () => {
  const insert = (over: Record<string, unknown>) => {
    const row: Record<string, unknown> = { id: crypto.randomUUID(), status: 'onboarding', onboarding_expires_at: iso(T0.getTime() + DAY), ...over };
    const keys = Object.keys(row);
    return db.prepare(`INSERT INTO users (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).bind(...keys.map((k) => row[k])).run();
  };

  it('accepts a minimal onboarding account and rejects malformed keys, emails, names and times', async () => {
    expect(await code(insert({}))).toBe('ok');
    for (const bad of [
      { id: 'not-a-uuid' }, { id: crypto.randomUUID().toUpperCase() }, { id: null },
      { email: 'User@example.invalid' }, { email: 'a@b@example.invalid' }, { email: 'ü@example.invalid' },
      { email: 'a b@example.invalid' }, { email: '@example.invalid' }, { email: 'a@' }, { email: 'a\u0000b@example.invalid' },
      { display_name: '' }, { display_name: ' padded' }, { display_name: 'line\nbreak' }, { display_name: 'nul\u0000x' }, { display_name: 'x'.repeat(51) },
      { onboarding_expires_at: '2026-02-30T10:00:00.000Z' }, { onboarding_expires_at: '2026-12-14 10:00:00' }, { onboarding_expires_at: 1 },
      { status: 'admin' }, { security_version: 0 }, { security_version: 1.5 },
    ]) {
      expect(await code(insert(bad)), JSON.stringify(bad)).toMatch(/^(check|not_null)/);
    }
  });

  it('never stores a verified or active account without a consumed mailbox proof (R1)', async () => {
    const email = 'claimed@example.invalid';
    expect(await code(insert({ email, email_verified_at: iso(T0) }))).toBe('email_proof_required');
    expect(await code(insert({ email, email_verified_at: iso(T0), last_op: crypto.randomUUID() }))).toBe('email_proof_required');
    expect(await code(insert({ email, status: 'active', display_name: 'X', onboarding_expires_at: null }))).toBe('check:users_active_needs_proof');
    const id = crypto.randomUUID();
    await insert({ id, email });
    expect(await code(db.prepare('UPDATE users SET email_verified_at = ? WHERE id = ?').bind(iso(T0), id).run())).toBe('email_proof_required');
    expect(await code(db.prepare("UPDATE users SET status = 'active', display_name = 'X', onboarding_expires_at = NULL WHERE id = ?").bind(id).run()))
      .toBe('check:users_active_needs_proof');
  });

  it('enforces unique canonical email without merging and restricts lifecycle transitions and deletion', async () => {
    const keys = await testKeys();
    const { userId, email } = await activeUser(keys);
    expect(await code(insert({ email }))).toBe('unique:users.email');
    for (const status of ['onboarding', 'pending_deletion', 'deleted']) {
      expect(await code(db.prepare('UPDATE users SET status = ? WHERE id = ?').bind(status, userId).run())).toBe('user_status_transition');
    }
    expect(await code(db.prepare('UPDATE users SET security_version = 0 WHERE id = ?').bind(userId).run())).toBe('user_immutable');
    expect(await code(db.prepare('UPDATE users SET created_at = ? WHERE id = ?').bind(iso(T0.getTime() - 1), userId).run())).toBe('user_immutable');
    expect(await code(db.prepare('DELETE FROM users WHERE id = ?').bind(userId).run())).toBe('user_delete_restricted');
    expect(await code(db.prepare('UPDATE users SET email = ? WHERE id = ?').bind('other@example.invalid', userId).run())).toBe('email_proof_required');
    // An abandoned onboarding account can be removed; its dependants cascade.
    const onboarding = await onboardedUser(keys);
    await db.prepare('DELETE FROM users WHERE id = ?').bind(onboarding.userId).run();
    expect(await count('sessions', 'user_id = ?', onboarding.userId)).toBe(0);
  });
});

describe('oauth_identities', () => {
  const link = (userId: string, provider: string, subject: string) =>
    db.prepare('INSERT INTO oauth_identities (id, user_id, provider, provider_subject) VALUES (?, ?, ?, ?)')
      .bind(crypto.randomUUID(), userId, provider, subject).run();

  it('binds provider + subject to exactly one account and never transfers it', async () => {
    const keys = await testKeys();
    const a = await activeUser(keys);
    const b = await activeUser(keys);
    expect(await code(link(a.userId, 'google', 'g-sub-1'))).toBe('ok');
    expect(await code(link(b.userId, 'google', 'g-sub-1'))).toBe('unique:oauth_identities.provider');
    expect(await code(link(a.userId, 'google', 'g-sub-2'))).toBe('unique:oauth_identities.user_id');
    expect(await code(link(b.userId, 'google', 'G-SUB-1'))).toBe('ok'); // subjects are case-sensitive
    expect(await code(db.prepare("UPDATE oauth_identities SET user_id = ? WHERE provider_subject = 'g-sub-1'").bind(b.userId).run()))
      .toBe('oauth_identity_immutable');
    expect(await code(link(a.userId, 'discord', '12345abc'))).toMatch(/^check/);
    expect(await code(link(a.userId, 'discord', '123456789012345678901'))).toMatch(/^check/);
    expect(await code(link(a.userId, 'discord', '80351110224678912'))).toBe('ok');
    expect(await code(link(crypto.randomUUID(), 'google', 'orphan'))).toBe('oauth_identity_user_ineligible');
    expect(await code(link(a.userId, 'github', 'x'))).toMatch(/^check/);
  });
});

describe('sessions constraints', () => {
  const row = (userId: string, over: Record<string, unknown> = {}) => {
    const r: Record<string, unknown> = {
      id: crypto.randomUUID(), token_hash: crypto.randomUUID().replace(/-/g, '').repeat(2), user_id: userId, kind: 'customer', state: 'active',
      primary_method: 'google', security_version: 1, proof_at: iso(T0), created_at: iso(T0), last_seen_at: iso(T0),
      idle_expires_at: iso(T0.getTime() + HOUR), absolute_expires_at: iso(T0.getTime() + DAY), ...over,
    };
    const keys = Object.keys(r);
    return db.prepare(`INSERT INTO sessions (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).bind(...keys.map((k) => r[k])).run();
  };

  it('rejects staff, ineligible users, excessive lifetimes and inconsistent states', async () => {
    const keys = await testKeys();
    const { userId } = await activeUser(keys);
    const onboarding = await onboardedUser(keys);
    expect(await code(row(userId))).toBe('ok');
    expect(await code(row(userId, { kind: 'staff', mfa_verified_at: iso(T0), idle_expires_at: iso(T0.getTime() + 30 * MIN), absolute_expires_at: iso(T0.getTime() + 8 * HOUR) }))).toBe('staff_sessions_disabled');
    expect(await code(row(userId, { state: 'onboarding', idle_expires_at: iso(T0.getTime() + MIN), absolute_expires_at: iso(T0.getTime() + HOUR) })))
      .toBe('session_user_ineligible');
    expect(await code(row(onboarding.userId))).toBe('session_user_ineligible');
    expect(await code(row(userId, { security_version: 2 }))).toBe('session_user_ineligible');
    expect(await code(row(crypto.randomUUID()))).toBe('session_user_ineligible');
    expect(await code(row(userId, { absolute_expires_at: iso(T0.getTime() + 7 * DAY + 1) }))).toBe('session_lifetime');
    expect(await code(row(userId, { idle_expires_at: iso(T0.getTime() + DAY + 1), absolute_expires_at: iso(T0.getTime() + 2 * DAY) }))).toBe('session_lifetime');
    expect(await code(row(onboarding.userId, { state: 'onboarding', absolute_expires_at: iso(T0.getTime() + 2 * HOUR) }))).toBe('session_lifetime');
    expect(await code(row(userId, { revoked_at: iso(T0), revoke_reason: 'logout' }))).toBe('session_lifetime');
    expect(await code(row(userId, { state: 'mfa_pending', idle_expires_at: iso(T0.getTime() + MIN), absolute_expires_at: iso(T0.getTime() + HOUR) }))).toBe('check:sessions_kind_state');
    expect(await code(row(userId, { mfa_verified_at: iso(T0) }))).toBe('check:sessions_customer_no_mfa');
    expect(await code(row(userId, { idle_expires_at: iso(T0.getTime() + HOUR + MIN), absolute_expires_at: iso(T0.getTime() + HOUR) }))).toBe('check:sessions_time_order');
    expect(await code(row(userId, { proof_at: iso(T0.getTime() + 1) }))).toBe('check:sessions_time_order');
    expect(await code(row(userId, { token_hash: 'A'.repeat(64) }))).toMatch(/^check/);
    expect(await code(row(userId, { primary_method: 'password' }))).toMatch(/^check/);
  });
});

describe('auth_tokens constraints', () => {
  const row = (over: Record<string, unknown>) => {
    const r: Record<string, unknown> = {
      id: crypto.randomUUID(), token_hash: crypto.randomUUID().replace(/-/g, '').repeat(2), purpose: 'signup',
      target_email: 'shape@example.invalid', binding_hash: 'b'.repeat(64), created_at: iso(T0), expires_at: iso(T0.getTime() + HOUR), ...over,
    };
    const keys = Object.keys(r);
    return db.prepare(`INSERT INTO auth_tokens (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).bind(...keys.map((k) => r[k])).run();
  };

  it('enforces per-purpose subject shape, lifetimes and owner eligibility', async () => {
    const keys = await testKeys();
    const { userId } = await activeUser(keys);
    expect(await code(row({}))).toBe('ok');
    expect(await code(row({ target_email: 'shape@example.invalid' }))).toBe('unique:auth_tokens.purpose'); // one outstanding
    expect(await code(row({ target_email: 'x@example.invalid', binding_hash: null }))).toBe('check:auth_tokens_shape');
    expect(await code(row({ target_email: 'x@example.invalid', user_id: userId, security_version: 1 }))).toBe('check:auth_tokens_shape');
    expect(await code(row({ purpose: 'login', target_email: null, user_id: userId, security_version: 1, expires_at: iso(T0.getTime() + 16 * MIN) })))
      .toBe('auth_token_invalid');
    expect(await code(row({ target_email: 'y@example.invalid', expires_at: iso(T0.getTime() + DAY + 1) }))).toBe('auth_token_invalid');
    expect(await code(row({ target_email: 'z@example.invalid', expires_at: iso(T0) }))).toBe('check:auth_tokens_window');
    expect(await code(row({ purpose: 'login', target_email: null, user_id: userId, security_version: 9 }))).toBe('auth_token_user_ineligible');
    expect(await code(row({ purpose: 'reauth', target_email: null, binding_hash: null, user_id: userId, security_version: 1, session_id: crypto.randomUUID() })))
      .toBe('auth_token_session_ineligible');
    expect(await code(row({ target_email: 'w@example.invalid', consumed_at: iso(T0), consumed_op: crypto.randomUUID() }))).toBe('auth_token_invalid');
  });

  it('keeps ledgers append-only', async () => {
    await db.prepare("INSERT INTO security_events (id, event, outcome, created_at) VALUES (?, 'session.issued', 'info', ?)").bind(crypto.randomUUID(), iso(T0)).run();
    expect(await code(db.prepare("UPDATE security_events SET outcome = 'success'").run())).toBe('append_only');
    expect(await count('auth_operations')).toBeGreaterThan(0);
    expect(await code(db.prepare("UPDATE auth_operations SET kind = 'session.revoke'").run())).toBe('append_only');
    expect(await code(db.prepare("INSERT INTO security_events (id, event, outcome, details, created_at) VALUES (?, 'x.y', 'info', '[1]', ?)").bind(crypto.randomUUID(), iso(T0)).run()))
      .toMatch(/^check/);
  });
});

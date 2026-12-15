import { env } from 'cloudflare:workers';
import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { normalizeDisplayName } from '../../src/domain/display-name';
import { normalizeEmail } from '../../src/domain/email-address';
import { checkRequestOrigin, createCsrfToken, CSRF_HEADER, isExactOrigin, requireOriginAndCsrf, verifyCsrfToken } from '../../src/lib/csrf';
import { ApiError } from '../../src/lib/errors';
import { deriveIdentityKeys, hmacHex, type IdentityKeys } from '../../src/lib/identity-crypto';
import { purgeExpiredIdentityRecords } from '../../src/lib/identity-retention';
import { identityConfig } from '../../src/lib/identity-config';
import { reserve, sourceSubject, windowStart, type Reservation } from '../../src/lib/rate-limit';
import { securityEventStatement } from '../../src/lib/security-events';
import { activeUser, at, count, DAY, db, HOUR, migrate, T0, testKeys } from './support/identity-fixtures';

// Vite resolves import.meta.glob at transform time; declare its shape for tsc.
declare global {
  interface ImportMeta {
    glob(patterns: string[], options: { query: string; import: string; eager: true }): Record<string, unknown>;
  }
}

const ORIGIN = 'http://localhost:8787';
let keys: IdentityKeys;
beforeAll(async () => {
  await migrate();
  keys = await testKeys();
});

describe('key derivation', () => {
  it('derives distinct, environment-separated HMAC keys and refuses short roots', async () => {
    const root = crypto.getRandomValues(new Uint8Array(32));
    const dev = await deriveIdentityKeys(root, 'development');
    const prev = await deriveIdentityKeys(root, 'preview');
    const macs = await Promise.all([dev.csrf, dev.authToken, dev.rateLimit, prev.csrf].map((k) => hmacHex(k, 'same')));
    expect(new Set(macs).size).toBe(4);
    await expect(deriveIdentityKeys(new Uint8Array(31), 'development')).rejects.toThrow();
    await expect(deriveIdentityKeys(root, 'Prod!')).rejects.toThrow();
  });
});

describe('Origin and CSRF (R7)', () => {
  const req = (headers: Record<string, string>, url = ORIGIN + '/api/v2/x', method = 'POST') => new Request(url, { method, headers });

  it('accepts only the exact configured origin on the exact host', () => {
    expect(isExactOrigin(ORIGIN)).toBe(true);
    for (const bad of ['', ORIGIN + '/', 'http://example.invalid', 'https://a.example/x', null]) expect(isExactOrigin(bad)).toBe(false);
    expect(checkRequestOrigin(req({ Origin: ORIGIN }), ORIGIN)).toBeNull();
    expect(checkRequestOrigin(req({ Origin: ORIGIN, 'Sec-Fetch-Site': 'same-origin' }), ORIGIN)).toBeNull();
    expect(checkRequestOrigin(req({}), ORIGIN)).toBe('origin_missing');
    expect(checkRequestOrigin(req({ Origin: 'null' }), ORIGIN)).toBe('origin_mismatch');
    expect(checkRequestOrigin(req({ Origin: 'http://localhost:8788' }), ORIGIN)).toBe('origin_mismatch');
    expect(checkRequestOrigin(req({ Origin: ORIGIN + ', ' + ORIGIN }), ORIGIN)).toBe('origin_mismatch');
    expect(checkRequestOrigin(req({ Origin: ORIGIN, 'Sec-Fetch-Site': 'same-site' }), ORIGIN)).toBe('cross_site_fetch');
    expect(checkRequestOrigin(req({ Origin: ORIGIN }, 'http://127.0.0.1:8787/x'), ORIGIN)).toBe('host_mismatch');
    expect(checkRequestOrigin(req({ Origin: ORIGIN }), ORIGIN + '/')).toBe('bad_config');
  });

  it('binds tokens to one context and verifies in constant time through Web Crypto', async () => {
    const t = await createCsrfToken(keys.csrf, 'session-a');
    expect(await verifyCsrfToken(keys.csrf, 'session-a', t)).toBe(true);
    expect(await verifyCsrfToken(keys.csrf, 'session-b', t)).toBe(false); // rotated context
    expect(await verifyCsrfToken((await testKeys()).csrf, 'session-a', t)).toBe(false);
    for (const bad of [null, '', t + 'A', t.slice(0, 42) + '_', t + ',' + t]) expect(await verifyCsrfToken(keys.csrf, 'session-a', bad)).toBe(false);
    expect(await verifyCsrfToken(keys.csrf, null, t)).toBe(false);
  });

  it('middleware returns 419 csrf_failed for every unsafe failure, including bodyless and anonymous writes', async () => {
    const app = new Hono();
    app.onError((err, c) => c.json({ type: err instanceof ApiError ? err.type : 'x' }, (err instanceof ApiError ? err.status : 500) as ContentfulStatusCode));
    app.use('*', requireOriginAndCsrf({ origin: ORIGIN, key: keys.csrf, binding: (c) => c.req.header('X-Test-Binding') ?? null }));
    app.all('/w', (c) => c.text('done'));
    const good = await createCsrfToken(keys.csrf, 'anon-binding');
    const call = (method: string, headers: Record<string, string>) => app.request(ORIGIN + '/w', { method, headers });
    const base = { Origin: ORIGIN, 'X-Test-Binding': 'anon-binding', [CSRF_HEADER]: good };
    expect((await call('POST', base)).status).toBe(200);
    expect((await call('DELETE', base)).status).toBe(200);
    expect((await call('GET', {})).status).toBe(200);
    expect((await call('HEAD', {})).status).toBe(200);
    const failures: Record<string, string>[] = [
      { ...base, Origin: 'https://evil.example' }, { 'X-Test-Binding': 'anon-binding', [CSRF_HEADER]: good },
      { ...base, [CSRF_HEADER]: '' }, { Origin: ORIGIN, [CSRF_HEADER]: good }, { ...base, 'X-Test-Binding': 'other' },
    ];
    for (const headers of failures) {
      for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
        const res = await call(method, headers);
        expect(res.status).toBe(419);
        expect(await res.json()).toEqual({ type: 'csrf_failed' });
      }
    }
  });
});

describe('rate-limit reservations (R8)', () => {
  const scope = { environment: 'development', action: 'auth.email_send' };
  const dims = (cap: number, subject = 'v4:192.0.2.1'): Reservation[] => [
    { dimension: 'source', subject, windowSeconds: 3600, cap },
    { dimension: 'global_cost', subject: 'all', windowSeconds: 86_400, cap: 1000 },
  ];

  it('admits exactly the cap under a concurrent burst and stores only HMAC buckets', async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => reserve(db, keys.rateLimit, { ...scope, reservations: dims(5) }, T0)));
    expect(results.filter((r) => r.admitted)).toHaveLength(5);
    expect(results.filter((r) => !r.admitted && r.reason === 'limited')).toHaveLength(15);
    const rows = (await db.prepare('SELECT * FROM rate_limit_counters').all()).results;
    expect(JSON.stringify(rows)).not.toContain('192.0.2.1');
    // All-or-nothing: denied attempts did not drain the shared global budget.
    expect(await db.prepare("SELECT count FROM rate_limit_counters WHERE dimension = 'global_cost'").first('count')).toBe(5);
  });

  it('resets per window, fails closed for cap 0, invalid input and unavailable storage', async () => {
    expect((await reserve(db, keys.rateLimit, { ...scope, reservations: dims(5) }, at(HOUR))).admitted).toBe(true);
    expect(await reserve(db, keys.rateLimit, { ...scope, reservations: dims(0, 'v4:198.51.100.7') }, T0)).toEqual({ admitted: false, reason: 'limited' });
    await expect(reserve(db, keys.rateLimit, { ...scope, reservations: [] }, T0)).rejects.toThrow();
    await expect(reserve(db, keys.rateLimit, { ...scope, reservations: [{ ...dims(1)[0]!, cap: 1.5 }] }, T0)).rejects.toThrow();
    const broken = { batch: () => Promise.reject(new Error('D1_ERROR: storage unavailable')), prepare: db.prepare.bind(db) } as unknown as D1Database;
    expect(await reserve(broken, keys.rateLimit, { ...scope, reservations: dims(5) }, T0)).toEqual({ admitted: false, reason: 'unavailable' });
    expect(windowStart(new Date('2026-12-14T10:59:59.999Z'), 3600).toISOString()).toBe('2026-12-14T10:00:00.000Z');
  });

  it('minimises network subjects (IPv6 /64) and rejects garbage', () => {
    expect(sourceSubject('2001:db8:1:2:aaaa::1')).toBe('v6:2001:0db8:0001:0002::/64');
    expect(sourceSubject('2001:db8:1:2:ffff:ffff:ffff:ffff')).toBe(sourceSubject('2001:0db8:0001:0002::9'));
    expect(sourceSubject('203.0.113.9')).toBe('v4:203.0.113.9');
    for (const bad of ['', null, '999.1.1.1', 'localhost', '1.2.3', 'fe80::1%eth0', '::g']) expect(sourceSubject(bad)).toBeNull();
  });
});

describe('input normalisation', () => {
  it('canonicalises email without alias rules and rejects ambiguous forms', () => {
    expect(normalizeEmail('  Alice.Smith+Shop@Example.INVALID ')).toBe('alice.smith+shop@example.invalid');
    expect(normalizeEmail('user@bücher.example')).toBe('user@xn--bcher-kva.example');
    for (const bad of ['a@b@example.invalid', '@example.invalid', 'a@', 'a..b@example.invalid', '.a@example.invalid', 'ü@example.invalid',
      'a@example', 'a@127.0.0.1', 'a@[127.0.0.1]', 'a@ex ample.invalid', 'a@-x.invalid', 'a@x.invalid.', 'x'.repeat(65) + '@example.invalid', 'a@ex/ample.invalid', 42]) {
      expect(normalizeEmail(bad), String(bad)).toBeNull();
    }
  });

  it('normalises display names and rejects control, bidi-format and oversize input', () => {
    expect(normalizeDisplayName('  Café   Owner ')).toBe('Café Owner');
    expect(normalizeDisplayName('Café')).toBe('Café');
    for (const bad of ['', '   ', 'a\u0000b', 'evil‮exe', 'x'.repeat(51), 'zero​width', 42]) expect(normalizeDisplayName(bad)).toBeNull();
  });
});

describe('security events and sensitive data', () => {
  it('accepts only allowlisted names, keys and slug values', async () => {
    await securityEventStatement(db, { event: 'session.issued', outcome: 'success', details: { state: 'active', count: 1 } }, T0).run();
    expect(() => securityEventStatement(db, { event: 'session.issued', outcome: 'info', details: { token: 'abc' } as never }, T0)).toThrow();
    expect(() => securityEventStatement(db, { event: 'session.issued', outcome: 'info', details: { reason: 'a@example.invalid' } }, T0)).toThrow();
    expect(() => securityEventStatement(db, { event: 'session.issued', outcome: 'info', details: { reason: 'Bearer abc' } }, T0)).toThrow();
    expect(() => securityEventStatement(db, { event: 'login.password' as never, outcome: 'info' }, T0)).toThrow();
  });

  it('keeps identity modules free of logging and replace/upsert of ownership', async () => {
    const sources = import.meta.glob(['../../src/lib/{atomic-guard,auth-token-store,session-store,session-cookie,csrf,identity-crypto,rate-limit,security-events,user-store,identity-retention,oauth-store,oauth-provider}.ts'],
      { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(sources)).toHaveLength(12);
    for (const [file, text] of Object.entries(sources)) {
      expect(text, file).not.toMatch(/console\.|createLogger|\.log\(/);
      expect(text, file).not.toMatch(/INSERT OR REPLACE|REPLACE INTO|ON CONFLICT[^\n]*oauth_identities/i);
    }
  });
});

describe('retention foundation (R9, not scheduled)', () => {
  it('purges only records past the provisional OD-14 periods, in bounded batches', async () => {
    const u = await activeUser(keys);
    await db.prepare("INSERT INTO security_events (id, event, outcome, created_at) VALUES (?, 'session.issued', 'info', ?)").bind(crypto.randomUUID(), at(-181 * DAY).toISOString()).run();
    const recentEvents = await count('security_events', 'created_at >= ?', at(-180 * DAY).toISOString());
    const purged = await purgeExpiredIdentityRecords(db, at(6 * DAY), 1000);
    expect(purged.securityEvents).toBe(1);
    expect(purged.operations).toBe(0);
    expect(purged.authTokens).toBe(0);
    expect(purged.sessions).toBe(0);
    expect(purged.rateLimits).toBeGreaterThan(0); // windows from the tests above ended
    expect(await count('security_events')).toBe(recentEvents);
    expect(await count('users', 'id = ?', u.userId)).toBe(1); // accounts are never purged here
    const later = await purgeExpiredIdentityRecords(db, at(40 * DAY), 1000);
    expect(later.sessions).toBeGreaterThan(0);
    expect(later.authTokens).toBeGreaterThan(0);
    expect(later.operations).toBeGreaterThan(0);
    await expect(purgeExpiredIdentityRecords(db, T0, 5000)).rejects.toThrow();
  });
});

describe('environment isolation', () => {
  it('exposes no identity endpoint and keeps identity configuration off', async () => {
    const app = createApp();
    for (const path of ['/api/v2/auth/session', '/api/auth/login', '/auth/google/callback']) {
      const res = await app.request(ORIGIN + path, { method: 'GET' }, env);
      expect(res.status, path).toBeGreaterThanOrEqual(404);
      expect(res.headers.get('set-cookie')).toBeNull();
    }
    expect(Object.values(identityConfig({ ENVIRONMENT: 'development', SITE_ORIGIN: ORIGIN, IDENTITY_MODE: 'mock' }).enabled).every((v) => v === false)).toBe(true);
  });

  it('wires no identity store, cookie or CSRF module into app middleware or catalogue routes', () => {
    // After 15B wiring, index.ts imports hosted identity modules. app.ts and catalogue routes
    // remain free of identity internals. index.ts itself only imports the hosted factory and routes.
    const appAndRoutes = import.meta.glob(['../../src/app.ts', '../../src/routes/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(appAndRoutes).length).toBeGreaterThanOrEqual(4);
    for (const [file, text] of Object.entries(appAndRoutes)) {
      expect(text, file).not.toMatch(/session-store|auth-token-store|session-cookie|lib\/csrf|rate-limit|user-store|atomic-guard|identity-retention|oauth-store|oauth-provider|oauth4webapi|identity\//);
    }
    const entryPoint = import.meta.glob(['../../src/index.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    for (const [file, text] of Object.entries(entryPoint)) {
      // The entry point must not directly import low-level identity internals (store, crypto, cookie).
      expect(text, file).not.toMatch(/session-store|auth-token-store|session-cookie|lib\/csrf|user-store|atomic-guard|identity-retention|oauth-store|oauth4webapi/);
    }
  });
});

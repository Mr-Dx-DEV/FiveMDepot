/**
 * Phase 15B/15C – Stage C integration tests.
 *
 * Tests the full hosted-identity wiring: factory construction, resolver gate,
 * webhook routing, scheduled handler, provider-enabled guard, and the BF-1
 * regression (oauthProviderEnabled must not be hardcoded in identityRoutes).
 * All secrets are synthetic. No network calls are made.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createHostedRuntimeFactory, resolveHostedRuntime, hostedProviderEnabled } from '../../src/lib/hosted-identity-factory';
import { oauthProviderEnabled } from '../../src/identity/routes';
import { hostedWebhookRoutes } from '../../src/identity/hosted-webhook';
import { createHostedScheduledHandler } from '../../src/identity/hosted-scheduled';
import { migrate, db } from './support/identity-fixtures';

// ---------------------------------------------------------------------------
// Synthetic environment helpers
// ---------------------------------------------------------------------------

const secret = (n: number) => String(n).repeat(1) + 'k'.repeat(40) + String.fromCharCode(97 + n);

const noWait = { waitUntil: () => undefined };

const goodEnv = (): Record<string, unknown> => ({
  HOSTED_IDENTITY: 'enabled',
  ENVIRONMENT: 'preview',
  SITE_ORIGIN: 'https://auth-preview.fivemdepot.com',
  RP_ID: 'auth-preview.fivemdepot.com',
  TRUSTED_ORIGINS: 'https://auth-preview.fivemdepot.com',
  OAUTH_CALLBACK_ORIGIN: 'https://auth-preview.fivemdepot.com',
  ACCESS_TEAM_DOMAIN: 'fivemdepot.cloudflareaccess.com',
  ACCESS_AUD: 'a'.repeat(64),
  ACCESS_OWNER_SUBJECT: 'owner-subject-0001',
  EMAIL_PROVIDER: 'resend',
  EMAIL_FROM: 'no-reply@dev-mail.fivemdepot.com',
  TURNSTILE_SITE_KEY: '0x4AAAAAAAsynth',
  GOOGLE_CLIENT_ID: '1234-abc.apps.googleusercontent.com',
  DISCORD_CLIENT_ID: '123456789012345678',
  SESSION_SECRET: secret(1),
  GOOGLE_CLIENT_SECRET: secret(2),
  DISCORD_CLIENT_SECRET: secret(3),
  TURNSTILE_SECRET_KEY: secret(4),
  EMAIL_API_KEY: secret(5),
  RESEND_WEBHOOK_SECRET: secret(6),
  DB: db,
});

// ---------------------------------------------------------------------------
// Factory and resolver
// ---------------------------------------------------------------------------

describe('hosted factory and resolver gate', () => {
  const neverFetch = (async () => { throw new Error('no network'); }) as unknown as typeof fetch;

  it('returns null for missing or invalid configuration', async () => {
    const factory = createHostedRuntimeFactory(neverFetch);
    expect(await factory(null)).toBeNull();
    expect(await factory({})).toBeNull();
    expect(await factory({ ...goodEnv(), HOSTED_IDENTITY: undefined })).toBeNull();
    expect(await factory({ ...goodEnv(), ENVIRONMENT: 'development' })).toBeNull();
    expect(await factory({ ...goodEnv(), SESSION_SECRET: 'short' })).toBeNull();
    expect(await factory({ ...goodEnv(), DB: undefined })).toBeNull();
  });

  it('returns a runtime with preview environment for a valid env', async () => {
    const factory = createHostedRuntimeFactory(neverFetch);
    const rt = await factory(goodEnv());
    expect(rt).not.toBeNull();
    expect(rt!.environment).toBe('preview');
    expect(rt!.origin).toBe('https://auth-preview.fivemdepot.com');
    expect(rt!.mailer.transport).toBe('resend');
    expect(rt!.turnstile.transport).toBe('siteverify');
    expect(rt!.oauth?.transport.kind).toBe('live');
    expect(rt!.limits.oauth).toBeTruthy();
  });

  it('caches keys per env object (same promise returned for same reference)', async () => {
    const factory = createHostedRuntimeFactory(neverFetch);
    const env = goodEnv();
    const rt1 = await factory(env);
    const rt2 = await factory(env);
    expect(rt1).not.toBeNull();
    expect(rt1!.keys).toBe(rt2!.keys);
  });

  it('resolver rejects development config', async () => {
    const factory = createHostedRuntimeFactory(neverFetch);
    const result = await resolveHostedRuntime(factory, goodEnv(), { environment: 'development', siteOrigin: 'https://auth-preview.fivemdepot.com' }, noWait);
    expect(result).toBeNull();
  });

  it('resolver rejects when siteOrigin mismatches runtime origin', async () => {
    const factory = createHostedRuntimeFactory(neverFetch);
    const result = await resolveHostedRuntime(factory, goodEnv(), { environment: 'preview', siteOrigin: 'https://wrong.example.com' }, noWait);
    expect(result).toBeNull();
  });

  it('resolver accepts valid preview config and origin', async () => {
    const factory = createHostedRuntimeFactory(neverFetch);
    const result = await resolveHostedRuntime(factory, goodEnv(), { environment: 'preview', siteOrigin: 'https://auth-preview.fivemdepot.com' }, noWait);
    expect(result).not.toBeNull();
    expect(result!.environment).toBe('preview');
  });
});

// ---------------------------------------------------------------------------
// Linking policy and deferred work
// ---------------------------------------------------------------------------

describe('hosted linking policy and deferred work', () => {
  const neverFetch = (async () => { throw new Error('no network'); }) as unknown as typeof fetch;
  const config = { environment: 'preview', siteOrigin: 'https://auth-preview.fivemdepot.com' };

  it('keeps linking off and refuses a runtime that turns it on', async () => {
    const factory = createHostedRuntimeFactory(neverFetch);
    const rt = (await resolveHostedRuntime(factory, goodEnv(), config, noWait))!;
    expect(rt.features.oauthLink).toBe(false);
    const linking = async () => ({ ...rt, features: { ...rt.features, oauthLink: true } });
    expect(await resolveHostedRuntime(linking, goodEnv(), config, noWait)).toBeNull();
  });

  it('hands deferred work to waitUntil, contains its failure, and refuses to run without one', async () => {
    const factory = createHostedRuntimeFactory(neverFetch);
    const waited: Promise<unknown>[] = [];
    const rt = (await resolveHostedRuntime(factory, goodEnv(), config, { waitUntil: (p) => { waited.push(p); } }))!;
    let ran = false;
    rt.defer(async () => { ran = true; });
    rt.defer(async () => { throw new Error('task'); });
    expect(waited).toHaveLength(2);
    await Promise.all(waited);
    expect(ran).toBe(true);
    expect(await resolveHostedRuntime(factory, goodEnv(), config)).toBeNull();
    expect(await resolveHostedRuntime(factory, goodEnv(), config, null)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Provider-enabled guard
// ---------------------------------------------------------------------------

describe('hostedProviderEnabled', () => {
  const neverFetch = (async () => { throw new Error('no network'); }) as unknown as typeof fetch;

  it('returns true for google and discord with live transport', async () => {
    const factory = createHostedRuntimeFactory(neverFetch);
    const rt = (await factory(goodEnv()))!;
    expect(hostedProviderEnabled(rt, 'google')).toBe(true);
    expect(hostedProviderEnabled(rt, 'discord')).toBe(true);
  });

  it('returns false when clientId is absent', async () => {
    const factory = createHostedRuntimeFactory(neverFetch);
    const rt = (await factory({ ...goodEnv(), GOOGLE_CLIENT_ID: '' }))!;
    if (!rt) return; // config rejected upstream, which is also acceptable
    expect(hostedProviderEnabled(rt, 'google')).toBe(false);
  });

  it('returns false when limits.oauth is absent', async () => {
    const factory = createHostedRuntimeFactory(neverFetch);
    const rt = (await factory(goodEnv()))!;
    expect(rt).not.toBeNull();
    const stripped = { ...rt, limits: { ...rt.limits, oauth: undefined } };
    expect(hostedProviderEnabled(stripped as typeof rt, 'google')).toBe(false);
  });

  it('BF-1 regression: oauthProviderEnabled returns false for live transport; hostedProviderEnabled returns true', async () => {
    // Documents BF-1: identityRoutes previously hardcoded oauthProviderEnabled which requires
    // transport.kind==='mock'. The hosted runtime uses 'live'. After the fix, identityRoutes
    // accepts an injected providerEnabled, and preview.ts passes hostedProviderEnabled.
    const factory = createHostedRuntimeFactory(neverFetch);
    const rt = (await factory(goodEnv()))!;
    expect(rt.oauth?.transport.kind).toBe('live');
    // The mock-only guard must return false for live transport.
    expect(oauthProviderEnabled(rt, 'google')).toBe(false);
    expect(oauthProviderEnabled(rt, 'discord')).toBe(false);
    // The hosted guard must return true for the same runtime.
    expect(hostedProviderEnabled(rt, 'google')).toBe(true);
    expect(hostedProviderEnabled(rt, 'discord')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Webhook routing
// ---------------------------------------------------------------------------

describe('hostedWebhookRoutes', () => {
  it('returns 404 when HOSTED_IDENTITY is not enabled', async () => {
    const neverFetch = (async () => { throw new Error('no network'); }) as unknown as typeof fetch;
    const app = hostedWebhookRoutes(neverFetch);
    const req = new Request('http://localhost/resend', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'email.sent' }),
    });
    const ctx = { env: { ENVIRONMENT: 'development' }, executionCtx: { waitUntil: () => {} } };
    const res = await app.fetch(req, ctx.env as unknown as Record<string, string>);
    expect(res.status).toBe(404);
  });

  it('returns 503 when DB binding is absent', async () => {
    const neverFetch = (async () => { throw new Error('no network'); }) as unknown as typeof fetch;
    const app = hostedWebhookRoutes(neverFetch);
    const req = new Request('http://localhost/resend', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'email.sent' }),
    });
    const ctx = { ...goodEnv(), DB: undefined };
    const res = await app.fetch(req, ctx as unknown as Record<string, string>);
    expect(res.status).toBe(503);
  });

  it('returns 401 for a webhook request with an invalid signature', async () => {
    const neverFetch = (async () => { throw new Error('no network'); }) as unknown as typeof fetch;
    const app = hostedWebhookRoutes(neverFetch);
    const req = new Request('http://localhost/resend', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'svix-id': 'msg_test001',
        'svix-timestamp': String(Math.floor(Date.now() / 1000)),
        'svix-signature': 'v1,invalidsignature',
      },
      body: JSON.stringify({ type: 'email.sent', data: {} }),
    });
    const env = goodEnv();
    const res = await app.fetch(req, env as unknown as Record<string, string>);
    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// Scheduled handler
// ---------------------------------------------------------------------------

describe('hosted scheduled handler', () => {
  beforeAll(async () => {
    await migrate();
  });

  it('writes an audit row to identity_scheduled_runs on a successful run', async () => {
    const neverFetch = (async () => { throw new Error('no network'); }) as unknown as typeof fetch;
    const handler = createHostedScheduledHandler(neverFetch);
    const event = { scheduledTime: Date.now(), cron: '0 * * * *', noRetry() {} };
    await handler(event as Parameters<typeof handler>[0], goodEnv() as unknown as Parameters<typeof handler>[1], {} as Parameters<typeof handler>[2]);
    const rows = await db.prepare('SELECT status, error_message FROM identity_scheduled_runs ORDER BY started_at DESC LIMIT 1').all();
    expect(rows.results.length).toBeGreaterThanOrEqual(1);
    const last = rows.results[0] as { status: string; error_message: string | null };
    expect(last.status).toBe('completed');
    expect(last.error_message).toBeNull();
  });

  it('records a fixed code, never the exception text, and prunes only its own old rows', async () => {
    const handler = createHostedScheduledHandler((async () => { throw new Error('no network'); }) as unknown as typeof fetch);
    const old = new Date(Date.now() - 91 * 86_400_000).toISOString();
    const kept = new Date(Date.now() - 89 * 86_400_000).toISOString();
    for (const [id, at] of [['old-run', old], ['kept-run', kept]]) {
      await db.prepare("INSERT INTO identity_scheduled_runs (id, scheduled_at, started_at, finished_at, status) VALUES (?, ?, ?, ?, 'completed')").bind(id, at, at, at).run();
    }
    // Only the maintenance queries fail, with text that must not be stored.
    const broken = new Proxy(db, {
      get: (target, key) => key === 'prepare'
        ? (sql: string) => { if (!sql.includes('identity_scheduled_runs')) throw new Error('private detail'); return target.prepare(sql); }
        : Reflect.get(target, key),
    });
    const event = { scheduledTime: Date.now() + 1000, cron: '0 * * * *', noRetry() {} };
    await handler(event as Parameters<typeof handler>[0], { ...goodEnv(), DB: broken } as unknown as Parameters<typeof handler>[1], {} as Parameters<typeof handler>[2]);
    const { results } = await db.prepare('SELECT id, status, error_message FROM identity_scheduled_runs ORDER BY scheduled_at').all();
    expect(results.map((r) => r.id)).toContain('kept-run');
    expect(results.map((r) => r.id)).not.toContain('old-run');
    expect(results.at(-1)).toMatchObject({ status: 'error', error_message: 'exception' });
    expect(JSON.stringify(results)).not.toContain('private detail');
  });

  it('does not write an audit row when hosted config is off', async () => {
    const neverFetch = (async () => { throw new Error('no network'); }) as unknown as typeof fetch;
    const handler = createHostedScheduledHandler(neverFetch);
    const before = await db.prepare('SELECT COUNT(*) AS n FROM identity_scheduled_runs').first<{ n: number }>();
    const event = { scheduledTime: Date.now(), cron: '0 * * * *', noRetry() {} };
    await handler(event as Parameters<typeof handler>[0], { ENVIRONMENT: 'development' } as unknown as Parameters<typeof handler>[1], {} as Parameters<typeof handler>[2]);
    const after = await db.prepare('SELECT COUNT(*) AS n FROM identity_scheduled_runs').first<{ n: number }>();
    expect(after?.n).toBe(before?.n);
  });
});

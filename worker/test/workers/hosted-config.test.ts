import { describe, expect, it } from 'vitest';
import { hostedConfig, parseHostedOrigin } from '../../src/lib/hosted-config';

// Synthetic values only. Secrets are random-looking placeholders that do not start with a
// forbidden word and are all distinct.
const secret = (n: number) => String(n).repeat(1) + 'k'.repeat(40) + String.fromCharCode(97 + n);
const good = () => ({
  HOSTED_IDENTITY: 'enabled', ENVIRONMENT: 'preview', SITE_ORIGIN: 'https://auth-preview.fivemdepot.com',
  RP_ID: 'auth-preview.fivemdepot.com', TRUSTED_ORIGINS: 'https://auth-preview.fivemdepot.com',
  OAUTH_CALLBACK_ORIGIN: 'https://auth-preview.fivemdepot.com',
  ACCESS_TEAM_DOMAIN: 'fivemdepot.cloudflareaccess.com', ACCESS_AUD: 'a'.repeat(64), ACCESS_OWNER_SUBJECT: 'owner-subject-0001',
  EMAIL_PROVIDER: 'resend', EMAIL_FROM: 'no-reply@dev-mail.fivemdepot.com', TURNSTILE_SITE_KEY: '0x4AAAAAAAsynth',
  GOOGLE_CLIENT_ID: '1234-abc.apps.googleusercontent.com', DISCORD_CLIENT_ID: '123456789012345678',
  SESSION_SECRET: secret(1), GOOGLE_CLIENT_SECRET: secret(2), DISCORD_CLIENT_SECRET: secret(3),
  TURNSTILE_SECRET_KEY: secret(4), EMAIL_API_KEY: secret(5), RESEND_WEBHOOK_SECRET: secret(6),
}) as Record<string, unknown>;
const reasons = (c: ReturnType<typeof hostedConfig>) => (c.mode === 'off' ? c.reasons : []);

describe('hosted identity configuration', () => {
  it('validates the approved preview configuration', () => {
    const c = hostedConfig(good());
    expect(c.mode).toBe('hosted');
    if (c.mode !== 'hosted') return;
    expect(c.rpId).toBe('auth-preview.fivemdepot.com');
    expect(c.callbacks.google).toBe('https://auth-preview.fivemdepot.com/auth/google/callback');
    expect(c.access.issuer).toBe('https://fivemdepot.cloudflareaccess.com');
    expect(c.purge).toBe('count-only');
    expect(JSON.stringify(c)).not.toContain(secret(1));
  });

  it('is off by default and for anything but the exact enable flag', () => {
    expect(hostedConfig(undefined).mode).toBe('off');
    expect(hostedConfig({}).mode).toBe('off');
    for (const flag of [undefined, '', 'true', 'ENABLED', 'on', 1, true]) expect(hostedConfig({ ...good(), HOSTED_IDENTITY: flag }).mode).toBe('off');
  });

  it('never validates production, and keeps preview and production origins apart', () => {
    expect(reasons(hostedConfig({ ...good(), ENVIRONMENT: 'production' }))).toEqual(['production_not_approved']);
    expect(reasons(hostedConfig({ ...good(), ENVIRONMENT: 'development' }))).toEqual(['ENVIRONMENT']);
    for (const SITE_ORIGIN of ['https://fivemdepot.com', 'https://www.fivemdepot.com', 'https://auth.fivemdepot.com', 'https://evil.example.com']) {
      expect(reasons(hostedConfig({ ...good(), SITE_ORIGIN, OAUTH_CALLBACK_ORIGIN: SITE_ORIGIN, TRUSTED_ORIGINS: SITE_ORIGIN }))).toContain('SITE_ORIGIN');
    }
    expect(reasons(hostedConfig({ ...good(), TRUSTED_ORIGINS: 'https://auth-preview.fivemdepot.com,https://fivemdepot.com' }))).toContain('TRUSTED_ORIGINS');
    expect(reasons(hostedConfig({ ...good(), TRUSTED_ORIGINS: 'https://other.fivemdepot.com' }))).toContain('TRUSTED_ORIGINS');
  });

  it('rejects unsafe origins, RP IDs and callback origins', () => {
    for (const v of ['http://auth-preview.fivemdepot.com', 'https://auth-preview.fivemdepot.com/', 'https://auth-preview.fivemdepot.com:8443',
      'https://*.fivemdepot.com', 'https://localhost', 'https://127.0.0.1', 'https://staff.example.invalid', 'https://user@auth-preview.fivemdepot.com',
      ' https://auth-preview.fivemdepot.com', 'https://auth-preview.fivemdepot.com/x', 5, null]) expect(parseHostedOrigin(v)).toBeNull();
    for (const RP_ID of ['localhost', 'com', 'fivemdepot.com', 'other.fivemdepot.com', 'AUTH-PREVIEW.fivemdepot.com', '*.fivemdepot.com', '']) {
      expect(reasons(hostedConfig({ ...good(), RP_ID }))).toContain('RP_ID');
    }
    expect(reasons(hostedConfig({ ...good(), OAUTH_CALLBACK_ORIGIN: 'https://auth.fivemdepot.com' }))).toContain('OAUTH_CALLBACK_ORIGIN');
  });

  it('fails closed on every missing or malformed required value and names only the key', () => {
    for (const key of Object.keys(good()).filter((k) => k !== 'HOSTED_IDENTITY')) {
      const env = good();
      delete env[key];
      const c = hostedConfig(env);
      expect(c.mode, key).toBe('off');
      expect(JSON.stringify(c)).not.toMatch(/kkkk|owner-subject/);
      env[key] = 42;
      expect(hostedConfig(env).mode, key).toBe('off');
    }
  });

  it('rejects weak, placeholder and reused secrets and non-Access team domains', () => {
    expect(reasons(hostedConfig({ ...good(), SESSION_SECRET: 'short' }))).toContain('SESSION_SECRET');
    expect(reasons(hostedConfig({ ...good(), EMAIL_API_KEY: 'synthetic' + 'x'.repeat(40) }))).toContain('EMAIL_API_KEY');
    expect(reasons(hostedConfig({ ...good(), GOOGLE_CLIENT_SECRET: secret(1) }))).toContain('SECRET_REUSE');
    for (const ACCESS_TEAM_DOMAIN of ['evil.example.com', 'x.cloudflareaccess.com.evil.com', 'https://x.cloudflareaccess.com']) {
      expect(reasons(hostedConfig({ ...good(), ACCESS_TEAM_DOMAIN }))).toContain('ACCESS_TEAM_DOMAIN');
    }
    expect(reasons(hostedConfig({ ...good(), EMAIL_FROM: 'no-reply@example.invalid' }))).toContain('EMAIL_FROM');
    expect(reasons(hostedConfig({ ...good(), EMAIL_PROVIDER: 'capture' }))).toContain('EMAIL_FROM');
  });

  it('cannot configure destructive purge', () => {
    expect(hostedConfig({ ...good(), PURGE_MODE: 'count-only' }).mode).toBe('hosted');
    for (const PURGE_MODE of ['delete', 'enabled', 'true', 1]) expect(reasons(hostedConfig({ ...good(), PURGE_MODE }))).toContain('PURGE_MODE');
  });
});

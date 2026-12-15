import { z } from 'zod';

// Hosted identity configuration (Phase 14). Default OFF and fail closed: any missing, malformed,
// unapproved or cross-environment value returns { mode: 'off' } with key names only (never
// values). Nothing here reads a request, Host header or Origin. Nothing in index.ts calls it yet:
// wiring is a separate, independently reviewed step. Production hosted identity is not approved,
// so only the protected preview environment can ever validate.

/** Exact origins the owner approved per environment. Add a production entry only with a new approval. */
export const APPROVED_HOSTED_ORIGINS = {
  preview: ['https://auth-preview.fivemdepot.com'],
  production: [],
} as const;

/** Origins that must never appear in a preview identity configuration. */
const PRODUCTION_HOSTS = new Set(['fivemdepot.com', 'www.fivemdepot.com']);
const SECRETS = ['SESSION_SECRET', 'GOOGLE_CLIENT_SECRET', 'DISCORD_CLIENT_SECRET', 'TURNSTILE_SECRET_KEY', 'EMAIL_API_KEY', 'RESEND_WEBHOOK_SECRET'] as const;
export const HOSTED_SECRET_NAMES = SECRETS;

export type HostedConfig =
  | { mode: 'off'; reasons: readonly string[] }
  | {
    mode: 'hosted';
    environment: 'preview';
    origin: string;
    rpId: string;
    rpName: string;
    trustedOrigins: readonly string[];
    callbacks: { google: string; discord: string };
    access: { issuer: string; teamDomain: string; audience: string; ownerSubject: string };
    email: { from: string };
    turnstile: { siteKey: string; hostname: string };
    googleClientId: string;
    discordClientId: string;
    /** Scheduled purge is count-only by construction. There is no destructive value. */
    purge: 'count-only';
  };

const off = (...reasons: string[]): HostedConfig => ({ mode: 'off', reasons: [...new Set(reasons)].sort() });

const hostname = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Exact https origin: no port, path, query, fragment, credentials, wildcard, IP, localhost or reserved name. */
export function parseHostedOrigin(value: unknown): { origin: string; host: string } | null {
  if (typeof value !== 'string' || value !== value.trim() || value.length > 255 || /[*\s]/.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const host = url.hostname;
  if (url.protocol !== 'https:' || url.origin !== value || url.port || url.username || url.password || value.endsWith('/')) return null;
  if (!hostname.test(host) || /^\d+(\.\d+){3}$/.test(host) || /(^|\.)(localhost|invalid|test|example|local|internal)$/.test(host)) return null;
  return { origin: url.origin, host };
}

const text = (max: number) => z.string().min(1).max(max).refine((v) => v === v.trim());
const accessDomain = z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}\.cloudflareaccess\.com$/);
const flag = z.literal('enabled');

/** Reads only the named keys of `input` (never the whole Worker env). */
export function hostedConfig(input: unknown): HostedConfig {
  if (typeof input !== 'object' || input === null) return off('config');
  const env = input as Record<string, unknown>;
  // Absent or any value other than the exact enable flag is the ordinary disabled state.
  if (!flag.safeParse(env.HOSTED_IDENTITY).success) return off('HOSTED_IDENTITY');

  const bad: string[] = [];
  if (env.ENVIRONMENT !== 'preview') return off(env.ENVIRONMENT === 'production' ? 'production_not_approved' : 'ENVIRONMENT');
  const site = parseHostedOrigin(env.SITE_ORIGIN);
  const approved: readonly string[] = APPROVED_HOSTED_ORIGINS.preview;
  if (!site || !approved.includes(site.origin) || PRODUCTION_HOSTS.has(site.host)) bad.push('SITE_ORIGIN');

  // The RP ID is the exact host or a registrable parent of it; never derived from a request.
  const rpId = typeof env.RP_ID === 'string' ? env.RP_ID : '';
  if (!site || !hostname.test(rpId) || !(site.host === rpId || site.host.endsWith('.' + rpId)) || rpId.split('.').length < 3
    || PRODUCTION_HOSTS.has(rpId)) bad.push('RP_ID');

  const list = typeof env.TRUSTED_ORIGINS === 'string' ? env.TRUSTED_ORIGINS.split(',') : [];
  const trusted = list.map(parseHostedOrigin);
  if (!list.length || list.length > 4 || trusted.some((o) => !o || !approved.includes(o.origin))
    || (site && !trusted.some((o) => o?.origin === site.origin))) bad.push('TRUSTED_ORIGINS');

  // Callbacks must live on the same origin as the application (no separate callback host).
  const callbackOrigin = parseHostedOrigin(env.OAUTH_CALLBACK_ORIGIN);
  if (!callbackOrigin || !site || callbackOrigin.origin !== site.origin) bad.push('OAUTH_CALLBACK_ORIGIN');

  const team = accessDomain.safeParse(env.ACCESS_TEAM_DOMAIN);
  if (!team.success) bad.push('ACCESS_TEAM_DOMAIN');
  const aud = text(128).regex(/^[a-f0-9]{64}$/).safeParse(env.ACCESS_AUD);
  if (!aud.success) bad.push('ACCESS_AUD');
  const sub = text(128).safeParse(env.ACCESS_OWNER_SUBJECT);
  if (!sub.success) bad.push('ACCESS_OWNER_SUBJECT');

  const from = z.email().max(254).refine((v) => v === v.toLowerCase() && !/(example|invalid|localhost|test)$/i.test(v.split('@')[1] ?? '')).safeParse(env.EMAIL_FROM);
  if (!from.success || env.EMAIL_PROVIDER !== 'resend' || (site && !from.data.endsWith('@' + site.host.split('.').slice(-2).join('.')) && !from.data.endsWith('@dev-mail.fivemdepot.com'))) bad.push('EMAIL_FROM');

  const siteKey = text(128).regex(/^[A-Za-z0-9_-]+$/).safeParse(env.TURNSTILE_SITE_KEY);
  if (!siteKey.success) bad.push('TURNSTILE_SITE_KEY');
  const google = text(256).regex(/^[A-Za-z0-9._-]+$/).safeParse(env.GOOGLE_CLIENT_ID);
  if (!google.success) bad.push('GOOGLE_CLIENT_ID');
  const discord = text(64).regex(/^\d{5,32}$/).safeParse(env.DISCORD_CLIENT_ID);
  if (!discord.success) bad.push('DISCORD_CLIENT_ID');

  for (const name of SECRETS) {
    const v = env[name];
    if (typeof v !== 'string' || v.length < 32 || v.length > 512 || v !== v.trim() || /^(synthetic|test|changeme|example)/i.test(v)) bad.push(name);
  }
  // Production-looking cross-contamination: a preview secret value may not equal another secret.
  const values = SECRETS.map((n) => env[n]).filter((v): v is string => typeof v === 'string');
  if (new Set(values).size !== values.length) bad.push('SECRET_REUSE');
  // Purge must stay count-only. Any attempt to configure otherwise is a configuration error.
  if (env.PURGE_MODE !== undefined && env.PURGE_MODE !== 'count-only') bad.push('PURGE_MODE');

  if (bad.length || !site || !team.success || !aud.success || !sub.success || !from.success || !siteKey.success || !google.success || !discord.success) {
    return off(...bad, ...(bad.length ? [] : ['config']));
  }
  return {
    mode: 'hosted', environment: 'preview', origin: site.origin, rpId, rpName: 'FiveMDepot',
    trustedOrigins: trusted.map((o) => o!.origin),
    callbacks: { google: site.origin + '/auth/google/callback', discord: site.origin + '/auth/discord/callback' },
    access: { issuer: 'https://' + team.data, teamDomain: team.data, audience: aud.data, ownerSubject: sub.data },
    email: { from: from.data }, turnstile: { siteKey: siteKey.data, hostname: site.host },
    googleClientId: google.data, discordClientId: discord.data, purge: 'count-only',
  };
}

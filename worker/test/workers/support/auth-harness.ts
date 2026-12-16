import { env } from 'cloudflare:workers';
import { createApp } from '../../../src/app';
import { accountRoutes } from '../../../src/identity/account';
import { oauthCallbackRoutes } from '../../../src/identity/oauth-callback';
import { identityRoutes } from '../../../src/identity/routes';
import type { AuthLimits, IdentityRuntime, OAuthRuntime } from '../../../src/identity/runtime';
import { publishConsentDocumentStatement } from '../../../src/lib/consent-store';
import { sha256Hex } from '../../../src/lib/identity-crypto';
import { createCaptureMailer, type MailMessage, type MockScript } from '../../../src/lib/mailer';
import { createMockTurnstile, type TurnstileRequest } from '../../../src/lib/turnstile';
import { DAY, db, MIN, syntheticEmail, T0, testKeys } from './identity-fixtures';

// Phase 4D route harness: synthetic runtime, capture mail, deterministic Turnstile, injected clock.
// Only tests construct a runtime; the deployed app never does.

export const ORIGIN = 'http://localhost:8787';
export const TERMS = 'synthetic-terms.1';
export const PRIVACY = 'synthetic-privacy.1';

/** Test-only thresholds: generous by default so unrelated tests never collide. */
export const TEST_LIMITS: AuthLimits = {
  source: { windowSeconds: 60, cap: 1000 },
  action: { windowSeconds: 60, cap: 10_000 },
  emailTarget: [{ windowSeconds: 3600, cap: 50 }],
  mail: [{ windowSeconds: 86_400, cap: 5000 }],
  account: { windowSeconds: 60, cap: 100 },
};

export async function publishConsent(document: 'terms' | 'privacy', version: string, effectiveAt: Date, createdAt = effectiveAt) {
  await publishConsentDocumentStatement(db, { document, version, contentSha256: await sha256Hex('synthetic ' + version), effectiveAt }, createdAt).run();
}

export async function publishSyntheticConsent() {
  await publishConsent('terms', TERMS, new Date(T0.getTime() - DAY));
  await publishConsent('privacy', PRIVACY, new Date(T0.getTime() - DAY));
}

let ipSeq = 0;
/** A distinct documentation-range IPv6 /64 per browser so per-source limits never collide. */
export const freshIp = () => `2001:db8:${(++ipSeq).toString(16)}::1`;

export interface Browser {
  cookies: Map<string, string>;
  csrf: string | null;
  ip: string;
}

export interface RequestOptions {
  body?: unknown;
  rawBody?: string;
  contentType?: string | null;
  csrf?: string | null;
  origin?: string | null;
  url?: string;
  headers?: Record<string, string>;
  /** API prefix (default /api/v2/auth). Phase 4G account routes use /api/v2/account. */
  base?: string;
}

type TurnstileResolver = (request: TurnstileRequest) => unknown;

export function defaultTurnstile(now: () => Date): TurnstileResolver {
  return ({ token }) => {
    const [kind, action] = token.split(':');
    const ts = now().toISOString();
    switch (kind) {
      case 'ok': return { success: true, hostname: 'localhost', action, challenge_ts: ts };
      case 'host': return { success: true, hostname: 'attacker.example', action, challenge_ts: ts };
      case 'old': return { success: true, hostname: 'localhost', action, challenge_ts: new Date(now().getTime() - 301_000).toISOString() };
      case 'dup': return { success: false, 'error-codes': ['timeout-or-duplicate'] };
      case 'throw': throw new Error('synthetic provider outage');
      case 'hang': return new Promise(() => {});
      case 'garbage': return 'not-a-verdict';
      default: return { success: false, 'error-codes': ['invalid-input-response'] };
    }
  };
}

export interface HarnessOptions {
  features?: Partial<IdentityRuntime['features']>;
  limits?: AuthLimits;
  proofs?: Partial<IdentityRuntime['proofs']>;
  turnstile?: (now: () => Date) => TurnstileResolver;
  runtime?: (rt: IdentityRuntime) => IdentityRuntime | null;
  /** Phase 4F: scripted capture transport outcome per message. */
  mailScript?: (message: MailMessage) => MockScript;
  /** Phase 4E: mock authorization server wiring (tests only). */
  oauth?: OAuthRuntime;
}

export async function authHarness(options: HarnessOptions = {}) {
  const keys = await testKeys();
  const mailer = createCaptureMailer({ origin: ORIGIN, ...(options.mailScript ? { script: options.mailScript } : {}) });
  const pending: (() => Promise<void>)[] = [];
  let now = new Date(T0);
  const clock = () => now;
  const rt: IdentityRuntime = {
    environment: 'development',
    origin: ORIGIN,
    db,
    keys,
    features: { signup: true, magicLink: true, google: false, discord: false, oauthLink: false, ...options.features },
    ...(options.oauth ? { oauth: options.oauth } : {}),
    turnstile: createMockTurnstile((options.turnstile ?? defaultTurnstile)(clock)),
    mailer,
    limits: options.limits ?? TEST_LIMITS,
    proofs: { signupTtlMs: 30 * MIN, loginTtlMs: 15 * MIN, ...options.proofs },
    clock,
    defer: (task) => {
      pending.push(task);
    },
  };
  const effective = options.runtime ? options.runtime(rt) : rt;
  const app = createApp({
    register: (a) => {
      a.route('/api/v2/auth', identityRoutes(() => effective));
      a.route('/api/v2/account', accountRoutes(() => effective));
      a.route('/auth', oauthCallbackRoutes(() => effective));
    },
  });

  let tsSeq = 0;
  const challenge = (action: 'register' | 'magic_link') => `ok:${action}:${++tsSeq}`;

  async function request(browser: Browser | null, method: string, path: string, o: RequestOptions = {}) {
    // Real requests never share an instant; D1 refuses two same-state sessions of one user at one instant.
    now = new Date(now.getTime() + 1);
    const headers = new Headers(o.headers);
    if (browser) {
      if (browser.cookies.size) headers.set('Cookie', [...browser.cookies].map(([k, v]) => `${k}=${v}`).join('; '));
      headers.set('CF-Connecting-IP', browser.ip);
    }
    const unsafe = method !== 'GET' && method !== 'HEAD';
    const origin = o.origin === undefined ? (unsafe ? ORIGIN : null) : o.origin;
    if (origin !== null) headers.set('Origin', origin);
    const csrf = o.csrf === undefined ? browser?.csrf ?? null : o.csrf;
    if (unsafe && csrf !== null) headers.set('X-CSRF-Token', csrf);
    let body: string | undefined;
    if (o.rawBody !== undefined) body = o.rawBody;
    else if (o.body !== undefined) body = JSON.stringify(o.body);
    const type = o.contentType === undefined ? (body !== undefined ? 'application/json' : null) : o.contentType;
    if (type !== null) headers.set('Content-Type', type);
    const res = await app.request((o.url ?? ORIGIN) + (o.base ?? '/api/v2/auth') + path, { method, headers, ...(body !== undefined ? { body } : {}) }, env);
    if (browser) {
      for (const line of res.headers.getSetCookie()) {
        const [pair = ''] = line.split(';');
        const eq = pair.indexOf('=');
        const name = pair.slice(0, eq);
        const value = pair.slice(eq + 1);
        if (/Max-Age=0/i.test(line) || value === '') browser.cookies.delete(name);
        else browser.cookies.set(name, value);
      }
    }
    return res;
  }

  /** Top-level GET navigation (no Origin or CSRF header), e.g. a provider redirect to the callback. */
  async function navigate(b: Browser, path: string, headers: Record<string, string> = {}) {
    now = new Date(now.getTime() + 1);
    const h = new Headers({ 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate', ...headers });
    if (b.cookies.size) h.set('Cookie', [...b.cookies].map(([k, v]) => `${k}=${v}`).join('; '));
    h.set('CF-Connecting-IP', b.ip);
    const res = await app.request(ORIGIN + path, { method: 'GET', headers: h, redirect: 'manual' }, env);
    for (const line of res.headers.getSetCookie()) {
      const [pair = ''] = line.split(';');
      const eq = pair.indexOf('=');
      b.cookies.set(pair.slice(0, eq), pair.slice(eq + 1));
    }
    return res;
  }

  /** POST /oauth/{provider}/start (or /link) and return the authorization URL. */
  async function oauthStart(b: Browser, provider: string, body: Record<string, unknown> = {}, intent: 'start' | 'link' = 'start') {
    const res = await request(b, 'POST', `/oauth/${provider}/${intent}`, { body });
    const json = res.status === 200 ? ((await res.clone().json()) as any) : null;
    return { res, url: json?.data?.authorizationUrl as string | undefined };
  }

  async function refresh(b: Browser) {
    const res = await request(b, 'GET', '/session');
    const json = (await res.json()) as any;
    b.csrf = json.data.csrf;
    return json.data;
  }

  async function browser(ip = freshIp()): Promise<Browser> {
    const b: Browser = { cookies: new Map(), csrf: null, ip };
    await refresh(b);
    return b;
  }

  async function flush() {
    while (pending.length) await Promise.all(pending.splice(0).map((task) => task()));
  }

  const tokenOf = (m: MailMessage) => new URL(m.link!).hash.slice('#token='.length);

  const captured: MailMessage[] = [];
  function take(wanted: (m: MailMessage) => boolean): MailMessage[] {
    captured.push(...mailer.drain());
    const mine = captured.filter(wanted);
    captured.splice(0, captured.length, ...captured.filter((m) => !wanted(m)));
    return mine;
  }
  /** Takes captured proof mail (messages with a link) for one address and leaves the rest. */
  const inbox = (email: string) => take((m) => m.to === email && m.link !== undefined);
  /** Takes captured link-free notices for one address. */
  const notices = (email: string) => take((m) => m.to === email && m.notice !== undefined);

  async function register(b: Browser, email: string, token = challenge('register')) {
    const res = await request(b, 'POST', '/register', { body: { email, turnstileToken: token } });
    await flush();
    return res;
  }

  async function requestLink(b: Browser, email: string, token = challenge('magic_link')) {
    const res = await request(b, 'POST', '/magic-link', { body: { email, turnstileToken: token } });
    await flush();
    return res;
  }

  /** `adoptProvider`: the claimant's explicit selection of a pending provider identity (review C3). */
  async function verify(b: Browser, token: string, adoptProvider?: 'google' | 'discord') {
    const res = await request(b, 'POST', '/verify-email', { body: { token, ...(adoptProvider ? { adoptProvider } : {}) } });
    if (res.status === 200) b.csrf = ((await res.clone().json()) as any).data.csrf;
    return res;
  }

  async function consume(b: Browser, token: string, returnTo?: string) {
    const res = await request(b, 'POST', '/magic-link/consume', { body: { token, ...(returnTo !== undefined ? { returnTo } : {}) } });
    if (res.status === 200) b.csrf = ((await res.clone().json()) as any).data.csrf;
    return res;
  }

  async function complete(b: Browser, body: Record<string, unknown> = {}) {
    const res = await request(b, 'POST', '/onboarding/complete', {
      body: { displayName: 'Synthetic Person', acceptTerms: true, termsVersion: TERMS, acknowledgePrivacy: true, privacyVersion: PRIVACY, ...body },
    });
    if (res.status === 200) b.csrf = ((await res.clone().json()) as any).data.csrf;
    return res;
  }

  /** Register + verify: a browser holding an onboarding session. */
  async function onboarding(email = syntheticEmail('claimant')) {
    const b = await browser();
    await register(b, email);
    const [mail] = inbox(email);
    if (!mail) throw new Error('harness: no signup mail');
    const res = await verify(b, tokenOf(mail));
    if (res.status !== 200) throw new Error('harness: verify ' + res.status);
    return { browser: b, email };
  }

  /** Full synthetic account with an active session. */
  async function customer(email = syntheticEmail('customer')) {
    const o = await onboarding(email);
    const res = await complete(o.browser);
    if (res.status !== 200) throw new Error('harness: complete ' + res.status);
    return o;
  }

  async function signIn(email: string, b?: Browser) {
    const br = b ?? (await browser());
    await requestLink(br, email);
    const [mail] = inbox(email);
    if (!mail) throw new Error('harness: no login mail');
    const res = await consume(br, tokenOf(mail));
    if (res.status !== 200) throw new Error('harness: consume ' + res.status);
    return br;
  }

  return {
    rt, app, mailer, keys, request, navigate, oauthStart, refresh, browser, flush, challenge, inbox, notices, tokenOf,
    register, requestLink, verify, consume, complete, onboarding, customer, signIn,
    tick: (ms: number) => {
      now = new Date(now.getTime() + ms);
    },
    now: () => now,
    pending: () => pending.length,
  };
}

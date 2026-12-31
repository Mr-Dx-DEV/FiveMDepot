import { execFileSync } from 'node:child_process';
import { createHash, createHmac, createSign, generateKeyPairSync, randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { readD1Migrations } from '@cloudflare/vitest-plugin';
import { build } from 'esbuild';
import { convertV4MiniflareOptions, Miniflare, Response as WorkerResponse, type Request as WorkerRequest } from 'miniflare';
import ts from 'typescript';
import { headersFile } from '../../../../scripts/asset-controls.mjs';

// Shared by the hosted workerd tests and the hosted browser test. Injected fetch functions hide what
// only workerd enforces: allowed redirect values, the fetch receiver, real 3xx answers and
// cancellation of work that waitUntil does not track. All configuration values are synthetic.
const ROOT = resolve(import.meta.dirname, '../../../..');
export const ORIGIN = 'https://auth-preview.fivemdepot.com';
export const EVIL = 'https://redirect-target.example.com/stolen';
export const TEAM = 'synthetic.cloudflareaccess.com';
export const CERTS = `https://${TEAM}/cdn-cgi/access/certs`;
export const RESEND = 'https://api.resend.com/emails';
export const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const PROVIDERS = {
  google: { iss: 'https://accounts.google.com', authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', second: 'https://www.googleapis.com/oauth2/v3/certs', clientId: '1234-abc.apps.googleusercontent.com' },
  discord: { iss: 'https://discord.com', authorize: 'https://discord.com/oauth2/authorize', token: 'https://discord.com/api/oauth2/token', second: 'https://discord.com/api/v10/users/@me', clientId: '123456789012345678' },
} as const;
export type Provider = keyof typeof PROVIDERS;
export const providers = Object.keys(PROVIDERS) as Provider[];

/** Commerce switched on with the real Tebex client. Its requests are answered by tebexStore() below. */
export const COMMERCE: Record<string, string> = {
  COMMERCE_ENABLED: 'enabled', TEBEX_STORE_IDENT: 'synthetic-public-token', TEBEX_PROJECT_ID: 'synthetic-project',
  TEBEX_SECRET_KEY: 'synthetic-private-key', TEBEX_WEBHOOK_SECRET: 'synthetic-tebex-webhook',
};

const secret = (n: number) => n + 'k'.repeat(40) + String.fromCharCode(97 + n);
export const HOSTED: Record<string, string> = {
  HOSTED_IDENTITY: 'enabled', ENVIRONMENT: 'preview', LOG_LEVEL: 'error', SITE_ORIGIN: ORIGIN, RP_ID: 'auth-preview.fivemdepot.com',
  TRUSTED_ORIGINS: ORIGIN, OAUTH_CALLBACK_ORIGIN: ORIGIN, ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'a'.repeat(64),
  ACCESS_OWNER_SUBJECT: 'owner-subject-0001', EMAIL_PROVIDER: 'resend', EMAIL_FROM: 'no-reply@dev-mail.fivemdepot.com',
  TURNSTILE_SITE_KEY: '0x4AAAAAAAsynth', GOOGLE_CLIENT_ID: PROVIDERS.google.clientId, DISCORD_CLIENT_ID: PROVIDERS.discord.clientId,
  SESSION_SECRET: secret(1), GOOGLE_CLIENT_SECRET: secret(2), DISCORD_CLIENT_SECRET: secret(3), TURNSTILE_SECRET_KEY: secret(4),
  EMAIL_API_KEY: secret(5), RESEND_WEBHOOK_SECRET: secret(6),
};

const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwks = { keys: [{ ...rsa.publicKey.export({ format: 'jwk' }), kid: 'synthetic-1', alg: 'RS256', use: 'sig' }] };
export function jwt(claims: Record<string, unknown>) {
  const part = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const input = part({ alg: 'RS256', typ: 'JWT', kid: 'synthetic-1' }) + '.' + part(claims);
  return input + '.' + createSign('RSA-SHA256').update(input).sign(rsa.privateKey).toString('base64url');
}

export async function bundle(entry: { file: string } | { source: string }) {
  const out = await build({
    ...('file' in entry ? { entryPoints: [resolve(ROOT, entry.file)] } : { stdin: { contents: entry.source, resolveDir: ROOT, loader: 'ts' as const } }),
    bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd', 'worker', 'browser'],
    external: ['cloudflare:*', 'node:*'], logLevel: 'silent',
  });
  return out.outputFiles[0]!.text;
}

/** The deployed compatibility settings, so the test cannot pass on a flag that production lacks. */
export const wrangler = ts.parseConfigFileTextToJson('wrangler.jsonc', readFileSync(resolve(ROOT, 'wrangler.jsonc'), 'utf8')).config as {
  compatibility_date: string; compatibility_flags?: string[]; env: { preview: { vars: Record<string, string> } };
  assets: { binding: string; html_handling: 'auto-trailing-slash'; not_found_handling: '404-page'; run_worker_first: string[] };
};
const migrations = await readD1Migrations(resolve(ROOT, 'worker/migrations'));
const registerMigrations = await readD1Migrations(resolve(ROOT, 'worker/register'));

/**
 * What `wrangler deploy --dry-run` would upload for an environment: the bundle and the list of its
 * source files. Wrangler runs the environment's own build command first. Nothing is uploaded.
 */
export function deployable(env: 'preview' | 'production') {
  mkdirSync(resolve(ROOT, '.wrangler'), { recursive: true });
  const dir = mkdtempSync(resolve(ROOT, '.wrangler/bundle-'));
  try {
    execFileSync(process.execPath, [resolve(ROOT, 'node_modules/wrangler/bin/wrangler.js'), 'deploy', '--dry-run',
      ...(env === 'preview' ? ['--env', 'preview'] : ['--env=']), '--outdir', dir], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    const file = resolve(dir, env === 'preview' ? 'preview.js' : 'index.js');
    const map = JSON.parse(readFileSync(file + '.map', 'utf8')) as { sources: string[] };
    return { code: readFileSync(file, 'utf8'), sources: map.sources.map((s) => s.replaceAll('\\', '/')) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The built public assets with the preview headers, byte for byte what `npm run build:preview` writes. */
export function previewAssets() {
  mkdirSync(resolve(ROOT, '.wrangler'), { recursive: true });
  const dir = mkdtempSync(resolve(ROOT, '.wrangler/assets-'));
  cpSync(resolve(ROOT, 'dist/public'), dir, { recursive: true });
  writeFileSync(resolve(dir, '_headers'), headersFile('preview'));
  return dir;
}

interface Basket {
  ident: string; complete: boolean; username: string | null; custom: unknown; completeUrl: string; cancelUrl: string;
  packages: { id: number; in_basket: { quantity: number; price: number } }[];
}

/** The documented Headless and Checkout API of one synthetic store (docs.tebex.io). */
export function tebexStore() {
  const packages = new Map<number, { name: string; price: number }>();
  const baskets = new Map<string, Basket>();
  const payments = new Map<string, object>();
  const basic = (user: string) => 'Basic ' + Buffer.from(`${user}:${COMMERCE.TEBEX_SECRET_KEY}`).toString('base64');
  const view = (b: Basket) => ({ data: {
    ident: b.ident, complete: b.complete, username: b.username, username_id: b.username && 1, currency: 'USD', custom: b.custom, packages: b.packages,
    links: b.complete ? [] : { checkout: `https://pay.tebex.io/${b.ident}` },
  } });
  async function answer(request: WorkerRequest): Promise<[number, unknown] | null> {
    const url = new URL(request.url);
    const user = url.hostname === 'headless.tebex.io' ? COMMERCE.TEBEX_STORE_IDENT! : url.hostname === 'checkout.tebex.io' ? COMMERCE.TEBEX_PROJECT_ID! : null;
    if (user === null) return null;
    if (request.headers.get('authorization') !== basic(user)) return [403, {}];
    const path = url.pathname.replace(`/accounts/${COMMERCE.TEBEX_STORE_IDENT}`, '');
    const route = `${request.method} ${path}`;
    if (route === 'GET /api/packages') {
      return [200, { data: [...packages].map(([id, p]) => ({ id, name: p.name, type: 'single', base_price: p.price, sales_tax: 0, total_price: p.price, currency: 'USD' })) }];
    }
    if (route === 'POST /api/baskets') {
      const body = await request.json() as { complete_url: string; cancel_url: string; custom: unknown; ip_address: string };
      if (!body.ip_address) return [422, {}];
      const b: Basket = { ident: randomUUID(), complete: false, username: null, custom: body.custom, completeUrl: body.complete_url, cancelUrl: body.cancel_url, packages: [] };
      baskets.set(b.ident, b);
      return [200, view(b)];
    }
    const [, ident, rest] = /^\/api\/baskets\/([^/]+)(\/\w+)?$/.exec(path) ?? [];
    const basket = baskets.get(ident ?? '');
    if (basket && rest === '/auth') return [200, [{ name: 'FiveM', url: `https://ident.tebex.io/${ident}?returnUrl=${encodeURIComponent(url.searchParams.get('returnUrl')!)}` }]];
    if (basket && rest === '/packages') {
      const { package_id: id, quantity } = await request.json() as { package_id: string; quantity: number };
      const item = packages.get(Number(id));
      if (!basket.username || !item) return [422, {}];
      basket.packages.push({ id: Number(id), in_basket: { quantity, price: item.price } });
      return [200, view(basket)];
    }
    if (basket && !rest) return [200, view(basket)];
    const payment = payments.get(/^\/api\/payments\/([^/]+)$/.exec(path)?.[1] ?? '');
    return payment ? [200, payment] : [404, {}];
  }
  /** What a paid basket looks like in a webhook and in the payment lookup. */
  function pay(ident: string, over: object = {}) {
    const basket = baskets.get(ident)!;
    basket.complete = true;
    const usd = (n: number) => ({ amount: n.toFixed(2), currency: 'USD' });
    const total = usd(basket.packages.reduce((sum, p) => sum + p.in_basket.price, 0));
    const subject = {
      transaction_id: 'tbx-' + randomUUID(), status: { id: 1, description: 'Complete' }, price: total, price_paid: total, custom: basket.custom,
      products: basket.packages.map((p) => ({ id: p.id, name: packages.get(p.id)!.name, quantity: p.in_basket.quantity, base_price: usd(p.in_basket.price), paid_price: usd(p.in_basket.price) })),
      ...over,
    };
    payments.set(subject.transaction_id, subject);
    return subject;
  }
  return { packages, baskets, payments, answer, pay };
}

/** Signs an event exactly as Tebex documents it and sends it from one of its addresses. */
export async function tebexEvent(w: World, type: string, subject: object, id: string = randomUUID(), date = new Date().toISOString()) {
  const body = JSON.stringify({ id, type, date, subject });
  const signature = createHmac('sha256', COMMERCE.TEBEX_WEBHOOK_SECRET!).update(createHash('sha256').update(body).digest('hex')).digest('hex');
  const res = await w.mf.dispatchFetch(ORIGIN + '/api/v2/webhooks/tebex', { method: 'POST', body,
    headers: { 'CF-Connecting-IP': '18.209.80.3', 'X-Signature': signature, 'Content-Type': 'application/json' } });
  await res.arrayBuffer();
  return res.status;
}

/** Synthetic texts, published the way scripts/owner-provision.mjs does it. Their wording is no legal text. */
export async function publishLegal(db: Pick<D1, 'prepare'>, documents: string[], version: string, effective: Date) {
  const at = effective.toISOString();
  for (const document of documents) {
    const body = `Synthetic ${document} text ${version}.\n\nIt holds no legal wording.`;
    const sha = createHash('sha256').update(body).digest('hex');
    if (document === 'terms' || document === 'privacy') {
      await db.prepare('INSERT INTO consent_documents (document, version, content_sha256, effective_at, created_at) VALUES (?, ?, ?, ?, ?)').bind(document, version, sha, at, at).run();
    }
    await db.prepare('INSERT INTO legal_texts (document, version, body, content_sha256, approval, effective_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(document, version, body, sha, 'Synthetic test approval', at, at).run();
  }
}
type D1 = Awaited<ReturnType<Miniflare['getD1Database']>>;

interface Codes { provider: Provider; challenge: string; nonce: string | null; subject: string; used: boolean }

/**
 * The Worker in local workerd behind Wrangler's own asset router, with the committed asset rules and
 * compatibility settings. Every outbound request is answered here; nothing leaves this machine.
 * `persist` keeps the database in a folder, so a test can back it up and open the copy.
 */
export function world(bindings: Record<string, string>, code: string, assets: string, https = false, persist?: string) {
  const outbound: string[] = [];
  const mails: { to: string[]; subject: string; text: string }[] = [];
  const codes = new Map<string, Codes>();
  const redirects = new Set<string>();
  const tebex = tebexStore();
  const json = (body: unknown, status = 200) => new WorkerResponse(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  async function outboundService(request: WorkerRequest) {
    const url = request.url;
    outbound.push(url);
    // Slower than any response path, so work that nothing tracks is cancelled before it finishes.
    await new Promise((done) => setTimeout(done, 100));
    if (redirects.has(url)) return new WorkerResponse(null, { status: 307, headers: { location: EVIL } });
    if (url === SITEVERIFY) {
      const form = new URLSearchParams(await request.text());
      return json({
        success: form.get('secret') === HOSTED.TURNSTILE_SECRET_KEY && form.get('response')?.split(':')[1] !== 'refused', hostname: 'auth-preview.fivemdepot.com',
        action: form.get('response')?.split(':')[0], challenge_ts: new Date(Date.now() - 1000).toISOString(),
      });
    }
    if (url === RESEND && request.headers.get('authorization') === 'Bearer ' + HOSTED.EMAIL_API_KEY) {
      mails.push(await request.json() as (typeof mails)[number]);
      return json({ id: randomUUID() });
    }
    if (url === CERTS || url === PROVIDERS.google.second) return json(jwks);
    const provider = providers.find((p) => PROVIDERS[p].token === url);
    if (provider) {
      const form = new URLSearchParams(await request.text());
      const grant = codes.get(form.get('code') ?? '');
      const challenge = createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url');
      if (!grant || grant.used || grant.provider !== provider || challenge !== grant.challenge
        || form.get('redirect_uri') !== `${ORIGIN}/auth/${provider}/callback`) return json({ error: 'invalid_grant' }, 400);
      grant.used = true;
      const iat = Math.floor(Date.now() / 1000);
      return json({
        access_token: grant.subject, token_type: 'Bearer', expires_in: 60, scope: provider === 'google' ? 'openid email' : 'identify email',
        ...(provider === 'google' ? { id_token: jwt({ iss: PROVIDERS.google.iss, aud: PROVIDERS.google.clientId, azp: PROVIDERS.google.clientId, sub: grant.subject, nonce: grant.nonce, iat, exp: iat + 60 }) } : {}),
      });
    }
    if (url === PROVIDERS.discord.second) return json({ id: request.headers.get('authorization')?.slice('Bearer '.length), username: 'synthetic' });
    const paid = await tebex.answer(request);
    return paid ? json(paid[1], paid[0]) : new WorkerResponse('unexpected', { status: 503 });
  }

  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: [{ type: 'ESModule', path: 'index.js', contents: code }], bindings, d1Databases: ['DB', 'REGISTER'], ...(persist ? { resourcePersistencePath: persist } : {}), r2Buckets: ['FILES'], outboundService,
    compatibilityDate: wrangler.compatibility_date, compatibilityFlags: wrangler.compatibility_flags ?? [],
    assets: {
      directory: assets, binding: wrangler.assets.binding, run_worker_first: wrangler.assets.run_worker_first,
      routerConfig: { has_user_worker: true, static_routing: { user_worker: wrangler.assets.run_worker_first } },
      assetConfig: { html_handling: wrangler.assets.html_handling, not_found_handling: wrangler.assets.not_found_handling },
    },
    ...(https ? { https: true, host: '127.0.0.1', port: 0 } : {}),
    handleRuntimeStdio: () => undefined,
  }));

  async function setup() {
    const db = await mf.getD1Database('DB');
    // The list Wrangler keeps as well. A recovery check compares it.
    await db.prepare('CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)').run();
    for (const m of migrations) {
      for (const q of m.queries) await db.prepare(q).run();
      await db.prepare('INSERT INTO d1_migrations (name) VALUES (?)').bind(m.name).run();
    }
    const register = await mf.getD1Database('REGISTER');
    for (const m of registerMigrations) for (const q of m.queries) await register.prepare(q).run();
    await publishLegal(db, ['terms', 'privacy', 'refunds', 'contact'], 'synthetic.1', new Date(Date.now() - 86_400_000));
    return db;
  }
  return { mf, outbound, mails, codes, redirects, tebex, setup };
}
export type World = ReturnType<typeof world>;

export async function mailTo(w: World, to: string) {
  for (let i = 0; i < 60; i++) {
    const at = w.mails.findIndex((m) => m.to[0] === to);
    if (at >= 0) return w.mails.splice(at, 1)[0]!;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error('no mail was sent to ' + to);
}
export const tokenOf = (text: string) => /#token=([\w-]{43})/.exec(text)![1]!;

/** Plays the provider's approval of a real authorization URL. Returns the callback path. */
export function grant(w: World, provider: Provider, authorizationUrl: string, subject: string) {
  const url = new URL(authorizationUrl);
  const code = 'code-' + randomUUID();
  w.codes.set(code, { provider, challenge: url.searchParams.get('code_challenge')!, nonce: url.searchParams.get('nonce'), subject, used: false });
  return `/auth/${provider}/callback?` + new URLSearchParams({ code, state: url.searchParams.get('state')!, iss: PROVIDERS[provider].iss });
}

/** The application token Cloudflare Access adds at the edge, signed by the synthetic team key. */
export function assertion(claims: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  return jwt({ type: 'app', iss: 'https://' + TEAM, aud: [HOSTED.ACCESS_AUD], sub: HOSTED.ACCESS_OWNER_SUBJECT, iat: now - 5, nbf: now - 5, exp: now + 900, ...claims });
}

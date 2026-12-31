import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LOCAL_IDENTITY } from '../../../scripts/asset-policy.mjs';
import { hostedPages } from '../../../scripts/build-hosted-pages.mjs';
import {
  assertion, bundle, CERTS, COMMERCE, deployable, EVIL, grant, HOSTED, mailTo, ORIGIN, previewAssets, PROVIDERS, providers, publishLegal, RESEND, SITEVERIFY, tebexEvent, tokenOf,
  world as start, wrangler, type Provider, type World,
} from './support/hosted-world.js';

// The preview Worker exactly as Wrangler would upload it, with the built assets, in local workerd.
const preview = deployable('preview');
const production = deployable('production');
const assets = previewAssets();
const PAGES = ['/auth', '/auth/verify', '/auth/sign-in', '/auth/reauth', '/account', '/account/profile', '/account/sessions', '/account/notifications',
  '/account/security', '/account/privacy', '/staff'];
afterAll(() => rmSync(assets, { recursive: true, force: true }));
const world = (bindings: Record<string, string>, code = preview.code) => start(bindings, code, assets);

/** A browser: cookie jar, CSRF token and address. */
async function browser(w: World, ip: string) {
  const jar = new Map<string, string>();
  let csrf = '';
  async function call(method: string, path: string, body?: unknown) {
    const res = await w.mf.dispatchFetch(ORIGIN + path, {
      method, redirect: 'manual',
      headers: {
        'CF-Connecting-IP': ip, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '),
        ...(method === 'GET' ? {} : { Origin: ORIGIN, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    for (const line of res.headers.getSetCookie()) {
      const pair = line.split(';')[0]!;
      const at = pair.indexOf('=');
      if (/Max-Age=0/i.test(line) || at === pair.length - 1) jar.delete(pair.slice(0, at));
      else jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
    const data = res.headers.get('content-type')?.includes('json') ? ((await res.json()) as any).data : (await res.text(), undefined);
    if (data?.csrf) csrf = data.csrf;
    return { status: res.status, location: res.headers.get('location'), data };
  }
  const session = () => call('GET', '/api/v2/auth/session');
  await session();
  return { call, session, cookies: () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ') };
}
type Browser = Awaited<ReturnType<typeof browser>>;

async function signUp(w: World, b: Browser, email: string, adoptProvider?: Provider) {
  const res = await b.call('POST', '/api/v2/auth/register', { email, turnstileToken: 'register:' + randomUUID() });
  expect(res.status).toBe(202);
  const mail = await mailTo(w, email);
  expect(mail.text).toContain(ORIGIN + '/auth/verify#token=');
  const verified = await b.call('POST', '/api/v2/auth/verify-email', { token: tokenOf(mail.text), ...(adoptProvider ? { adoptProvider } : {}) });
  expect(verified.status).toBe(200);
  expect(verified.data.adoptedProvider).toBe(adoptProvider ?? null);
  const done = await b.call('POST', '/api/v2/auth/onboarding/complete', {
    displayName: 'Synthetic Person', acceptTerms: true, termsVersion: 'synthetic.1', acknowledgePrivacy: true, privacyVersion: 'synthetic.1',
  });
  expect(done.status).toBe(200);
}

/** Starts a round trip and plays the provider's approval. Returns the callback path. */
async function approve(w: World, b: Browser, provider: Provider, subject: string) {
  const started = await b.call('POST', `/api/v2/auth/oauth/${provider}/start`, {});
  expect(started.status).toBe(200);
  const url = new URL(started.data.authorizationUrl);
  expect(url.origin + url.pathname).toBe(PROVIDERS[provider].authorize);
  expect(url.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/auth/${provider}/callback`);
  expect(url.searchParams.get('code_challenge_method')).toBe('S256');
  return grant(w, provider, url.href, subject);
}

describe('hosted identity in real workerd', () => {
  const w = world(HOSTED);
  let db: Awaited<ReturnType<World['setup']>>;
  beforeAll(async () => { db = await w.setup(); });
  afterAll(() => w.mf.dispose());
  const resetLimits = () => db.prepare('DELETE FROM rate_limit_counters').run();

  it('signs up and signs in by mail, and finishes deferred work after the response', async () => {
    const email = 'person@gmail.com';
    const b = await browser(w, '203.0.113.10');
    await signUp(w, b, email);
    expect(w.outbound.filter((u) => u === SITEVERIFY)).toHaveLength(1);
    await b.call('PATCH', '/api/v2/account/notifications', { loginAlerts: true });

    await resetLimits();
    expect((await b.call('POST', '/api/v2/account/reauth', { action: 'export' })).status).toBe(202);
    expect((await mailTo(w, email)).text).toContain('#token=');
    expect((await b.call('POST', '/api/v2/auth/logout', {})).status).toBe(204);

    await resetLimits();
    const fresh = await browser(w, '203.0.113.11');
    expect((await fresh.call('POST', '/api/v2/auth/magic-link', { email, turnstileToken: 'magic_link:' + randomUUID() })).status).toBe(202);
    const token = tokenOf((await mailTo(w, email)).text);
    expect((await fresh.call('POST', '/api/v2/auth/magic-link/consume', { token })).status).toBe(200);
    expect((await fresh.session()).data.state).toBe('active');
    expect((await mailTo(w, email)).text).not.toContain('#token=');
    // Recorded after the send: the whole deferred task ran, not only its first step.
    await expect.poll(async () => (await db.prepare('SELECT state FROM mail_deliveries').all()).results.map((r) => r.state)).toEqual(Array(4).fill('accepted'));
  });

  it.each(providers)('completes %s sign-up and sign-in, and refuses a replayed callback', async (provider) => {
    await resetLimits();
    const email = provider + '.person@gmail.com';
    const subject = provider === 'google' ? '10987654321' : '223456789012345678';
    const b = await browser(w, '203.0.113.20');
    const first = await approve(w, b, provider, subject);
    expect((await b.call('GET', first)).location).toBe('/auth?step=verify_email');
    await signUp(w, b, email, provider);
    await b.call('PATCH', '/api/v2/account/notifications', { loginAlerts: true });

    await resetLimits();
    const again = await browser(w, '203.0.113.21');
    const second = await approve(w, again, provider, subject);
    expect((await again.call('GET', second)).location).toBe('/account');
    expect((await again.session()).data.state).toBe('active');
    expect((await mailTo(w, email)).text).not.toContain('#token=');

    const before = w.outbound.length;
    for (const [who, path] of [[b, first], [again, second]] as const) {
      expect((await who.call('GET', path)).location).toBe('/auth?error=invalid_request');
    }
    expect(w.outbound).toHaveLength(before);
  });

  it('answers 404 on both link routes, signed in or not, and never offers linking', async () => {
    await resetLimits();
    const anonymous = await browser(w, '203.0.113.30');
    const member = await browser(w, '203.0.113.31');
    await signUp(w, member, 'linker@gmail.com');
    for (const provider of providers) {
      for (const b of [anonymous, member]) expect((await b.call('POST', `/api/v2/auth/oauth/${provider}/link`, {})).status).toBe(404);
    }
    const { data } = await member.session();
    expect(data.state).toBe('active');
    expect(data.allowedActions).not.toContain('customer.link_identity');
    expect(await db.prepare("SELECT count(*) AS n FROM oauth_transactions WHERE intent = 'link'").first('n')).toBe(0);
  });

  it('never follows a redirect from Turnstile, a provider or the mail service', async () => {
    await resetLimits();
    const b = await browser(w, '203.0.113.40');
    const register = (email: string) => b.call('POST', '/api/v2/auth/register', { email, turnstileToken: 'register:' + randomUUID() });
    const through = async (url: string, run: () => Promise<void>) => {
      const before = w.outbound.filter((u) => u === url).length;
      w.redirects.add(url);
      await run();
      w.redirects.delete(url);
      expect(w.outbound.filter((u) => u === url).length, url).toBe(before + 1);
    };
    await through(SITEVERIFY, async () => { expect((await register('redirect@gmail.com')).status).toBe(403); });
    for (const provider of providers) {
      for (const url of [PROVIDERS[provider].token, PROVIDERS[provider].second]) {
        await through(url, async () => {
          const callback = await approve(w, b, provider, '323456789012345678');
          expect((await b.call('GET', callback)).location).toBe('/auth?error=try_again');
        });
      }
    }
    await through(RESEND, async () => {
      expect((await register('redirect@gmail.com')).status).toBe(202);
      await expect.poll(() => db.prepare("SELECT count(*) AS n FROM mail_deliveries WHERE state = 'unknown'").first('n')).toBe(1);
    });
    expect(w.outbound).not.toContain(EVIL);
  });

  it('refuses a foreign origin, and records a scheduled run as completed', async () => {
    const res = await w.mf.dispatchFetch(ORIGIN + '/api/v2/auth/register', {
      method: 'POST', headers: { Origin: 'https://evil.example.com', 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.50' }, body: '{}',
    });
    expect(res.status).toBe(419);
    await res.arrayBuffer();
    const worker = await w.mf.getWorker() as unknown as { scheduled(o: { cron: string; scheduledTime: Date }): Promise<{ outcome: string }> };
    expect((await worker.scheduled({ cron: '0 * * * *', scheduledTime: new Date() })).outcome).toBe('ok');
    expect((await db.prepare('SELECT status, error_message FROM identity_scheduled_runs').all()).results).toEqual([{ status: 'completed', error_message: null }]);
  });
});

describe('Access signing keys in real workerd', () => {
  it('are fetched once per isolate, not once per request', async () => {
    const w = world(HOSTED, await bundle({ source: `
      import { hostedParts } from './worker/src/lib/hosted-runtime';
      export default { fetch: async (request: Request, env: unknown) =>
        Response.json(await hostedParts(env, { fetchImpl: fetch })!.verifyAccess(request, Date.now())) };` }));
    const token = assertion();
    const verify = async () => (await w.mf.dispatchFetch(ORIGIN, { headers: { 'Cf-Access-Jwt-Assertion': token } })).json();
    try {
      for (let i = 0; i < 3; i++) expect(await verify()).toBe(true);
      expect(w.outbound).toEqual([CERTS]);
    } finally {
      await w.mf.dispose();
    }
  });
});

describe('commerce on the hosted preview', () => {
  const w = world({ ...HOSTED, ...COMMERCE });
  let db: Awaited<ReturnType<World['setup']>>;
  beforeAll(async () => {
    db = await w.setup();
    w.tebex.packages.set(501, { name: 'Synthetic pack', price: 12.5 });
    await db.prepare(`INSERT INTO products (id, slug, title, description, rights_status, status, published_at, price_cents)
      VALUES ('p-501', 'synthetic-pack', 'Synthetic pack', '', 'verified', 'published', '2026-12-16T00:00:00.000Z', 1)`).run();
  });
  afterAll(() => w.mf.dispose());
  const scheduled = async () => (await w.mf.getWorker() as unknown as { scheduled(o: { cron: string; scheduledTime: Date }): Promise<{ outcome: string }> })
    .scheduled({ cron: '0 * * * *', scheduledTime: new Date() });

  it('copies packages, sells through the Tebex sign-in, delivers on the signed event and mails once', async () => {
    expect((await scheduled()).outcome).toBe('ok');
    expect(await db.prepare("SELECT base_minor, active FROM tebex_packages WHERE package_id = '501'").first()).toEqual({ base_minor: 1250, active: 1 });
    await db.prepare("INSERT INTO product_packages (product_id, package_id) VALUES ('p-501', '501')").run();

    const b = await browser(w, '203.0.113.70');
    expect((await b.call('GET', '/api/v2/account/orders')).status).toBe(401);
    expect((await b.call('GET', '/api/v2/store/quote?items=synthetic-pack')).data).toMatchObject({ signedIn: false, total: '$12.50' });
    expect((await b.call('GET', '/api/v2/catalogue/nav')).data).toHaveProperty('commerce', true);
    await signUp(w, b, 'shopper@gmail.com');
    // The session is known only with the request's execution context. Without it every customer got 401.
    expect((await b.call('GET', '/api/v2/account/orders'))).toMatchObject({ status: 200, data: [] });

    const started = await b.call('POST', '/api/v2/store/checkout', { items: [{ productSlug: 'synthetic-pack' }] });
    expect(started.status).toBe(201);
    const [basket] = [...w.tebex.baskets.values()];
    expect(started.data.signIn[0].url).toContain(`https://ident.tebex.io/${basket!.ident}`);
    basket!.username = 'synthetic-player';
    const ready = await b.call('POST', `/api/v2/store/checkout/${started.data.orderRef}/continue`, {});
    expect(ready.data.checkoutUrl).toBe(`https://pay.tebex.io/${basket!.ident}`);
    expect((await b.call('GET', '/api/v2/account/entitlements')).data).toEqual([]);

    const subject = w.tebex.pay(basket!.ident);
    const id = randomUUID();
    expect(await tebexEvent(w, 'payment.completed', subject, id)).toBe(200);
    expect(await tebexEvent(w, 'payment.completed', subject, id)).toBe(200);
    expect((await b.call('GET', `/api/v2/store/checkout/status/${started.data.orderRef}`)).data.order.status).toBe('paid');
    expect((await b.call('GET', '/api/v2/account/entitlements')).data).toMatchObject([{ productSlug: 'synthetic-pack', delivery: 'tebex', download: null }]);
    expect((await scheduled()).outcome).toBe('ok');
    expect((await scheduled()).outcome).toBe('ok');
    expect((await mailTo(w, 'shopper@gmail.com')).subject).toContain('order is confirmed');
    expect(w.mails).toEqual([]);

    expect(await tebexEvent(w, 'payment.refunded', subject)).toBe(200);
    expect((await b.call('GET', '/api/v2/account/entitlements')).data).toEqual([]);
  });

  it('refuses staff commerce without Access and without a staff session', async () => {
    for (const headers of [{}, { 'Cf-Access-Jwt-Assertion': assertion() }] as Record<string, string>[]) {
      const res = await w.mf.dispatchFetch(ORIGIN + '/api/v2/admin/orders', { headers });
      expect(res.status).toBe(403);
      await res.arrayBuffer();
    }
  });

  it('answers 503 when commerce is off or its flag is not exactly set', async () => {
    for (const bindings of [HOSTED, { ...HOSTED, ...COMMERCE, COMMERCE_ENABLED: 'true' }]) {
      const off = world(bindings);
      try {
        for (const path of ['/store/quote?items=a', '/account/orders', '/admin/orders', '/downloads/' + 'a'.repeat(64)]) {
          const res = await off.mf.dispatchFetch(ORIGIN + '/api/v2' + path);
          // Account paths ask for a session before anything else.
          expect(res.status, path).toBe(path.startsWith('/account') ? 401 : 503);
          await res.arrayBuffer();
        }
        expect(await tebexEvent(off, 'payment.completed', {})).toBe(503);
        // The store pages offer a checkout only with this signal.
        expect(await (await off.mf.dispatchFetch(ORIGIN + '/api/v2/catalogue/nav')).text()).not.toContain('"commerce"');
        expect(off.outbound).toEqual([]);
      } finally {
        await off.mf.dispose();
      }
    }
  });
});

describe('registration waits for the approved legal versions', () => {
  it('is closed without Terms and Privacy in force, and opens when both are', async () => {
    const w = world(HOSTED);
    try {
      const db = await w.setup();
      // Published texts cannot be deleted, so empty tables need their guards removed first.
      const { results } = await db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name IN ('consent_documents', 'legal_texts')").all<{ name: string; sql: string }>();
      for (const { name } of results) await db.prepare(`DROP TRIGGER ${name}`).run();
      for (const table of ['legal_texts', 'consent_documents']) await db.prepare(`DELETE FROM ${table}`).run();
      for (const { sql } of results) await db.prepare(sql).run();
      const b = await browser(w, '203.0.113.80');
      const register = () => b.call('POST', '/api/v2/auth/register', { email: 'early@gmail.com', turnstileToken: 'register:' + randomUUID() });
      const soon = () => new Date(Date.now() - 1000);
      const page = async (path: string) => {
        const res = await w.mf.dispatchFetch(ORIGIN + path);
        return { status: res.status, html: await res.text() };
      };
      for (const path of ['/terms', '/privacy', '/refunds', '/contact']) expect((await page(path)).html).toContain('This page is not published yet');
      expect((await b.session()).data.methods.signup).toBe(false);
      expect((await register()).status).toBe(404);
      await publishLegal(db, ['terms'], 'approved.1', soon());
      expect((await register()).status).toBe(404);
      expect(w.outbound).toEqual([]);
      // A version without its readable text opens nothing.
      await db.prepare('INSERT INTO consent_documents (document, version, content_sha256, effective_at, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind('privacy', 'no-text', '0'.repeat(64), new Date(Date.now() - 5000).toISOString(), new Date(Date.now() - 5000).toISOString()).run();
      expect((await register()).status).toBe(404);
      await publishLegal(db, ['privacy'], 'approved.1', soon());
      expect((await page('/privacy')).html).toContain('Synthetic privacy text approved.1');
      expect((await b.session()).data.methods.signup).toBe(true);
      expect((await register()).status).toBe(202);
    } finally {
      await w.mf.dispose();
    }
  });
});

describe('hosted identity stays off', () => {
  const without = (name: string) => Object.fromEntries(Object.entries(HOSTED).filter(([k]) => k !== name));
  const cases: [string, Record<string, string>][] = [
    ['production with every value', { ...HOSTED, ENVIRONMENT: 'production', SITE_ORIGIN: 'https://fivemdepot.com' }],
    ['production with preview values', { ...HOSTED, ENVIRONMENT: 'production' }],
    ['another flag value', { ...HOSTED, HOSTED_IDENTITY: 'true' }],
    ['the committed preview settings', wrangler.env.preview.vars],
    ...Object.keys(HOSTED).filter((k) => k !== 'ENVIRONMENT' && k !== 'LOG_LEVEL').map((k): [string, Record<string, string>] => ['without ' + k, without(k)]),
  ];
  it('covers the 23 reviewed configurations', () => expect(cases).toHaveLength(23));

  it.each(cases)('%s', async (_name, bindings) => {
    const w = world(bindings);
    // preview.ts refuses everything outside the preview environment before the app is reached.
    const refused = bindings.ENVIRONMENT === 'preview' ? 404 : 503;
    try {
      for (const [method, path] of [['GET', '/api/v2/auth/session'], ['POST', '/api/v2/auth/register'], ['POST', '/api/v2/auth/oauth/google/link'],
        ['GET', '/api/v2/account/profile'], ['GET', '/auth/google/callback'], ['POST', '/api/v2/webhooks/resend'],
        ['GET', '/api/v2/admin/session'], ['POST', '/api/v2/admin/session'], ...PAGES.map((page) => ['GET', page]),
        ['GET', '/auth.html'], ['GET', '/account.html'], ['GET', '/staff.html']] as [string, string][]) {
        // A valid Access assertion must not open anything that is switched off.
        const res = await w.mf.dispatchFetch(ORIGIN + path, { method, redirect: 'manual', headers: { 'Cf-Access-Jwt-Assertion': assertion() } });
        expect(res.status, path).toBe(refused);
        expect(res.headers.getSetCookie(), path).toEqual([]);
        expect(await res.text(), path).not.toMatch(/id="view"|window\.identity/);
      }
      // The storefront's own static redirect still answers /dashboard, but never leads to /account.
      const dashboard = await w.mf.dispatchFetch(ORIGIN + '/dashboard', { redirect: 'manual' });
      expect(dashboard.headers.get('location') ?? '').not.toContain('/account');
      await dashboard.arrayBuffer();
      expect(w.outbound).toEqual([]);
    } finally {
      await w.mf.dispose();
    }
  });
});

describe('preview pages from the real bundle and built assets', () => {
  const w = world(HOSTED);
  afterAll(() => w.mf.dispose());
  const get = (path: string, headers: Record<string, string> = {}, origin = ORIGIN) =>
    w.mf.dispatchFetch(origin + path, { redirect: 'manual', headers });

  it.each(PAGES)('serves the actual %s page, never the 404 page', async (path) => {
    const headers: Record<string, string> = path === '/staff' ? { 'Cf-Access-Jwt-Assertion': assertion() } : {};
    const [first, second] = [await get(path, headers), await get(path, headers)];
    expect(first.status).toBe(200);
    const html = await first.text();
    await second.arrayBuffer();
    const csp = first.headers.get('content-security-policy')!;
    const nonce = /script-src 'nonce-([^']+)'/.exec(csp)![1]!;
    expect(second.headers.get('content-security-policy')).not.toContain(nonce);
    expect(html).toContain(`<script nonce="${nonce}">(function () {`);
    expect(html).toContain(`<style nonce="${nonce}">:root{`);
    expect(html).toContain('<section id="view"></section>');
    expect(html).toContain(`data-turnstile-sitekey="${HOSTED.TURNSTILE_SITE_KEY}"`);
    expect(html).not.toMatch(/Page not found|LOCAL DEVELOPMENT|SYNTHETIC ACCOUNTS|\{\{|<!--(?:app|style)-->/);
    for (const name of Object.keys(HOSTED).filter((k) => /SECRET|API_KEY/.test(k))) expect(html).not.toContain(HOSTED[name]);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    // The widget's origin is allowed on the sign-in pages only, and nothing else is.
    expect(csp.match(/https?:[^\s;]+/g) ?? []).toEqual(path.startsWith('/auth') ? Array(2).fill('https://challenges.cloudflare.com') : []);
    expect(first.headers.get('cache-control')).toBe('no-store');
    expect(first.headers.get('referrer-policy')).toBe('no-referrer');
    expect(first.headers.get('x-robots-tag')).toContain('noindex');
  });

  it('never publishes the page files as static assets', async () => {
    for (const path of ['/js/auth.js', '/js/auth-client.js', '/js/staff-auth.js', '/js/account-new.js', '/css/identity.css', '/hosted-pages.json']) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      await res.arrayBuffer();
    }
    const asset = await get('/js/store.js');
    expect(asset.status).toBe(200);
    await asset.arrayBuffer();
  });

  it('answers only on the configured origin', async () => {
    for (const origin of ['https://fivemdepot-preview.taneon88.workers.dev', 'https://fivemdepot.com', 'http://auth-preview.fivemdepot.com']) {
      for (const path of ['/auth', '/account', '/staff']) {
        const res = await get(path, { 'Cf-Access-Jwt-Assertion': assertion() }, origin);
        expect(res.status, origin + path).toBe(404);
        await res.arrayBuffer();
      }
    }
  });

  it('keeps the legacy redirects', async () => {
    for (const [from, status, to] of [['/auth.html?mode=register', 307, '/auth?mode=register'], ['/account.html', 307, '/account'], ['/dashboard', 301, '/account'],
      ['/dashboard/', 301, '/account'], ['/dashboard/buyer', 301, '/account'], ['/dashboard/buyer.html?tab=settings', 301, '/account/profile']] as const) {
      const res = await get(from);
      expect([res.status, res.headers.get('location')], from).toEqual([status, to]);
      await res.arrayBuffer();
    }
  });
});

describe('asset versions in the preview bundle', () => {
  const w = world(HOSTED);
  beforeAll(async () => {
    const db = await w.setup();
    const seed = readFileSync(join(import.meta.dirname, '../../fixtures/catalogue.synthetic.sql'), 'utf8').replace(/^--.*$/gm, '');
    for (const sql of seed.split(/;\s*\n/).filter((q) => q.trim())) await db.prepare(sql).run();
  });
  afterAll(() => w.mf.dispose());
  const get = (path: string) => w.mf.dispatchFetch(ORIGIN + path, { redirect: 'manual' });

  it('serves consistent pricing and welcome notices with commerce disabled', async () => {
    const price = await (await get('/pricing')).text();
    expect(price).toContain('Plans and pricing. Subscription plans are not on sale yet. You can browse single products in the store.');
    const welcome = await (await get('/welcome')).text();
    expect(welcome).toContain('this page confirms no subscription and no payment');
    expect(price + welcome).not.toMatch(/trial|pricing\.js|and subscription plans|checkout and subscriptions|\$10/i);
    expect((await get('/js/pricing.js')).status).toBe(404);
  });

  // Browsers keep CSS and JS for seven days, so only a new stamp brings new code, and only on pages that are asked for again.
  it('every page is revalidated and names one current version of each file', async () => {
    const stamps = new Map<string, Set<string>>();
    const pages: [string, number][] = [['/', 200], ['/store', 200], ['/c/scripts', 200], ['/products/example-police-job', 200], ['/server-packs', 200], ['/pricing', 200],
      ['/blog', 200], ['/docs', 200], ['/cart', 200], ['/checkout', 200], ['/welcome', 200], ['/admin/', 200], ['/no-such-page', 404], ['/products/no-such-product', 404]];
    for (const [path, status] of pages) {
      const res = await get(path);
      expect(res.status, path).toBe(status);
      expect(res.headers.get('cache-control'), path).toMatch(/no-store|no-cache|max-age=0, must-revalidate/);
      const html = await res.text();
      const base = new URL(/<base href="([^"]+)"/.exec(html)?.[1] ?? path, ORIGIN + path);
      const links = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css)(?:\?[^"]*)?)"/g)].map((m) => new URL(m[1]!, base)).filter((u) => u.origin === ORIGIN);
      expect(links.length, path).toBeGreaterThan(0);
      for (const url of links) {
        expect(url.search, path + ' ' + url.pathname).toMatch(/^\?v=\d{12}$/);
        stamps.set(url.pathname, (stamps.get(url.pathname) ?? new Set()).add(url.search));
      }
    }
    expect([...stamps].filter(([, versions]) => versions.size !== 1)).toEqual([]);
    for (const [path, versions] of stamps) {
      const res = await get(path + [...versions][0]!);
      expect([res.status, res.headers.get('cache-control')], path).toEqual([200, 'public, max-age=604800']);
      expect(Buffer.from(await res.arrayBuffer()).equals(readFileSync(join(assets, path))), path).toBe(true);
    }
    expect(stamps.size).toBeGreaterThanOrEqual(20);
  });
});

describe('hosted staff access', () => {
  const now = () => Math.floor(Date.now() / 1000);
  const refused: [string, () => string | null][] = [
    ['no assertion', () => null],
    ['another audience', () => assertion({ aud: ['b'.repeat(64)] })],
    ['another person', () => assertion({ sub: 'someone-else' })],
    ['another team', () => assertion({ iss: 'https://other.cloudflareaccess.com' })],
    ['an expired assertion', () => assertion({ exp: now() - 1 })],
    ['a changed signature', () => assertion().slice(0, -8) + 'AAAAAAAA'],
    ['a service token', () => assertion({ common_name: 'service' })],
  ];
  const w = world(HOSTED);
  let db: Awaited<ReturnType<World['setup']>>;
  beforeAll(async () => { db = await w.setup(); });
  afterAll(() => w.mf.dispose());
  const call = (path: string, token: string | null, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) =>
    w.mf.dispatchFetch(ORIGIN + path, { redirect: 'manual', ...init, headers: { ...(token ? { 'Cf-Access-Jwt-Assertion': token } : {}), ...init.headers } });

  it.each(refused)('refuses the staff page and API with %s', async (_name, token) => {
    const page = await call('/staff', token());
    expect(page.status).toBe(404);
    expect(await page.text()).not.toContain('id="view"');
    const api = await call('/api/v2/admin/session', token());
    expect(api.status).toBe(403);
    expect(await api.json()).toEqual({ error: { code: 'denied', message: 'Access denied' } });
  });

  it('opens the page with a valid assertion, which alone gives no staff session', async () => {
    const page = await call('/staff', assertion());
    expect(page.status).toBe(200);
    await page.arrayBuffer();
    expect((await (await call('/api/v2/admin/session', assertion())).json() as any).error.code).toBe('denied');
    const denied = await db.prepare("SELECT count(*) AS n FROM security_events WHERE event = 'staff.denied'").first<number>('n');
    expect(denied).toBeGreaterThanOrEqual(refused.length + 1);
  });

  it('refuses a signed-in customer without an invitation, and any write without CSRF or from elsewhere', async () => {
    const b = await browser(w, '203.0.113.60');
    await signUp(w, b, 'not.staff@gmail.com');
    for (const headers of [{}, { Origin: ORIGIN }, { Origin: 'https://evil.example.com' }] as Record<string, string>[]) {
      const res = await call('/api/v2/admin/session', assertion(), {
        method: 'POST', headers: { Cookie: b.cookies(), 'Content-Type': 'application/json', ...headers }, body: '{"command":"start"}',
      });
      expect(res.status).toBe(403);
      await res.arrayBuffer();
    }
    const read = await call('/api/v2/admin/session', assertion(), { headers: { Cookie: b.cookies() } });
    expect(read.status).toBe(403);
    await read.arrayBuffer();
  });
});

describe('the production bundle holds no hosted identity or commerce code', () => {
  const HOSTED_SOURCE = /\/(?:commerce|tebex|store-commerce|webhooks-tebex|admin-commerce|entitlements|payment-check|orders\.ts|pricing\.ts|staff-operator|admin-recovery|recovery-check|decision-register|product-import)|\/(?:identity\/|preview\.ts|hosted-|resend|turnstile|access-keys|staff-|oauth-|identity-crypto|session-|mailer|csrf)|simplewebauthn|oauth4webapi/;
  const MARKERS = ['HOSTED_IDENTITY', 'api.resend.com', 'siteverify', 'oauth2.googleapis.com', 'discord.com/api', 'cloudflareaccess', 'identity_scheduled_runs',
    'TURNSTILE_SECRET_KEY', 'SESSION_SECRET', 'PRIVATE PREVIEW', 'window.identity', '__Host-fd_',
    'tebex.io', 'TEBEX_SECRET_KEY', 'TEBEX_WEBHOOK_SECRET', 'COMMERCE_ENABLED', 'commerce_issues', 'order_lines', 'entitlements', 'product_files', '/store/checkout'];

  it('by source file and by content, while the preview bundle has all of it', () => {
    expect(production.sources.some((s) => s.endsWith('worker/src/index.ts'))).toBe(true);
    expect(production.sources.filter((s) => HOSTED_SOURCE.test(s))).toEqual([]);
    expect(MARKERS.filter((m) => production.code.includes(m))).toEqual([]);
    expect(MARKERS.filter((m) => !preview.code.includes(m))).toEqual([]);
    expect(production.code).not.toMatch(/\bscheduled\s*[:(]/);
    expect(preview.code).toMatch(/\bscheduled\s*:/);
    // The owner's provisioning code is in neither of them.
    for (const { code, sources } of [preview, production]) {
      expect(sources.filter((s) => /staff-operator|owner-provision|consent-publish/.test(s))).toEqual([]);
      expect(code).not.toContain('staff_bootstrap VALUES');
    }
  });

  it.each([['hosted values', HOSTED], ['production with every value', { ...HOSTED, ENVIRONMENT: 'production', SITE_ORIGIN: 'https://fivemdepot.com' }]] as const)(
    'and answers 404 with %s', async (_name, bindings) => {
      const w = world(bindings, production.code);
      try {
        for (const path of [...PAGES, '/api/v2/auth/session', '/api/v2/account/profile', '/api/v2/admin/session', '/auth/google/callback',
          '/api/v2/store/quote?items=a', '/api/v2/account/orders', '/api/v2/admin/orders', '/api/v2/webhooks/tebex', '/api/v2/downloads/' + 'a'.repeat(64)]) {
          const res = await w.mf.dispatchFetch(bindings.SITE_ORIGIN + path, { redirect: 'manual', headers: { 'Cf-Access-Jwt-Assertion': assertion() } });
          expect(res.status, path).toBe(404);
          expect(res.headers.get('content-security-policy') ?? '', path).not.toContain("script-src 'nonce-");
          await res.arrayBuffer();
        }
        expect(await (await w.mf.dispatchFetch(bindings.SITE_ORIGIN + '/api/v2/catalogue/nav')).text()).not.toContain('"commerce"');
        expect(w.outbound).toEqual([]);
      } finally {
        await w.mf.dispose();
      }
    });
});

describe('hosted page build', () => {
  it('refuses a missing, empty, changed or lab-worded source', () => {
    const root = mkdtempSync(join(tmpdir(), 'hosted-pages-'));
    try {
      const reset = () => { for (const [name, text] of Object.entries(sources)) { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), text); } };
      const sources = Object.fromEntries(LOCAL_IDENTITY.map((n) => [n, readFileSync(n, 'utf8')]));
      reset();
      expect(Object.keys(hostedPages(root))).toEqual(LOCAL_IDENTITY);
      for (const name of LOCAL_IDENTITY) {
        rmSync(join(root, name));
        expect(() => hostedPages(root), name).toThrow();
        writeFileSync(join(root, name), '\n');
        expect(() => hostedPages(root), name).toThrow();
        reset();
      }
      for (const [from, to] of [['<!--app-->', ''], ['<!--style-->', ''], ['LOCAL DEVELOPMENT · SYNTHETIC ACCOUNTS', 'Changed'], ['<html lang="en">', '<html>'], ['<h1', '<p>name@example.invalid</p><h1']]) {
        writeFileSync(join(root, 'auth.html'), sources['auth.html']!.replace(from!, to!));
        expect(() => hostedPages(root), from).toThrow();
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

import { resolve } from 'node:path';
import { unstable_startWorker } from 'wrangler';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// End-to-end: the real Worker + static assets (dist/public) in local workerd via wrangler, using the
// local-only "development" environment. No network access to Cloudflare, no remote bindings.
const ROOT = resolve(import.meta.dirname, '../../..');

let worker: Awaited<ReturnType<typeof unstable_startWorker>>;

beforeAll(async () => {
  worker = await unstable_startWorker({
    config: resolve(ROOT, 'wrangler.jsonc'),
    env: 'development',
    envFiles: [], // ignore any local .dev.vars / .env for deterministic tests
    dev: { server: { port: 0 }, inspector: false, watch: false, persist: false },
  });
  await worker.ready;
});

afterAll(async () => {
  await worker?.dispose();
});

const get = (path: string, init?: RequestInit) =>
  worker.fetch('http://localhost' + path, { redirect: 'manual', ...init } as never) as unknown as Promise<Response>;

describe('static site served from Workers assets', () => {
  it('serves a static page with security headers from _headers', async () => {
    const res = await get('/welcome');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<title>Welcome');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
  });

  it('serves clean URLs (.htaccess parity) and redirects .html to them', async () => {
    expect((await get('/pricing')).status).toBe(200);
    expect((await get('/welcome')).status).toBe(200);
    const res = await get('/pricing.html');
    expect([301, 307, 308]).toContain(res.status);
    expect(res.headers.get('location')).toMatch(/\/pricing$/);
  });

  it('keeps /admin/ canonical so relative app.js and app.css resolve', async () => {
    const res = await get('/admin/');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('app.js');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    expect((await get('/admin/app.js')).status).toBe(200);
    // /admin serves the legacy admin.html stub, which forwards the browser to the canonical /admin/.
    const bare = await get('/admin');
    expect(bare.status).toBe(200);
    const stub = await bare.text();
    expect(stub).toContain('url=admin/');
    expect(stub).toContain("location.replace('admin/'");
  });

  it('serves the buyer dashboard and keeps the /dashboard shortcut', async () => {
    expect((await get('/dashboard/buyer')).status).toBe(200);
    const res = await get('/dashboard');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toMatch(/\/dashboard\/buyer$/);
  });

  it('caches versioned CSS/JS and images', async () => {
    expect((await get('/js/store.js?v=1')).headers.get('cache-control')).toContain('max-age=604800');
    expect((await get('/images/store/cat-default.svg')).headers.get('cache-control')).toContain('max-age=2592000');
  });

  it('returns the real 404 page with status 404 for unknown paths', async () => {
    const res = await get('/no-such-page');
    expect(res.status).toBe(404);
    expect(await res.text()).toMatch(/not found/i);
  });

  it('never serves repository-only or private files', async () => {
    for (const path of [
      '/config.php', '/config.local.example.php', '/legal.php', '/database.sql', '/.env.example', '/.htaccess',
      '/core/bootstrap.php', '/migrations/001_store_rebuild.sql', '/docs/project/PROJECT_AUDIT.md', '/AGENTS.md',
      '/package.json', '/wrangler.jsonc', '/worker/src/index.ts', '/scripts/build-assets.mjs', '/tools/bump-version.py',
      '/images/products/hotbox-cafe-shop-mlo-1.webp', '/uploads/.htaccess', '/_headers', '/_redirects',
    ]) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      const text = await res.text();
      expect(text, path).not.toMatch(/<\?php|CREATE TABLE|DB_PASS/);
    }
  });

  it('redirects the legacy sitemap script without running or exposing PHP', async () => {
    const res = await get('/sitemap.php');
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toMatch(/\/sitemap\.xml$/);
    expect(await res.text()).not.toMatch(/<\?php/);
  });
});

describe('Worker routes take precedence on /api/*', () => {
  it('keeps dashboard deep links and denies indexing on private shells', async () => {
    for (const path of ['/dashboard', '/dashboard/']) {
      const res = await get(path + '?tab=orders');
      expect(res.status).toBe(302);
      expect(res.headers.get('location')).toMatch(/\/dashboard\/buyer\?tab=orders$/);
    }
    for (const path of ['/auth','/auth.html','/staff','/account','/auth/verify','/staff/unknown']) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(res.headers.get('x-robots-tag'), path).toContain('noindex');
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
    for (const path of ['/dashboard/buyer', '/admin', '/admin/', '/checkout']) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('x-robots-tag'), path).toContain('noindex');
    }
  });

  it('returns JSON errors for the API root, unknown routes and unavailable identity endpoints', async () => {
    for (const [path, status] of [['/api', 404], ['/api/v2/admin', 404], ['/api/v1.php?r=auth/me', 503],
      ['/api/store.php?r=home', 503]] as const) {
      const res = await get(path, { headers: { 'Sec-Fetch-Mode': 'navigate', Accept: 'text/html' } });
      expect(res.status, path).toBe(status);
      expect(res.headers.get('content-type')).toContain('application/json');
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(res.headers.get('set-cookie')).toBeNull();
      expect(await res.json()).toMatchObject({ error: { code: status } });
    }
  });

  it('denies real held-back media, migration files and private paths', async () => {
    for (const path of ['/images/articles/account-and-security.webp', '/images/products/cayo-perico-bridge-1.webp',
      '/worker/migrations/0001_platform.sql', '/.dev.vars', '/.env', '/uploads/files/test.zip',
      '/.git/config', '/config.local.php', '/asset-manifest.json', '/.github/workflows/ci.yml']) {
      expect((await get(path)).status, path).toBe(404);
    }
  });

  it('serves the health endpoint', async () => {
    const res = await get('/api/health');
    expect(res.status).toBe(200);
    expect(((await res.json()) as { data: { status: string; environment: string } }).data).toMatchObject({ status: 'ok', environment: 'development' });
  });

  it('answers the legacy PHP API with the 503 upgrade envelope', async () => {
    const res = await get('/api/store.php?r=nav');
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: { type: string } }).error.type).toBe('legacy_api_unavailable');
  });
});

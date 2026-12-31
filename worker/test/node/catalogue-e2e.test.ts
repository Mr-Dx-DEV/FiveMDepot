import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { unstable_startWorker } from 'wrangler';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// End-to-end: real Worker + static assets + a local D1 prepared with the same wrangler commands
// as `npm run db:migrate:local` and `npm run db:seed:local`, persisted to a temporary folder
// (never the developer's .wrangler state, never a remote database).
const ROOT = resolve(import.meta.dirname, '../../..');
const WRANGLER = resolve(ROOT, 'node_modules/wrangler/bin/wrangler.js');
let persist: string;
let worker: Awaited<ReturnType<typeof unstable_startWorker>>;

const wrangler = (...args: string[]) =>
  execFileSync(process.execPath, [WRANGLER, ...args, '--local', '--env', 'development', '--persist-to', persist], {
    cwd: ROOT, stdio: 'pipe', env: { ...process.env, CI: 'true', WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' },
  }).toString();

beforeAll(async () => {
  persist = mkdtempSync(join(tmpdir(), 'depot-d1-'));
  wrangler('d1', 'migrations', 'apply', 'fivemdepot-dev');
  wrangler('d1', 'execute', 'fivemdepot-dev', '--file', 'worker/fixtures/catalogue.synthetic.sql');
  worker = await unstable_startWorker({
    config: resolve(ROOT, 'wrangler.jsonc'),
    env: 'development',
    envFiles: [],
    dev: { server: { port: 0 }, inspector: false, watch: false, persist },
  });
  await worker.ready;
});

afterAll(async () => {
  await worker?.dispose();
  if (persist) rmSync(persist, { recursive: true, force: true });
});

const get = (path: string) => worker.fetch('http://localhost' + path, { redirect: 'manual' } as never) as unknown as Promise<Response>;

describe('catalogue routes reach the Worker before static assets', () => {
  it('server-renders product, category and store pages from local D1', async () => {
    for (const [path, needle] of [['/products/example-police-job', '<h1>Example Police Job</h1>'], ['/c/scripts', '<h1>Scripts</h1>'],
      ['/store', '<h1>All Products</h1>']] as const) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('x-request-id'), path).toBeTruthy();
      expect(res.headers.get('x-robots-tag'), path).toBe('noindex, nofollow');
      const html = await res.text();
      expect(html, path).toContain(needle);
      expect(html, path).toContain('<base href="/">');
    }
  });

  it('serves the JSON catalogue API used by the storefront', async () => {
    const res = await get('/api/v2/catalogue/categories/all?sort=price-low');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { meta: { total: number } } };
    expect(body.data.meta.total).toBe(6);
  });

  it('keeps the template assets resolvable from nested URLs', async () => {
    const html = await (await get('/products/example-police-job')).text();
    const script = /<script src="(js\/product\.js\?v=\d+)"/.exec(html)?.[1];
    expect(script).toBeTruthy();
    expect((await get('/' + script)).status).toBe(200);
  });

  it('answers unknown products with the real 404 page', async () => {
    const res = await get('/products/does-not-exist');
    expect(res.status).toBe(404);
    expect(await res.text()).toMatch(/not found/i);
  });
});

describe('legacy URLs and crawl files', () => {
  it('redirects query-string legacy URLs in the Worker and plain ones through _redirects', async () => {
    for (const [from, to] of [['/product.html?slug=example-police-job', '/products/example-police-job'], ['/category.html?c=vehicles', '/c/vehicles'],
      ['/shop.html?category=mlo', '/c/mlos-maps'], ['/free-assets.html', '/c/free-assets'], ['/free-assets', '/c/free-assets'], ['/sitemap.php', '/sitemap.xml']] as const) {
      const res = await get(from);
      expect(res.status, from).toBe(301);
      expect(new URL(res.headers.get('location') ?? '', 'http://localhost').pathname + new URL(res.headers.get('location') ?? '', 'http://localhost').search, from).toBe(to);
    }
  });

  it('generates robots.txt and sitemap.xml', async () => {
    expect(await (await get('/robots.txt')).text()).toBe('User-agent: *\nDisallow: /\n');
    const xml = await (await get('/sitemap.xml')).text();
    expect(xml).toContain('/products/example-police-job</loc>');
  });

  it('routes home, packs, pricing and resources through the Worker with page protections', async () => {
    for (const path of ['/', '/pricing', '/server-packs', '/docs', '/docs/product-details']) {
      const res = await get(path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('x-request-id'), path).toBeTruthy();
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
      expect(res.headers.get('x-robots-tag')).toContain('noindex');
      const html = await res.text();
      if (path === '/') expect(html).toContain('<title>FiveMDepot');
      expect(html).toContain('rel="canonical" href="http://localhost:8787' + path + '"');
    }
    expect((await get('/welcome')).headers.get('x-request-id')).toBeNull();
  });

  it('redirects the legacy landing pages and guide links in a single hop', async () => {
    for (const [from, to] of [['/index.html', '/'], ['/server-packs.html', '/server-packs'], ['/pricing.html', '/pricing'],
      ['/welcome.html', '/welcome'], ['/documentation.html?type=doc&slug=product-details', '/docs/product-details']] as const) {
      const res = await get(from);
      expect(res.status, from).toBe(301);
      expect(new URL(res.headers.get('location') ?? '', 'http://localhost').pathname).toBe(to);
    }
  });

  it('still denies held-back media, fixtures and migrations', async () => {
    for (const path of ['/images/products/cayo-perico-bridge-1.webp', '/worker/fixtures/catalogue.synthetic.sql', '/worker/migrations/0003_catalogue.sql',
      '/robots.txt.bak', '/c/../../wrangler.jsonc']) {
      const res = await get(path);
      expect([404, 301, 307, 308], path).toContain(res.status);
      expect(await res.text(), path).not.toMatch(/CREATE TABLE|INSERT INTO|compatibility_date/);
    }
  });
});

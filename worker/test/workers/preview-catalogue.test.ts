import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, expect, it } from 'vitest';
import { createApp } from '../../src/app';

// Isolated Miniflare DB. Vary the environment flags without using a remote binding.
const local = env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[]; TEST_PREVIEW: D1Migration[] };
const app = createApp();
const origin = 'https://preview.example.test';
const request = (path: string, environment = 'preview') => app.request(path, {}, Object.defineProperties(
  Object.create(env as object), { ENVIRONMENT: { value: environment }, SITE_ORIGIN: { value: origin } },
));
const api = '/api/v2/catalogue';

beforeAll(async () => {
  await applyD1Migrations(local.DB, local.TEST_MIGRATIONS);
  const statements = local.TEST_PREVIEW.flatMap(f => f.queries.map(q => local.DB.prepare(q)));
  await local.DB.batch(statements);
  await local.DB.batch(statements);
});

it('keeps the preview fixture repeatable with exactly 25 distinct visible products', async () => {
  expect(await local.DB.prepare('SELECT count(*) AS n FROM products').first('n')).toBe(28);
  const seen = new Set<string>();
  for (const page of [1, 2]) {
    const res = await request(api + '/categories/all?page=' + page);
    const { data } = await res.json<{ data: { products: { slug: string }[]; meta: unknown } }>();
    expect(data.meta).toEqual({ page, total: 25, pages: 2, per_page: 24 });
    expect(data.products).toHaveLength(page === 1 ? 24 : 1);
    for (const p of data.products) seen.add(p.slug);
  }
  expect(seen.size).toBe(25);
});

it('uses the configured HTTPS preview origin while denying indexing', async () => {
  for (const path of ['/store', '/c/jobs', '/products/preview-ferry-job']) {
    const res = await request(path);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    const html = await res.text();
    expect(html).toContain(`<link rel="canonical" href="${origin + path}">`);
    expect(html).toContain(`<meta property="og:url" content="${origin + path}">`);
    expect(html).not.toMatch(/"@type":"(Offer|Review|AggregateRating)"/);
  }
  expect(await (await request('/robots.txt')).text()).toBe('User-agent: *\nDisallow: /\n');
});

it('keeps both drafts and the archived control out of pages, API and sitemap', async () => {
  const xml = await (await request('/sitemap.xml')).text();
  expect(xml.split(origin + '/products/')).toHaveLength(26);
  for (const slug of ['preview-draft', 'preview-unverified', 'preview-archived']) {
    expect(xml).not.toContain(slug);
    for (const base of ['', api]) expect((await request(base + '/products/' + slug)).status).toBe(404);
  }
});

it('excludes preview fixtures under production visibility rules', async () => {
  const res = await request(api + '/categories/all', 'production');
  expect(await res.json()).toMatchObject({ data: { products: [], meta: { total: 0 } } });
  expect((await request('/products/preview-ferry-job', 'production')).status).toBe(404);
  expect(await (await request('/sitemap.xml', 'production')).text()).not.toMatch(/\/products\/|\/c\//);
});

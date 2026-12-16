import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';

// /api/v2/catalogue through the real Worker entry point with local D1 + synthetic fixtures.
const testEnv = env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[]; TEST_FIXTURES: D1Migration[] };
const fetchWorker = (path: string, init?: RequestInit) => exports.default.fetch(new Request('http://localhost' + path, init));
const getJson = async (path: string) => {
  const res = await fetchWorker(path);
  return { res, body: (await res.json()) as any };
};
/**
 * Same Worker code with other environment values (bindings are inherited from the test env).
 * Own properties are defined, not assigned: assignment would reach the shared env through its setter.
 */
const withEnv = (overrides: Record<string, unknown>) =>
  Object.defineProperties(Object.create(env as object), Object.fromEntries(Object.entries(overrides).map(([k, value]) => [k, { value, enumerable: true }])));

beforeAll(async () => {
  await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
  for (const f of testEnv.TEST_FIXTURES) await testEnv.DB.batch(f.queries.map((q) => testEnv.DB.prepare(q)));
});

const PUBLIC = ['example-police-job', 'example-garage-system', 'example-sports-coupe', 'example-diner-interior', 'example-streetwear-pack', 'example-starter-server-pack'];
const HIDDEN = ['example-draft-script', 'example-archived-vehicle', 'example-unverified-script'];
const slugs = (list: Array<{ slug: string }>) => list.map((p) => p.slug);

describe('GET /api/v2/catalogue/nav', () => {
  it('returns the active tree with promoted orphans, counts and public settings only', async () => {
    const { res, body } = await getJson('/api/v2/catalogue/nav');
    expect(res.status).toBe(200);
    expect(Object.keys(body)).toEqual(['data']);
    const roots = body.data.categories.map((c: any) => c.slug);
    expect(roots).toEqual(['server-packs', 'scripts', 'clothing', 'vehicles', 'mlos-maps', 'free-assets', 'coming-soon', 'legacy-addons']);
    expect(roots).not.toContain('retired');
    const scripts = body.data.categories.find((c: any) => c.slug === 'scripts');
    expect(scripts.product_count).toBe(2); // the draft script is not counted
    expect(scripts.children.map((c: any) => c.slug)).toEqual(['jobs']);
    expect(scripts.cover_url).toBe('/images/photos/police-640.jpg');
    expect(body.data.settings).toMatchObject({ site_name: 'FiveMDepot', legal_name: '', support_email: '' });
    expect(body.data.promo).toBeNull();
    expect(JSON.stringify(body)).not.toMatch(/fx-|all_tag_ids|rights_status|"id":/);
  });

  it('is public, cookieless and revalidated on every request', async () => {
    const res = await fetchWorker('/api/v2/catalogue/nav');
    expect(res.headers.get('cache-control')).toBe('no-cache');
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
  });
});

describe('GET /api/v2/catalogue/categories/:slug (CAT-2)', () => {
  it('lists every public product for "all" with legacy pagination meta', async () => {
    const { res, body } = await getJson('/api/v2/catalogue/categories/all');
    expect(res.status).toBe(200);
    expect(new Set(slugs(body.data.products))).toEqual(new Set(PUBLIC));
    expect(body.data.meta).toEqual({ total: 6, page: 1, per_page: 24, pages: 1 });
    expect(body.meta).toEqual(body.data.meta);
    expect(body.data.category.slug).toBe('all');
    for (const hidden of HIDDEN) expect(JSON.stringify(body)).not.toContain(hidden);
  });

  it('includes products tagged for sub-categories and builds the breadcrumb', async () => {
    const { body } = await getJson('/api/v2/catalogue/categories/jobs');
    expect(slugs(body.data.products)).toEqual(['example-police-job']);
    expect(body.data.breadcrumb).toEqual([{ name: 'Scripts', slug: 'scripts' }, { name: 'Jobs', slug: 'jobs' }]);
    const parent = await getJson('/api/v2/catalogue/categories/scripts');
    expect(new Set(slugs(parent.body.data.products))).toEqual(new Set(['example-police-job', 'example-garage-system']));
    expect(parent.body.data.children.map((c: any) => c.slug)).toEqual(['jobs']);
  });

  it('returns an empty listing for a category without tags, and lists promoted orphans', async () => {
    expect((await getJson('/api/v2/catalogue/categories/coming-soon')).body.data).toMatchObject({ products: [], meta: { total: 0, pages: 0 } });
    expect(slugs((await getJson('/api/v2/catalogue/categories/legacy-addons')).body.data.products)).toEqual(['example-garage-system']);
  });

  it('applies the five sorts deterministically', async () => {
    const order = async (sort: string) => slugs((await getJson('/api/v2/catalogue/categories/all?sort=' + sort)).body.data.products);
    expect(await order('price-low')).toEqual(['example-diner-interior', 'example-streetwear-pack', 'example-sports-coupe', 'example-garage-system', 'example-police-job', 'example-starter-server-pack']);
    expect((await order('price-high'))[0]).toBe('example-starter-server-pack');
    expect((await order('newest'))[0]).toBe('example-sports-coupe');
    expect((await order('popular'))[0]).toBe('example-diner-interior');
    expect((await order('featured')).slice(0, 3)).toEqual(['example-sports-coupe', 'example-starter-server-pack', 'example-police-job']);
    expect(await order('rating')).toEqual(await order('featured'));
  });

  it('searches titles and descriptions, case-insensitively and literally', async () => {
    expect(slugs((await getJson('/api/v2/catalogue/categories/all?q=COUPE')).body.data.products)).toEqual(['example-sports-coupe']);
    expect(slugs((await getJson('/api/v2/catalogue/categories/all?q=evidence')).body.data.products)).toEqual(['example-police-job']);
    expect(slugs((await getJson('/api/v2/catalogue/categories/all?q=unmatched-term')).body.data.products)).toEqual([]);
    expect(slugs((await getJson('/api/v2/catalogue/categories/all?q=duty')).body.data.products)).toEqual(['example-police-job']);
    for (const q of ['%', '_', "' OR 1=1 --", '"; DROP TABLE products; --', 'x'.repeat(100)]) {
      const { res, body } = await getJson('/api/v2/catalogue/categories/all?q=' + encodeURIComponent(q));
      expect(res.status, q).toBe(200);
      expect(body.data.products, q).toEqual([]);
    }
    expect(await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM products').first('n')).toBe(9);
  });

  it('filters by sale-aware price range in dollars', async () => {
    const { body } = await getJson('/api/v2/catalogue/categories/all?min=10&max=20');
    expect(new Set(slugs(body.data.products))).toEqual(new Set(['example-police-job', 'example-garage-system'])); // 19.99 sale, 14.00
    expect(slugs((await getJson('/api/v2/catalogue/categories/all?max=0')).body.data.products).sort()).toEqual(['example-diner-interior', 'example-streetwear-pack']);
  });

  it('combines tag filters with OR inside a group and AND across groups, ignoring unknown tags', async () => {
    const or = await getJson('/api/v2/catalogue/categories/all?tags=qbcore,qbox');
    expect(new Set(slugs(or.body.data.products))).toEqual(new Set(['example-police-job', 'example-garage-system', 'example-starter-server-pack']));
    const and = await getJson('/api/v2/catalogue/categories/all?tags=qbcore,police');
    expect(slugs(and.body.data.products)).toEqual(['example-police-job']);
    const unknown = await getJson('/api/v2/catalogue/categories/all?tags=no-such-tag');
    expect(unknown.body.data.meta.total).toBe(6);
  });

  it('reports filter groups with counts for the unfiltered category', async () => {
    const { body } = await getJson('/api/v2/catalogue/categories/scripts?tags=qbox');
    const groups = Object.fromEntries(body.data.filters.map((g: any) => [g.slug, g.tags.map((t: any) => [t.slug, t.count])]));
    expect(groups.framework).toEqual([['esx', 1], ['qbcore', 1], ['qbox', 1]]);
    expect(groups.pricing).toBeUndefined(); // show_as_filter = 0
  });

  it('pages through results', async () => {
    const one = await getJson('/api/v2/catalogue/categories/all?sort=price-low&per_page=4&page=1');
    const two = await getJson('/api/v2/catalogue/categories/all?sort=price-low&per_page=4&page=2');
    expect(one.body.data.products).toHaveLength(4);
    expect(two.body.data.products).toHaveLength(2);
    expect(two.body.data.meta).toEqual({ total: 6, page: 2, per_page: 4, pages: 2 });
    expect((await getJson('/api/v2/catalogue/categories/all?page=99')).body.data.products).toEqual([]);
  });

  it('handles many tag filters in one bound parameter (no 100-parameter limit)', async () => {
    const many = Array.from({ length: 20 }, (_, i) => `tag-${i}`).join(',');
    const { res } = await getJson('/api/v2/catalogue/categories/all?tags=' + many);
    expect(res.status).toBe(200);
  });

  it('rejects invalid query values with field errors', async () => {
    for (const [qs, field] of [['sort=cheapest', 'sort'], ['page=0', 'page'], ['page=1.5', 'page'], ['page=abc', 'page'], ['per_page=61', 'per_page'],
      ['min=-1', 'min'], ['min=1.234', 'min'], ['min=20&max=10', 'max'], ['tags=Bad%20Tag', 'tags'], ['q=' + 'x'.repeat(101), 'q'],
      ['tags=' + Array.from({ length: 21 }, (_, i) => `t${i}`).join(','), 'tags'], ['sort=newest&sort=popular', 'sort']] as const) {
      const { res, body } = await getJson('/api/v2/catalogue/categories/all?' + qs);
      expect(res.status, qs).toBe(422);
      expect(body.error.type, qs).toBe('validation_failed');
      expect(Object.keys(body.error.fields).some((k) => k === field || k.startsWith(field + '.')), qs).toBe(true);
    }
  });

  it('answers unknown, inactive and malformed categories with 404', async () => {
    for (const slug of ['nope', 'retired', 'Scripts', 'a%20b', '..%2f..%2fetc']) {
      const { res, body } = await getJson('/api/v2/catalogue/categories/' + slug);
      expect(res.status, slug).toBe(404);
      expect(body.error).toMatchObject({ code: 404, type: 'not_found', message: 'Category not found' });
    }
  });
});

describe('GET /api/v2/catalogue/products/:slug (CAT-3)', () => {
  it('returns the detail with sanitised HTML, categories, breadcrumb and related products', async () => {
    const { res, body } = await getJson('/api/v2/catalogue/products/example-police-job');
    expect(res.status).toBe(200);
    const p = body.data;
    expect(p).toMatchObject({ slug: 'example-police-job', price: 24.99, sale_price: 19.99, price_cents: 2499, currency: 'USD', features: ['Duty system', 'Evidence lockers'] });
    expect(p.description_html).toContain('<a href="https://example.com/docs" rel="noopener nofollow" target="_blank">');
    expect(p.install_html).toBe('<ol><li>Copy the folder</li><li>Add it to the server config</li></ol>');
    expect(p.categories.map((c: any) => c.slug).sort()).toEqual(['jobs', 'scripts']);
    expect(p.breadcrumb.length).toBeGreaterThan(0);
    expect(slugs(p.related)).toEqual(['example-garage-system', 'example-starter-server-pack']); // popular: most downloads first
    expect(p).toMatchObject({ reviews: [], rating: 0, review_count: 0, rating_distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
    expect(p.seller_info).toEqual({ name: 'FiveMDepot', official: true });
    // Product ids stay public (cart and wishlist use them, as in store.php); internal fields do not.
    expect(JSON.stringify(body)).not.toMatch(/rights_status|"status"|"user_id"|all_tag_ids/);
  });

  it('renders legacy plain-text descriptions safely', async () => {
    const { body } = await getJson('/api/v2/catalogue/products/example-sports-coupe');
    expect(body.data.description_html).toBe('Synthetic development fixture stored as legacy plain text.<br>\nFast &amp; light, with an invented handling file.');
  });

  it('returns server pack metadata only for packs', async () => {
    expect((await getJson('/api/v2/catalogue/products/example-starter-server-pack')).body.data.pack).toEqual({ resources: 42, frameworks: ['QBCore'], lifetime_updates: true });
    expect((await getJson('/api/v2/catalogue/products/example-garage-system')).body.data.pack).toBeNull();
  });

  it('hides drafts, archived and unverified products, and unknown or malformed slugs', async () => {
    for (const slug of [...HIDDEN, 'nope', 'fx-p-police-job', 'EXAMPLE-POLICE-JOB', "x'or'1'='1"]) {
      const { res, body } = await getJson('/api/v2/catalogue/products/' + encodeURIComponent(slug));
      expect(res.status, slug).toBe(404);
      expect(body.error.message).toBe('Product not found');
    }
  });

  it('filters held-back media out of stored screenshots', async () => {
    await testEnv.DB.prepare("UPDATE products SET screenshots = ? WHERE id = 'fx-p-garage'")
      .bind(JSON.stringify(['images/products/held-back.webp', 'images/photos/scripts-640.jpg', 'javascript:alert(1)'])).run();
    const { body } = await getJson('/api/v2/catalogue/products/example-garage-system');
    expect(body.data.screenshots).toEqual(['/images/photos/scripts-640.jpg']);
    expect(body.data.image).toBe('/images/photos/scripts-640.jpg');
    await testEnv.DB.prepare("UPDATE products SET screenshots = '[]' WHERE id = 'fx-p-garage'").run();
  });
});

describe('GET /api/v2/catalogue/home and /packs', () => {
  it('returns product rows, popular tags and stats without invented reviews', async () => {
    const { res, body } = await getJson('/api/v2/catalogue/home');
    expect(res.status).toBe(200);
    const d = body.data;
    expect(slugs(d.featured)).toEqual(['example-sports-coupe', 'example-starter-server-pack', 'example-police-job']);
    expect(slugs(d.free).sort()).toEqual(['example-diner-interior', 'example-streetwear-pack']);
    expect(slugs(d.packs)).toEqual(['example-starter-server-pack']);
    expect(d.new).toHaveLength(6);
    expect(d).toMatchObject({ sections: [], faqs: [], reviews: [], features_configured: false });
    expect(d.stats).toEqual({ products: 6, downloads: 340 + 120 + 75 + 900 + 410 + 50, reviews: 0, rating: 0 });
    expect(d.popular_tags[0]).toEqual({ name: 'Free', slug: 'free', cnt: 2 });
  });

  it('returns server packs with their details and totals', async () => {
    const { body } = await getJson('/api/v2/catalogue/packs');
    expect(body.data.totals).toEqual({ resources: 42, packs: 1 });
    expect(body.data.packs[0]).toMatchObject({ slug: 'example-starter-server-pack', features: ['Configured jobs', 'Economy'], downloads: 50 });
  });
});

describe('catalogue safety', () => {
  it('never shows synthetic fixtures in production', async () => {
    const app = createApp();
    const prod = withEnv({ ENVIRONMENT: 'production', SITE_ORIGIN: 'https://fivemdepot.com' });
    const list = (await (await app.request('/api/v2/catalogue/categories/all', {}, prod)).json()) as any;
    expect(list.data.products).toEqual([]);
    expect((await app.request('/api/v2/catalogue/products/example-police-job', {}, prod)).status).toBe(404);
    const nav = (await (await app.request('/api/v2/catalogue/nav', {}, prod)).json()) as any;
    expect(nav.data.categories.every((c: any) => c.product_count === 0)).toBe(true);
  });

  it('answers 503 when no database is bound (preview and production today)', async () => {
    const app = createApp();
    const res = await app.request('/api/v2/catalogue/nav', {}, withEnv({ DB: undefined }));
    expect(res.status).toBe(503);
    expect(((await res.json()) as any).error).toMatchObject({ code: 503, type: 'catalogue_unavailable' });
  });

  it('is read-only', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const res = await fetchWorker('/api/v2/catalogue/products/example-police-job', { method, body: method === 'DELETE' ? undefined : '{}' });
      expect(res.status, method).toBe(405);
      expect(res.headers.get('allow')).toBe('GET, HEAD');
    }
    expect((await fetchWorker('/api/v2/catalogue/nav', { method: 'HEAD' })).status).toBe(200);
  });

  it('does not leak SQL or stack details on database errors', async () => {
    const app = createApp();
    const broken = { prepare: () => { throw new Error('D1_ERROR: no such table: products SQLITE_ERROR'); }, batch: () => Promise.reject(new Error('D1_ERROR: no such table')) };
    const res = await app.request('/api/v2/catalogue/nav', {}, withEnv({ DB: broken }));
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toMatch(/D1_ERROR|SQLITE|no such table|at /);
  });

  it('keeps the legacy store endpoint closed', async () => {
    expect((await fetchWorker('/api/store.php?r=nav')).status).toBe(503);
  });
});

describe('independent catalogue regressions', () => {
  it('limits pack metadata to the public fields on both endpoints', async () => {
    const db = testEnv.DB;
    const saved = await db.prepare("SELECT pack_meta FROM products WHERE id='fx-p-starter-pack'").first<string>('pack_meta');
    const update = db.prepare("UPDATE products SET pack_meta=? WHERE id='fx-p-starter-pack'");
    try {
      await update.bind(JSON.stringify({ resources: 2, internal: 'private', download_url: '/uploads/example.zip', frameworks: 'wrong shape', features: ['One', {}] })).run();
      const detail = (await getJson('/api/v2/catalogue/products/example-starter-server-pack')).body.data;
      const list = (await getJson('/api/v2/catalogue/packs')).body.data;
      expect(detail.pack).toEqual({ resources: 2, features: ['One'] });
      expect(list.packs[0].pack).toEqual(detail.pack);
    } finally { await update.bind(saved).run(); }
  });

  it('omits fixture categories, settings and even mislabelled fixture products in production', async () => {
    const prod = withEnv({ ENVIRONMENT: 'production', SITE_ORIGIN: 'https://fivemdepot.com' });
    const app = createApp();
    const update = testEnv.DB.prepare("UPDATE products SET rights_status=? WHERE id='fx-p-police-job'");
    try {
      await update.bind('verified').run();
      for (const path of ['/api/v2/catalogue/nav', '/api/v2/catalogue/home', '/api/v2/catalogue/categories/all', '/sitemap.xml']) {
        const res = await app.request(path, {}, prod);
        expect(res.status).toBe(200);
        expect(await res.text()).not.toMatch(/synthetic|example-police-job|legacy-addons/i);
      }
      expect((await app.request('/c/scripts', {}, prod)).status).toBe(404);
    } finally { await update.bind('synthetic').run(); }
  });

  it('keeps future and invalid publication times out of all public listings', async () => {
    const db = testEnv.DB;
    for (const time of ['2999-12-01T00:00:00.000Z', '2026-11-01TbadZ']) {
      try {
        await db.prepare("INSERT INTO products(id,slug,title,price_cents,status,rights_status,published_at) VALUES ('later','later','Later',10,'published','synthetic',?)").bind(time).run();
        expect((await fetchWorker('/api/v2/catalogue/products/later')).status).toBe(404);
        expect((await getJson('/api/v2/catalogue/categories/all')).body.meta.total).toBe(6);
        expect(await (await fetchWorker('/sitemap.xml')).text()).not.toContain('/products/later');
      } finally { await db.prepare("DELETE FROM products WHERE id='later'").run(); }
    }
  });

  it('includes zero-cost sales in the free row and SSR', async () => {
    const update = testEnv.DB.prepare("UPDATE products SET sale_price_cents=? WHERE id='fx-p-garage'");
    try {
      await update.bind(0).run();
      expect(slugs((await getJson('/api/v2/catalogue/home')).body.data.free)).toContain('example-garage-system');
      expect(await (await fetchWorker('/products/example-garage-system')).text()).toContain('<b>Free</b>');
    } finally { await update.bind(null).run(); }
  });

  it('rejects repeated and non-decimal pagination parameters', async () => {
    for (const query of ['page=1&page=2', 'page=0x2', 'per_page=2e1']) {
      expect((await fetchWorker('/api/v2/catalogue/categories/all?' + query)).status).toBe(422);
    }
  });
});

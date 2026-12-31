import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';

// Server-rendered catalogue pages, legacy redirects and crawl files (CAT-9, PLT-7, PLT-8).
// Templates come from the built static assets (npm test builds dist/public first).
const testEnv = env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[]; TEST_FIXTURES: D1Migration[] };
const get = (path: string) => exports.default.fetch(new Request('http://localhost' + path, { redirect: 'manual' }));
const withEnv = (overrides: Record<string, unknown>) =>
  Object.defineProperties(Object.create(env as object), Object.fromEntries(Object.entries(overrides).map(([k, value]) => [k, { value, enumerable: true }])));
const PROD = { ENVIRONMENT: 'production', SITE_ORIGIN: 'https://fivemdepot.com' };

/** JSON-LD blocks of a page. */
const jsonLd = (html: string) => [...html.matchAll(/<script type="application\/ld\+json" data-ssr>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1] as string));

beforeAll(async () => {
  await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
  for (const f of testEnv.TEST_FIXTURES) await testEnv.DB.batch(f.queries.map((q) => testEnv.DB.prepare(q)));
});

describe('catalogue landing pages and read-only guides', () => {
  it('includes public home rows and server packs before hydration', async () => {
    const html = await (await get('/')).text();
    expect(jsonLd(html)[0]['@type']).toBe('WebSite');
    for (const label of ['Featured resources', 'New releases', 'Popular resources', 'Free assets', 'Server packs']) {
      expect(html).toContain('<h2>' + label + '</h2>');
    }
    expect(html).toContain('/products/example-police-job');
    expect(html).not.toMatch(/example-draft|example-archived|example-unverified/);
    const packs = await (await get('/server-packs')).text();
    expect(packs).toContain('/products/example-starter-server-pack');
    expect(packs).toContain('href="/server-packs#packs"');
    expect(packs).not.toContain('href="/server-packs#compare"');
    expect(jsonLd(packs)[0].mainEntity.numberOfItems).toBe(1);
    expect(packs).not.toContain('/products/example-police-job');
  });

  it('keeps subscription scripts and legacy prices off the preview', async () => {
    const html = await (await get('/pricing')).text();
    expect(html).toContain('Plans and pricing. Subscription plans are not on sale yet. You can browse single products in the store.');
    expect(html).not.toMatch(/pricing\.js|\$10|Lemon Squeezy/);
  });

  it('links navigation highlights, redirect targets, canonical pages and sitemap', async () => {
    const xml = await (await get('/sitemap.xml')).text();
    const nav = await (await get('/api/v2/catalogue/nav')).json<{ data: {
      resources: Record<string, { top: { slug: string; title: string }[] }>;
    } }>();
    for (const [type, path] of Object.entries({ blog: '/blog', tutorial: '/tutorials', tool: '/tools', doc: '/docs' })) {
      const item = nav.data.resources[type]?.top[0];
      expect(item).toBeDefined();
      const article = path + '/' + item?.slug;
      for (const [query, target] of [['', path], ['&slug=' + item?.slug, article]] as const) {
        const res = await get('/documentation.html?type=' + type + query);
        expect(res.status).toBe(301);
        expect(res.headers.get('location')).toBe(target);
        const page = await get(target);
        expect(page.status).toBe(200);
        expect(page.headers.get('x-robots-tag')).toContain('noindex');
        const html = await page.text();
        expect(html).toContain(item?.title);
        expect(html).toContain('href="' + target + '#docs"');
        expect(html).toContain('rel="canonical" href="http://localhost:8787' + target + '"');
        expect(jsonLd(html)[0]['@type']).toBe(query ? 'Article' : 'CollectionPage');
        expect(xml).toContain('<loc>http://localhost:8787' + target + '</loc>');
      }
    }
    expect(xml).not.toMatch(/pricing|checkout|dashboard/);
  });

  it('rejects unreviewed slugs and redirect destinations', async () => {
    for (const url of ['/docs/unpublished', '/documentation?type=constructor', '/documentation?type=doc&slug=//example.com']) {
      const res = await get(url);
      expect(res.status).toBe(404);
      expect(res.headers.get('location')).toBeNull();
    }
  });
});

describe('product pages /products/:slug', () => {
  it('renders the product template with SEO tags, JSON-LD and visible content', async () => {
    const res = await get('/products/example-police-job');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/text\/html/);
    expect(res.headers.get('cache-control')).toBe('no-cache');
    const html = await res.text();
    expect(html).toContain('<base href="/">');
    expect(html).toContain('<title>Example Police Job for FiveM — FiveMDepot</title>');
    expect(html).toContain('<link rel="canonical" href="http://localhost:8787/products/example-police-job">');
    expect(html).toContain('<meta name="description" content="Synthetic SEO description for the example police job.">');
    expect(html).toContain('<meta property="og:type" content="product">');
    expect(html).toContain('<meta property="og:image" content="http://localhost:8787/images/photos/police-640.jpg">');
    expect(html).toContain('<h1>Example Police Job</h1>');
    expect(html).toContain('<b>$19.99</b> <s>$24.99</s>');
    expect(html).toContain('<script src="js/product.js');
    // The template's own placeholder tags are replaced, not duplicated.
    expect(html.match(/<meta name="description"/g)).toHaveLength(1);
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).not.toContain('Premium FiveM resource on FiveMDepot.');
    const [product, crumbs] = jsonLd(html);
    expect(product).toMatchObject({ '@type': 'Product', name: 'Example Police Job', sku: 'example-police-job', url: 'http://localhost:8787/products/example-police-job' });
    expect(product.offers).toBeUndefined(); // no sales before Tebex (Phase 5)
    expect(product.brand ?? product.seller ?? product.manufacturer).toBeUndefined(); // identity waits for D9
    expect(crumbs['@type']).toBe('BreadcrumbList');
    expect(crumbs.itemListElement.at(-1)).toMatchObject({ name: 'Example Police Job' });
  });

  it('is noindex outside production and indexable in production with the canonical origin', async () => {
    const dev = await get('/products/example-police-job');
    expect(dev.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(await dev.text()).toContain('<meta name="robots" content="noindex, nofollow">');

    // Production would show only rights-verified products: publish a verified synthetic copy for this check.
    await testEnv.DB.prepare(`INSERT INTO products (id, slug, title, description, price_cents, status, rights_status, published_at)
      VALUES ('t-verified', 'verified-check', 'Verified Check', '<p>Rights recorded.</p>', 500, 'published', 'verified', '2026-12-01T00:00:00.000Z')`).run();
    const app = createApp();
    const prod = await app.request('/products/verified-check', {}, withEnv(PROD));
    expect(prod.status).toBe(200);
    expect(prod.headers.get('x-robots-tag')).toBeNull();
    const html = await prod.text();
    expect(html).toContain('<link rel="canonical" href="https://fivemdepot.com/products/verified-check">');
    expect(html).not.toContain('name="robots"');
    expect((await app.request('/products/example-police-job', {}, withEnv(PROD))).status).toBe(404); // synthetic
    await testEnv.DB.prepare("DELETE FROM products WHERE id = 't-verified'").run();
  });

  it('escapes stored text everywhere it is rendered', async () => {
    const evil = '</title><script>alert(1)</script>"\'&';
    await testEnv.DB.prepare(`INSERT INTO products (id, slug, title, description, seo_description, price_cents, status, rights_status, published_at)
      VALUES ('t-evil', 'escape-check', ?, '<p>ok</p><script>alert(2)</script><img src=x onerror=alert(3)>', ?, 100, 'published', 'synthetic', '2026-12-01T00:00:00.000Z')`)
      .bind(evil, evil).run();
    const html = await (await get('/products/escape-check')).text();
    expect(html).not.toMatch(/<script>alert|onerror|<\/title><script/);
    expect(html).toContain('&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
    const [product] = jsonLd(html);
    expect(product.name).toBe(evil);
    expect(html).not.toContain('"</script>');
    await testEnv.DB.prepare("DELETE FROM products WHERE id = 't-evil'").run();
  });

  it('answers unknown, unpublished and malformed products with the 404 page', async () => {
    for (const path of ['/products/nope', '/products/example-draft-script', '/products/example-unverified-script', '/products/Bad_Slug', '/products/a%2F..%2Fb']) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      expect(res.headers.get('content-type'), path).toMatch(/text\/html/);
      const html = await res.text();
      expect(html, path).toMatch(/not found/i);
      expect(html, path).toContain('<base href="/">');
    }
  });

  it('serves a 503 page when the catalogue database is not bound', async () => {
    const res = await createApp().request('/products/example-police-job', {}, withEnv({ DB: undefined }));
    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('300');
    expect(await res.text()).toContain('Store temporarily unavailable');
  });

  it('serves an HTML 500 page without internals when the database fails', async () => {
    const broken = { prepare: () => { throw new Error('D1_ERROR: no such table SQLITE'); }, batch: () => Promise.reject(new Error('D1_ERROR')) };
    const res = await createApp().request('/products/example-police-job', {}, withEnv({ DB: broken }));
    expect(res.status).toBe(500);
    expect(res.headers.get('content-type')).toMatch(/text\/html/);
    expect(await res.text()).not.toMatch(/D1_ERROR|SQLITE/);
  });
});

describe('category pages /c/:slug and /store', () => {
  it('renders a category with its products, breadcrumb and collection JSON-LD', async () => {
    const res = await get('/c/scripts');
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<title>Example FiveM Scripts — FiveMDepot</title>');
    expect(html).toContain('<link rel="canonical" href="http://localhost:8787/c/scripts">');
    expect(html).toContain('<h1>Scripts</h1>');
    expect(html).toContain('<a class="subcat" href="/c/jobs">Jobs<small>');
    expect(html).toContain('href="/products/example-police-job"');
    expect(html).toContain('href="/products/example-garage-system"');
    expect(html).not.toContain('example-draft-script');
    expect(html).toContain('2 products');
    const [collection, crumbs] = jsonLd(html);
    expect(collection).toMatchObject({ '@type': 'CollectionPage', name: 'Scripts' });
    expect(collection.mainEntity.numberOfItems).toBe(2);
    expect(crumbs.itemListElement.map((i: any) => i.name)).toEqual(['Home', 'Store', 'Scripts']);
  });

  it('renders the store with every public product and page links', async () => {
    const html = await (await get('/store')).text();
    expect(html).toContain('<h1>All Products</h1>');
    expect(html).toContain('<a class="subcat" href="/c/scripts">Scripts<small>2</small></a>');
    expect(html).toContain('6 products');
    expect(html).toContain('<link rel="canonical" href="http://localhost:8787/store">');
  });

  it('keeps filtered listings out of the index but canonical to the plain listing', async () => {
    const app = createApp();
    // The production category must be independent of the reserved fixture namespace.
    const db = testEnv.DB;
    await db.batch([
      db.prepare("UPDATE categories SET slug='fixture-scripts' WHERE id='fx-cat-scripts'"),
      db.prepare("INSERT INTO categories(id,slug,name) VALUES ('real-category','scripts','Scripts')"),
    ]);
    const html = await (await app.request('/c/scripts?tags=qbox', {}, withEnv(PROD))).text();
    await db.batch([
      db.prepare("DELETE FROM categories WHERE id='real-category'"),
      db.prepare("UPDATE categories SET slug='scripts' WHERE id='fx-cat-scripts'"),
    ]);
    expect(html).toContain('<meta name="robots" content="noindex, follow">');
    expect(html).toContain('<link rel="canonical" href="https://fivemdepot.com/c/scripts">');
    const paged = await (await get('/store?page=2')).text();
    expect(paged).toContain('<link rel="canonical" href="http://localhost:8787/store?page=2">');
  });

  it('falls back to the default listing on invalid query values instead of failing', async () => {
    const res = await get('/store?sort=bogus&page=-3');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('6 products');
  });

  it('answers unknown and inactive categories with the 404 page', async () => {
    for (const path of ['/c/nope', '/c/retired', '/c/UPPER']) expect((await get(path)).status, path).toBe(404);
  });
});

describe('legacy URLs redirect permanently to clean URLs (PLT-7)', () => {
  const cases: Array<[string, string]> = [
    ['/product.html?slug=example-police-job', '/products/example-police-job'],
    ['/product?slug=example-police-job', '/products/example-police-job'],
    ['/product.html?product=example-garage-system', '/products/example-garage-system'],
    ['/category.html?c=scripts', '/c/scripts'],
    ['/category.html?c=scripts&q=duty&sort=newest&page=2&utm=x', '/c/scripts?q=duty&sort=newest&page=2'],
    ['/category.html?c=all', '/store'],
    ['/category.html', '/store'],
    ['/category?c=&q=x', '/store?q=x'],
    ['/shop.html?category=script&search=police', '/c/scripts?q=police'],
    ['/shop.html?category=VEHICLE', '/c/vehicles'],
    ['/shop.html', '/store'],
    ['/shop?category=unknown&q=x', '/store?q=x'],
  ];
  for (const [from, to] of cases) {
    it(`${from} → ${to}`, async () => {
      const res = await get(from);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe(to);
    });
  }

  it('serves the legacy page itself without a slug, and 404 for malformed slugs', async () => {
    const res = await get('/product');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('js/product.js');
    expect((await get('/product.html?slug=../../etc')).status).toBe(404);
    expect((await get('/category.html?c=Bad%20Slug')).status).toBe(404);
  });

  it('never redirects off-site', async () => {
    for (const path of ['/product.html?slug=//evil.example', '/category.html?c=//evil.example', '/shop.html?category=//evil.example']) {
      const res = await get(path);
      const location = res.headers.get('location');
      if (location) expect(location.startsWith('/') && !location.startsWith('//'), path).toBe(true);
    }
  });
});

describe('crawl files (PLT-8)', () => {
  it('blocks crawling outside production', async () => {
    const res = await get('/robots.txt');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/text\/plain/);
    expect(await res.text()).toBe('User-agent: *\nDisallow: /\n');
  });

  it('advertises the XML sitemap in production', async () => {
    const text = await (await createApp().request('/robots.txt', {}, withEnv(PROD))).text();
    expect(text).toContain('Sitemap: https://fivemdepot.com/sitemap.xml');
    expect(text).not.toContain('sitemap.php');
  });

  it('lists static pages, active categories and public products', async () => {
    const res = await get('/sitemap.xml');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/xml; charset=utf-8');
    const xml = await res.text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual(expect.arrayContaining(['http://localhost:8787/', 'http://localhost:8787/store', 'http://localhost:8787/c/jobs',
      'http://localhost:8787/products/example-police-job']));
    expect(xml).not.toMatch(/retired|example-draft-script|example-archived-vehicle|example-unverified-script|sitemap\.php/);
    expect(xml).toContain('<lastmod>2026-12-01</lastmod>');
  });

  it('lists only static pages and no synthetic products in production', async () => {
    const xml = await (await createApp().request('/sitemap.xml', {}, withEnv(PROD))).text();
    expect(xml).toContain('<loc>https://fivemdepot.com/store</loc>');
    expect(xml).not.toContain('/products/');
    const noDb = await (await createApp().request('/sitemap.xml', {}, withEnv({ ...PROD, DB: undefined }))).text();
    expect(noDb).toContain('<loc>https://fivemdepot.com/</loc>');
  });
});

it('preserves validated filters in server-rendered paging links', async () => {
  const html = await (await get('/store?q=Example&sort=newest&page=2&ignored=test')).text();
  expect(html).toContain('rel="prev" href="/store?q=Example&amp;sort=newest"');
});

it('does not accept prototype properties as legacy shop categories', async () => {
  expect((await get('/shop.html?category=constructor')).headers.get('location')).toBe('/store');
});

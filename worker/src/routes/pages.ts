import { Hono, type Context } from 'hono';
import type { AppEnv } from '../app';
import { flattenTree, isSlug, publicMediaUrl, type ProductDetail } from '../domain/catalogue';
import { escapeHtml, excerpt } from '../domain/sanitize';
import { resources } from '../domain/resources';
import {
  breadcrumbJsonLd,
  categoryHref,
  collectionJsonLd,
  errorPageHtml,
  headHtml,
  listingHeroHtml,
  pagerHtml,
  productBodyHtml,
  productGridHtml,
  productHref,
  productJsonLd,
  robotsTxt,
  sitemapXml,
  truncate,
  type PageMeta,
  type SitemapEntry,
} from '../domain/seo';
import { DEFAULT_LISTING, home, listing, listingQuerySchema, packs, productPage, type Listing } from '../lib/catalogue';
import { legalHtml } from '../domain/legal-html';
import { currentLegalTexts, LEGAL_DOCUMENTS, LEGAL_PAGES, type LegalTexts } from '../lib/legal-store';
import { loadTree, sitemapProducts, visibility } from '../lib/catalogue-db';

/**
 * Server-rendered storefront pages and crawl files (CAT-9, PLT-7, PLT-8, MIGRATION_PLAN §5).
 *
 *   /  /server-packs  /pricing              landing pages and preview pricing notice
 *   /blog  /tutorials  /tools  /docs         guide indexes, articles and legacy documentation redirects
 *   /terms  /privacy  /refunds  /contact     published texts (migration 0031), or that there is none yet
 *   /products/:slug  /c/:slug  /store       existing templates + escaped SSR content and SEO tags
 *   /sitemap.xml  /robots.txt               generated per environment
 *   /product(.html)?slug=  /category(.html)?c=  /shop(.html)?category=   301 to the clean URLs
 *
 * Only these paths reach the Worker (wrangler.jsonc assets.run_worker_first). Pages are indexable
 * only in production; every other environment answers noindex (meta tag and X-Robots-Tag).
 */
export const pageRoutes = new Hono<AppEnv>();

const STATIC_PAGES = ['/', '/store', '/server-packs', ...resources.flatMap((r) => [r.path, r.path + '/' + r.slug])];

/** Canonical origin: the configured production origin, else the request's own origin. */
export const canonicalOrigin = (c: Context<AppEnv>) => c.get('config').siteOrigin ?? new URL(c.req.url).origin;

const indexable = (c: Context<AppEnv>) => c.get('config').environment === 'production';

/** Static asset response with mutable headers (the app middleware adds page headers). */
export async function fromAssets(c: Context<AppEnv>, input: Request | string, status?: number): Promise<Response> {
  const req = typeof input === 'string' ? new Request(new URL(input, c.req.url)) : input;
  const res = await c.env.ASSETS.fetch(req);
  return new Response(res.body, { status: status ?? res.status, statusText: status ? '' : res.statusText, headers: res.headers });
}

function htmlError(c: Context<AppEnv>, status: 404 | 503, title: string, message: string): Response {
  if (status === 503) c.header('Retry-After', '300');
  return c.html(errorPageHtml(status, title, message), status);
}

/** The site's own 404 page (with base href so its styles load at any depth), status 404. */
async function notFoundPage(c: Context<AppEnv>): Promise<Response> {
  const res = await fromAssets(c, '/404', 404);
  if (!(res.headers.get('content-type') ?? '').includes('text/html')) return htmlError(c, 404, 'Page not found', 'This page does not exist.');
  return new HTMLRewriter()
    .on('head', { element: (e) => { e.prepend('<base href="/">', { html: true }); e.append('<meta name="robots" content="noindex">', { html: true }); } })
    .transform(res);
}

const unavailable = (c: Context<AppEnv>) =>
  htmlError(c, 503, 'Store temporarily unavailable', 'The catalogue is being upgraded. Please try again later.');

/** Render a storefront template with SEO tags and server-rendered content. */
async function renderTemplate(c: Context<AppEnv>, template: string, meta: PageMeta, fill: Record<string, string>): Promise<Response> {
  const tpl = await c.env.ASSETS.fetch(new Request(new URL(template, c.req.url)));
  if (tpl.status !== 200) throw new Error(`template ${template} answered ${tpl.status}`);
  let rewriter = new HTMLRewriter()
    .on('head', {
      element(e) {
        // Templates use relative asset URLs; pin them to the site root at any path depth.
        e.prepend('<base href="/">', { html: true });
        e.append(headHtml(meta), { html: true });
      },
    })
    // With a root base, bare fragments would navigate back to the homepage.
    .on('a[href^="#"]', { element(e) { e.setAttribute('href', c.req.path + e.getAttribute('href')); } })
    .on('title', { element: (e) => { e.setInnerContent(meta.title); } })
    .on('meta[name="description"], meta[name="robots"], meta[property^="og:"], meta[name^="twitter:"], link[rel="canonical"], script[type="application/ld+json"]', {
      element: (e) => { e.remove(); },
    });
  for (const [selector, html] of Object.entries(fill)) {
    rewriter = rewriter.on(selector, { element: (e) => { e.setInnerContent(html, { html: true }); } });
  }
  return rewriter.transform(new Response(tpl.body, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } }));
}

// ---------------------------------------------------------------------------------------------
// Home and server packs use the same visibility rules and rows as their JSON endpoints.
function pageMeta(c: Context<AppEnv>, path: string, title: string, description: string, jsonLd: object[]): PageMeta {
  return {
    title, description, canonical: canonicalOrigin(c) + path, image: null, ogType: 'website',
    robots: indexable(c) ? null : 'noindex, nofollow', jsonLd,
  };
}

pageRoutes.get('/index.html', (c) => c.redirect('/', 301));

pageRoutes.get('/', async (c) => {
  const db = c.env.DB;
  if (!db) return fromAssets(c, '/');
  const rows = await home(db, visibility(c.get('config').environment));
  const origin = canonicalOrigin(c);
  const description = 'Browse featured FiveM resources, new releases, free assets and complete server packs.';
  const meta = pageMeta(c, '/', 'FiveMDepot — FiveM resources', description, [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: 'FiveMDepot', url: origin + '/', description },
  ]);
  const sections = [
    ['Featured resources', rows.featured], ['New releases', rows.new], ['Popular resources', rows.popular],
    ['Free assets', rows.free], ['Server packs', rows.packs],
  ] as const;
  const html = sections.filter(([, cards]) => cards.length).map(([label, cards]) =>
    `<section class="section container" data-ssr><h2>${label}</h2><div class="product-grid">${productGridHtml(cards)}</div></section>`
  ).join('');
  return renderTemplate(c, '/', meta, { '#home-catalogue': html });
});

pageRoutes.get('/server-packs', async (c) => {
  if (!c.env.DB) return fromAssets(c, '/server-packs');
  const data = await packs(c.env.DB, visibility(c.get('config').environment));
  const origin = canonicalOrigin(c);
  const description = 'Explore FiveM server packs, included resources and framework compatibility.';
  const meta = pageMeta(c, '/server-packs', 'Server packs — FiveMDepot', description, [
    collectionJsonLd('Server packs', description, origin + '/server-packs',
      data.packs.map((p) => ({ name: p.title, url: origin + productHref(p.slug) }))),
  ]);
  return renderTemplate(c, '/server-packs', meta, {
    '#packList': productGridHtml(data.packs),
    '#compare-link': data.packs.length > 1 ? '<a class="btn btn-ghost btn-lg" href="/server-packs#compare">Compare</a>' : '',
  });
});

// The static fallback carries the same notice. Only page metadata varies by environment.
pageRoutes.get('/pricing', (c) => {
  const description = 'Plans and pricing. Subscription plans are not on sale yet. You can browse single products in the store.';
  return renderTemplate(c, '/pricing', pageMeta(c, '/pricing', 'Plans and pricing — FiveMDepot', description, []), {});
});

// Routes and legacy destinations come only from the reviewed guide list.
for (const guide of resources) {
  const { path, label, slug, title, summary, body, href, action } = guide;
  const article = path + '/' + slug;
  pageRoutes.get(path, (c) => {
    const origin = canonicalOrigin(c);
    const meta = pageMeta(c, path, label + ' — FiveMDepot', summary, [
      collectionJsonLd(label, summary, origin + path, [{ name: title, url: origin + article }]),
    ]);
    const links = resources.map((r) =>
      `<a class="subcat" href="${r.path}"${r.path === path ? ' aria-current="page"' : ''}>${escapeHtml(r.label)}</a>`
    ).join('');
    return renderTemplate(c, '/documentation', meta, {
      '#docs': `<h1 class="section-title">${escapeHtml(label)}</h1><nav class="doc-tabs" aria-label="Resources">${links}</nav>` +
        `<article class="panel panel-pad"><h2><a href="${article}">${escapeHtml(title)}</a></h2><p>${escapeHtml(summary)}</p></article>`,
    });
  });
  pageRoutes.get(article, (c) => {
    const origin = canonicalOrigin(c);
    const meta = pageMeta(c, article, title + ' — FiveMDepot', summary, [
      { '@context': 'https://schema.org', '@type': 'Article', headline: title, description: summary, url: origin + article },
      breadcrumbJsonLd([{ name: 'Home', url: origin + '/' }, { name: label, url: origin + path }, { name: title, url: origin + article }]),
    ]);
    return renderTemplate(c, '/documentation', { ...meta, ogType: 'article' }, {
      '#docs': `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="${path}">${escapeHtml(label)}</a></nav>` +
        `<article class="panel panel-pad"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(body)}</p>` +
        `<a class="btn btn-primary" href="${href}">${escapeHtml(action)}</a></article>`,
    });
  });
}

for (const path of ['/documentation', '/documentation.html']) {
  pageRoutes.get(path, (c) => {
    const type = c.req.query('type') ?? 'doc';
    const guide = resources.find((r) => r.type === type);
    const slug = c.req.query('slug');
    if (!guide || (slug && slug !== guide.slug)) return notFoundPage(c);
    return c.redirect(guide.path + (slug ? '/' + guide.slug : ''), 301);
  });
}

// Terms, Privacy Policy, Refund Policy and contact page. The wording is approved outside this code.

async function legalTexts(c: Context<AppEnv>): Promise<LegalTexts> {
  if (!c.env.DB) return {};
  try {
    return await currentLegalTexts(c.env.DB, new Date(), c.get('config').environment);
  } catch {
    return {}; // an older database has no texts
  }
}

for (const document of LEGAL_DOCUMENTS) {
  pageRoutes.get('/' + document, async (c) => {
    const text = (await legalTexts(c))[document];
    const title = LEGAL_PAGES[document];
    const meta = pageMeta(c, '/' + document, `${title} — FiveMDepot`, `${title} of FiveMDepot.`, []);
    if (!text || text.synthetic) meta.robots = 'noindex, nofollow';
    return renderTemplate(c, '/documentation', meta, { '#docs': legalHtml(title, text) });
  });
}
for (const [from, to] of [['/refund', '/refunds'], ['/refund-policy', '/refunds'], ['/support', '/contact']] as const) {
  pageRoutes.get(from, (c) => c.redirect(to, 301));
}

// Product

function productMeta(c: Context<AppEnv>, p: ProductDetail): PageMeta {
  const origin = canonicalOrigin(c);
  const url = origin + productHref(p.slug);
  const description = truncate(p.seo_description || excerpt(p.description_html, 400) || `${p.title} on FiveMDepot.`);
  const images = p.screenshots.map((s) => (s.startsWith('/') ? origin + s : s));
  const crumbs = [{ name: 'Home', url: origin + '/' }, { name: 'Store', url: origin + '/store' },
    ...p.breadcrumb.map((b) => ({ name: b.name, url: origin + categoryHref(b.slug) })), { name: p.title, url }];
  return {
    title: `${p.seo_title || p.title} — FiveMDepot`,
    description,
    canonical: url,
    image: images[0] ?? null,
    ogType: 'product',
    robots: indexable(c) ? null : 'noindex, nofollow',
    jsonLd: [productJsonLd(p, url, images, description), breadcrumbJsonLd(crumbs)],
  };
}

pageRoutes.get('/products/:slug', async (c) => {
  const slug = c.req.param('slug');
  if (!isSlug(slug)) return notFoundPage(c);
  const db = c.env.DB;
  if (!db) return unavailable(c);
  const p = await productPage(db, visibility(c.get('config').environment), slug);
  if (!p) return notFoundPage(c);
  return renderTemplate(c, '/product', productMeta(c, p), { 'main#product': productBodyHtml(p) });
});

// ---------------------------------------------------------------------------------------------
// Category listings

const FILTER_KEYS = ['q', 'tags', 'min', 'max', 'sort'] as const;

async function renderListing(c: Context<AppEnv>, slug: string): Promise<Response> {
  const db = c.env.DB;
  if (!db) return unavailable(c);
  const parsed = listingQuerySchema.safeParse(c.req.query());
  const params = parsed.success ? { ...parsed.data, per_page: 24 } : DEFAULT_LISTING;
  const data: Listing | null = await listing(db, visibility(c.get('config').environment), slug, params);
  if (!data) return notFoundPage(c);

  const origin = canonicalOrigin(c);
  const path = categoryHref(slug);
  const canonical = origin + path + (params.page > 1 ? `?page=${params.page}` : '');
  const filtered = FILTER_KEYS.some((k) => c.req.query(k) !== undefined) || !parsed.success;
  const name = data.category.name;
  const description = truncate(data.category.seo_description || data.category.description || `Browse ${name} on FiveMDepot.`);
  const crumbs = [{ name: 'Home', href: '/' }, ...(slug === 'all' ? [{ name: 'Store', href: '/store' }]
    : [{ name: 'Store', href: '/store' }, ...data.breadcrumb.map((b) => ({ name: b.name, href: categoryHref(b.slug) }))])];
  const cover = publicMediaUrl(data.category.banner_url ?? data.category.cover_url);
  const meta: PageMeta = {
    title: `${data.category.seo_title || name} — FiveMDepot`,
    description,
    canonical,
    image: cover ? (cover.startsWith('/') ? origin + cover : cover) : null,
    ogType: 'website',
    robots: !indexable(c) ? 'noindex, nofollow' : filtered ? 'noindex, follow' : null,
    jsonLd: [
      collectionJsonLd(name, description, canonical, data.products.map((p) => ({ name: p.title, url: origin + productHref(p.slug) }))),
      breadcrumbJsonLd(crumbs.map((x) => ({ name: x.name, url: origin + x.href }))),
    ],
  };
  const { total, page, pages } = data.meta;
  return renderTemplate(c, '/category', meta, {
    '#cat-hero': (parsed.success ? '' : '<span hidden data-default-listing></span>') + listingHeroHtml(data.category, crumbs, data.children),
    '#grid': productGridHtml(data.products),
    '#count': `${total} ${total === 1 ? 'product' : 'products'}`,
    '#pager': pagerHtml(path, page, pages, parsed.success ? keep(c, FILTER_KEYS) : ''),
  });
}

pageRoutes.get('/store', (c) => renderListing(c, 'all'));

pageRoutes.get('/c/:slug', (c) => {
  const slug = c.req.param('slug');
  return isSlug(slug, 100) ? renderListing(c, slug) : notFoundPage(c);
});

// ---------------------------------------------------------------------------------------------
// Legacy URLs → clean URLs (301). Without the query parameter the legacy page itself is served.

function keep(c: Context<AppEnv>, keys: readonly string[], extra: Record<string, string> = {}): string {
  const out = new URLSearchParams();
  for (const k of keys) {
    const v = c.req.query(k);
    if (v !== undefined && v !== '') out.set(k, v);
  }
  for (const [k, v] of Object.entries(extra)) if (v) out.set(k, v);
  const s = out.toString();
  return s ? '?' + s : '';
}

const LISTING_KEYS = ['q', 'tags', 'min', 'max', 'sort', 'page'] as const;

for (const path of ['/product', '/product.html']) {
  pageRoutes.get(path, (c) => {
    const slug = c.req.query('slug') ?? c.req.query('product');
    if (slug === undefined || slug === '') return fromAssets(c, c.req.raw);
    return isSlug(slug) ? c.redirect(productHref(slug), 301) : notFoundPage(c);
  });
}

for (const path of ['/category', '/category.html']) {
  pageRoutes.get(path, (c) => {
    const slug = c.req.query('c') || 'all';
    if (slug !== 'all' && !isSlug(slug, 100)) return notFoundPage(c);
    return c.redirect(categoryHref(slug) + keep(c, LISTING_KEYS), 301);
  });
}

/** shop.html's own mapping of the pre-2026 category names. */
const SHOP_MAP: Record<string, string> = { script: 'scripts', mlo: 'mlos-maps', vehicle: 'vehicles', all: 'all' };

for (const path of ['/shop', '/shop.html']) {
  pageRoutes.get(path, (c) => {
    const key = (c.req.query('category') ?? 'all').toLowerCase();
    const slug = Object.hasOwn(SHOP_MAP, key) ? SHOP_MAP[key] ?? 'all' : 'all';
    const q = (c.req.query('search') ?? c.req.query('q') ?? '').slice(0, 100);
    return c.redirect(categoryHref(slug) + keep(c, [], { q }), 301);
  });
}

// ---------------------------------------------------------------------------------------------
// Crawl files

pageRoutes.get('/robots.txt', (c) => {
  c.header('Cache-Control', 'public, max-age=3600');
  return c.text(robotsTxt(indexable(c), canonicalOrigin(c)));
});

pageRoutes.get('/sitemap.xml', async (c) => {
  const origin = canonicalOrigin(c);
  const entries: SitemapEntry[] = STATIC_PAGES.map((p) => ({ loc: origin + p }));
  for (const t of Object.values(await legalTexts(c))) if (!t.synthetic) entries.push({ loc: `${origin}/${t.document}` });
  const db = c.env.DB;
  if (db) {
    const vis = visibility(c.get('config').environment);
    const [tree, products] = await Promise.all([loadTree(db, vis), sitemapProducts(db, vis)]);
    for (const cat of flattenTree(tree).values()) entries.push({ loc: origin + categoryHref(cat.slug) });
    for (const p of products) entries.push({ loc: origin + productHref(p.slug), lastmod: p.updated_at });
  }
  c.header('Cache-Control', 'public, max-age=3600');
  return c.body(sitemapXml(entries), 200, { 'Content-Type': 'application/xml; charset=utf-8' });
});

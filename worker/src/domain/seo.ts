/**
 * Server-rendered SEO output (parity CAT-9 for product and category pages, PLT-8). Pure functions.
 *
 * Everything interpolated into HTML goes through escapeHtml(); JSON-LD is serialised with
 * <, >, & and the U+2028/U+2029 separators escaped so stored text cannot close the script element.
 * Business identity (Organization, seller, address) is deliberately absent until decision D9, and
 * Offer data waits for Tebex prices in Phase 5 (no sales are possible before then).
 */
import { formatPrice, SITE_NAME, type ProductCard, type ProductDetail, type PublicCategory } from './catalogue';
import { escapeHtml } from './sanitize';

export interface PageMeta {
  title: string;
  description: string;
  canonical: string;
  /** Absolute image URL. */
  image: string | null;
  ogType: 'website' | 'product' | 'article';
  /** Robots directive, or null when the page may be indexed. */
  robots: string | null;
  jsonLd: object[];
}

export const MAX_DESCRIPTION = 160;

/** Shorten to `max` code points at a word boundary, with an ellipsis when cut. */
export function truncate(s: string, max = MAX_DESCRIPTION): string {
  const chars = Array.from(s.replace(/\s+/g, ' ').trim());
  if (chars.length <= max) return chars.join('');
  const cut = chars.slice(0, max - 1).join('');
  const space = cut.lastIndexOf(' ');
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, '') + '…';
}

/** JSON for an inline <script type="application/ld+json"> element. */
export function safeJson(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function jsonLdScript(data: unknown): string {
  return `<script type="application/ld+json" data-ssr>${safeJson(data)}</script>`;
}

/** Tags appended to <head>. The template's own description/OG/canonical tags are removed first. */
export function headHtml(m: PageMeta): string {
  const tags = [
    `<meta name="description" content="${escapeHtml(m.description)}">`,
    `<link rel="canonical" href="${escapeHtml(m.canonical)}">`,
    `<meta property="og:site_name" content="${SITE_NAME}">`,
    `<meta property="og:type" content="${m.ogType}">`,
    `<meta property="og:title" content="${escapeHtml(m.title)}">`,
    `<meta property="og:description" content="${escapeHtml(m.description)}">`,
    `<meta property="og:url" content="${escapeHtml(m.canonical)}">`,
    `<meta name="twitter:card" content="${m.image ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${escapeHtml(m.title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(m.description)}">`,
  ];
  if (m.image) tags.push(`<meta property="og:image" content="${escapeHtml(m.image)}">`, `<meta name="twitter:image" content="${escapeHtml(m.image)}">`);
  if (m.robots) tags.push(`<meta name="robots" content="${escapeHtml(m.robots)}">`);
  for (const ld of m.jsonLd) tags.push(jsonLdScript(ld));
  return '\n  ' + tags.join('\n  ') + '\n';
}

export interface Crumb { name: string; url: string }

export function breadcrumbJsonLd(items: Crumb[]): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })),
  };
}

export function productJsonLd(p: ProductDetail, url: string, images: string[], description: string): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.title,
    description,
    url,
    sku: p.slug,
    ...(images.length ? { image: images } : {}),
    ...(p.categories[0] ? { category: p.categories[0].path } : {}),
  };
}

export function collectionJsonLd(name: string, description: string, url: string, items: Crumb[]): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description,
    url,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, url: c.url, name: c.name })),
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Visible server-rendered content (replaced by the storefront scripts once they load)

const crumbsHtml = (items: Array<{ name: string; href: string }>) =>
  `<nav class="crumbs" aria-label="Breadcrumb">${items
    .map((c, i) => (i === items.length - 1 ? `<span>${escapeHtml(c.name)}</span>` : `<a href="${escapeHtml(c.href)}">${escapeHtml(c.name)}</a>`))
    .join('<span class="sep">/</span>')}</nav>`;

const priceHtml = (p: Pick<ProductCard, 'price_cents' | 'sale_price_cents'>) =>
  (p.sale_price_cents ?? p.price_cents) === 0
    ? '<b>Free</b>'
    : p.sale_price_cents !== null
      ? `<b>${formatPrice(p.sale_price_cents)}</b> <s>${formatPrice(p.price_cents)}</s>`
      : `<b>${formatPrice(p.price_cents)}</b>`;

export const productHref = (slug: string) => '/products/' + encodeURIComponent(slug);
export const categoryHref = (slug: string) => (slug === 'all' ? '/store' : '/c/' + encodeURIComponent(slug));

export function productBodyHtml(p: ProductDetail): string {
  const crumbs = [{ name: 'Home', href: '/' }, { name: 'Store', href: '/store' },
    ...p.breadcrumb.map((b) => ({ name: b.name, href: categoryHref(b.slug) })), { name: p.title, href: productHref(p.slug) }];
  return `<article class="ssr-product" data-ssr>${crumbsHtml(crumbs)}<h1>${escapeHtml(p.title)}</h1>` +
    `<p class="price">${priceHtml(p)}</p><div class="prose">${p.description_html}</div></article>`;
}

export function listingHeroHtml(category: PublicCategory, crumbs: Array<{ name: string; href: string }>, children: PublicCategory[]): string {
  const links = children.map((child) => {
    const href = child.slug === 'server-packs' ? '/server-packs' : categoryHref(child.slug);
    return `<a class="subcat" href="${escapeHtml(href)}">${escapeHtml(child.name)}<small>${child.product_count}</small></a>`;
  });
  return `<div class="container" data-ssr>${crumbsHtml(crumbs)}<h1>${escapeHtml(category.name)}</h1>` +
    (category.description ? `<p>${escapeHtml(category.description)}</p>` : '') +
    (links.length ? `<div class="subcats">${links.join('')}</div>` : '') + '</div>';
}

export function productGridHtml(products: ProductCard[]): string {
  if (!products.length) return '<div class="empty" style="grid-column:1/-1" data-ssr><b>No products found</b></div>';
  return products
    .map((p) => `<a class="card" data-ssr href="${productHref(p.slug)}"><b>${escapeHtml(p.title)}</b> <span class="price">${priceHtml(p)}</span></a>`)
    .join('');
}

export function pagerHtml(base: string, page: number, pages: number, filters = ''): string {
  const href = (n: number) => {
    const params = new URLSearchParams(filters);
    if (n > 1) params.set('page', String(n));
    return base + (params.toString() ? '?' + params.toString() : '');
  };
  const link = (n: number, label: string, rel: string) =>
    `<a rel="${rel}" href="${escapeHtml(href(n))}">${label}</a>`;
  return (page > 1 ? link(page - 1, 'Previous', 'prev') : '') + (page < pages ? link(page + 1, 'Next', 'next') : '');
}

/** Minimal standalone page for errors that happen before a template is available. */
export function errorPageHtml(status: number, title: string, message: string): string {
  return `<!DOCTYPE html>\n<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">` +
    `<meta name="robots" content="noindex"><title>${escapeHtml(title)} — ${SITE_NAME}</title></head>` +
    `<body><main style="max-width:40rem;margin:4rem auto;padding:0 1rem;font-family:system-ui,sans-serif">` +
    `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(message)}</p><p><a href="/">Back to the home page</a></p>` +
    `<p style="color:#888;font-size:.85em">Error ${status}</p></main></body></html>\n`;
}

// ---------------------------------------------------------------------------------------------
// Crawling (PLT-8)

export interface SitemapEntry { loc: string; lastmod?: string | null }

const xmlEscape = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c] as string);

export function sitemapXml(entries: SitemapEntry[]): string {
  const urls = entries.map((e) => {
    const lastmod = e.lastmod && /^\d{4}-\d{2}-\d{2}/.test(e.lastmod) ? `<lastmod>${e.lastmod.slice(0, 10)}</lastmod>` : '';
    return `  <url><loc>${xmlEscape(e.loc)}</loc>${lastmod}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** Production: private areas disallowed, sitemap advertised. Elsewhere: nothing may be crawled. */
export function robotsTxt(indexable: boolean, origin: string): string {
  if (!indexable) return 'User-agent: *\nDisallow: /\n';
  return ['User-agent: *', 'Disallow: /admin', 'Disallow: /dashboard', 'Disallow: /api/', 'Disallow: /uploads/',
    'Disallow: /auth', 'Disallow: /cart', 'Disallow: /checkout', '', `Sitemap: ${origin}/sitemap.xml`, ''].join('\n');
}

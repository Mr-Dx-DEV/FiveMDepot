import type { D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import {
  amountToCents,
  buildCategoryTree,
  centsToAmount,
  directCategories,
  flattenTree,
  formatPrice,
  publicMediaUrl,
  safeIcon,
  toCard,
  videoEmbed,
  type CategoryRow,
  type ProductRow,
} from '../../src/domain/catalogue';
import { breadcrumbJsonLd, headHtml, robotsTxt, safeJson, sitemapXml, truncate } from '../../src/domain/seo';

const cat = (id: string, parent: string | null, slug = id): CategoryRow => ({
  id, parent_id: parent, slug, name: slug.toUpperCase(), icon: '', description: null, banner_url: null,
  seo_title: null, seo_description: null, show_in_nav: 1,
});

describe('category tree (CAT-1)', () => {
  const input = () => ({
    categories: [cat('root', null), cat('child', 'root'), cat('grand', 'child'), cat('orphan', 'inactive'), cat('a', 'b'), cat('b', 'a')],
    ownTags: new Map([['root', ['t-root']], ['child', ['t-child']], ['grand', ['t-grand', 't-child']], ['orphan', ['t-o']]]),
    tagProducts: new Map([['t-root', ['p1']], ['t-child', ['p1', 'p2']], ['t-grand', ['p3']], ['t-o', ['p4']]]),
    productImage: new Map<string, [string, number]>([['p2', ['/images/photos/b.jpg', 1]], ['p3', ['/images/photos/c.jpg', 0]]]),
  });

  it('nests children, inherits descendant tags and deduplicates product counts', () => {
    const [root] = buildCategoryTree(input());
    expect(root?.slug).toBe('root');
    expect(root?.children.map((c) => c.slug)).toEqual(['child']);
    expect(root?.product_count).toBe(3); // p1 (two tags), p2, p3
    expect(new Set(root?.all_tag_ids)).toEqual(new Set(['t-root', 't-child', 't-grand']));
    expect(root?.children[0]?.children[0]?.path.map((p) => p.slug)).toEqual(['root', 'child', 'grand']);
  });

  it('picks the best-ranked product image as cover', () => {
    const [root] = buildCategoryTree(input());
    expect(root?.cover_url).toBe('/images/photos/c.jpg');
  });

  it('promotes orphans and breaks parent cycles instead of losing categories', () => {
    const slugs = buildCategoryTree(input()).map((c) => c.slug);
    expect(slugs).toContain('orphan');
    expect(slugs).toEqual(expect.arrayContaining(['a', 'b']));
    expect(flattenTree(buildCategoryTree(input())).size).toBe(6);
  });

  it('finds the categories that own a product tag directly', () => {
    const flat = flattenTree(buildCategoryTree(input()));
    expect(directCategories(['t-child'], flat).map((c) => c.slug)).toEqual(['child', 'grand']);
    expect(directCategories(['nothing'], flat)).toEqual([]);
  });

  it('never publishes held-back banner paths or unsafe icons', () => {
    const rows = [{ ...cat('x', null), banner_url: 'images/products/hidden.webp', icon: '<img src=x>' }];
    const [node] = buildCategoryTree({ categories: rows, ownTags: new Map(), tagProducts: new Map(), productImage: new Map() });
    expect(node?.banner_url).toBeNull();
    expect(node?.icon).toBe('');
    expect(safeIcon('&#128187;')).toBe('&#128187;');
  });
});

describe('media and money', () => {
  it('allows only https and rights-documented local folders', () => {
    expect(publicMediaUrl('images/photos/police-640.jpg')).toBe('/images/photos/police-640.jpg');
    expect(publicMediaUrl('/images/store/cat-default.svg')).toBe('/images/store/cat-default.svg');
    expect(publicMediaUrl('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
    for (const bad of ['images/products/x.webp', '/images/articles/a.webp', 'images/photos/../products/x.webp', 'http://cdn.example.com/a.png',
      'javascript:alert(1)', 'data:image/png;base64,AAAA', '//evil.example/a.png', 'https://user:pw@example.com/a.png', 'uploads/files/a.zip', 42, null]) {
      expect(publicMediaUrl(bad), String(bad)).toBeNull();
    }
  });

  it('converts between dollars and integer cents', () => {
    expect(amountToCents('12')).toBe(1200);
    expect(amountToCents('12.5')).toBe(1250);
    expect(amountToCents('0.05')).toBe(5);
    for (const bad of ['-1', '1.234', 'abc', '1e3', '', '12.']) expect(amountToCents(bad), bad).toBeNull();
    expect(centsToAmount(1999)).toBe(19.99);
    expect(formatPrice(2400)).toBe('$24');
    expect(formatPrice(1999)).toBe('$19.99');
  });

  it('embeds only YouTube (privacy-enhanced) and Vimeo', () => {
    expect(videoEmbed('https://www.youtube.com/watch?v=abcdefghijk')).toBe('https://www.youtube-nocookie.com/embed/abcdefghijk');
    expect(videoEmbed('https://youtu.be/abcdefghijk')).toBe('https://www.youtube-nocookie.com/embed/abcdefghijk');
    expect(videoEmbed('https://vimeo.com/123456')).toBe('https://player.vimeo.com/video/123456');
    expect(videoEmbed('javascript:alert(1)')).toBeNull();
    expect(videoEmbed(null)).toBeNull();
  });
});

describe('product cards', () => {
  const row: ProductRow = {
    id: 'p', slug: 'p', title: 'P', description: '<p>Hello <script>x</script>world</p>', price_cents: 2500, sale_price_cents: 1999,
    currency: 'USD', type: 'standard', featured: 1, screenshots: '["images/products/held.webp","images/photos/a.jpg"]', version: '1', published_at: '2026-12-01T00:00:00.000Z',
  };
  const tags = [
    { product_id: 'p', name: 'Script', slug: 'script', color: '#111111', group_slug: 'type' },
    { product_id: 'p', name: 'QBCore', slug: 'qbcore', color: null, group_slug: 'framework' },
    { product_id: 'p', name: 'Free', slug: 'free', color: null, group_slug: 'pricing' },
    { product_id: 'p', name: 'Police', slug: 'police', color: null, group_slug: 'feature' },
  ];

  it('maps the legacy card shape with cents alongside dollars', () => {
    const card = toCard(row, tags);
    expect(card).toMatchObject({ price: 25, sale_price: 19.99, price_cents: 2500, sale_price_cents: 1999, featured: true, rating: 0, review_count: 0 });
    expect(card.badge?.slug).toBe('script');
    expect(card.frameworks.map((t) => t.slug)).toEqual(['qbcore']);
    expect(card.tags.map((t) => t.slug)).toEqual(['police']);
    expect(card.excerpt).toBe('Hello world');
    expect(card.image).toBe('/images/photos/a.jpg'); // the held-back first screenshot is skipped
  });

  it('badges server packs', () => {
    expect(toCard({ ...row, type: 'server_pack' }, []).badge?.slug).toBe('server-pack');
  });
});

describe('SEO helpers (CAT-9, PLT-8)', () => {
  it('serialises JSON-LD so stored text cannot close the script element', () => {
    const json = safeJson({ name: '</script><script>alert(1)</script>', amp: 'a & b', sep: '\u2028\u2029' });
    expect(json).not.toMatch(/<|>|&|\u2028|\u2029/);
    expect(JSON.parse(json)).toEqual({ name: '</script><script>alert(1)</script>', amp: 'a & b', sep: '\u2028\u2029' });
  });

  it('escapes every head value', () => {
    const html = headHtml({ title: '"><script>x</script>', description: '<b>d</b>', canonical: 'https://x.test/p?a=1&b="2"', image: null,
      ogType: 'product', robots: 'noindex, nofollow', jsonLd: [breadcrumbJsonLd([{ name: '<x>', url: 'https://x.test/' }])] });
    expect(html).not.toMatch(/<script>x|<b>|"2"/);
    expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(html).toContain('&quot;&gt;&lt;script&gt;');
  });

  it('truncates descriptions at a word boundary', () => {
    expect(truncate('short')).toBe('short');
    const long = truncate('word '.repeat(80));
    expect(Array.from(long).length).toBeLessThanOrEqual(160);
    expect(long.endsWith('…')).toBe(true);
  });

  it('writes a valid, escaped sitemap', () => {
    const xml = sitemapXml([{ loc: 'https://x.test/c/a?x=1&y=2' }, { loc: 'https://x.test/products/p', lastmod: '2026-12-01T10:00:00.000Z' }]);
    expect(xml).toContain('<loc>https://x.test/c/a?x=1&amp;y=2</loc>');
    expect(xml).toContain('<lastmod>2026-12-01</lastmod>');
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });

  it('blocks all crawling outside production and advertises the sitemap in production', () => {
    expect(robotsTxt(false, 'https://x.test')).toBe('User-agent: *\nDisallow: /\n');
    const prod = robotsTxt(true, 'https://fivemdepot.com');
    expect(prod).toContain('Sitemap: https://fivemdepot.com/sitemap.xml');
    expect(prod).toContain('Disallow: /api/');
    expect(prod).not.toContain('sitemap.php');
  });
});

describe('synthetic fixtures', () => {
  const sql = (env as unknown as { TEST_FIXTURES: D1Migration[] }).TEST_FIXTURES.flatMap((f) => f.queries).join('\n');

  it('contain only invented, clearly marked data', () => {
    expect(sql.length).toBeGreaterThan(1000);
    expect(sql).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i); // no e-mail addresses
    expect(sql).not.toMatch(/images\/(?:products|articles)\//); // no held-back media
    expect(sql).not.toMatch(/uploads\//);
    // Every catalogue row tuple starts with an fx- id (site_settings rows use their key instead).
    const tuples = sql.split('\n').filter((l) => /^\s*\('/.test(l) && !/^\s*\('site_/.test(l));
    expect(tuples.length).toBeGreaterThan(40);
    for (const t of tuples) expect(t.trim()).toMatch(/^\('fx-/);
    expect(sql).not.toMatch(/INSERT INTO products[\s\S]*'published', 'verified'/);
  });
});

it('excludes held-back paths, archives and signed queries on absolute media URLs', () => {
  for (const path of ['images/products/a.webp', 'images/%61rticles/a.png', 'uploads/a.jpg', 'file.zip', 'image.png?signature=test']) {
    expect(publicMediaUrl('https://cdn.example.com/' + path)).toBeNull();
  }
});

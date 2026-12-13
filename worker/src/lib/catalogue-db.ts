/**
 * D1 access for the read-only catalogue.
 *
 * Every SQL fragment below is a constant chosen in code; user input only ever arrives through
 * `.bind()`. Lists are passed as one JSON parameter and expanded with `json_each(?)`, which keeps
 * every statement far below D1's 100-bound-parameter limit without chunking. Search uses
 * `instr(lower(...))` instead of LIKE because D1 rejects LIKE/GLOB patterns over 50 bytes.
 */
import {
  buildCategoryTree,
  publicPack,
  jsonStrings,
  publicMediaUrl,
  toCard,
  type CategoryNode,
  type CategoryRow,
  type ProductCard,
  type ProductDetailRow,
  type ProductRow,
  type Sort,
  type TagRow,
} from '../domain/catalogue';
import { safeUrl } from '../domain/sanitize';
import type { Environment } from './config';

/**
 * Public visibility. Synthetic fixture products are never visible in production, even if a
 * fixture file were applied to a production database by mistake.
 */
export interface Visibility {
  products: string;
  fixtures: boolean;
}

export function visibility(environment: Environment): Visibility {
  const fixtures = environment === 'development' || environment === 'preview';
  const rights = fixtures
    ? "p.rights_status IN ('verified', 'synthetic')"
    : "p.rights_status = 'verified' AND p.id NOT GLOB 'fx-*'";
  return {
    fixtures,
    products: "p.status = 'published' AND julianday(p.published_at) <= julianday('now') AND " + rights,
  };
}

const ORDER: Record<Sort, string> = {
  featured: 'p.featured DESC, p.published_at DESC, p.id',
  newest: 'p.published_at DESC, p.id',
  'price-low': 'COALESCE(p.sale_price_cents, p.price_cents) ASC, p.id',
  'price-high': 'COALESCE(p.sale_price_cents, p.price_cents) DESC, p.id',
  popular: 'p.downloads DESC, p.id',
  // Reviews arrive with accounts (DEL-5); until then "top rated" uses the featured order.
  rating: 'p.featured DESC, p.published_at DESC, p.id',
};

// Excerpts need only the start of the description; cap what each card row transfers.
const CARD_COLUMNS = `p.id, p.slug, p.title, substr(p.description, 1, 4000) AS description, p.price_cents,
  p.sale_price_cents, p.currency, p.type, p.featured, p.screenshots, p.version, p.published_at`;

/** A filtered product query: constant SQL fragments plus their bound values. */
export interface Query {
  where: string[];
  params: unknown[];
}

export const query = (vis: Visibility): Query => ({ where: [vis.products], params: [] });

export function and(q: Query, sql: string, ...params: unknown[]): Query {
  return { where: [...q.where, sql], params: [...q.params, ...params] };
}

const whereSql = (q: Query) => q.where.map((w) => `(${w})`).join(' AND ');

// ---------------------------------------------------------------------------------------------
// Taxonomy

export async function loadTree(db: D1Database, vis: Visibility): Promise<CategoryNode[]> {
  const [cats, owned, tagged, images] = await db.batch([
    db.prepare(`SELECT id, parent_id, slug, name, icon, description, banner_url, seo_title, seo_description, show_in_nav
                FROM categories WHERE is_active = 1 ${vis.fixtures ? '' : "AND id NOT GLOB 'fx-*'"} ORDER BY sort_order, name, id`),
    db.prepare('SELECT category_id, tag_id FROM category_tags'),
    db.prepare(`SELECT pt.tag_id, pt.product_id FROM product_tags pt JOIN products p ON p.id = pt.product_id WHERE ${vis.products}`),
    db.prepare(`SELECT p.id, p.screenshots FROM products p WHERE ${vis.products} AND p.screenshots <> '[]'
                ORDER BY p.featured DESC, p.updated_at DESC, p.id LIMIT 2000`),
  ]);
  const ownTags = new Map<string, string[]>();
  for (const r of (owned?.results ?? []) as Array<{ category_id: string; tag_id: string }>) {
    ownTags.set(r.category_id, [...(ownTags.get(r.category_id) ?? []), r.tag_id]);
  }
  const tagProducts = new Map<string, string[]>();
  for (const r of (tagged?.results ?? []) as Array<{ tag_id: string; product_id: string }>) {
    tagProducts.set(r.tag_id, [...(tagProducts.get(r.tag_id) ?? []), r.product_id]);
  }
  const productImage = new Map<string, [string, number]>();
  let rank = 0;
  for (const r of (images?.results ?? []) as Array<{ id: string; screenshots: string }>) {
    const img = jsonStrings(r.screenshots).map(publicMediaUrl).find((u): u is string => u !== null);
    if (img) productImage.set(r.id, [img, rank++]);
  }
  return buildCategoryTree({ categories: (cats?.results ?? []) as unknown as CategoryRow[], ownTags, tagProducts, productImage });
}

// ---------------------------------------------------------------------------------------------
// Products

export interface CardSpec {
  query: Query;
  sort: Sort;
  limit: number;
  offset?: number;
}

async function tagsFor(db: D1Database, ids: string[]): Promise<Map<string, TagRow[]>> {
  const out = new Map<string, TagRow[]>();
  if (!ids.length) return out;
  const { results } = await db
    .prepare(`SELECT pt.product_id, t.name, t.slug, t.color, g.slug AS group_slug
              FROM product_tags pt JOIN tags t ON t.id = pt.tag_id LEFT JOIN tag_groups g ON g.id = t.group_id
              WHERE pt.product_id IN (SELECT value FROM json_each(?)) ORDER BY t.name, t.slug`)
    .bind(JSON.stringify(ids))
    .all<TagRow>();
  for (const t of results) out.set(t.product_id, [...(out.get(t.product_id) ?? []), t]);
  return out;
}

/** Several card lists in two round trips (one batch of row queries, one tag query). */
export async function cardLists(db: D1Database, specs: CardSpec[]): Promise<ProductCard[][]> {
  if (!specs.length) return [];
  const results = await db.batch(
    specs.map((s) =>
      db.prepare(`SELECT ${CARD_COLUMNS} FROM products p WHERE ${whereSql(s.query)} ORDER BY ${ORDER[s.sort]} LIMIT ? OFFSET ?`)
        .bind(...s.query.params, Math.max(1, Math.min(60, s.limit)), Math.max(0, s.offset ?? 0)),
    ),
  );
  const rows = results.map((r) => (r.results ?? []) as unknown as ProductRow[]);
  const tags = await tagsFor(db, [...new Set(rows.flat().map((p) => p.id))]);
  return rows.map((list) => list.map((p) => toCard(p, tags.get(p.id) ?? [])));
}

export async function countProducts(db: D1Database, q: Query): Promise<number> {
  const n = await db.prepare(`SELECT COUNT(*) AS n FROM products p WHERE ${whereSql(q)}`).bind(...q.params).first<number>('n');
  return n ?? 0;
}

/** Restrict to products carrying one of these tags (category membership). */
export const withAnyTag = (q: Query, tagIds: string[]): Query =>
  tagIds.length === 0
    ? and(q, '0 = 1')
    : and(q, 'EXISTS (SELECT 1 FROM product_tags ct WHERE ct.product_id = p.id AND ct.tag_id IN (SELECT value FROM json_each(?)))', JSON.stringify(tagIds));

export const withSearch = (q: Query, term: string): Query =>
  and(q, 'instr(lower(p.title), lower(?)) > 0 OR instr(lower(p.description), lower(?)) > 0', term, term);

/** Tag filters: OR inside a group, AND across groups. Unknown slugs are ignored (legacy). */
export async function withTagFilters(db: D1Database, q: Query, slugs: string[]): Promise<Query> {
  if (!slugs.length) return q;
  const { results } = await db
    .prepare('SELECT id, group_id FROM tags WHERE slug IN (SELECT value FROM json_each(?)) ORDER BY id')
    .bind(JSON.stringify(slugs))
    .all<{ id: string; group_id: string | null }>();
  const byGroup = new Map<string, string[]>();
  for (const t of results) byGroup.set(t.group_id ?? '', [...(byGroup.get(t.group_id ?? '') ?? []), t.id]);
  let out = q;
  for (const ids of byGroup.values()) {
    out = and(out, 'EXISTS (SELECT 1 FROM product_tags ft WHERE ft.product_id = p.id AND ft.tag_id IN (SELECT value FROM json_each(?)))', JSON.stringify(ids));
  }
  return out;
}

export interface FilterGroup {
  name: string;
  slug: string;
  tags: Array<{ name: string; slug: string; color: string | null; count: number }>;
}

/** Filterable tag groups with counts inside the current (unfiltered) listing. */
export async function tagFilters(db: D1Database, q: Query): Promise<FilterGroup[]> {
  const { results } = await db
    .prepare(`SELECT g.name AS group_name, g.slug AS group_slug, t.name, t.slug, t.color, COUNT(DISTINCT p.id) AS cnt
              FROM tag_groups g JOIN tags t ON t.group_id = g.id JOIN product_tags pt ON pt.tag_id = t.id
              JOIN products p ON p.id = pt.product_id
              WHERE g.show_as_filter = 1 AND ${whereSql(q)}
              GROUP BY g.id, t.id ORDER BY g.sort_order, g.slug, t.name, t.slug`)
    .bind(...q.params)
    .all<{ group_name: string; group_slug: string; name: string; slug: string; color: string | null; cnt: number }>();
  const groups = new Map<string, FilterGroup>();
  for (const r of results) {
    const g = groups.get(r.group_slug) ?? { name: r.group_name, slug: r.group_slug, tags: [] };
    g.tags.push({ name: r.name, slug: r.slug, color: r.color, count: r.cnt });
    groups.set(r.group_slug, g);
  }
  return [...groups.values()];
}

export async function productBySlug(db: D1Database, vis: Visibility, slug: string): Promise<ProductDetailRow | null> {
  return db
    .prepare(`SELECT p.id, p.slug, p.title, p.description, p.install_guide, p.changelog, p.price_cents, p.sale_price_cents,
                     p.currency, p.type, p.featured, p.screenshots, p.features, p.compatibility, p.pack_meta, p.video_url,
                     p.version, p.downloads, p.seo_title, p.seo_description, p.published_at, p.updated_at
              FROM products p WHERE p.slug = ? AND ${vis.products}`)
    .bind(slug)
    .first<ProductDetailRow>();
}

export async function productTags(db: D1Database, productId: string): Promise<{ ids: string[]; rows: TagRow[] }> {
  const { results } = await db
    .prepare(`SELECT pt.product_id, t.id, t.name, t.slug, t.color, g.slug AS group_slug
              FROM product_tags pt JOIN tags t ON t.id = pt.tag_id LEFT JOIN tag_groups g ON g.id = t.group_id
              WHERE pt.product_id = ? ORDER BY t.name, t.slug`)
    .bind(productId)
    .all<TagRow & { id: string }>();
  return { ids: results.map((r) => r.id), rows: results };
}

export interface PackExtra {
  pack: Record<string, unknown>;
  features: string[];
  compatibility: string[];
  screenshots: string[];
  downloads: number;
}

export async function packExtras(db: D1Database, ids: string[]): Promise<Map<string, PackExtra>> {
  const out = new Map<string, PackExtra>();
  if (!ids.length) return out;
  const { results } = await db
    .prepare('SELECT id, pack_meta, features, compatibility, screenshots, downloads FROM products WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(ids))
    .all<{ id: string; pack_meta: string | null; features: string; compatibility: string; screenshots: string; downloads: number }>();
  for (const r of results) {
    out.set(r.id, {
      pack: publicPack(r.pack_meta) ?? {},
      features: jsonStrings(r.features),
      compatibility: jsonStrings(r.compatibility),
      screenshots: jsonStrings(r.screenshots).map(publicMediaUrl).filter((u): u is string => u !== null),
      downloads: r.downloads,
    });
  }
  return out;
}

export async function popularTags(db: D1Database, vis: Visibility): Promise<Array<{ name: string; slug: string; cnt: number }>> {
  const { results } = await db
    .prepare(`SELECT t.name, t.slug, COUNT(*) AS cnt FROM product_tags pt JOIN tags t ON t.id = pt.tag_id
              JOIN products p ON p.id = pt.product_id WHERE ${vis.products}
              GROUP BY t.id ORDER BY cnt DESC, t.name, t.slug LIMIT 6`)
    .all<{ name: string; slug: string; cnt: number }>();
  return results;
}

export async function catalogueStats(db: D1Database, vis: Visibility): Promise<{ products: number; downloads: number }> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS products, COALESCE(SUM(p.downloads), 0) AS downloads FROM products p WHERE ${vis.products}`)
    .first<{ products: number; downloads: number }>();
  return { products: row?.products ?? 0, downloads: row?.downloads ?? 0 };
}

/** Public sitemap rows: slug and last change of every visible product. */
export async function sitemapProducts(db: D1Database, vis: Visibility): Promise<Array<{ slug: string; updated_at: string }>> {
  const { results } = await db
    .prepare(`SELECT p.slug, p.updated_at FROM products p WHERE ${vis.products} ORDER BY p.published_at DESC, p.id LIMIT 10000`)
    .all<{ slug: string; updated_at: string }>();
  return results;
}

// ---------------------------------------------------------------------------------------------
// Public settings (CAT-5 subset)

/** Keys the storefront may read. Business identity (legal name, address, e-mail) waits for D9. */
const PUBLIC_SETTINGS = ['site_name', 'site_tagline', 'social_discord', 'social_github', 'social_youtube', 'since_year',
  'topbar_text', 'topbar_link', 'brand_color', 'discord_server_name', 'discord_widget_server_id'] as const;
const LINK_SETTINGS = new Set(['social_discord', 'social_github', 'social_youtube', 'topbar_link']);

export async function publicSettings(db: D1Database, vis: Visibility): Promise<Record<string, string>> {
  const out: Record<string, string> = Object.fromEntries([...PUBLIC_SETTINGS, 'legal_name', 'support_email'].map((k) => [k, '']));
  const { results } = await db
    .prepare('SELECT key, value FROM site_settings WHERE key IN (SELECT value FROM json_each(?)) AND (? OR description IS NOT ?)')
    .bind(JSON.stringify(PUBLIC_SETTINGS), Number(vis.fixtures), 'Synthetic fixture')
    .all<{ key: string; value: string }>();
  for (const r of results) {
    let v: unknown;
    try { v = JSON.parse(r.value); } catch { continue; }
    let s = typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
    if (LINK_SETTINGS.has(r.key)) s = s && (safeUrl(s, 'href') ?? '');
    if (r.key === 'brand_color' && !/^#[0-9a-f]{6}$/i.test(s)) s = '';
    if ((r.key === 'since_year' || r.key === 'discord_widget_server_id') && !/^\d{1,20}$/.test(s)) s = '';
    out[r.key] = s.slice(0, 500);
  }
  return out;
}

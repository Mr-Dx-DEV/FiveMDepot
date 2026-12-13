/**
 * Catalogue use cases shared by the JSON API (routes/catalogue.ts) and the server-rendered pages
 * (routes/pages.ts). Response shapes follow api/store.php so js/store.js can switch with a thin
 * adapter. Content that needs later phases is returned empty, never invented:
 *   reviews, ratings (accounts, DEL-5) · promo bar (promos, COM-9) · articles (CAT-7) ·
 *   homepage builder and FAQ (CAT-4) · business identity (D9).
 */
import { z } from 'zod';
import {
  ALL_CATEGORY,
  SLUG_RE,
  SORTS,
  amountToCents,
  directCategories,
  flattenTree,
  publicCategory,
  toDetail,
  type CategoryNode,
  type ProductCard,
  type ProductDetail,
  type PublicCategory,
} from '../domain/catalogue';
import {
  and,
  cardLists,
  catalogueStats,
  countProducts,
  loadTree,
  packExtras,
  popularTags,
  productBySlug,
  productTags,
  publicSettings,
  query,
  tagFilters,
  withAnyTag,
  withSearch,
  withTagFilters,
  type FilterGroup,
  type PackExtra,
  type Visibility,
} from './catalogue-db';

const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

const money = z.string().transform((s, ctx) => {
  const cents = amountToCents(s);
  if (cents === null || cents > 10_000_000) {
    ctx.addIssue({ code: 'custom', message: 'must be an amount such as 10 or 9.99' });
    return z.NEVER;
  }
  return cents;
});

/** Listing query (legacy parameters of store.php?r=category). Amounts are dollars, as before. */
export const listingQuerySchema = z
  .object({
    q: z.preprocess(blank, z.string().trim().max(100, 'must be at most 100 characters').optional()),
    tags: z
      .preprocess(blank, z.string().max(1000, 'is too long').optional())
      .transform((s) => (s ? s.split(',').map((t) => t.trim()).filter(Boolean) : []))
      .pipe(z.array(z.string().max(100).regex(SLUG_RE, 'must be tag slugs separated by commas')).max(20, 'must list at most 20 tags')),
    min: z.preprocess(blank, money.optional()),
    max: z.preprocess(blank, money.optional()),
    sort: z.preprocess(blank, z.enum(SORTS, { error: `must be one of ${SORTS.join(', ')}` }).optional()),
    page: z.preprocess(blank, z.string().regex(/^\d+$/, 'must be a whole number').transform(Number).pipe(z.number().int().min(1).max(1000)).optional()),
    per_page: z.preprocess(blank, z.string().regex(/^\d+$/, 'must be a whole number').transform(Number).pipe(z.number().int().min(1).max(60)).optional()),
  })
  .refine((v) => v.min === undefined || v.max === undefined || v.min <= v.max, { path: ['max'], message: 'must not be below min' })
  .transform((v) => ({ ...v, q: v.q ?? '', sort: v.sort ?? 'featured', page: v.page ?? 1, per_page: v.per_page ?? 24 }));

export type ListingQuery = z.output<typeof listingQuerySchema>;
export const DEFAULT_LISTING: ListingQuery = { q: '', tags: [], min: undefined, max: undefined, sort: 'featured', page: 1, per_page: 24 };

/** Slug path parameter: anything else cannot exist, so it is answered as "not found". */
export const slugParam = z.string().max(200).regex(SLUG_RE);

// ---------------------------------------------------------------------------------------------

export interface Listing {
  category: PublicCategory;
  breadcrumb: Array<{ name: string; slug: string }>;
  children: PublicCategory[];
  filters: FilterGroup[];
  products: ProductCard[];
  meta: { total: number; page: number; per_page: number; pages: number };
}

/** Category listing (CAT-2). `slug` 'all' lists every public product. Null when unknown. */
export async function listing(db: D1Database, vis: Visibility, slug: string, p: ListingQuery): Promise<Listing | null> {
  const tree = await loadTree(db, vis);
  let category: CategoryNode | undefined;
  let base = query(vis);
  if (slug !== 'all') {
    category = flattenTree(tree).get(slug);
    if (!category) return null;
    base = withAnyTag(base, category.all_tag_ids);
  }
  let q = base;
  if (p.q) q = withSearch(q, p.q);
  if (p.min !== undefined) q = and(q, 'COALESCE(p.sale_price_cents, p.price_cents) >= ?', p.min);
  if (p.max !== undefined) q = and(q, 'COALESCE(p.sale_price_cents, p.price_cents) <= ?', p.max);
  q = await withTagFilters(db, q, p.tags);
  const [total, lists, filters] = await Promise.all([
    countProducts(db, q),
    cardLists(db, [{ query: q, sort: p.sort, limit: p.per_page, offset: (p.page - 1) * p.per_page }]),
    tagFilters(db, base),
  ]);
  return {
    category: category ? publicCategory(category) : ALL_CATEGORY,
    breadcrumb: category ? category.path.map((x) => ({ name: x.name, slug: x.slug })) : [],
    children: (category ? category.children : tree).map(publicCategory),
    filters,
    products: lists[0] ?? [],
    meta: { total, page: p.page, per_page: p.per_page, pages: Math.ceil(total / p.per_page) },
  };
}

/** Product page (CAT-3). Null when unknown or not public. */
export async function productPage(db: D1Database, vis: Visibility, slug: string): Promise<ProductDetail | null> {
  const row = await productBySlug(db, vis, slug);
  if (!row) return null;
  const [tags, tree] = await Promise.all([productTags(db, row.id), loadTree(db, vis)]);
  const categories = directCategories(tags.ids, flattenTree(tree));
  const related = tags.ids.length
    ? ((await cardLists(db, [{ query: withAnyTag(and(query(vis), 'p.id <> ?', row.id), tags.ids), sort: 'popular', limit: 4 }]))[0] ?? [])
    : [];
  return toDetail(row, tags.rows, categories, related);
}

const NO_RESOURCES = Object.fromEntries(['blog', 'tutorial', 'tool', 'doc'].map((t) => [t, { count: 0, top: [] }]));

/** Header and footer payload (CAT-5 subset). */
export async function nav(db: D1Database, vis: Visibility) {
  const [tree, settings] = await Promise.all([loadTree(db, vis), publicSettings(db, vis)]);
  return { categories: tree.map(publicCategory), settings, promo: null, resources: NO_RESOURCES };
}

/** Home page product rows (CAT-4 subset; sections and FAQ come from the builder in Phase 8). */
export async function home(db: D1Database, vis: Visibility) {
  const base = query(vis);
  const [lists, tags, stats] = await Promise.all([
    cardLists(db, [
      { query: and(base, 'p.featured = 1'), sort: 'featured', limit: 8 },
      { query: base, sort: 'newest', limit: 8 },
      { query: and(base, 'COALESCE(p.sale_price_cents, p.price_cents) = 0'), sort: 'popular', limit: 4 },
      { query: and(base, "p.type = 'server_pack'"), sort: 'featured', limit: 3 },
      { query: base, sort: 'popular', limit: 8 },
    ]),
    popularTags(db, vis),
    catalogueStats(db, vis),
  ]);
  const [featured, fresh, free, packs, popular] = lists;
  return {
    sections: [],
    features_configured: false,
    faqs: [],
    featured: featured ?? [],
    new: fresh ?? [],
    free: free ?? [],
    packs: packs ?? [],
    popular: popular ?? [],
    reviews: [],
    popular_tags: tags,
    stats: { products: stats.products, downloads: stats.downloads, reviews: 0, rating: 0 },
  };
}

/** Server pack landing page (CAT-6). */
export async function packs(db: D1Database, vis: Visibility): Promise<{ packs: Array<ProductCard & PackExtra>; totals: { resources: number; packs: number } }> {
  const cards = (await cardLists(db, [{ query: and(query(vis), "p.type = 'server_pack'"), sort: 'price-low', limit: 12 }]))[0] ?? [];
  if (!cards.length) return { packs: [], totals: { resources: 0, packs: 0 } };
  const extra = await packExtras(db, cards.map((c) => c.id));
  const empty: PackExtra = { pack: {}, features: [], compatibility: [], screenshots: [], downloads: 0 };
  const list = cards.map((c) => ({ ...c, ...(extra.get(c.id) ?? empty) }));
  const resources = Math.max(0, ...list.map((c) => {
    const n = Number(c.pack.resources);
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  }));
  return { packs: list, totals: { resources, packs: list.length } };
}

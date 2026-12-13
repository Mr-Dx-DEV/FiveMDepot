/**
 * Catalogue domain logic (parity CAT-1, CAT-2, CAT-3). Pure functions: no D1, no Hono.
 * Database access lives in lib/catalogue-db.ts; the JSON shapes match api/store.php so the
 * existing storefront keeps working (prices are additionally exposed in integer cents).
 */
import { descriptionHtml, excerpt, isPublicPath } from './sanitize';

export const SITE_NAME = 'FiveMDepot';

/** Lowercase words separated by single hyphens (same rule as the D1 CHECK constraints). */
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isSlug = (s: string, max = 200): boolean => s.length <= max && SLUG_RE.test(s);

export const SORTS = ['featured', 'newest', 'price-low', 'price-high', 'popular', 'rating'] as const;
export type Sort = (typeof SORTS)[number];

export const PRODUCT_TYPES = ['standard', 'server_pack'] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

// ---------------------------------------------------------------------------------------------
// Money

/** Integer cents → legacy decimal dollars (the storefront formats these). */
export const centsToAmount = (cents: number): number => Math.round(cents) / 100;

/** "12", "12.5" or "12.50" (dollars, at most 2 decimals) → integer cents. */
export function amountToCents(s: string): number | null {
  const m = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(s.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** "$24.99", "$24" (same rule as money() in js/store.js). */
export const formatPrice = (cents: number): string => '$' + (cents / 100).toFixed(2).replace(/\.00$/, '');

// ---------------------------------------------------------------------------------------------
// Media (C4: held-back folders are never referenced from public responses)

const LOCAL_MEDIA = /^\/?images\/(?:photos|store)\/[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)*\.(?:jpe?g|png|webp|avif|gif|svg)$/;

/**
 * Public image URL or null. Allowed: absolute https URLs, and files under the published,
 * rights-documented folders images/photos/ and images/store/. images/products/ and
 * images/articles/ stay excluded until their licences are recorded (asset-policy.mjs).
 */
export function publicMediaUrl(u: unknown): string | null {
  if (typeof u !== 'string') return null;
  const s = u.trim();
  if (s === '' || s.length > 500 || s.includes('..') || s.includes('\\')) return null;
  if (LOCAL_MEDIA.test(s)) return s.startsWith('/') ? s : '/' + s;
  try {
    const url = new URL(s);
    if (url.search || url.hash || !isPublicPath(url) || !/\.(?:jpe?g|png|webp|avif|gif|svg)$/i.test(url.pathname)) return null;
    return url.protocol === 'https:' && url.hostname !== '' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** YouTube (privacy-enhanced) or Vimeo embed URL, else null (legacy video_embed()). */
export function videoEmbed(url: string | null | undefined): string | null {
  const s = String(url ?? '');
  const yt = /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,15})/.exec(s);
  if (yt) return 'https://www.youtube-nocookie.com/embed/' + yt[1];
  const vimeo = /vimeo\.com\/(\d+)/.exec(s);
  return vimeo ? 'https://player.vimeo.com/video/' + vimeo[1] : null;
}

/** Category icons are HTML entities or 1–4 plain characters (same rule as icon() in store.js). */
export function safeIcon(s: string | null | undefined): string {
  const v = String(s ?? '');
  return /^(?:&#\d{1,7};|&#x[0-9a-f]{1,6};|[^<>&"']{1,4})$/i.test(v) ? v : '';
}

/** Parse a JSON array column; non-string items and invalid JSON are ignored. */
export function jsonStrings(raw: string | null | undefined, max = 50): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : [];
  } catch {
    return [];
  }
}

export function publicPack(raw: string | null | undefined): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(raw ?? 'null');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const rawPack = v as Record<string, unknown>;
    const pack: Record<string, unknown> = {};
    for (const key of ['features', 'frameworks']) {
      const list = rawPack[key];
      if (Array.isArray(list)) pack[key] = list.filter((item) => typeof item === 'string').slice(0, 50);
    }
    const { resources, resmon_idle_ms, lifetime_updates } = rawPack;
    if (typeof resources === 'number' && Number.isSafeInteger(resources) && resources >= 0) pack.resources = resources;
    if (typeof resmon_idle_ms === 'number' && Number.isFinite(resmon_idle_ms) && resmon_idle_ms >= 0) pack.resmon_idle_ms = resmon_idle_ms;
    if (typeof lifetime_updates === 'boolean') pack.lifetime_updates = lifetime_updates;
    return pack;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Category tree (CAT-1)

export interface CategoryRow {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  icon: string;
  description: string | null;
  banner_url: string | null;
  seo_title: string | null;
  seo_description: string | null;
  show_in_nav: number;
}

export interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  icon: string;
  description: string | null;
  banner_url: string | null;
  cover_url: string | null;
  seo_title: string | null;
  seo_description: string | null;
  show_in_nav: boolean;
  product_count: number;
  children: CategoryNode[];
  /** Root → this node. */
  path: Array<{ name: string; slug: string }>;
  /** Tags this category owns directly (category_tags). */
  own_tag_ids: string[];
  /** Own tags plus every descendant's tags. */
  all_tag_ids: string[];
}

export interface TreeInput {
  /** Active categories in display order (sort_order, name). */
  categories: CategoryRow[];
  /** category_id → owned tag ids. */
  ownTags: Map<string, string[]>;
  /** tag_id → public product ids. */
  tagProducts: Map<string, string[]>;
  /** product_id → [image, rank]; lower rank wins (featured first, then most recently updated). */
  productImage: Map<string, [string, number]>;
}

/**
 * Build the public tree. Orphans (parent inactive or missing) and members of a parent cycle are
 * promoted to roots. Product counts are deduplicated across descendants.
 */
export function buildCategoryTree(input: TreeInput): CategoryNode[] {
  const byId = new Map(input.categories.map((c) => [c.id, c]));
  const parentOf = new Map<string, string | null>();
  for (const c of input.categories) {
    let parent = c.parent_id !== null && byId.has(c.parent_id) ? c.parent_id : null;
    // Cycle guard: walk up; if we come back to c, treat c as a root.
    const seen = new Set<string>([c.id]);
    for (let p = parent; p !== null; p = byId.get(p)?.parent_id ?? null) {
      if (seen.has(p)) { parent = null; break; }
      seen.add(p);
      if (!byId.has(p)) break;
    }
    parentOf.set(c.id, parent);
  }

  const build = (parentId: string | null, path: CategoryNode['path'], depth: number): CategoryNode[] => {
    if (depth > 32) return [];
    const out: CategoryNode[] = [];
    for (const c of input.categories) {
      if (parentOf.get(c.id) !== parentId) continue;
      const nodePath = [...path, { name: c.name, slug: c.slug }];
      const children = build(c.id, nodePath, depth + 1);
      const tagIds = new Set(input.ownTags.get(c.id) ?? []);
      for (const child of children) for (const t of child.all_tag_ids) tagIds.add(t);
      const products = new Set<string>();
      for (const t of tagIds) for (const p of input.tagProducts.get(t) ?? []) products.add(p);
      let best: [string, number] | undefined;
      for (const p of products) {
        const img = input.productImage.get(p);
        if (img && (!best || img[1] < best[1])) best = img;
      }
      out.push({
        id: c.id,
        name: c.name,
        slug: c.slug,
        icon: safeIcon(c.icon),
        description: c.description,
        banner_url: publicMediaUrl(c.banner_url),
        cover_url: best?.[0] ?? null,
        seo_title: c.seo_title,
        seo_description: c.seo_description,
        show_in_nav: c.show_in_nav === 1,
        product_count: products.size,
        children,
        path: nodePath,
        own_tag_ids: [...(input.ownTags.get(c.id) ?? [])],
        all_tag_ids: [...tagIds],
      });
    }
    return out;
  };
  return build(null, [], 0);
}

export function flattenTree(tree: CategoryNode[], into = new Map<string, CategoryNode>()): Map<string, CategoryNode> {
  for (const n of tree) {
    into.set(n.slug, n);
    flattenTree(n.children, into);
  }
  return into;
}

export interface PublicCategory {
  name: string;
  slug: string;
  icon: string;
  description: string | null;
  banner_url: string | null;
  cover_url: string | null;
  seo_title: string | null;
  seo_description: string | null;
  show_in_nav: boolean;
  product_count: number;
  children: PublicCategory[];
}

/** Public fields only (no ids, no tag ids). */
export function publicCategory(c: CategoryNode): PublicCategory {
  return {
    name: c.name,
    slug: c.slug,
    icon: c.icon,
    description: c.description,
    banner_url: c.banner_url,
    cover_url: c.cover_url,
    seo_title: c.seo_title,
    seo_description: c.seo_description,
    show_in_nav: c.show_in_nav,
    product_count: c.product_count,
    children: c.children.map(publicCategory),
  };
}

export const ALL_CATEGORY: PublicCategory = {
  name: 'All Products', slug: 'all', icon: '', description: 'Browse every resource in the store.',
  banner_url: null, cover_url: null, seo_title: null, seo_description: null, show_in_nav: false, product_count: 0, children: [],
};

/** Categories a product appears in through these tags: the owning categories (direct). */
export function directCategories(tagIds: string[], flat: Map<string, CategoryNode>): CategoryNode[] {
  const want = new Set(tagIds);
  const owners: CategoryNode[] = [];
  for (const node of flat.values()) {
    if (node.own_tag_ids.some((t) => want.has(t))) owners.push(node);
  }
  return owners.sort((a, b) => pathLabel(a).localeCompare(pathLabel(b)));
}

export const pathLabel = (c: CategoryNode): string => c.path.map((p) => p.name).join(' › ');

// ---------------------------------------------------------------------------------------------
// Product cards and detail (CAT-2, CAT-3)

export interface ProductRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  price_cents: number;
  sale_price_cents: number | null;
  currency: string;
  type: ProductType;
  featured: number;
  screenshots: string;
  version: string;
  published_at: string;
}

export interface TagRow {
  product_id: string;
  name: string;
  slug: string;
  color: string | null;
  group_slug: string | null;
}

export interface PublicTag { name: string; slug: string; color: string | null }

export interface ProductCard {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  price: number;
  sale_price: number | null;
  price_cents: number;
  sale_price_cents: number | null;
  currency: string;
  type: ProductType;
  badge: PublicTag | null;
  frameworks: PublicTag[];
  tags: PublicTag[];
  featured: boolean;
  image: string | null;
  version: string;
  seller: string;
  rating: number;
  review_count: number;
  created_at: string;
}

const SERVER_PACK_BADGE: PublicTag = { name: 'Server Pack', slug: 'server-pack', color: '#eab308' };

/** Legacy productRows() mapping. Reviews arrive in a later phase: rating 0, no reviews. */
export function toCard(p: ProductRow, tags: TagRow[]): ProductCard {
  let badge: PublicTag | null = null;
  const frameworks: PublicTag[] = [];
  const other: PublicTag[] = [];
  for (const t of tags) {
    const item = { name: t.name, slug: t.slug, color: t.color };
    if (t.group_slug === 'type' && badge === null) badge = item;
    else if (t.group_slug === 'framework') frameworks.push(item);
    else if (t.group_slug !== 'pricing') other.push(item);
  }
  if (p.type === 'server_pack') badge = SERVER_PACK_BADGE;
  const image = jsonStrings(p.screenshots).map(publicMediaUrl).find((u): u is string => u !== null) ?? null;
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    excerpt: excerpt(p.description, 140),
    price: centsToAmount(p.price_cents),
    sale_price: p.sale_price_cents === null ? null : centsToAmount(p.sale_price_cents),
    price_cents: p.price_cents,
    sale_price_cents: p.sale_price_cents,
    currency: p.currency,
    type: p.type,
    badge,
    frameworks,
    tags: other,
    featured: p.featured === 1,
    image,
    version: p.version,
    seller: SITE_NAME,
    rating: 0,
    review_count: 0,
    created_at: p.published_at,
  };
}

export interface ProductDetailRow extends ProductRow {
  install_guide: string;
  changelog: string;
  features: string;
  compatibility: string;
  pack_meta: string | null;
  video_url: string | null;
  downloads: number;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string;
}

export interface ProductDetail extends ProductCard {
  description_html: string;
  install_html: string;
  features: string[];
  compatibility: string[];
  screenshots: string[];
  changelog: string;
  video_embed: string | null;
  pack: Record<string, unknown> | null;
  downloads: number;
  updated_at: string;
  seo_title: string | null;
  seo_description: string | null;
  seller_info: { name: string; official: true };
  categories: Array<{ name: string; slug: string; path: string }>;
  breadcrumb: Array<{ name: string; slug: string }>;
  reviews: [];
  rating_distribution: Record<'1' | '2' | '3' | '4' | '5', number>;
  related: ProductCard[];
}

export function toDetail(p: ProductDetailRow, tags: TagRow[], categories: CategoryNode[], related: ProductCard[]): ProductDetail {
  const first = categories[0];
  return {
    ...toCard(p, tags),
    description_html: descriptionHtml(p.description),
    install_html: descriptionHtml(p.install_guide),
    features: jsonStrings(p.features),
    compatibility: jsonStrings(p.compatibility),
    screenshots: jsonStrings(p.screenshots).map(publicMediaUrl).filter((u): u is string => u !== null),
    changelog: p.changelog,
    video_embed: videoEmbed(p.video_url),
    pack: p.type === 'server_pack' ? publicPack(p.pack_meta) : null,
    downloads: p.downloads,
    updated_at: p.updated_at,
    seo_title: p.seo_title,
    seo_description: p.seo_description,
    // The seller's public identity waits for decision D9; only the brand name is shown.
    seller_info: { name: SITE_NAME, official: true },
    categories: categories.map((c) => ({ name: c.name, slug: c.slug, path: pathLabel(c) })),
    breadcrumb: first ? first.path.map((x) => ({ name: x.name, slug: x.slug })) : [],
    reviews: [],
    rating_distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    related,
  };
}

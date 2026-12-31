/**
 * Brings a reviewed product list into the LOCAL database as drafts. No route uses this: only
 * scripts/import-products.mjs calls it. Every problem of the whole file is found before anything is
 * written, and one batch writes everything or nothing.
 *
 * What is never done here: verify rights, connect a Tebex package or publish. The file says what the
 * rights and the package should be. Both stay a proposal in the audit log until an owner confirms
 * each of them on the staff page.
 */
import { z } from 'zod';
import { amountToCents, isSlug, PRODUCT_TYPES, publicMediaUrl } from '../domain/catalogue';
import { assertStatement } from './commerce-store';

const slug = z.string().refine((s) => isSlug(s), 'Use lower case letters, numbers and single hyphens');
const line = z.string().trim().min(1).max(200);
const EMPTY_REFERENCE = /^(?:todo|tbd|unknown|none|n\/?a|pending)\b/i;

const product = z.strictObject({
  id: z.uuid().toLowerCase(),
  slug,
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().min(1).max(100_000),
  installGuide: z.string().max(100_000).default(''),
  type: z.enum(PRODUCT_TYPES).default('standard'),
  category: slug,
  tags: z.array(slug).min(1).max(20),
  price: z.string().refine((s) => (amountToCents(s) ?? 0) > 0 && amountToCents(s)! <= 10_000_000, 'Write the price as "12.50", above zero and at most 100000'),
  currency: z.literal('USD'),
  version: z.string().trim().min(1).max(50).default('1.0.0'),
  media: z.array(z.string().refine((s) => s.startsWith('/images/') && publicMediaUrl(s) === s, 'Use a published image such as /images/photos/name.jpg')).max(20).default([]),
  features: z.array(line).max(50).default([]),
  compatibility: z.array(line).max(50).default([]),
  packageId: z.string().regex(/^\d{1,20}$/, 'Use the number of the Tebex package'),
  rights: z.strictObject({
    basis: z.enum(['own_work', 'commissioned', 'licensed']),
    reference: z.string().trim().min(5).max(500).refine((s) => !EMPTY_REFERENCE.test(s), 'Name the contract, licence or file that proves the rights'),
    delivery: z.literal('tebex', { error: 'Only delivery by Tebex is possible' }),
  }),
});
/** `synthetic` must be true: a list of real products needs its own approval first. */
const list = z.strictObject({
  format: z.literal(1),
  synthetic: z.literal(true, { error: 'Only a synthetic list can be imported. Real products need an approval that is not recorded yet' }),
  products: z.array(product).min(1).max(100),
});
export type ImportProduct = z.output<typeof product>;

export interface ImportContext {
  environment: string;
  /** The staff owner who answers for this import. */
  owner: string;
  mediaExists: (path: string) => boolean;
}
export interface ImportReport {
  problems: string[];
  create: { id: string; slug: string; price: string; packageId: string }[];
  unchanged: string[];
  /** Already there with other content. Never overwritten: a person decides. */
  review: { slug: string; field: string; now: string; file: string }[];
}
export class ImportRefused extends Error {}

const OWNER = `EXISTS (SELECT 1 FROM staff_members m JOIN staff_roles r ON r.user_id = m.user_id JOIN users u ON u.id = m.user_id
  WHERE m.user_id = ? AND m.state = 'ready' AND r.role = 'owner' AND u.status = 'active')`;

const columns = (p: ImportProduct) => ({
  title: p.title, description: p.description, install_guide: p.installGuide, type: p.type, price_cents: amountToCents(p.price)!, currency: p.currency,
  version: p.version, screenshots: JSON.stringify(p.media), features: JSON.stringify(p.features), compatibility: JSON.stringify(p.compatibility),
});

async function allow(db: D1Database, context: ImportContext) {
  if (context.environment !== 'development') throw new ImportRefused('Products are imported in local development only');
  if (!await db.prepare(`SELECT 1 WHERE ${OWNER}`).bind(context.owner).first()) throw new ImportRefused('This account is not an active staff owner');
}

/** Reads only. Says everything that is wrong, what would be created and what differs from the database. */
export async function planImport(db: D1Database, input: unknown, context: ImportContext): Promise<{ report: ImportReport; products: ImportProduct[] }> {
  await allow(db, context);
  const report: ImportReport = { problems: [], create: [], unchanged: [], review: [] };
  const parsed = list.safeParse(input);
  if (!parsed.success) {
    report.problems = parsed.error.issues.map((i) => `${i.path.join('.') || 'file'}: ${i.message}`);
    return { report, products: [] };
  }
  const products = parsed.data.products;
  const bad = (p: ImportProduct, why: string) => report.problems.push(`${p.slug}: ${why}`);
  for (const [name, key] of [['id', (p) => p.id], ['slug', (p) => p.slug], ['title', (p) => p.title.toLowerCase()], ['package', (p) => p.packageId]] as [string, (p: ImportProduct) => string][]) {
    const seen = new Set<string>();
    for (const p of products) {
      if (seen.has(key(p))) bad(p, `the ${name} is in the file twice`);
      seen.add(key(p));
    }
  }

  const json = JSON.stringify(products);
  const each = `json_each(?1) f`;
  const rows = async <T>(sql: string) => (await db.prepare(sql).bind(json).all<T>()).results;
  const stored = await rows<Record<string, unknown> & { id: string; slug: string; title: string }>(
    `SELECT * FROM products p WHERE EXISTS (SELECT 1 FROM ${each} WHERE f.value ->> 'id' = p.id OR f.value ->> 'slug' = p.slug OR lower(f.value ->> 'title') = lower(p.title))`);
  const links = await rows<{ product_id: string; slug: string }>(
    `SELECT pt.product_id, t.slug FROM product_tags pt JOIN tags t ON t.id = pt.tag_id WHERE pt.product_id IN (SELECT f.value ->> 'id' FROM ${each})`);
  const tags = new Set((await rows<{ slug: string }>(`SELECT DISTINCT t.slug FROM ${each}, json_each(f.value, '$.tags') g JOIN tags t ON t.slug = g.value`)).map((t) => t.slug));
  const categories = await rows<{ category: string; tag: string | null }>(
    `SELECT DISTINCT c.slug AS category, t.slug AS tag FROM ${each} JOIN categories c ON c.slug = f.value ->> 'category' AND c.is_active = 1
     LEFT JOIN category_tags ct ON ct.category_id = c.id LEFT JOIN tags t ON t.id = ct.tag_id`);
  const packages = new Map((await rows<{ id: string; active: number; base: number; currency: string; product: string | null }>(
    `SELECT t.package_id AS id, t.active, t.base_minor AS base, t.currency, m.product_id AS product FROM ${each}
     JOIN tebex_packages t ON t.package_id = f.value ->> 'packageId' LEFT JOIN product_packages m ON m.package_id = t.package_id`)).map((r) => [r.id, r]));

  for (const p of products) {
    const own = categories.filter((c) => c.category === p.category);
    if (!own.length) bad(p, `there is no active category "${p.category}"`);
    else if (!own.some((c) => c.tag && p.tags.includes(c.tag))) bad(p, `no tag of this product belongs to the category "${p.category}"`);
    for (const t of new Set(p.tags)) if (!tags.has(t)) bad(p, `there is no tag "${t}"`);
    for (const m of p.media) if (!context.mediaExists(m)) bad(p, `the image ${m} does not exist`);
    const pkg = packages.get(p.packageId);
    if (!pkg) bad(p, `Tebex package ${p.packageId} is not in the copied package list`);
    else if (!pkg.active) bad(p, `Tebex package ${p.packageId} is not active`);
    else if (pkg.product && pkg.product !== p.id) bad(p, `Tebex package ${p.packageId} already belongs to another product`);
    else if (pkg.currency !== p.currency || pkg.base !== amountToCents(p.price)) bad(p, `the price differs from Tebex package ${p.packageId}`);

    const same = stored.find((r) => r.id === p.id);
    for (const r of stored) {
      if (r.id !== p.id && r.slug === p.slug) bad(p, 'another product already has this slug');
      else if (r.id !== p.id && r.title.toLowerCase() === p.title.toLowerCase()) bad(p, 'another product already has this title');
    }
    if (!same) {
      report.create.push({ id: p.id, slug: p.slug, price: p.price, packageId: p.packageId });
      continue;
    }
    if (same.slug !== p.slug) {
      bad(p, 'this id already belongs to a product with another slug');
      continue;
    }
    const differs = Object.entries(columns(p)).filter(([name, value]) => same[name] !== value)
      .map(([field, value]) => ({ slug: p.slug, field, now: String(same[field]).slice(0, 80), file: String(value).slice(0, 80) }));
    const sorted = (names: string[]) => [...new Set(names)].sort().join(', ');
    const now = sorted(links.filter((l) => l.product_id === p.id).map((l) => l.slug));
    if (now !== sorted(p.tags)) differs.push({ slug: p.slug, field: 'tags', now, file: sorted(p.tags) });
    if (differs.length) report.review.push(...differs);
    else report.unchanged.push(p.slug);
  }
  return { report, products };
}

/** Writes the new products of a file without problems: all of them as drafts, or none. */
export async function applyImport(db: D1Database, input: unknown, context: ImportContext, now: Date): Promise<ImportReport> {
  const { report, products } = await planImport(db, input, context);
  if (report.problems.length) throw new ImportRefused(`Nothing was imported. Problems in the file: ${report.problems.length}`);
  const at = now.toISOString();
  const fresh = products.filter((p) => report.create.some((c) => c.id === p.id));
  if (!fresh.length) return report;
  await db.batch([
    assertStatement(db, OWNER, context.owner),
    // A package that went to another product in the meantime stops the whole import.
    assertStatement(db, 'NOT EXISTS (SELECT 1 FROM product_packages WHERE package_id IN (SELECT value FROM json_each(?)))', JSON.stringify(fresh.map((p) => p.packageId))),
    ...fresh.flatMap((p) => {
      const c = columns(p);
      const names = Object.keys(c);
      return [
        db.prepare(`INSERT INTO products (id, slug, ${names.join(', ')}, status, rights_status, created_at, updated_at)
          VALUES (?, ?, ${names.map(() => '?').join(', ')}, 'draft', 'unverified', ?, ?)`).bind(p.id, p.slug, ...Object.values(c), at, at),
        db.prepare('INSERT INTO product_tags (product_id, tag_id) SELECT ?, id FROM tags WHERE slug IN (SELECT value FROM json_each(?))').bind(p.id, JSON.stringify(p.tags)),
        db.prepare(`INSERT INTO activity_log (id, user_id, actor_type, action, entity_type, entity_id, details, created_at) VALUES (?, ?, 'admin', 'catalogue.import', 'product', ?, ?, ?)`)
          .bind(crypto.randomUUID(), context.owner, p.id, JSON.stringify({ synthetic: true, proposedPackage: p.packageId, claimedRights: p.rights }), at),
      ];
    }),
  ]);
  return report;
}

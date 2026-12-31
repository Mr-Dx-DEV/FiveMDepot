/** The product import: the whole file is checked first, only drafts come out, and nothing is ever sold by it (MP32A contract I). */
import { beforeAll, expect, it } from 'vitest';
import sample from '../../fixtures/products.synthetic.json';
import { sellableProducts } from '../../src/lib/commerce-catalogue';
import { applyImport, ImportRefused, planImport } from '../../src/lib/product-import';
import { authHarness, publishSyntheticConsent } from './support/auth-harness';
import { count, db, migrate, testEnv } from './support/identity-fixtures';
import { staffClient } from './support/staff-harness';

type List = { format: number; synthetic: boolean; products: Record<string, unknown>[] };
const file = (edit: (list: List) => void = () => undefined): List => {
  const list = structuredClone(sample) as unknown as List;
  edit(list);
  return list;
};
const now = new Date('2026-12-10T10:00:00.000Z');
let owner = '';
let customer = '';
const context = (over: object = {}) => ({ environment: 'development', owner, mediaExists: (p: string) => p === '/images/photos/police-640.jpg', ...over });
const problems = async (edit: (list: List) => void) => (await planImport(db, file(edit), context())).report.problems.join('\n');
const dump = async () => JSON.stringify(await Promise.all(['products', 'product_tags', 'product_packages', 'product_rights', 'activity_log'].map(async (t) => (await db.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all()).results)));

beforeAll(async () => {
  await migrate();
  for (const f of testEnv.TEST_FIXTURES) await db.batch(f.queries.map((q) => db.prepare(q)));
  await publishSyntheticConsent();
  const t = await staffClient(await authHarness());
  const o = await t.owner();
  await t.active(o);
  owner = (await db.prepare('SELECT user_id FROM staff_roles').first<string>('user_id'))!;
  customer = (await db.prepare('SELECT id FROM users WHERE email = ?').bind((await t.h.customer()).email).first<string>('id'))!;
  for (const [id, base, active] of [['900001', 1400, 1], ['900002', 950, 1], ['900003', 1400, 0], ['900004', 1400, 1]] as const) {
    await db.prepare(`INSERT INTO tebex_packages (package_id, name, base_minor, total_minor, currency, active, synced_at) VALUES (?, 'Synthetic', ?2, ?2, 'USD', ?3, ?4)`)
      .bind(id, base, active, now.toISOString()).run();
  }
  await db.prepare(`INSERT INTO product_packages (product_id, package_id) VALUES ('fx-p-garage', '900004')`).run();
});

it('refuses every other environment and everybody who is not an active owner', async () => {
  const before = await dump();
  for (const environment of ['production', 'preview', '']) await expect(applyImport(db, file(), context({ environment }), now)).rejects.toThrow(/local development only/);
  for (const other of [customer, crypto.randomUUID(), '']) await expect(applyImport(db, file(), context({ owner: other }), now)).rejects.toThrow(ImportRefused);
  expect(await dump()).toBe(before);
});

it.each<[string, (p: Record<string, any>, list: List) => void, RegExp]>([
  ['a list of real products', (_p, l) => { l.synthetic = false; }, /Only a synthetic list/],
  ['another format', (_p, l) => { l.format = 2; }, /format/],
  ['an empty list', (_p, l) => { l.products = []; }, /products/],
  ['an unknown category', (p) => { p.category = 'nowhere'; }, /no active category/],
  ['an inactive category', (p) => { p.category = 'retired'; }, /no active category/],
  ['a category that its tags do not reach', (p) => { p.category = 'vehicles'; }, /no tag of this product belongs/],
  ['an unknown tag', (p) => { p.tags.push('nothing'); }, /no tag "nothing"/],
  ['an image that is missing', (p) => { p.media = ['/images/photos/gone.jpg']; }, /does not exist/],
  ['an image outside the published folders', (p) => { p.media = ['/images/products/a.jpg']; }, /published image/],
  ['an image of another site', (p) => { p.media = ['https://example.invalid/a.jpg']; }, /published image/],
  ['a price with three decimals', (p) => { p.price = '1.999'; }, /price/],
  ['a negative price', (p) => { p.price = '-5'; }, /price/],
  ['a price of zero', (p) => { p.price = '0.00'; }, /price/],
  ['a price as a number', (p) => { p.price = 14; }, /price/],
  ['another currency', (p) => { p.currency = 'EUR'; }, /currency/],
  ['a price that differs from the package', (p) => { p.price = '15.00'; }, /differs from Tebex package/],
  ['an unknown package', (p) => { p.packageId = '123'; }, /not in the copied package list/],
  ['an inactive package', (p) => { p.packageId = '900003'; }, /not active/],
  ['a package of another product', (p) => { p.packageId = '900004'; }, /already belongs to another product/],
  ['delivery by a file of this site', (p) => { p.rights.delivery = 'site_file'; }, /Only delivery by Tebex/],
  ['a file to upload', (p) => { p.file = 'resource.zip'; }, /file/i],
  ['no rights', (p) => { delete p.rights; }, /rights/],
  ['rights without proof', (p) => { p.rights.reference = 'TODO find the contract'; }, /proves the rights/],
  ['a wish to be published', (p) => { p.status = 'published'; }, /status/i],
  ['the slug of another product', (p) => { p.slug = 'example-garage-system'; }, /already has this slug/],
  ['the title of another product', (p) => { p.title = 'example garage SYSTEM'; }, /already has this title/],
  ['the same id twice', (p, l) => { l.products[1]!.id = p.id; }, /id is in the file twice/],
  ['the same slug twice', (p, l) => { l.products[1]!.slug = p.slug; }, /slug is in the file twice/],
  ['the same title twice', (p, l) => { l.products[1]!.title = p.title; }, /title is in the file twice/],
  ['the same package twice', (p, l) => { l.products[1]!.packageId = p.packageId; }, /package is in the file twice/],
])('finds %s and writes nothing, also not the good products', async (_name, edit, message) => {
  const before = await dump();
  const wrong = (l: List) => edit(l.products[0]!, l);
  expect(await problems(wrong)).toMatch(message);
  await expect(applyImport(db, file(wrong), context(), now)).rejects.toThrow(/Nothing was imported/);
  expect(await dump()).toBe(before);
});

it('a check changes nothing', async () => {
  const before = await dump();
  const { report } = await planImport(db, file(), context());
  expect(report).toMatchObject({ problems: [], unchanged: [], review: [] });
  expect(report.create.map((p) => p.slug)).toEqual(['sample-dispatch-panel', 'sample-harbour-office']);
  expect(await dump()).toBe(before);
});

it('one failing row takes the whole import back', async () => {
  const before = await dump();
  await db.prepare(`CREATE TRIGGER stop BEFORE INSERT ON products WHEN NEW.slug = 'sample-harbour-office' BEGIN SELECT RAISE(ABORT, 'stop'); END`).run();
  await expect(applyImport(db, file(), context(), now)).rejects.toThrow(/stop/);
  await db.prepare('DROP TRIGGER stop').run();
  expect(await dump()).toBe(before);
});

it('creates drafts without rights, package or sale, with the proposal in the audit log', async () => {
  expect((await applyImport(db, file(), context(), now)).create).toHaveLength(2);
  const { results } = await db.prepare(`SELECT slug, status, rights_status, price_cents, published_at FROM products WHERE slug GLOB 'sample-*' ORDER BY slug`).all();
  expect(results).toEqual([
    { slug: 'sample-dispatch-panel', status: 'draft', rights_status: 'unverified', price_cents: 1400, published_at: null },
    { slug: 'sample-harbour-office', status: 'draft', rights_status: 'unverified', price_cents: 950, published_at: null },
  ]);
  expect(await count('product_packages')).toBe(1);
  expect(await count('product_rights')).toBe(0);
  expect((await sellableProducts(db, ['sample-dispatch-panel', 'sample-harbour-office'], { environment: 'development', useMock: true }, now)).size).toBe(0);
  const log = (await db.prepare(`SELECT user_id, details FROM activity_log WHERE action = 'catalogue.import' ORDER BY details`).all<{ user_id: string; details: string }>()).results;
  expect(log.map((l) => [l.user_id, JSON.parse(l.details).proposedPackage])).toEqual([[owner, '900001'], [owner, '900002']]);
  await expect(db.prepare(`UPDATE products SET status = 'published', published_at = ? WHERE slug = 'sample-dispatch-panel'`).bind(now.toISOString()).run()).rejects.toThrow(/CHECK/);
});

it('the same file again changes nothing, and a difference is shown but not written', async () => {
  const before = await dump();
  expect(await applyImport(db, file(), context(), new Date())).toMatchObject({ create: [], unchanged: ['sample-dispatch-panel', 'sample-harbour-office'], review: [] });
  expect(await dump()).toBe(before);
  // Tebex and the file agree on a new price. The draft keeps the old one until a person decides.
  await db.prepare(`UPDATE tebex_packages SET base_minor = 1600, total_minor = 1600 WHERE package_id = '900001'`).run();
  const changed = file((l) => { Object.assign(l.products[0]!, { price: '16.00', tags: ['police'] }); });
  expect((await applyImport(db, changed, context(), now)).review).toEqual([
    { slug: 'sample-dispatch-panel', field: 'price_cents', now: '1400', file: '1600' },
    { slug: 'sample-dispatch-panel', field: 'tags', now: 'police, script', file: 'police' },
  ]);
  expect(await dump()).toBe(before);
  const moved = file((l) => { Object.assign(l.products[0]!, { price: '16.00', slug: 'sample-other' }); });
  expect((await planImport(db, moved, context())).report.problems.join()).toMatch(/another slug/);
});

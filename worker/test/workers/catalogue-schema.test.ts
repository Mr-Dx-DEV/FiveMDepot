import { applyD1Migrations, type D1Migration } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';

// Migration 0003 (catalogue) against a fresh local D1: upgrade from 0002 with existing platform
// rows, replay, then constraints for duplicate, orphan and invalid rows. Synthetic data only.
const { DB: db, TEST_MIGRATIONS: migrations, TEST_FIXTURES: fixtures } =
  env as unknown as { DB: D1Database; TEST_MIGRATIONS: D1Migration[]; TEST_FIXTURES: D1Migration[] };

const seed = async () => {
  for (const f of fixtures) await db.batch(f.queries.map((q) => db.prepare(q)));
};
const count = async (table: string) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<number>('n');

const product = (over: Record<string, unknown> = {}) => {
  const row: Record<string, unknown> = {
    id: 'p-' + crypto.randomUUID(), slug: 'p-' + crypto.randomUUID().slice(0, 8), title: 'Test', price_cents: 100,
    status: 'draft', rights_status: 'synthetic', published_at: null, ...over,
  };
  const keys = Object.keys(row);
  return db.prepare(`INSERT INTO products (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).bind(...keys.map((k) => row[k]));
};

describe('0003 catalogue migration', () => {
  it('upgrades a 0002 database without touching platform rows, and replays as a no-op', async () => {
    // Pinned to the 0003 boundary; 0004 identity has its own upgrade test (identity-schema).
    expect(migrations.slice(0, 3).map((m) => m.name)).toEqual(['0001_platform.sql', '0002_platform_integrity.sql', '0003_catalogue.sql']);
    await applyD1Migrations(db, migrations.slice(0, 2));
    await db.batch([
      db.prepare("INSERT INTO site_settings(key,value) VALUES ('kept','\"yes\"')"),
      db.prepare("INSERT INTO activity_log(id,actor_type,action) VALUES ('a1','system','before-0003')"),
    ]);
    const before = await db.batch([db.prepare('SELECT * FROM site_settings'), db.prepare('SELECT * FROM activity_log')]);
    await applyD1Migrations(db, migrations.slice(0, 3));
    await applyD1Migrations(db, migrations.slice(0, 3));
    const after = await db.batch([db.prepare('SELECT * FROM site_settings'), db.prepare('SELECT * FROM activity_log')]);
    expect(after.map((r) => r.results)).toEqual(before.map((r) => r.results));
    expect(await count('d1_migrations')).toBe(3);
    const { results } = await db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('categories','tag_groups','tags','category_tags','products','product_tags') ORDER BY name")
      .all<{ name: string }>();
    expect(results.map((r) => r.name)).toEqual(['categories', 'category_tags', 'product_tags', 'products', 'tag_groups', 'tags']);
    const { results: idx } = await db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%' ORDER BY name").all<{ name: string }>();
    expect(idx.map((r) => r.name)).toEqual(expect.arrayContaining([
      'idx_categories_parent', 'idx_category_tags_tag', 'idx_product_tags_tag', 'idx_products_status_featured', 'idx_tags_group',
    ]));
  });

  it('loads the synthetic fixtures, twice, with intact references', async () => {
    await seed();
    const first = await db.batch(['categories', 'tags', 'products', 'product_tags', 'category_tags'].map((t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`)));
    await seed();
    const second = await db.batch(['categories', 'tags', 'products', 'product_tags', 'category_tags'].map((t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`)));
    expect(second.map((r) => r.results)).toEqual(first.map((r) => r.results));
    expect(await count('products')).toBe(9);
    expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM products WHERE rights_status <> 'synthetic' AND id LIKE 'fx-%' AND status = 'published'").first('n')).toBe(0);
  });
});

// Exercise the same negative constraints against the final schema as well.
describe.each([false, true])('catalogue constraints (latest=%s)', (latest) => {
  beforeAll(async () => {
    if (latest) await applyD1Migrations(db, migrations);
  });
  it('rejects duplicate slugs and keys', async () => {
    await expect(db.prepare("INSERT INTO categories(id,slug,name) VALUES ('dup','scripts','Again')").run()).rejects.toThrow(/UNIQUE/);
    await expect(db.prepare("INSERT INTO categories(id,slug,name) VALUES ('fx-cat-scripts','other','Again')").run()).rejects.toThrow(/UNIQUE/);
    await expect(db.prepare("INSERT INTO tags(id,slug,name) VALUES ('t-dup','qbcore','Again')").run()).rejects.toThrow(/UNIQUE/);
    await expect(product({ slug: 'example-police-job' }).run()).rejects.toThrow(/UNIQUE/);
    await expect(db.prepare("INSERT INTO product_tags VALUES ('fx-p-garage','fx-t-qbox')").run()).rejects.toThrow(/UNIQUE|PRIMARY KEY/);
  });

  it('rejects orphans and protects referenced rows', async () => {
    await expect(db.prepare("INSERT INTO categories(id,parent_id,slug,name) VALUES ('o1','missing','orphan','Orphan')").run()).rejects.toThrow(/FOREIGN KEY/);
    await expect(db.prepare("INSERT INTO tags(id,group_id,slug,name) VALUES ('o2','missing','orphan-tag','Orphan')").run()).rejects.toThrow(/FOREIGN KEY/);
    await expect(db.prepare("INSERT INTO product_tags VALUES ('missing','fx-t-qbox')").run()).rejects.toThrow(/FOREIGN KEY/);
    await expect(db.prepare("INSERT INTO category_tags VALUES ('fx-cat-scripts','missing')").run()).rejects.toThrow(/FOREIGN KEY/);
    // A parent with children and a group with tags cannot be deleted.
    await expect(db.prepare("DELETE FROM categories WHERE id = 'fx-cat-scripts'").run()).rejects.toThrow(/FOREIGN KEY/);
    await expect(db.prepare("DELETE FROM tag_groups WHERE id = 'fx-tg-type'").run()).rejects.toThrow(/FOREIGN KEY/);
    expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  });

  it('cascades join rows when a product or tag is deleted', async () => {
    await product({ id: 'p-cascade', slug: 'cascade-me' }).run();
    await db.prepare("INSERT INTO product_tags VALUES ('p-cascade','fx-t-qbox')").run();
    await db.prepare("DELETE FROM products WHERE id = 'p-cascade'").run();
    expect(await db.prepare("SELECT COUNT(*) AS n FROM product_tags WHERE product_id = 'p-cascade'").first('n')).toBe(0);
  });

  it('rejects invalid slugs, including the reserved "all" category', async () => {
    for (const slug of ['all', 'Upper', 'has space', '-lead', 'trail-', 'double--dash', '', 'ümlaut', 'semi;colon']) {
      await expect(db.prepare("INSERT INTO categories(id,slug,name) VALUES (?,?,'X')").bind('bad-' + slug, slug).run(), slug).rejects.toThrow(/CHECK/);
    }
    for (const slug of ['Bad', 'a/b', '../x']) await expect(product({ slug }).run(), slug).rejects.toThrow(/CHECK/);
  });

  it('rejects blank keys, bad flags and non-hex colours', async () => {
    await expect(db.prepare("INSERT INTO categories(id,slug,name) VALUES ('  ','blank-id','X')").run()).rejects.toThrow(/CHECK/);
    await expect(db.prepare("INSERT INTO categories(id,slug,name) VALUES (NULL,'null-id','X')").run()).rejects.toThrow(/NOT NULL/);
    await expect(db.prepare("INSERT INTO categories(id,slug,name,show_in_nav) VALUES ('f1','flag-a','X',2)").run()).rejects.toThrow(/CHECK/);
    await expect(db.prepare("INSERT INTO categories(id,slug,name,sort_order) VALUES ('f2','flag-b','X',1.5)").run()).rejects.toThrow(/CHECK/);
    await expect(db.prepare("INSERT INTO categories(id,parent_id,slug,name) VALUES ('self','self','self-parent','X')").run()).rejects.toThrow(/CHECK|FOREIGN KEY/);
    for (const color of ['red', '#12345', '#1234567', '#GGGGGG', '#12345;']) {
      await expect(db.prepare("INSERT INTO tags(id,slug,name,color) VALUES (?, ?, 'X', ?)").bind('c-' + color, 'c' + Math.random().toString(36).slice(2, 8), color).run(), color).rejects.toThrow(/CHECK/);
    }
  });

  it('keeps money in non-negative integer cents with a sale price below the price', async () => {
    for (const over of [{ price_cents: -1 }, { price_cents: 9.99 }, { price_cents: '12.50' }, { price_cents: 100, sale_price_cents: 100 },
      { price_cents: 100, sale_price_cents: 1.5 }, { currency: 'usd' }, { currency: 'US' }]) {
      await expect(product(over).run(), JSON.stringify(over)).rejects.toThrow(/CHECK/);
    }
    await expect(product({ price_cents: 0 }).run()).resolves.toBeTruthy();
  });

  it('requires JSON arrays for media and feature lists, and a pack type for pack metadata', async () => {
    for (const over of [{ screenshots: 'not json' }, { screenshots: '{"a":1}' }, { features: '"text"' }, { compatibility: '[' },
      { pack_meta: '[1]' }, { pack_meta: '{"resources":1}' }]) {
      await expect(product(over).run(), JSON.stringify(over)).rejects.toThrow(/CHECK/);
    }
    await expect(product({ type: 'server_pack', pack_meta: '{"resources":3}' }).run()).resolves.toBeTruthy();
    await expect(product({ type: 'bundle' }).run()).rejects.toThrow(/CHECK/);
    await expect(product({ status: 'PUBLISHED' }).run()).rejects.toThrow(/CHECK/);
  });

  it('cannot publish without a publication time and recorded rights', async () => {
    await expect(product({ status: 'published', rights_status: 'unverified', published_at: '2026-12-01T00:00:00.000Z' }).run()).rejects.toThrow(/CHECK/);
    await expect(product({ status: 'published', rights_status: 'verified', published_at: null }).run()).rejects.toThrow(/CHECK/);
    await expect(product({ status: 'published', rights_status: 'verified', published_at: '1 Dec 2026' }).run()).rejects.toThrow(/CHECK/);
    await expect(db.prepare("UPDATE products SET status = 'published' WHERE id = 'fx-p-unverified'").run()).rejects.toThrow(/CHECK/);
    await expect(product({ status: 'published', rights_status: 'verified', published_at: '2026-12-01T00:00:00.000Z' }).run()).resolves.toBeTruthy();
  });

  it('defaults timestamps to ISO-8601 UTC', async () => {
    const row = await db.prepare("SELECT created_at, updated_at FROM categories WHERE id = 'fx-cat-scripts'").first<{ created_at: string }>();
    expect(row?.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });
});

it('preserves local settings and unrelated rows across fixture replay', async () => {
  await db.prepare("UPDATE site_settings SET value='123' WHERE key='site_name'").run();
  await product({ id: 'fx-other', title: 'Keep' }).run();
  await seed();
  expect(await db.prepare("SELECT value FROM site_settings WHERE key='site_name'").first('value')).toBe('123');
  expect(await db.prepare("SELECT title FROM products WHERE id='fx-other'").first('title')).toBe('Keep');
});

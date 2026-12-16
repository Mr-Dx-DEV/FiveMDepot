-- Migration 0003: read-only catalogue (Phase 3; parity CAT-1, CAT-2, CAT-3).
--
-- Smallest public product and category model from the legacy read contract (api/store.php,
-- core/catalog.php, migrations/001_store_rebuild.sql). New schema, not an import of database.sql.
-- Additive only: no change to the 0001/0002 platform tables, so the previous release stays
-- compatible with this database.
--
--   categories     tree (parent_id), nav and SEO fields; slug unique and never 'all'
--   tag_groups     filter groups (OR inside a group, AND across groups)
--   tags           belong to at most one group; colour is a strict #RRGGBB value (used in CSS)
--   category_tags  a category owns tags; a product is in category C when it has a tag owned by
--                  C or by one of C's descendants (legacy rule)
--   products       public fields only; money in integer cents; JSON arrays checked
--   product_tags   product ↔ tag
--
-- Publication gate (AGENTS.md §2.8, D5/C4): a product can only be 'published' with a publication
-- time and a rights status other than 'unverified'. 'synthetic' marks development fixtures; the
-- Worker never shows synthetic products in production. Licence evidence tables follow in Phase 6.
--
-- Deferred on purpose (later migrations): Tebex package id and prices (Phase 5), file keys and
-- hashes (Phase 6), reviews and owners (Phase 4/6), seller columns (dropped, MIGRATION_PLAN §4.2).
-- Rules (MIGRATION_PLAN §4.1): text keys, ENUM → TEXT + CHECK, JSON in TEXT + json_valid,
-- ISO-8601 UTC text times. D1 limits LIKE/GLOB patterns to 50 bytes: keep every pattern shorter.
-- Never edit this file after it has been applied anywhere.

CREATE TABLE categories (
  id              TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(trim(id)) > 0 AND length(id) <= 64),
  parent_id       TEXT REFERENCES categories (id) ON DELETE RESTRICT,
  slug            TEXT NOT NULL UNIQUE CHECK (typeof(slug) = 'text' AND length(slug) BETWEEN 1 AND 100
                    AND slug NOT GLOB '*[^a-z0-9-]*' AND slug NOT GLOB '-*' AND slug NOT GLOB '*-'
                    AND instr(slug, '--') = 0 AND slug <> 'all'),
  name            TEXT NOT NULL CHECK (typeof(name) = 'text' AND length(trim(name)) > 0 AND length(name) <= 100),
  icon            TEXT NOT NULL DEFAULT '' CHECK (typeof(icon) = 'text' AND length(icon) <= 50),
  description     TEXT CHECK (description IS NULL OR (typeof(description) = 'text' AND length(description) <= 2000)),
  banner_url      TEXT CHECK (banner_url IS NULL OR (typeof(banner_url) = 'text' AND length(banner_url) <= 500)),
  seo_title       TEXT CHECK (seo_title IS NULL OR (typeof(seo_title) = 'text' AND length(seo_title) <= 255)),
  seo_description TEXT CHECK (seo_description IS NULL OR (typeof(seo_description) = 'text' AND length(seo_description) <= 500)),
  show_in_nav     INTEGER NOT NULL DEFAULT 0 CHECK (show_in_nav IN (0, 1)),
  sort_order      INTEGER NOT NULL DEFAULT 0 CHECK (typeof(sort_order) = 'integer'),
  is_active       INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                    CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                    CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE INDEX idx_categories_parent ON categories (parent_id);
CREATE INDEX idx_categories_active_order ON categories (is_active, sort_order, name);

CREATE TABLE tag_groups (
  id             TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(trim(id)) > 0 AND length(id) <= 64),
  slug           TEXT NOT NULL UNIQUE CHECK (typeof(slug) = 'text' AND length(slug) BETWEEN 1 AND 100
                   AND slug NOT GLOB '*[^a-z0-9-]*' AND slug NOT GLOB '-*' AND slug NOT GLOB '*-' AND instr(slug, '--') = 0),
  name           TEXT NOT NULL CHECK (typeof(name) = 'text' AND length(trim(name)) > 0 AND length(name) <= 100),
  show_as_filter INTEGER NOT NULL DEFAULT 1 CHECK (show_as_filter IN (0, 1)),
  sort_order     INTEGER NOT NULL DEFAULT 0 CHECK (typeof(sort_order) = 'integer'),
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                   CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
);

CREATE TABLE tags (
  id         TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(trim(id)) > 0 AND length(id) <= 64),
  group_id   TEXT REFERENCES tag_groups (id) ON DELETE RESTRICT,
  slug       TEXT NOT NULL UNIQUE CHECK (typeof(slug) = 'text' AND length(slug) BETWEEN 1 AND 100
               AND slug NOT GLOB '*[^a-z0-9-]*' AND slug NOT GLOB '-*' AND slug NOT GLOB '*-' AND instr(slug, '--') = 0),
  name       TEXT NOT NULL CHECK (typeof(name) = 'text' AND length(trim(name)) > 0 AND length(name) <= 100),
  color      TEXT CHECK (color IS NULL OR (typeof(color) = 'text' AND length(color) = 7
               AND substr(color, 1, 1) = '#' AND substr(color, 2) NOT GLOB '*[^0-9A-Fa-f]*')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
               CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
);

CREATE INDEX idx_tags_group ON tags (group_id);

CREATE TABLE category_tags (
  category_id TEXT NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
  tag_id      TEXT NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
  PRIMARY KEY (category_id, tag_id)
) WITHOUT ROWID;

CREATE INDEX idx_category_tags_tag ON category_tags (tag_id);

CREATE TABLE products (
  id               TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(trim(id)) > 0 AND length(id) <= 64),
  slug             TEXT NOT NULL UNIQUE CHECK (typeof(slug) = 'text' AND length(slug) BETWEEN 1 AND 200
                     AND slug NOT GLOB '*[^a-z0-9-]*' AND slug NOT GLOB '-*' AND slug NOT GLOB '*-' AND instr(slug, '--') = 0),
  title            TEXT NOT NULL CHECK (typeof(title) = 'text' AND length(trim(title)) > 0 AND length(title) <= 255),
  -- Rich text. Stored as written by the admin, sanitised on output (CAT-8).
  description      TEXT NOT NULL DEFAULT '' CHECK (typeof(description) = 'text' AND length(description) <= 100000),
  install_guide    TEXT NOT NULL DEFAULT '' CHECK (typeof(install_guide) = 'text' AND length(install_guide) <= 100000),
  changelog        TEXT NOT NULL DEFAULT '' CHECK (typeof(changelog) = 'text' AND length(changelog) <= 20000),
  type             TEXT NOT NULL DEFAULT 'standard' CHECK (type IN ('standard', 'server_pack')),
  status           TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  rights_status    TEXT NOT NULL DEFAULT 'unverified' CHECK (rights_status IN ('unverified', 'verified', 'synthetic')),
  price_cents      INTEGER NOT NULL CHECK (typeof(price_cents) = 'integer' AND price_cents BETWEEN 0 AND 10000000),
  sale_price_cents INTEGER CHECK (sale_price_cents IS NULL OR (typeof(sale_price_cents) = 'integer'
                     AND sale_price_cents >= 0 AND sale_price_cents < price_cents)),
  currency         TEXT NOT NULL DEFAULT 'USD' CHECK (typeof(currency) = 'text' AND length(currency) = 3 AND currency NOT GLOB '*[^A-Z]*'),
  version          TEXT NOT NULL DEFAULT '1.0.0' CHECK (typeof(version) = 'text' AND length(trim(version)) > 0 AND length(version) <= 50),
  featured         INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  downloads        INTEGER NOT NULL DEFAULT 0 CHECK (typeof(downloads) = 'integer' AND downloads >= 0),
  screenshots      TEXT NOT NULL DEFAULT '[]' CHECK (CASE WHEN json_valid(screenshots) THEN json_type(screenshots) = 'array' ELSE 0 END),
  features         TEXT NOT NULL DEFAULT '[]' CHECK (CASE WHEN json_valid(features) THEN json_type(features) = 'array' ELSE 0 END),
  compatibility    TEXT NOT NULL DEFAULT '[]' CHECK (CASE WHEN json_valid(compatibility) THEN json_type(compatibility) = 'array' ELSE 0 END),
  pack_meta        TEXT CHECK (pack_meta IS NULL OR CASE WHEN json_valid(pack_meta) THEN json_type(pack_meta) = 'object' ELSE 0 END),
  video_url        TEXT CHECK (video_url IS NULL OR (typeof(video_url) = 'text' AND length(video_url) <= 500)),
  seo_title        TEXT CHECK (seo_title IS NULL OR (typeof(seo_title) = 'text' AND length(seo_title) <= 255)),
  seo_description  TEXT CHECK (seo_description IS NULL OR (typeof(seo_description) = 'text' AND length(seo_description) <= 500)),
  published_at     TEXT CHECK (published_at IS NULL
                     OR published_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                     CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                     CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  CHECK (status <> 'published' OR (published_at IS NOT NULL AND rights_status <> 'unverified')),
  CHECK (pack_meta IS NULL OR type = 'server_pack')
);

CREATE INDEX idx_products_status_featured ON products (status, featured, published_at);
CREATE INDEX idx_products_status_published ON products (status, published_at);
CREATE INDEX idx_products_type_status ON products (type, status);

CREATE TABLE product_tags (
  product_id TEXT NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  tag_id     TEXT NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, tag_id)
) WITHOUT ROWID;

CREATE INDEX idx_product_tags_tag ON product_tags (tag_id, product_id);

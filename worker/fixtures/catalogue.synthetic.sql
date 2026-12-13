-- SYNTHETIC DEVELOPMENT FIXTURES. Local D1 only (npm run db:seed:local). Never a migration.
--
-- Every row is invented for local development and tests: no real product, customer, price list,
-- business identity or licensed media. Ids start with 'fx-'; every product has
-- rights_status = 'synthetic', which the Worker never shows in production.
-- Images are limited to the CC0 photos already published under images/photos/ (see CREDITS.txt).
-- Reserve fx- ids for fixtures. Replay leaves existing rows and settings untouched.
-- Guarded by catalogue-domain.test.ts and catalogue-schema.test.ts.

INSERT INTO tag_groups (id, slug, name, show_as_filter, sort_order) VALUES
  ('fx-tg-type', 'type', 'Type', 1, 1),
  ('fx-tg-framework', 'framework', 'Framework', 1, 2),
  ('fx-tg-feature', 'feature', 'Feature', 1, 3),
  ('fx-tg-pricing', 'pricing', 'Pricing', 0, 4)
ON CONFLICT(id) DO NOTHING;

INSERT INTO tags (id, group_id, slug, name, color) VALUES
  ('fx-t-script', 'fx-tg-type', 'script', 'Script', '#3B82F6'),
  ('fx-t-vehicle', 'fx-tg-type', 'vehicle', 'Vehicle', '#F97316'),
  ('fx-t-mlo', 'fx-tg-type', 'mlo', 'MLO', '#22C55E'),
  ('fx-t-clothing', 'fx-tg-type', 'clothing', 'Clothing', '#A855F7'),
  ('fx-t-server-pack', 'fx-tg-type', 'server-pack', 'Server Pack', '#EAB308'),
  ('fx-t-qbcore', 'fx-tg-framework', 'qbcore', 'QBCore', '#EF4444'),
  ('fx-t-esx', 'fx-tg-framework', 'esx', 'ESX', '#0EA5E9'),
  ('fx-t-qbox', 'fx-tg-framework', 'qbox', 'QBox', '#14B8A6'),
  ('fx-t-police', 'fx-tg-feature', 'police', 'Police', '#6366F1'),
  ('fx-t-garage', 'fx-tg-feature', 'garage', 'Garage', '#64748B'),
  ('fx-t-free', 'fx-tg-pricing', 'free', 'Free', '#10B981'),
  ('fx-t-ungrouped', NULL, 'standalone', 'Standalone', NULL)
ON CONFLICT(id) DO NOTHING;

-- Tree: Scripts > Jobs. 'retired' is inactive, so its child 'legacy-addons' is promoted to a
-- root (orphan promotion, CAT-1). 'coming-soon' owns no tags and lists nothing.
INSERT INTO categories (id, parent_id, slug, name, icon, description, show_in_nav, sort_order, is_active, seo_title, seo_description) VALUES
  ('fx-cat-server-packs', NULL, 'server-packs', 'Complete Server Pack', '&#128230;', 'Synthetic server pack category for local development.', 1, 0, 1, NULL, NULL),
  ('fx-cat-scripts', NULL, 'scripts', 'Scripts', '&#128187;', 'Synthetic scripts category for local development.', 1, 1, 1, 'Example FiveM Scripts', 'Synthetic SEO description for the scripts category.'),
  ('fx-cat-clothing', NULL, 'clothing', 'Clothes', '', 'Synthetic clothing category.', 1, 2, 1, NULL, NULL),
  ('fx-cat-vehicles', NULL, 'vehicles', 'Vehicles', '&#128663;', 'Synthetic vehicles category.', 1, 3, 1, NULL, NULL),
  ('fx-cat-mlos', NULL, 'mlos-maps', 'Maps & MLOs', '&#127960;', 'Synthetic maps and interiors category.', 1, 4, 1, NULL, NULL),
  ('fx-cat-free', NULL, 'free-assets', 'Free Assets', '', 'Synthetic free assets category.', 0, 5, 1, NULL, NULL),
  ('fx-cat-coming-soon', NULL, 'coming-soon', 'Coming Soon', '', 'Synthetic empty category.', 0, 6, 1, NULL, NULL),
  ('fx-cat-retired', NULL, 'retired', 'Retired', '', 'Synthetic inactive category.', 0, 7, 0, NULL, NULL)
ON CONFLICT(id) DO NOTHING;

INSERT INTO categories (id, parent_id, slug, name, description, show_in_nav, sort_order, is_active) VALUES
  ('fx-cat-jobs', 'fx-cat-scripts', 'jobs', 'Jobs', 'Synthetic job scripts sub-category.', 0, 1, 1),
  ('fx-cat-legacy-addons', 'fx-cat-retired', 'legacy-addons', 'Legacy Add-ons', 'Synthetic orphan whose parent is inactive.', 0, 8, 1)
ON CONFLICT(id) DO NOTHING;

INSERT INTO category_tags (category_id, tag_id) VALUES
  ('fx-cat-server-packs', 'fx-t-server-pack'),
  ('fx-cat-scripts', 'fx-t-script'),
  ('fx-cat-jobs', 'fx-t-police'),
  ('fx-cat-clothing', 'fx-t-clothing'),
  ('fx-cat-vehicles', 'fx-t-vehicle'),
  ('fx-cat-mlos', 'fx-t-mlo'),
  ('fx-cat-free', 'fx-t-free'),
  ('fx-cat-legacy-addons', 'fx-t-garage'),
  ('fx-cat-retired', 'fx-t-ungrouped')
ON CONFLICT DO NOTHING;

INSERT INTO products (id, slug, title, description, install_guide, changelog, type, status, rights_status,
  price_cents, sale_price_cents, version, featured, downloads, screenshots, features, compatibility, pack_meta,
  video_url, seo_title, seo_description, published_at, created_at, updated_at) VALUES
  ('fx-p-police-job', 'example-police-job', 'Example Police Job',
   '<p>Synthetic development fixture. A <strong>duty</strong> system for an invented police job.</p><ul><li>Clock in and out</li><li>Evidence lockers</li></ul><p><a href="https://example.com/docs">Example documentation</a></p>',
   '<ol><li>Copy the folder</li><li>Add it to the server config</li></ol>', 'v1.2.0 - synthetic changelog entry',
   'standard', 'published', 'synthetic', 2499, 1999, '1.2.0', 1, 340,
   '["images/photos/police-640.jpg"]', '["Duty system","Evidence lockers"]', '["QBCore","ESX"]', NULL,
   NULL, 'Example Police Job for FiveM', 'Synthetic SEO description for the example police job.',
   '2026-11-20T10:00:00.000Z', '2026-11-20T09:00:00.000Z', '2026-12-01T09:00:00.000Z'),
  ('fx-p-garage', 'example-garage-system', 'Example Garage System',
   '<p>Synthetic development fixture. Park and retrieve invented vehicles.</p>', '', '',
   'standard', 'published', 'synthetic', 1400, NULL, '2.0.1', 0, 120,
   '[]', '["Parking spots"]', '["QBox"]', NULL,
   NULL, NULL, NULL,
   '2026-11-25T10:00:00.000Z', '2026-11-25T09:00:00.000Z', '2026-11-25T09:00:00.000Z'),
  ('fx-p-coupe', 'example-sports-coupe', 'Example Sports Coupe',
   'Synthetic development fixture stored as legacy plain text.
Fast &amp; light, with an invented handling file.', '', '',
   'standard', 'published', 'synthetic', 999, NULL, '1.0.0', 1, 75,
   '["images/photos/vehicles-640.jpg"]', '[]', '[]', NULL,
   NULL, NULL, NULL,
   '2026-12-02T10:00:00.000Z', '2026-12-02T09:00:00.000Z', '2026-12-02T09:00:00.000Z'),
  ('fx-p-diner', 'example-diner-interior', 'Example Diner Interior',
   '<p>Synthetic development fixture. A free invented interior.</p>', '', '',
   'standard', 'published', 'synthetic', 0, NULL, '1.0.0', 0, 900,
   '[]', '["Optimised props"]', '[]', NULL,
   NULL, NULL, NULL,
   '2026-11-10T10:00:00.000Z', '2026-11-10T09:00:00.000Z', '2026-11-10T09:00:00.000Z'),
  ('fx-p-streetwear', 'example-streetwear-pack', 'Example Streetwear Pack',
   '<p>Synthetic development fixture. Free invented clothing.</p>', '', '',
   'standard', 'published', 'synthetic', 0, NULL, '1.0.0', 0, 410,
   '["images/photos/clothing-640.jpg"]', '[]', '[]', NULL,
   NULL, NULL, NULL,
   '2026-11-15T10:00:00.000Z', '2026-11-15T09:00:00.000Z', '2026-11-15T09:00:00.000Z'),
  ('fx-p-starter-pack', 'example-starter-server-pack', 'Example Starter Server Pack',
   '<p>Synthetic development fixture. An invented complete server build.</p>', '', '',
   'server_pack', 'published', 'synthetic', 4999, NULL, '1.0.0', 1, 50,
   '["images/photos/server-packs-640.jpg"]', '["Configured jobs","Economy"]', '["QBCore"]',
   '{"resources":42,"frameworks":["QBCore"],"lifetime_updates":true}',
   NULL, NULL, NULL,
   '2026-11-30T10:00:00.000Z', '2026-11-30T09:00:00.000Z', '2026-11-30T09:00:00.000Z'),
  ('fx-p-draft', 'example-draft-script', 'Example Draft Script',
   '<p>Synthetic development fixture that is not published.</p>', '', '',
   'standard', 'draft', 'synthetic', 500, NULL, '0.1.0', 1, 0,
   '[]', '[]', '[]', NULL, NULL, NULL, NULL,
   NULL, '2026-12-05T09:00:00.000Z', '2026-12-05T09:00:00.000Z'),
  ('fx-p-archived', 'example-archived-vehicle', 'Example Archived Vehicle',
   '<p>Synthetic development fixture that was withdrawn.</p>', '', '',
   'standard', 'archived', 'synthetic', 700, NULL, '1.0.0', 0, 5,
   '[]', '[]', '[]', NULL, NULL, NULL, NULL,
   '2026-10-01T10:00:00.000Z', '2026-10-01T09:00:00.000Z', '2026-10-01T09:00:00.000Z'),
  ('fx-p-unverified', 'example-unverified-script', 'Example Unverified Script',
   '<p>Synthetic development fixture without recorded rights. It cannot be published.</p>', '', '',
   'standard', 'draft', 'unverified', 800, NULL, '1.0.0', 0, 0,
   '[]', '[]', '[]', NULL, NULL, NULL, NULL,
   NULL, '2026-12-06T09:00:00.000Z', '2026-12-06T09:00:00.000Z')
ON CONFLICT(id) DO NOTHING;

INSERT INTO product_tags (product_id, tag_id) VALUES
  ('fx-p-police-job', 'fx-t-script'),
  ('fx-p-police-job', 'fx-t-police'),
  ('fx-p-police-job', 'fx-t-qbcore'),
  ('fx-p-police-job', 'fx-t-esx'),
  ('fx-p-garage', 'fx-t-script'),
  ('fx-p-garage', 'fx-t-garage'),
  ('fx-p-garage', 'fx-t-qbox'),
  ('fx-p-coupe', 'fx-t-vehicle'),
  ('fx-p-diner', 'fx-t-mlo'),
  ('fx-p-diner', 'fx-t-free'),
  ('fx-p-streetwear', 'fx-t-clothing'),
  ('fx-p-streetwear', 'fx-t-free'),
  ('fx-p-starter-pack', 'fx-t-server-pack'),
  ('fx-p-starter-pack', 'fx-t-qbcore'),
  ('fx-p-draft', 'fx-t-script'),
  ('fx-p-archived', 'fx-t-vehicle'),
  ('fx-p-unverified', 'fx-t-script')
ON CONFLICT DO NOTHING;

INSERT INTO site_settings (key, value, description) VALUES
  ('site_name', '"FiveMDepot"', 'Synthetic fixture'),
  ('site_tagline', '"Synthetic development catalogue"', 'Synthetic fixture')
ON CONFLICT (key) DO NOTHING;

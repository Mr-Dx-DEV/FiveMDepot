-- Reviewed preview catalogue for fivemdepot-dev only, after migrations 0001 through 0003.
-- Fictional rows for browsing and pagination. No accounts, payment data, settings or media.
-- Keep the reserved fx- prefix and the synthetic rights flag. Never import into production.
-- Inserts only. Exact key replays preserve existing values. Conflicting slugs fail.

INSERT INTO tag_groups(id,slug,name,sort_order) VALUES
  ('fx-pv-type','type','Type',1),
  ('fx-pv-framework','framework','Framework',2),
  ('fx-pv-price','pricing','Pricing',3)
ON CONFLICT(id) DO NOTHING;

INSERT INTO tags(id,group_id,slug,name) VALUES
  ('fx-pv-script','fx-pv-type','script','Script'),
  ('fx-pv-pack','fx-pv-type','server-pack','Server Pack'),
  ('fx-pv-job','fx-pv-type','job','Job'),
  ('fx-pv-qb','fx-pv-framework','qbcore','QBCore'),
  ('fx-pv-esx','fx-pv-framework','esx','ESX'),
  ('fx-pv-free','fx-pv-price','free','Free')
ON CONFLICT(id) DO NOTHING;

INSERT INTO categories(id,slug,name,description,show_in_nav,sort_order) VALUES
  ('fx-pv-scripts','scripts','Scripts','Fictional preview scripts for filter testing.',1,1),
  ('fx-pv-packs','server-packs','Server Packs','Example pack for the private preview.',1,2),
  ('fx-pv-zero','free-assets','Free Assets','Zero-price examples. No downloads.',1,3),
  ('fx-pv-empty','coming-soon','Coming Soon','Intentionally empty preview category.',0,4)
ON CONFLICT(id) DO NOTHING;

INSERT INTO categories(id,parent_id,slug,name,description) VALUES
  ('fx-pv-jobs','fx-pv-scripts','jobs','Jobs','Preview examples for nested navigation.')
ON CONFLICT(id) DO NOTHING;

INSERT INTO category_tags(category_id,tag_id) VALUES
  ('fx-pv-scripts','fx-pv-script'),
  ('fx-pv-jobs','fx-pv-job'),
  ('fx-pv-packs','fx-pv-pack'),
  ('fx-pv-zero','fx-pv-free')
ON CONFLICT(category_id,tag_id) DO NOTHING;

INSERT INTO products(id,slug,title,description,type,status,rights_status,price_cents,sale_price_cents,
  featured,features,compatibility,pack_meta,published_at) VALUES
  ('fx-pv-ferry','preview-ferry-job','Preview Ferry Job','<p>Fictional route timetable for catalogue testing.</p>',
   'standard','published','synthetic',2499,1999,1,'["Harbour schedule"]','["QBCore"]',NULL,'2026-01-04T00:00:00.000Z'),
  ('fx-pv-orchard','preview-orchard-job','Preview Orchard Job','<p>Fictional harvest schedule.</p>',
   'standard','published','synthetic',0,NULL,0,'["Fruit collection"]','["ESX"]',NULL,'2026-01-03T00:00:00.000Z'),
  ('fx-pv-bay','preview-bay-pack','Preview Bay Pack','<p>Invented harbour pack. No files or sales.</p>',
   'server_pack','published','synthetic',4200,NULL,1,'["Harbour map","Ferry schedule"]','["QBCore"]',
   '{"resources":2,"frameworks":["QBCore"]}','2026-01-02T00:00:00.000Z'),
  ('fx-pv-draft','preview-draft','Preview Draft','Draft control.',
   'standard','draft','synthetic',500,NULL,0,'[]','[]',NULL,NULL),
  ('fx-pv-archived','preview-archived','Preview Archived','Archived control.',
   'standard','archived','synthetic',500,NULL,0,'[]','[]',NULL,'2026-01-01T00:00:00.000Z'),
  ('fx-pv-unverified','preview-unverified','Preview Unverified','Unverified draft control.',
   'standard','draft','unverified',500,NULL,0,'[]','[]',NULL,NULL)
ON CONFLICT(id) DO NOTHING;

-- Twenty-two additional fictional entries make a 24+1 page boundary in the store.
WITH RECURSIVE series(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM series WHERE n<22)
INSERT INTO products(id,slug,title,description,status,rights_status,price_cents,published_at)
SELECT 'fx-pv-sample-'||n, 'preview-sample-'||n, 'Preview Sample '||n,
  'Fictional pagination sample.', 'published', 'synthetic', n*100, '2026-01-01T00:00:00.000Z'
FROM series WHERE n BETWEEN 1 AND 22
ON CONFLICT(id) DO NOTHING;

INSERT INTO product_tags(product_id,tag_id) VALUES
  ('fx-pv-ferry','fx-pv-job'),
  ('fx-pv-ferry','fx-pv-qb'),
  ('fx-pv-orchard','fx-pv-job'),
  ('fx-pv-orchard','fx-pv-esx'),
  ('fx-pv-orchard','fx-pv-free'),
  ('fx-pv-bay','fx-pv-pack'),
  ('fx-pv-bay','fx-pv-qb'),
  ('fx-pv-draft','fx-pv-script'),
  ('fx-pv-archived','fx-pv-script'),
  ('fx-pv-unverified','fx-pv-script')
ON CONFLICT(product_id,tag_id) DO NOTHING;

WITH RECURSIVE series(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM series WHERE n<22)
INSERT INTO product_tags(product_id,tag_id)
SELECT 'fx-pv-sample-'||n, 'fx-pv-script' FROM series WHERE n BETWEEN 1 AND 22
ON CONFLICT(product_id,tag_id) DO NOTHING;

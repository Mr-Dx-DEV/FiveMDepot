# Phase 3 Catalogue Report (local implementation)

Historical implementation snapshot. See [independent review](PHASE3_INDEPENDENT_REVIEW.md) for fixes, [updated results](PHASE3_TEST_REPORT.md) and [local browser verification](PHASE3_BROWSER_TEST_REPORT.md).

Date: 2026-12-13 · Branch: `develop` (uncommitted working tree on top of `387ad90`) · Scope: local
only. No deployment, no remote resource, no payment, no media publication, no push.

**Verdict:** the read-only catalogue, SSR pages, SEO tags, sitemap, robots and legacy redirects
work locally against local D1 with synthetic fixtures. `npm run check` passes with 209/209 tests.
Nothing here is verified on preview yet, so tracker items stay `[~]` and parity boxes stay open.
The production release hold and all production blockers stay in force (see the end).

## 1. What was built

| Order | Item | Files |
|---|---|---|
| 1 | D1 catalogue schema (additive) | `worker/migrations/0003_catalogue.sql` |
| 2 | Synthetic development fixtures | `worker/fixtures/catalogue.synthetic.sql`, `npm run db:seed:local` |
| 3 | Read-only catalogue API | `worker/src/routes/catalogue.ts`, `worker/src/lib/catalogue.ts`, `worker/src/lib/catalogue-db.ts`, `worker/src/domain/catalogue.ts` |
| 4 | Validation and tests | Zod `listingQuerySchema`; tests listed in §4 |
| 5 | Storefront integration | `js/store.js` (v2 adapter, clean URLs), `js/category.js`, `js/product.js`, internal links in `js/*.js` and 13 HTML pages, asset version stamp `202612130400` |
| 6 | SEO rendering and structured data | `worker/src/domain/seo.ts`, `worker/src/routes/pages.ts` |
| 7 | Sitemap, canonical URLs, redirects | `pages.ts`, `wrangler.jsonc` (`run_worker_first`), `scripts/asset-controls.mjs` (`_redirects`), `scripts/asset-policy.mjs` (static `robots.txt` removed) |
| 8 | Regression testing | `npm run check`, preview packaging dry run, local dev smoke test |

Also added: the allowlist sanitiser port (CAT-8) in `worker/src/domain/sanitize.ts`.

### 1.1 Schema `0003_catalogue.sql`
Tables `categories`, `tag_groups`, `tags`, `category_tags`, `products`, `product_tags`. Money in
integer cents (max $100,000), sale price below price, ISO-8601 UTC timestamps, JSON arrays/objects
validated by `CHECK`s, foreign keys (RESTRICT for structure, CASCADE for link rows), slug rules
(`all` reserved). **Publish gate:** a product can only be `published` with a `published_at` and a
`rights_status` other than `unverified` (C4/D5). `rights_status` is `unverified | verified |
synthetic`. The public API shows `verified` products only in production, and `verified` or
`synthetic` elsewhere, so fixtures can never appear on the production site.

Deferred columns (Tebex package IDs, files, reviews, homepage sections, promo) come with their own
migrations in later phases. The migration only adds tables and indexes; the upgrade test proves
0001/0002 rows survive.

### 1.2 Synthetic fixtures
Nine invented products (six public, one draft, one archived, one unverified draft), ten
categories (including an inactive parent with a promoted orphan child and a nested child),
tag groups and tags, two `site_settings` rows. All catalogue ids start with `fx-`.
Eight products are synthetic. The unverified draft tests the rights gate. Images use only the existing local photos.
A test fails if the file ever contains an e-mail address, a held-back media path
(`images/products`, `images/articles`), `uploads/`, or a row id without the `fx-` prefix. The
file now preserves existing rows and settings on replay. Other `.sql` files under `worker/fixtures/`
stay git-ignored.

### 1.3 API `/api/v2/catalogue` (GET/HEAD only)
| Endpoint | Legacy equivalent | Notes |
|---|---|---|
| `GET /nav` | `store.php?r=nav` | Tree with tag inheritance, orphan promotion, deduplicated counts, cover images. Public settings allowlist only; `legal_name`/`support_email` always empty (D9). `promo: null`. |
| `GET /home` | `r=home` | featured/new/popular/free/packs rows, popular tags, stats. `sections`, `faqs`, `reviews` empty until the builder and reviews migrate. |
| `GET /packs` | `r=packs` | Server packs with pack metadata and totals. |
| `GET /categories/:slug` | `r=category` | `q` (≤100 chars, literal `instr` match), `tags` (≤20, OR within a group, AND across groups), `min`/`max` in dollars (sale-aware), `sort` (featured, newest, price-low, price-high, popular, rating), `page` (≤1000), `per_page` (≤60). 422 with field errors on bad input; 404 for unknown or inactive categories. |
| `GET /products/:slug` | `r=product` | Sanitised description and install guide, media filtered by policy, video embeds only from youtube-nocookie/vimeo, categories, breadcrumb, related products. `reviews: []`, rating 0. |

Responses use the standard envelope, `Cache-Control: no-cache`, no cookies. Other methods
return 405 with `Allow: GET, HEAD`. Without a `DB` binding (preview and production today) the API
returns 503 `catalogue_unavailable`. D1 errors return a generic 500 without SQL text.
Card and detail shapes keep the `store.php` field names, so the existing storefront renders
them unchanged. Prices are also returned in cents (`price_cents`, `sale_price_cents`).

### 1.4 SSR pages, SEO and redirects
The Worker runs first for `/products/*`, `/c/*`, `/store`, `/sitemap.xml`, `/robots.txt` and the
legacy `/product(.html)`, `/category(.html)`, `/shop(.html)` paths. Pages are rendered by fetching the
existing `product.html` / `category.html` templates from the assets binding and rewriting them with
`HTMLRewriter`. The rewrite adds `<base href="/">` and sets the title, description, canonical,
Open Graph, Twitter and robots tags, plus JSON-LD. It also fills in a server-rendered text version
of the product or listing, which the existing JavaScript then replaces with the interactive page.

- JSON-LD: `Product` (no `Offer` until Tebex prices exist in Phase 5; no brand/seller until D9),
  `BreadcrumbList`, `CollectionPage`. Serialised with `<`, `>`, `&`, U+2028/2029 escaped.
- Robots: `noindex, nofollow` (meta and `X-Robots-Tag`) everywhere outside production. In
  production, filtered listings are `noindex, follow` and canonical to the plain listing.
- Canonical origin: `SITE_ORIGIN` when set, otherwise the request origin.
- `robots.txt` is generated: `Disallow: /` outside production; in production it blocks private
  areas and links `/sitemap.xml`. The static `robots.txt` (which still pointed at `sitemap.php`)
  is no longer published.
- `sitemap.xml`: home, store, server packs, pricing, active categories, public products with
  `lastmod`. Without a database, only the static pages are listed.
- 301s in the Worker: `product(.html)?slug|product=`, `category(.html)?c=` (keeps q, tags, min, max,
  sort, page; drops other parameters), `shop(.html)?category=&search=` (legacy category mapping). 301s via
  `_redirects`: `/sitemap.php → /sitemap.xml`, `/free-assets(.html) → /c/free-assets`. Redirect
  targets are always same-site paths built from validated slugs.
- Unknown, unpublished or malformed slugs get the real 404 page with status 404. If the database is
  missing, pages return a 503 with `Retry-After`.

### 1.5 Storefront
`Store.api()` maps nav, home, packs, category and product to `/api/v2/catalogue/...`. The `docs`
route stays on the legacy endpoint (which returns 503), because CAT-7 is not migrated. `catUrl`,
`listUrl` and `productUrl` build clean URLs from the site root. `category.js` reads the slug from
`/c/:slug` and pushes clean URLs. `product.js` reads `/products/:slug` and skips its own JSON-LD
when the server already rendered one. Internal links now point straight at `/store` and `/c/...`.
The legacy URLs keep working through the 301s. No framework or build step was added.

## 2. Security and compliance checks
- All SQL uses prepared statements. Lists go in as one JSON parameter (`json_each(?)`), so the
  100-parameter limit is never reached. Search uses `instr`, not `LIKE`, so `%`/`_` are literal
  and D1's 50-byte pattern limit does not apply.
- Every query value is validated with Zod; unknown tag slugs are ignored, so they do not restrict results.
- The sanitiser is allowlist-based with re-serialisation: script, style, iframe, svg, form,
  event-handler attributes, `javascript:`/`data:` URLs, protocol-relative URLs and entity tricks
  are removed (33 tests).
- Media policy: only https URLs or `images/photos/` and `images/store/`. `images/products`,
  `images/articles`, `..` and backslashes are rejected even when stored in the database.
- No business identity (D9), no seller person names, no e-mail addresses in output or fixtures.
  The hardcoded fallbacks in `core/catalog.php` were not ported. Legacy PHP was not modified.
- No Offer, price markup for search engines or checkout path was added. The existing checkout
  code (`store.js` openCheckout) is unchanged and still depends on the legacy v1 API, which
  returns 503. Payments stay disabled.
- Existing security remediation is preserved: asset allowlist and verification, held-back media
  404s (re-tested end-to-end), API security headers, legacy `/api/*.php` 503, local-only D1
  binding. Pages now also get nosniff, Referrer-Policy, `X-Frame-Options: SAMEORIGIN`,
  Permissions-Policy and non-production noindex headers from the Worker.

## 3. Incident during implementation (local only)
The first version of `0003` used `GLOB` patterns of 71 and 72 bytes for timestamp and colour
checks. D1 rejects patterns over 50 bytes ("LIKE or GLOB pattern too complex") at insert time, so the
first seed failed and rolled back. The migration had been applied only to the local
`fivemdepot-dev` state and was never committed. The six new, empty local tables and their
`d1_migrations` row were dropped, the patterns shortened (45 bytes), and the migration was
re-applied and seeded. Rule kept for the future: never edit a migration once it is committed or
applied anywhere outside a developer's own local state.

## 4. Verification (actual results)
| Check | Result |
|---|---|
| `npm run check` (typecheck, lint, build, all tests) | `Test Files  16 passed (16)` · `Tests  209 passed (209)` (82 before this phase) |
| `npm run build` | `build-assets: 74 files (2.02 MiB)` · `verification passed (allowlist, forbidden types, secret scan, size limits)` |
| `npm run cf-typegen -- --check` | Types up to date |
| `npx wrangler deploy --dry-run --env preview` | Packaged (879.37 KiB / gzip 150.38 KiB); no D1 binding on preview; no upload |
| `npm run db:migrate:local`, `npm run db:seed:local`, `PRAGMA foreign_key_check` | OK; 6 published synthetic, 3 hidden; no FK violations |
| Local dev smoke test (`npm run dev`) | `/store`, `/c/scripts`, `/products/example-police-job` 200; draft 404; legacy 301s; robots, sitemap 200; bad sort 422; held-back image 404 |

New test files:
- `catalogue-schema.test.ts` (11): upgrade, replay, constraints, publish gate.
- `sanitize.test.ts` (33).
- `catalogue-domain.test.ts` (16): tree, media, money, cards, SEO helpers, fixture guard.
- `catalogue-api.test.ts` (26): every endpoint, filters, sorts, paging, injection-like input, 422/404/405/503/500, production hiding of synthetic data.
- `pages.test.ts` (29): SSR, escaping, robots, canonical, redirects, sitemap, 404/503/500 pages.
- `catalogue-e2e.test.ts` (8): real Worker plus assets plus local D1 in a temporary folder.
- `storefront-adapter.test.ts` (3): `js/store.js` URLs.

Not verified: a browser walk-through of the storefront (the Chrome extension was not connected).
The JavaScript adapter is covered by the Node test and the HTTP smoke test, not by a rendered
browser session. Nothing ran on preview.

## 5. Deferred and open items
- **Preview:** needs owner approval for the remote `fivemdepot-dev` D1, then migrations and
  a separately approved synthetic staging seed applied there (CLOUDFLARE_SETUP §3). Until then preview serves 503 for catalogue routes.
- **Data import:** offline MariaDB → D1 transform and the per-product rights review (C4/D5/A6).
  Real products need `rights_status='verified'` set deliberately after review.
- **CAT-4/5 remainder:** homepage builder sections, FAQ, best reviews, promo bar with live coupon,
  resources highlights. **CAT-3:** reviews and rating distribution (needs identity, Phase 4).
  **CAT-7:** docs/blog/tutorials/tools and their clean URLs. **CAT-9:** article, legal and home SSR.
- `Offer` JSON-LD with Tebex prices (Phase 5). Organisation/seller identity after D9.
- CSP/HSTS review (PLT-6), Lighthouse/SEO baseline on preview (PLT-1).
- Other legacy redirects from MIGRATION_PLAN §5 (`documentation.html`, `wishlist.html`,
  `admin.html`, `dashboard/*`) wait for their destinations.

## 6. Production blockers (unchanged, still open)
Cloudflare production security settings; publicly accessible held-back media on apex and
workers.dev (MANUAL_SETUP J); historical credential rotation; unverified Access policies; `main`
branch protection; no remote D1; R2 disabled. **Production release verdict: HOLD.**

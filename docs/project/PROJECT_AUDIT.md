# FiveMDepot — Project Audit

Audit date: 2026-12-13 · Branch: `audit/project-audit` · Baseline commit: `067f838` (main)
Scope: the whole repository (`Mr-Dx-DEV/FiveMDepot`, **public** on GitHub), plus read-only
HTTP checks against the live domain https://fivemdepot.com. No application code was changed.

Related documents: [EXISTING_FEATURES](EXISTING_FEATURES.md) · [API_INVENTORY](API_INVENTORY.md) ·
[SECURITY_AUDIT](SECURITY_AUDIT.md) · [MASTER_PLAN](MASTER_PLAN.md) · [MIGRATION_PLAN](MIGRATION_PLAN.md) ·
[MANUAL_SETUP](MANUAL_SETUP.md) · [TASK_TRACKER](TASK_TRACKER.md)

---

## 1. Executive summary

FiveMDepot is a **PHP 8 + MariaDB + vanilla HTML/CSS/JS** storefront that was built for **Plesk/Apache**
hosting. It has a working-on-paper feature set: catalogue with tag-driven categories, product
pages, cart, checkout through **Lemon Squeezy** (store orders + 3 subscription plans), a buyer
dashboard (library, downloads, orders, wishlist, subscription, support tickets), Google/Discord
sign-in, a full admin panel, and a blog/docs CMS.

Four findings dominate everything else:

1. **Production is a static Cloudflare deployment with no backend.** The live domain is served by
   Cloudflare (`Server: cloudflare`, static-asset caching headers, `.html` → clean-URL 307
   redirects). Every PHP endpoint returns **404** (`/api/store.php`, `/api/v1.php`, `/sitemap.php`,
   `/terms`). The store data, login, checkout, dashboard and admin panel **cannot work in production
   today**: the HTML/JS shell loads, but all data calls fail. No `wrangler` config is in the repo,
   so the Cloudflare deployment is configured in the dashboard, probably with Workers Builds
   connected to GitHub. That needs checking: **a push to `main` may deploy to production.**
2. **Credentials in a public repository.** Git history holds two non-placeholder database passwords
   (removed from `config.php` in `5b04395`, but still in history). `database.sql` seeds an `ADMIN`
   account whose default password is written in plain text in a comment. Anyone who reads the
   repository knows both.
3. **Payment channel vs. Cfx.re rules.** Cfx.re's official docs name Tebex the "exclusive
   monetization partner of FiveM" and state that "the use of any other platform or payment provider
   is prohibited and is a violation of the Platform License Agreement." The current code sells
   FiveM content through Lemon Squeezy. The project brief makes Tebex Headless the target, which
   fits the official guidance.
4. **Catalogue provenance.** The 24 imported products (migration `010`) include "NoPixel 4.0
   Clone" server packs, a "Tony Stark / Iron Man" mansion that credits other authors, a 500+
   "debadged" vehicle pack, 17 GB clothing packs, and "open source" phone scripts sold for money.
   The repo holds no proof that FiveMDepot is authorized to redistribute these, and migration
   `018` already renames products to hide third-party brands from a payment-provider reviewer.
   This is a **business and legal blocker**, separate from the code. Do not sell any of these again
   until each item's rights are documented.

Code quality is better than the history suggests. The v1 API uses prepared statements throughout,
CSRF on every write, server-side pricing, an allowlist HTML sanitiser, private file streaming,
HMAC-verified and idempotent webhooks, and test-mode guards. A lot of the **domain logic and UI is
worth keeping**. The **runtime** (PHP, Apache, local filesystem, MariaDB, PHP sessions, `mail()`)
cannot run on Cloudflare Workers and has to be replaced.

---

## 2. Repository structure

```
/                         static HTML pages (index, category, product, cart, checkout, auth, pricing,
                          server-packs, documentation, welcome, 404) + redirect stubs
                          (shop, admin, wishlist, free-assets) + legal.php, sitemap.php, 404.php
├── .htaccess             Apache rewrites (clean URLs, legal routes, 404), cache + security headers,
│                         deny rules for secrets/tooling
├── config.php            constants; loads config.local.php (git-ignored) and env vars
├── config.local.example.php, .env.example   templates (placeholders only)
├── database.sql          original base schema + seeded admin (see SECURITY_AUDIT C2)
├── migrations/001–020    hand-run phpMyAdmin migrations (schema + seed content + legal pages)
├── core/                 PHP domain layer (Db, bootstrap, catalog, orders, gateways, plans,
│                         subscriptions, mail, google, discord, http)
├── api/
│   ├── v1.php            router for the JSON API  (api/v1.php?r=<path>)
│   ├── v1/*.php          route modules: auth, account, pricing, subscription, support,
│   │                     admin_catalog, admin_sales, admin_site, admin_articles
│   ├── store.php         public read-only catalogue API (api/store.php?r=nav|home|category|product|docs|packs)
│   ├── google-*.php, discord-*.php   OAuth start/callback
│   └── pay/lemonsqueezy-webhook.php
├── admin/                admin SPA (index.html, app.js, app.css, pages/*.js), hash-routed
├── dashboard/            buyer.html (customer dashboard), admin.html (redirect stub)
├── js/                   storefront scripts (store.js shared shell, home, category, product, cart,
│                         checkout, account, pricing, server-packs, auth-scene)
├── css/                  design-system, modern, pages, store, hero, pricing
├── images/               122 tracked images (products, articles, photos, store)
├── uploads/              runtime uploads (git-ignored except .htaccess/.gitkeep)
├── tools/bump-version.py cache-busting ?v= stamper
├── docs/                 DEPLOY.md (Plesk), LEMONSQUEEZY.md, superpowers/specs (2026-10-03 rebuild spec)
└── .node-version         Node 22 (no package.json — likely read by Cloudflare's build image)
```

Size: about 1 MB of tracked text, roughly 9,000 lines of PHP/JS/CSS/HTML, plus 122 images. There is
no package manager, no build step, no tests, no CI and no linting.

## 3. Technologies

| Layer | Current | Notes |
|---|---|---|
| Frontend | Static HTML + vanilla JS (IIFE modules), CSS custom properties, Google Fonts | Client-side rendering from JSON APIs. Product/category/article pages are `?slug=` shells with weak SEO |
| Admin | Vanilla JS SPA, hash router, `innerHTML` templates with an `h()` escaper | Self-contained; easy to point at a new API |
| Backend | PHP 8.0+ (`pdo_mysql`, `fileinfo`, `mbstring`, `dom`), no framework | Custom router in `api/v1.php` |
| Database | MariaDB 10.3+ (InnoDB, utf8mb4), UUID `VARCHAR(36)` keys | Migrations run by hand in phpMyAdmin; a `migrations` table tracks them |
| Sessions | PHP native file sessions, cookie `fivemdepot_session` | HttpOnly, SameSite=Lax, Secure when HTTPS is detected |
| Auth | Email + bcrypt (`password_hash`), Google OIDC, Discord OAuth2 | No email verification, no password reset |
| Payments | Lemon Squeezy (Merchant of Record): custom-price checkouts + subscriptions | Paddle, Stripe, NOWPayments, SSLCommerz, BMAC, bKash/Nagad were added and removed over time |
| Email | PHP `mail()` or a hand-written SMTP client | |
| Files | Local `uploads/` folder, served via PHP `readfile` | |
| Hosting (designed) | Plesk / Apache with `.htaccess` | `docs/DEPLOY.md` |
| Hosting (observed live) | **Cloudflare static deployment, PHP not executed** | See §1 |

## 4. Pages and modules

Full list in [EXISTING_FEATURES.md](EXISTING_FEATURES.md). In short: 11 real storefront pages,
4 redirect stubs, 3 server-rendered PHP pages (legal, sitemap, 404), a buyer dashboard with 6
tabs, and an admin SPA with 14 sections.

## 5. Backend and API

79 v1 routes plus 6 `store.php` routes, 4 OAuth endpoints and 1 webhook. Full map in
[API_INVENTORY.md](API_INVENTORY.md).

## 6. Database

About 30 live tables across `database.sql` and migrations 001–020. Main entities: `users`,
`products`, `categories` + `category_tags` + `tags` + `tag_groups` + `product_tags` (a product is in
a category when it carries a tag owned by that category or a descendant), `orders` +
`order_products`, `download_codes`, `promos`, `reviews`, `wishlist`, `refunds`, `support_tickets` +
`ticket_messages`, `documentation` (blog/tutorial/tool/doc + legal pages), `homepage_sections`,
`faqs`, `site_settings` (key/value), `payment_events`, `billing_customers`,
`billing_subscriptions`, `activity_log`, `migrations`.

Dead or legacy tables, kept in place: `sessions`, `seller_profiles`, `seller_reputation`,
`withdrawals`, `banners`, `messages`, `newsletter_subscribers`, `payment_proofs` (manual bKash and
bank flow, which no longer has a customer route), plus the columns `users.wallet_balance`,
`products.category`, `products.category_id` and `products.tags`.

Schema concerns:
- `orders.user_id` and `products.user_id` are `ON DELETE CASCADE`. Deleting a user deletes their
  orders and financial history, and deleting an admin deletes every product they own.
- The `orders.status` and `payment_method` enums were changed to `VARCHAR`/extended in migration 005.
  The base `database.sql` is no longer the real schema, so the true schema is base + 001–020.
- Several statements are MySQL-only (`FOR UPDATE`, `ON DUPLICATE KEY UPDATE`, `INSERT IGNORE`,
  `FIELD()`, `INTERVAL`, `GREATEST`, `ON UPDATE CURRENT_TIMESTAMP`). They need translating for D1
  (SQLite).
- The production data (real users, orders, subscriptions) lives in a MariaDB instance outside this
  repository. Whether that instance still exists, and what it holds, is **unknown**. See
  MANUAL_SETUP.

## 7. Authentication and sessions

- Login: `auth/login` checks the email, then bcrypt. A per-account lockout triggers after 5 failures
  for 15 minutes, and there is a session-scoped rate limit (10 per 5 minutes). On success the session
  ID is regenerated and the CSRF token rotates.
- Register: name/email/password with a minimum of 8 characters. Creates a `BUYER` account and logs
  in immediately. **No email verification.**
- OAuth: Google (requires `email_verified`) and Discord (requires `verified`). If the email matches
  an existing account, the OAuth identity is linked to it **without checking that the existing
  account ever proved it owns that email** (pre-account-takeover; SECURITY_AUDIT H1).
- Roles: `BUYER`, `ADMIN` (`SELLER` is legacy). The role is re-read from the database on every
  request, and a banned user's session is cleared.
- CSRF: per-session token. The `X-CSRF-Token` header is required for every non-GET v1 route.
- Missing: password reset (the UI says "contact support on Discord"), email verification, 2FA,
  session listing and revocation, and admin step-up authentication.

## 8. Payment integrations (current and historical)

| Provider | State |
|---|---|
| **Lemon Squeezy** | Active in code. Store orders use one "FiveMDepot order" variant with a `custom_price`. Plans use Starter/Pro/Advanced × monthly/yearly variants with a 7-day trial. Webhook: HMAC-SHA256 `X-Signature`, test-mode isolation, variant and amount checks, idempotent fulfilment. Live variant IDs are empty, so plans are test-mode only |
| Paddle | Removed (`88f1231`); tables dropped by migration 020 |
| Stripe / NOWPayments / SSLCommerz / BMAC / bKash / Nagad / bank transfer | Removed. Leftovers: `payment_proofs`, the admin "verify order" flow, and the proof viewer |
| **Tebex** | **Not integrated.** An existing store is at n3x.tebex.io (per the brief). It is the target per the Cfx.re rules |

## 9. File upload and download

- Upload: `admin/upload` (admin only) → `save_upload()`. MIME is sniffed with `finfo`. Images up to
  5 MB (jpg/png/webp/gif), videos up to 40 MB (mp4/webm), archives up to 200 MB (zip/rar/7z). Files
  get random hex names under `uploads/{products|categories|site|files}/`. `.htaccess` blocks script
  execution and denies direct access to `uploads/files` and `uploads/proofs`.
- Download: `GET account/download/{id}` checks ownership (paid order, free product, plan coverage,
  owner, or admin). It then streams the file with `readfile` (with a `realpath` jail to `uploads/`)
  or **redirects to an external https URL**. `download_codes` rows with an expiry are written but
  **never checked**, so the `download_expiry_days` setting does nothing.
- Advertised product sizes (17 GB clothing packs, 500+ vehicle packs) exceed every PHP upload
  limit configured here. Those files were presumably meant to be hosted externally.

## 10. Cloudflare Workers incompatibilities

| Item | Why it breaks on Workers | Replacement |
|---|---|---|
| All `*.php` (API, legal, sitemap, 404, OAuth, webhook) | Workers run JS/TS/WASM, not PHP | TypeScript Worker (Hono) routes |
| `.htaccess` rewrites, deny rules, headers, ErrorDocument | Apache-only | Worker routing + static-assets config (`not_found_handling`, `html_handling`), `_headers`/`_redirects` or headers set in the Worker |
| MariaDB via PDO | No TCP MySQL driver in this code; D1 is SQLite | D1 (recommended), or Hyperdrive to MySQL as a temporary bridge if the old database is reachable |
| PHP file sessions | No filesystem | Session rows in D1 (hashed token) with signed cookies |
| Local `uploads/` + `move_uploaded_file` + `readfile` | No persistent filesystem | R2 private bucket; Worker streaming or signed URLs; multipart for large files |
| `finfo` MIME sniffing | PHP extension | Magic-byte check in TS |
| `DOMDocument` sanitiser | PHP extension | `HTMLRewriter`-based allowlist, or a Workers-compatible sanitiser |
| `mail()` / raw SMTP client | No sendmail; SMTP over `connect()` is possible but fragile | Transactional email HTTP API (provider needs approval) |
| `password_hash` bcrypt | Bcrypt in JS costs far more than 10 ms CPU (Workers Free limit) | Verify legacy bcrypt once (needs Paid-plan CPU), then rehash to WebCrypto PBKDF2-SHA256 |
| cURL `http_request` | | `fetch` |
| `random_bytes`, `hash_hmac`, `hash_equals` | | WebCrypto (`crypto.getRandomValues`, `crypto.subtle`) and constant-time compare |
| Plesk `SetEnv` / `config.local.php` secrets | | `wrangler secret put` / dashboard secrets; `.dev.vars` locally |
| `tools/bump-version.py` `?v=` stamping | Works, but manual | Content-hashed asset names or `Cache-Control` from the Worker |
| phpMyAdmin hand-run migrations | | `wrangler d1 migrations` (versioned, in CI) |
| Request body > 100 MB (Free/Pro zone limit) | Archives up to 200 MB in code; GB-scale packs advertised | R2 presigned multipart uploads directly from the admin browser |

## 11. Broken, unfinished and duplicate functionality

**Broken (production):** everything that needs the backend (see §1). On the live site `dashboard/buyer.html`
also returns 404, while other `.html` pages 307-redirect to clean URLs. The deployment config needs
inspecting.

**Broken or unfinished (code):**
- Customer **refund requests** are stored (`account/refunds`), but no admin route or UI lists or
  handles them.
- **Password reset** and **email verification** are missing.
- `download_codes` expiry is written but never enforced.
- Plans have **no live variant IDs**, so they only work in test mode for admins.
- Lemon Squeezy webhook: the event is recorded **before** fulfilment. If fulfilment throws, the
  retry is treated as a duplicate and the paid order is never delivered (SECURITY_AUDIT H3).
- The `newsletter_enabled`, `free_assets_enabled` and `cookie_consent_text` settings are editable in
  admin, but nothing on the storefront reads them.
- The admin "verify order" and payment-proof viewer belong to the removed manual-payment flow.
- SEO: products, categories and articles are rendered client-side at `?slug=` URLs. The sitemap
  lists those query URLs. Search engines get thin HTML.

**Duplicate or legacy:**
- Two public APIs with different conventions: `api/store.php` (legacy style) and `api/v1.php`.
- Redirect stubs: `shop.html`, `admin.html`, `dashboard/admin.html`, `wishlist.html`, `free-assets.html`.
- `404.html` + `404.php` + `ErrorDocument`.
- Legacy tables and columns (see §6), and the `SELLER` role checks left in `admin/upload`.
- `docs/DEPLOY.md` still describes a Plesk deployment that is not the live one.

## 12. Sensitive configuration

See SECURITY_AUDIT §3 for the full list. Summary: `config.local.php` (git-ignored; holds the DB, OAuth,
Lemon Squeezy and SMTP secrets on the old server) is the only true secrets file. Committed files
hold **historical DB passwords (git history)**, a **seeded admin with a documented default password
(`database.sql`)**, and **personal data defaults** (an individual's legal name, city and a Gmail
address in `core/catalog.php` / `config.php`). No values are reproduced in these documents.

## 13. What can be preserved

- **Visual design and page markup:** all CSS, the HTML pages, images and the admin UI.
- **Storefront JS:** largely keep it. Swap the API base paths and response shapes behind a small
  adapter in `store.js` (`api()`/`v1()`).
- **Domain rules**, ported to TypeScript with the same behaviour:
  - Tag-driven category tree: `categoryTree`, `categories_for_tags`, `cat_path`.
  - Server-side cart pricing and promos (`price_cart`).
  - Idempotent fulfilment (`fulfil_order`).
  - Plan coverage rules.
  - Ticket state machine.
  - HTML allowlist sanitiser semantics.
  - Webhook out-of-order protection (`provider_updated_at` pattern).
- **Content:** articles, legal pages, FAQs, homepage sections and categories/tags from the database.
- **API contract:** `{data, meta}` / `{error:{code,message,fields}}` envelopes, and the CSRF-header
  convention.

## 14. What must be migrated or replaced

The runtime (PHP to a TS Worker), the database engine (MariaDB to D1), sessions, file storage (R2),
email, password hashing, routing and headers, payments (Lemon Squeezy to Tebex Headless for FiveM
products), delivery (Tebex/Cfx.re asset delivery for paid assets, R2 signed downloads for free and
owned files), SEO rendering of public pages, and migrations tooling. Details:
[MIGRATION_PLAN.md](MIGRATION_PLAN.md).

## 15. Vite: whether to adopt it

**Recommendation: do not adopt Vite for the public storefront now. Migrate incrementally.**

- The storefront is already plain HTML/CSS/JS with no framework. Vite would add a build step and a
  rewrite pressure without fixing the real problems (no backend in production, SEO, payments).
- SEO needs **server-rendered HTML** for product, category, article and legal pages. The Worker can
  render those pages directly, either with Hono's JSX/HTML helpers or by streaming the existing HTML
  templates through `HTMLRewriter` with title, meta, JSON-LD and the initial content injected. A
  Vite SPA would make SEO worse unless SSR were added on top, which is more moving parts.
- An incremental approach keeps every current URL working while pages move one at a time, and
  `.html` → clean-URL redirects preserve link equity.
- **Where Vite does fit later:** the **admin panel** (noindex, app-like, benefits from modules,
  TypeScript and hot reload) and the **customer dashboard**. Revisit at Phase 7. Wrangler bundles
  the Worker itself, so Vite is not needed for the backend. If Vite is ever used, the official
  Cloudflare Vite plugin integrates it with Workers.

## 16. A TypeScript Worker with Hono and D1

**Recommendation: adopt this, with R2 for files, and treat the Workers Paid plan as a probable
requirement (needs your approval).**

| Aspect | Assessment |
|---|---|
| Fit | Hono is small, typed, and built for Workers. The current router (`route(method, pattern)`) maps 1:1 to Hono routes, and middleware covers auth, CSRF, roles and rate limiting |
| D1 | SQLite at the edge. Free: 500 MB per DB and 50 queries per invocation. Paid: 10 GB per DB and 1,000 queries per invocation. 100 bound parameters per query. 2 MB max row. Single-threaded per DB. The catalogue and orders fit easily. Use `db.batch()` for atomic multi-statement writes instead of `FOR UPDATE` transactions |
| R2 | Private bucket for product archives and images. 5 GiB per single PUT, multipart for larger files (5 TiB max object). Needed for GB-scale packs. Storage beyond the free tier costs money |
| CPU limits | Free plan: **10 ms CPU per request**. Paid: 30 s by default. Bcrypt verification, HTML sanitising and SSR pages will exceed 10 ms. **The Workers Paid plan ($5/month base at the time of writing; please confirm current pricing) is very likely required.** This is paid infrastructure and needs your approval |
| Risks | MySQL→SQLite SQL translation; no long transactions; data migration from the old MariaDB; bcrypt CPU cost; email needs a third-party HTTP API |
| Alternative considered | Keep PHP on separate hosting behind Cloudflare. Rejected as the end state because the brief requires Workers. Could serve as a **temporary bridge** if the old server still exists |

Sources (official): Cfx.re *Setting Up a Tebex Store* (docs.fivem.net/docs/server-manual/setting-up-a-tebex-store/),
Tebex *Cfx Marketplace* (docs.tebex.io/creators/growth-and-success/cfx-marketplace), Tebex Headless API
endpoints and basket guides (docs.tebex.io/developers/headless-api/…), Tebex Webhooks overview
(docs.tebex.io/developers/webhooks/overview), Cloudflare Workers limits, D1 limits and R2 limits
(developers.cloudflare.com/{workers,d1,r2}/platform/limits). Read on 2026-12-13. Re-check before each
phase, because limits and terms change.

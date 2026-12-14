# Migration Plan: PHP/MariaDB/Apache → Cloudflare Workers (TypeScript, Hono, D1, R2)

Status: **proposal, awaiting approval** · 2026-12-13 · Phases refer to [MASTER_PLAN §7](MASTER_PLAN.md#7-development-phase-roadmap).

## 1. Strategy

**Strangler pattern inside one Worker.** The Worker serves the existing static files from day one
(Phase 2). Dynamic features move behind `/api/v2` and SSR routes one domain at a time. The legacy
PHP code stays in the repository, unchanged and tagged, as the behavioural reference. Each step is
verified on a preview deployment against the parity checklist (§7) before it goes to production.

Rules:
- Do not delete or modify legacy PHP until its replacement passes parity and the owner approves
  removal.
- Tag the baseline: `legacy-php-v1` → `067f838`.
- Keep the existing API envelopes (`{data, meta}` / `{error:{code,message,fields}}`) so the existing
  JS can switch with minimal change. `js/store.js` gets a single adapter for the API base.
- Never deploy to production from an agent session. Production deploys need owner approval.

## 2. Target repository layout (introduced in Phase 2)

```
/                          (existing static site files stay where they are until Phase 3 cleanup)
├── worker/
│   ├── src/
│   │   ├── index.ts           Hono app, route mounting, error envelope
│   │   ├── middleware/        session, csrf, roles, rate-limit, security headers
│   │   ├── routes/            catalogue, auth, account, checkout, tebex, admin/*, support, pages (SSR)
│   │   ├── domain/            ported rules: catalog tree, pricing/promos, fulfilment, plans, tickets
│   │   ├── lib/               d1 helpers, crypto (pbkdf2, bcrypt-verify, hmac), sanitize, email, r2
│   │   └── views/             SSR templates / HTMLRewriter handlers
│   ├── migrations/            D1 SQL migrations (0001_init.sql …)
│   └── test/                  Vitest (Workers pool) unit + integration tests
├── public/ (optional)         if static files are moved, done with `git mv` in a dedicated commit
├── wrangler.jsonc             Worker config: assets, D1, R2, vars (no secrets)
├── package.json, tsconfig.json, .dev.vars.example
└── legacy reference           api/, core/, *.php, migrations/ (MariaDB), .htaccess — untouched
```

Static assets must not expose repo-only files. Configure the assets directory (or an
`.assetsignore`) so that `*.php`, `migrations/`, `core/`, `docs/`, `tools/`, `*.sql`, `*.md`, `.env*`,
`worker/` and `legacy` files are never served. **The current live deployment already appears to
exclude them (404s observed); this must be verified, not assumed.**

## 3. Component migration map

| Legacy | New | Phase | Notes |
|---|---|---|---|
| `.htaccess` clean URLs and legal rewrites | Hono routes + assets `html_handling` | 2 | `/pricing`, `/welcome`, `/terms` etc. |
| `.htaccess` deny rules | Assets exclusion + Worker 404 | 2 | Verify with tests that request each forbidden path |
| `.htaccess` headers | Security-headers middleware; cache headers for assets | 2 | Add CSP/HSTS (new) |
| `404.php` / ErrorDocument | Assets `not_found_handling: "404-page"` or a Worker 404 render | 2 | Real 404 status |
| `api/store.php` | `GET /api/v2/catalogue/{nav,home,category,product,packs,docs}` | 3 | Same response shape |
| `legal.php`, `sitemap.php` | SSR `/terms…`, `/sitemap.xml` | 3 | Clean URLs only in the sitemap |
| `core/catalog.php` | `domain/catalog.ts` | 3 | Category tree; cache per request and optionally in KV/Cache API |
| `clean_html()` | `lib/sanitize.ts` (allowlist) | 3 | Same allowed tags and URL rules; tests ported from examples |
| `api/v1/auth.php`, OAuth scripts | `routes/auth.ts`, `routes/oauth/{google,discord}.ts` | 4 | Fixed redirect origin (M1); safe linking (H1) |
| PHP sessions | `sessions` table + middleware | 4 | Hashed tokens |
| Legacy password hashes | Exclude from migration | 4 | OD-10 |
| `core/mail.php` | `lib/email.ts` (HTTP API) + templates | 4/8 | Keep the HTML layout |
| `api/v1/account.php` (orders, library, wishlist, reviews, refunds) | `routes/account.ts` | 5/6 | |
| `price_cart`, promos | `domain/pricing.ts` | 5 | Tebex handles price and coupons. Site promos map to Tebex coupons or are retired |
| `core/gateways.php`, LS webhook | `routes/tebex/*`, `routes/webhooks/tebex.ts` | 5 | New design (MASTER_PLAN §4) |
| `core/orders.php` `fulfil_order` | `domain/entitlements.ts` | 5 | Idempotent; commit the event after success (H3) |
| `core/plans.php`, `subscriptions.php` | Tebex recurring packages, or removed (D4) | 5 | No entitlement by unverified email (H2) |
| `save_upload`, `uploads/` | R2 + presigned multipart from the admin | 6 | SHA-256 per file |
| `account/download` | Signed R2 URL / Worker stream, entitlement-gated | 6 | Logging and limits |
| `api/v1/admin_*.php`, `support.php` | `routes/admin/*`, `routes/support.ts` | 7/8 | Admin JS switches its API base |
| phpMyAdmin migrations | `wrangler d1 migrations` | 3 | Versioned, CI-applied to preview |
| `tools/bump-version.py` | Content hashing or Worker cache headers | 2/3 | |

## 4. Database migration (MariaDB → D1/SQLite)

### 4.1 Schema translation rules
| MariaDB | D1 (SQLite) |
|---|---|
| `VARCHAR(36)` UUID PK | `TEXT PRIMARY KEY` (`crypto.randomUUID()`) |
| `ENUM(...)` | `TEXT` + `CHECK (col IN (...))` |
| `DECIMAL(10,2)` money | `INTEGER` **cents** (avoids float errors) |
| `DATETIME`, `ON UPDATE CURRENT_TIMESTAMP` | `TEXT` ISO-8601 UTC; `updated_at` set in app code (or a trigger) |
| `TINYINT(1)` | `INTEGER` 0/1 |
| JSON in `TEXT` | `TEXT` + `json_valid` CHECK; SQLite JSON functions |
| `INSERT IGNORE` | `INSERT OR IGNORE` |
| `ON DUPLICATE KEY UPDATE` | `INSERT … ON CONFLICT(col) DO UPDATE SET …` |
| `SELECT … FOR UPDATE` + transaction | Conditional `UPDATE … WHERE status = ?` (check `changes`), and `db.batch()` for atomic groups |
| `FIELD()`, `GREATEST`, `CHAR_LENGTH`, `NOW() + INTERVAL` | `CASE`, `max()`, `length()`, `datetime('now', '+N days')` |
| `AUTO_INCREMENT` ticket number | `INTEGER` with `MAX()+1` inside a batch, or a counter row |
| FK `ON DELETE CASCADE` on users→orders | `RESTRICT` + soft delete (`users.deleted_at`) |

Limits to respect: 100 bound parameters per query (chunk `IN (...)` lists), 2 MB per row, 50/1,000
queries per invocation (Free/Paid), 500 MB/10 GB per database (Free/Paid).

### 4.2 Schema v1 (new and changed tables)
Keep: users (+ `password_algo`, `email_verified_at`, `deleted_at`, `cfx_id?`), categories, tags,
tag_groups, category_tags, product_tags, products (+ `tebex_package_id`, `licence_id`, `file_key`,
`file_sha256`), reviews, wishlist, documentation, faqs, homepage_sections, site_settings,
support_tickets, ticket_messages, activity_log, refunds.
New: `sessions`, `email_tokens` (verify/reset), `oauth_accounts` (provider, subject, user_id),
`licences` (product_id, author, licence_type, proof_url/key, verified_by, verified_at),
`tebex_baskets` (ident, user_id, status, custom), `orders` (Tebex transaction mirror: txn id, status,
amounts in cents, currency, user_id), `order_items`, `entitlements` (user_id, product_id, source,
order_id, status, granted_at, revoked_at), `webhook_events` (provider, event_id UNIQUE, received_at,
processed_at, payload_hash), `downloads` (user_id, product_id, at, ip_hash), `rate_limits` (if not
using the binding).
Drop (not migrated): sessions (legacy), seller_profiles, seller_reputation, withdrawals, banners,
messages, newsletter_subscribers, payment_proofs, download_codes, billing_* (unless D4 keeps plans),
`users.wallet_balance`, the legacy product columns.

**Phase 4C (14 December 2026, local only):** identity tables landed as `0004_identity_core.sql` under
the names `users`, `oauth_identities`, `sessions`, `auth_tokens`, `auth_operations`,
`security_events` and `rate_limit_counters` (replacing the `email_tokens`, `oauth_accounts` and
`rate_limits` placeholders above). No password column (passwords deferred) and no `cfx_id`.
Apply 0005_identity_guards.sql, 0006_identity_consent_login.sql and 0007_activation_guards.sql before identity use. OAuth transactions and staff tables require later approved migrations. See the
[4C database report](PHASE4C_DATABASE_REPORT.md).

### 4.3 Data migration steps (Phase 3; Phase 4 for users)
1. Owner exports the production MariaDB (if it exists, D7) as a SQL dump **into a private location
   outside the repo**. Never commit dumps.
2. A local, offline script (Node, run on the owner's machine) transforms the dump into D1 SQL:
   content tables first (categories, tags, products, documentation, faqs, homepage, settings).
3. Apply it to a **preview** D1 database with `wrangler d1 execute --remote` against the preview
   binding. Verify the counts and spot-check rows.
4. Skip customer import under OD-10. Any later mapping requires fresh proof and approval. Never inherit credentials, sessions, roles or ownership by email.
5. Historical orders, if any are real: import as read-only records and build `entitlements` from
   paid orders. Lemon Squeezy test-mode data is discarded.
6. Production import happens only at cutover (Phase 10), from a fresh export, after a rehearsal.

## 5. URL and SEO migration

| Legacy URL | New URL | Code |
|---|---|---|
| `/index.html` | `/` | 301 |
| `/category.html?c=:slug` (and `&q=`) | `/c/:slug` (`?q=` kept) | 301 |
| `/category.html?c=all` | `/store` | 301 |
| `/product.html?slug=:slug` | `/products/:slug` | 301 |
| `/documentation.html?type=blog&slug=:s` | `/blog/:s` (tutorial → `/tutorials/:s`, tool → `/tools/:s`, doc → `/docs/:s`) | 301 |
| `/documentation.html?type=:t` | `/blog`, `/tutorials`, `/tools`, `/docs` | 301 |
| `/server-packs.html` | `/server-packs` | 301 |
| `/pricing.html`, `/welcome.html` | `/pricing`, `/welcome` | 301 |
| `/terms`, `/privacy`, `/refunds`, `/refund-policy`, `/refund`, `/contact` | Same (SSR); aliases → canonical | 200 / 301 |
| `/shop.html?category=x&search=y` | `/c/:mapped?q=y` | 301 |
| `/wishlist.html`, `/free-assets.html` | `/account/wishlist`, `/c/free-assets` | 301 |
| `/admin.html`, `/dashboard/admin.html`, `/admin/` | `/admin` | 301 |
| `/dashboard`, `/dashboard/buyer.html?tab=x` | `/account/x` | 301 |
| `/sitemap.php` | `/sitemap.xml` | 301 |
| `/api/*.php` | `/api/v2/*` | 410 after cutover |

[Interim scope](PHASE3_SIGNOFF_REPORT.md#approved-interim-scope) accepted for synthetic data. Product, category, shop, free-assets and sitemap redirects passed on the earlier preview. Local tests cover the additional index, packs, pricing, welcome and reviewed documentation targets in `286732e`. Unknown article slugs return 404 pending approved mappings. Legal aliases and account, wishlist and admin redirects remain open. Keep the old admin slash handling until its assets support the new destination.

SSR pages carry `<title>`, meta description, canonical, Open Graph and Twitter tags, plus JSON-LD
(`Product`/`Offer` with Tebex price, `BreadcrumbList`, `Article`, `FAQPage`). `robots.txt` points to
`/sitemap.xml`.

## 6. Cutover and rollback

1. Phases 2–9 run on preview deployments (separate D1/R2 bindings per environment).
2. Rehearsal: fresh data export → import to preview → full parity run.
3. Cutover window: final export, import to production D1, deploy the approved commit, smoke tests
   (§7 critical items), monitor logs and webhooks.
4. Rollback: redeploy the previous Worker version (Workers keeps version history). D1 Time Travel
   restores the database to a point in time (7 days on Free, 30 on Paid). Tebex webhooks retry on
   non-2xx, so no payment events are lost while rolling back.
5. After 30 stable days, and with owner approval: remove the legacy PHP from the deploy path (it
   stays in git history and the tag).

## 7. Feature parity checklist

Tick only when the item is implemented **and** verified on preview. "N/A (decision)" marks items
intentionally not carried over, with the decision ID.

### Platform and routing (Phase 2–3)
- [ ] PLT-1 All existing pages render identically from Worker static assets
- [ ] PLT-2 Clean URLs (`/pricing`, `/welcome`) and legal routes
- [ ] PLT-3 Real 404 status and page for unknown paths and folders
- [ ] PLT-4 Repo-only files (php, sql, md, migrations, core, tools, env) are never served (automated test)
- [ ] PLT-5 Cache headers (HTML no-cache; versioned CSS/JS 7 days; images 30 days)
- [ ] PLT-6 Security headers: nosniff, Referrer-Policy, frame options, **plus new** CSP, HSTS
- [ ] PLT-7 Legacy redirect stubs replaced by 301s (§5). *Hosted 2026-12-13: catalogue stubs, `shop`, `free-assets`, `sitemap.php`.*
- [ ] PLT-8 robots.txt + sitemap.xml with clean URLs. *Hosted 2026-12-13: preview disallow-all and 25 public product URLs verified. Remaining content routes pending.*

### Catalogue and content (Phase 3)

[Independent local verification](PHASE3_INDEPENDENT_REVIEW.md) covers CAT-1/2/6/8, parts of CAT-3/4/5/9 and PLT-7/8. [Hosted evidence](PREVIEW_HOSTED_VERIFICATION.md#authenticated-application-results) covers the synthetic listing and pack landing on version `9a9f1b2a`. [Local store regression](PREVIEW_BROWSER_TEST_REPORT.md#local-storefront-regression) covers server-rendered subcategory navigation, layout stability and accessible labels (PLT-1, CAT-1/2/9).
- [ ] CAT-1 Category tree with tag ownership, descendants, orphan promotion, product counts, auto cover images. *Local 2026-12-13.*
- [x] CAT-2 Listing: search, tag filters (OR within a group, AND across groups), price range, six sort options, paging. *Hosted 2026-12-13 (rating sort falls back to featured until reviews exist).*
- [ ] CAT-3 Product page: gallery, video embed (YouTube-nocookie/Vimeo), description, install guide, features, compatibility, changelog, pack meta, reviews + distribution, related products, breadcrumb. *Hosted synthetic details and related products passed. Media rights remain open. Reviews and ratings are deferred to Phase 6.*
- [ ] CAT-4 Home. Existing dynamic rows and new SSR verified locally. Advanced builder and FAQ management deferred to Phase 8, reviews to Phase 6.
- [ ] CAT-5 Nav. Read-only resource highlights verified locally. Paid promotions and coupons deferred to Phase 5.
- [x] CAT-6 Server packs landing. *Hosted 2026-12-13 (API and browser).*
- [ ] CAT-7 Read-only guides and indexes verified locally. Management deferred to Phase 8. Legacy content, view counts and approved legal details remain open.
- [ ] CAT-8 HTML sanitiser parity (allowed tags, URL scheme rules, external link attributes). *Local 2026-12-13.*
- [ ] CAT-9 SSR + JSON-LD for product, category, article, legal and home pages. *Earlier hosted product, category and store passed. Home, pack and guide pages locally verified. Legal content pending.*

### Identity (Phase 4)

[Approved scope](PHASE4_APPROVED_DECISIONS.md) supersedes historical password and import assumptions. All parity IDs remain open. Phase 4C (local) added only the [database and security foundation](PHASE4C_SECURITY_FOUNDATION.md) that AUTH-1/2/3/4/6/7/8/11 will use. Phase 4D (local, 14 December 2026, [independently reviewed](PHASE4D_INDEPENDENT_REVIEW.md)) added migrations 0006 and 0007 and test-mounted routes covering parts of AUTH-1 (passwordless signup with mailbox proof), AUTH-2 (magic-link login with atomic throttling), AUTH-3 (logout and logout-all), AUTH-4 (`/session` with CSRF and method discovery), AUTH-8 (suspended users refused immediately) and AUTH-11 (Turnstile mock). See the [4D report](PHASE4D_IMPLEMENTATION_REPORT.md). The deployed Worker does not serve these routes and nothing is hosted-verified, so no ID can be ticked. Phase 4E (local, 14 December 2026, [report](PHASE4E_IMPLEMENTATION_REPORT.md)) added migration 0008, plus additive 0009 for the review corrections ([checkpoint](PHASE4E_CHECKPOINT.md#independent-review-and-corrections)), and test-mounted Google and Discord sign-in, signup adoption and linking. This is local evidence for parts of AUTH-1 (provider signup still requires mailbox proof), AUTH-4 (OAuth availability), AUTH-6 (Google with safe linking), AUTH-7 (Discord sign-in and link; unlink and last-method protection deferred) and AUTH-11 (abuse limits), plus bounded claimant recovery. These IDs also stay open until hosted and live-provider verification. Phase 4F (local, [report](PHASE4F_IMPLEMENTATION_REPORT.md), independently accepted for local use) added migrations 0010 and 0011, delivery records, sign-in notices and interrupted-onboarding recovery for parts of AUTH-1, AUTH-2 and AUTH-11. Phase 4G (accepted locally, [report](PHASE4G_IMPLEMENTATION_REPORT.md)) added migrations 0012 through 0015 and test-mounted `/api/v2/account` routes: local evidence for AUTH-5 (display name), AUTH-3 (single and other-session revocation) and AUTH-8 (status changes refused on the next request), plus export and the deletion lifecycle. No ID is closed.
- [ ] AUTH-1 Verified passwordless signup (password portion deferred)
- [ ] AUTH-2 Login with throttling (shared storage) — **no attacker-triggerable lockout (H4)**
- [ ] AUTH-3 Logout
- [ ] AUTH-4 `me` endpoint with CSRF token and OAuth availability
- [ ] AUTH-5 Change name (password change deferred)
- [ ] AUTH-6 Google sign-in (verified email) with safe linking (H1)
- [ ] AUTH-7 Discord sign-in and link/unlink (keep at least one login method)
- [ ] AUTH-8 Banned users blocked immediately; role changes immediate
- [ ] AUTH-9 Legacy bcrypt login excluded by OD-10, final parity disposition pending
- [ ] AUTH-10 Password reset (deferred) · AUTH-11 Turnstile on auth forms (new)

### Commerce (Phase 5)
- [ ] COM-1 Cart (localStorage) with server quote; owned items excluded
- [ ] COM-2 Prices shown from Tebex listings; products mapped to packages
- [ ] COM-3 Basket creation + buyer authorization + redirect/embedded checkout
- [ ] COM-4 Webhook: signature + IP checks, idempotent, event committed after success (H3)
- [ ] COM-5 Payment completed → entitlement + email
- [ ] COM-6 Refund/dispute → revoke; dispute won → restore
- [ ] COM-7 Order history with status; resume/cancel unpaid baskets
- [ ] COM-8 Free products: claim without payment (entitlement)
- [ ] COM-9 Promo codes → Tebex coupons/sales (or N/A, decision D3)
- [ ] COM-10 Subscription plans (or N/A, decision D4)
- [ ] COM-11 Refund **request** workflow visible to admin (new: was unfinished)

### Library and delivery (Phase 6)
- [ ] DEL-1 Library: owned + free (+ plan-included if D4) products, versions, changelog
- [ ] DEL-2 Download only when entitled; signed short-lived URL; logged
- [ ] DEL-3 Escrowed assets delivered via Tebex/Cfx.re (if applicable)
- [ ] DEL-4 Admin multipart upload to R2 (large files), SHA-256 recorded
- [ ] DEL-5 Reviews only by owners (or free products); one per user per product
- [ ] DEL-6 Wishlist add/remove/list; owned/wishlisted status for product cards

### Support and email (Phase 8)
- [ ] SUP-1 Customer tickets: open (category, optional own order), thread, reply (reopens), close
- [ ] SUP-2 Admin ticket queue: filters, search, counts, reply (+close), status, customer's orders
- [ ] SUP-3 Emails: ticket reply, admin ticket alert, purchase confirmation, verification, reset

### Admin (Phase 7)
- [ ] ADM-1 Dashboard KPIs
- [ ] ADM-2 Products CRUD, editor, bulk actions (delete refused if sold), **licence record required to publish (new)**
- [ ] ADM-3 Categories (tree, reorder, banners, SEO, nav, tag ownership, delete)
- [ ] ADM-4 Tags and tag groups (CRUD, merge), categories-for-tags preview
- [ ] ADM-5 Orders (list/search/detail) from Tebex mirror; manual approve flow → N/A (legacy)
- [ ] ADM-6 Users (search, role, ban; at least one admin)
- [ ] ADM-7 Review moderation
- [ ] ADM-8 Promos (or Tebex coupon management, D3)
- [ ] ADM-9 Homepage builder, FAQs, Articles CMS
- [ ] ADM-10 Settings (allowlisted keys, validation); payment-status diagnostics for Tebex
- [ ] ADM-11 Activity log + global search
- [ ] ADM-12 Uploads (images/video/archives) to R2

### Hardening (Phase 10)
- [ ] SEC-1 Every SECURITY_AUDIT Critical/High item closed or accepted in writing
- [ ] SEC-2 Secrets only in Worker secrets; secret scanning in CI
- [ ] SEC-3 Backups/Time Travel restore rehearsed
- [ ] SEC-4 Observability: errors, webhook failures, auth anomalies alerting

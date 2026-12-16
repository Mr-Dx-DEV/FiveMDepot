# API Inventory

All server endpoints at `067f838`. **None of them run in production today:** the live
Cloudflare deployment returns 404 for every `.php` path.

Conventions (v1): `api/v1.php?r=<path>`. Responses are `{data, meta?}` or
`{error:{code,message,fields?}}`. Every non-GET route requires the `X-CSRF-Token` header (token from
`GET auth/me`). Path params match `[A-Za-z0-9_-]+`. Auth levels: **Public**, **Optional** (behaves
differently when logged in), **User** (`require_user`), **Admin** (`require_role('ADMIN')`).

Shared dependencies of every v1 route: `core/bootstrap.php` (session, CSRF, errors, rate limit,
audit), `core/Db.php`, and `config.php` → `config.local.php`.

## 1. Public catalogue: `api/store.php?r=…` (GET, no session, no CSRF)

| Route | Params | Purpose | Tables | Core deps |
|---|---|---|---|---|
| `nav` | — | Category tree, public settings, promo bar, resources highlights | categories, category_tags, product_tags, products, site_settings, promos, documentation | catalog.php |
| `home` | — | Homepage sections, FAQs, product rows, reviews, popular tags, stats | homepage_sections, faqs, products, reviews, users, tags, product_tags | catalog.php |
| `category` | `slug, q, tags, min, max, sort, page, per_page` | Listing + filters + breadcrumb | categories, tags, tag_groups, product_tags, products, reviews | catalog.php |
| `product` | `slug` (slug or id) | Product detail, reviews, distribution, related | products, users, product_tags, reviews | catalog.php (`description_html`) |
| `packs` | — | Server packs landing | products | — |
| `docs` | `type, slug?` | Article list / article (increments views) | documentation, users | catalog.php (`business_tokens`) |

Notes: no rate limiting; `Cache-Control: no-cache`. A view counter is written on GET `docs`.

### 1a. Worker replacement: `/api/v2/catalogue/*` (Phase 3, local)
GET/HEAD only, no session, no CSRF, `Cache-Control: no-cache`. Same response shapes as `store.php`.
`nav` → `GET /api/v2/catalogue/nav` · `home` → `/home` · `packs` → `/packs` ·
`category` → `/categories/:slug` (`q`, `tags`, `min`, `max`, `sort`, `page`, `per_page`; 422 on invalid
values) · `product` → `/products/:slug`. `docs` and `article` are not migrated yet (CAT-7).
Without a D1 binding: 503 `catalogue_unavailable`. Details: [PHASE3_CATALOGUE_REPORT](PHASE3_CATALOGUE_REPORT.md).

## 2. Auth: `api/v1/auth.php`

| Method | Path | Auth | Rate limit | Purpose | Tables |
|---|---|---|---|---|---|
| GET | `auth/me` | Optional | — | Current user, CSRF token, OAuth availability | users |
| GET | `auth/connections` | User | — | Linked sign-in methods | users |
| POST | `auth/connections/discord/unlink` | User | — | Unlink Discord (needs another login method) | users, activity_log |
| POST | `auth/login` | Public | 10 / 5 min / session | Email + password login; per-account lockout | users, activity_log |
| POST | `auth/register` | Public | 5 / 10 min / session | Create BUYER and log in (no verification) | users, activity_log |
| POST | `auth/logout` | Optional | — | Destroy session | — |
| POST | `auth/password` | User | — | Change password (current password required if one is set) | users, activity_log |
| POST | `auth/profile` | User | — | Change display name | users |

## 3. OAuth (plain PHP scripts, session-based state, no CSRF header)

| Method | Path | Purpose | External |
|---|---|---|---|
| GET | `api/google-login.php?next=` | Start OIDC (state in session, `safe_next`) | accounts.google.com |
| GET | `api/google-callback.php` | Exchange code, userinfo, find/create/link user, log in | oauth2.googleapis.com, openidconnect.googleapis.com |
| GET | `api/discord-login.php?next=&link=1` | Start OAuth (or link mode) | discord.com |
| GET | `api/discord-callback.php` | Exchange code, `/users/@me`, link or find/create user | discord.com/api |

Redirect URIs are built from the request `Host` header (`site_root_url()`). See SECURITY_AUDIT M1.

## 4. Account and checkout: `api/v1/account.php`

| Method | Path | Auth | Purpose | Tables / deps |
|---|---|---|---|---|
| GET | `account/overview` | User | Stats (purchases, spent, pending, wishlist) | orders, order_products, wishlist |
| GET | `account/orders` | User | Orders + items | orders, order_products, products |
| GET | `account/orders/{id}` | User | One order (checkout polling) | orders |
| POST | `account/orders/{id}/pay` | User (10/10 min) | Resume Lemon Squeezy checkout | orders → gateways.php (LS API) |
| POST | `account/orders/{id}/cancel` | User | Cancel `AWAITING_PAYMENT` | orders |
| GET | `account/library` | User | Owned products | orders, order_products, products, reviews |
| GET | `account/download/{id}` | User (redirects to login) | Ownership check → stream file or 302 to external https | products, orders, order_products, billing_*, plans.php, activity_log |
| POST | `account/reviews` | User | Upsert review (owners or free products) | reviews, products |
| GET | `account/wishlist` | User | Wishlist | wishlist, products |
| POST | `account/wishlist/{id}` | User | Add/remove (`on`) | wishlist |
| GET | `account/status?ids=` | Optional | Owned / wishlisted / plan-included for up to 100 ids | orders, wishlist, products, billing_* |
| POST | `account/refunds` | User | Refund request for a paid order | refunds, orders, activity_log |
| POST | `checkout/quote` | Optional | Price cart + promo from the DB; payment methods | products, promos, site_settings |
| POST | `checkout/order` | User (10/10 min) | Create order; free → fulfil; paid → LS checkout URL | orders, order_products, promos, download_codes → orders.php, gateways.php |

## 5. Pricing and subscriptions: `api/v1/pricing.php`, `api/v1/subscription.php`

| Method | Path | Auth | Purpose | External |
|---|---|---|---|---|
| GET | `pricing/config` | Optional | Plans (no variant IDs), readiness, test mode | — |
| POST | `pricing/checkout` | User (10/10 min) | LS subscription checkout (refused if a plan is already active) | api.lemonsqueezy.com |
| GET | `account/subscription` | User | User's subscriptions (matched by user id **or email**) | — |
| POST | `account/subscription/portal` | User (10/5 min) | Signed LS customer-portal URL | api.lemonsqueezy.com |

## 6. Support: `api/v1/support.php`

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `account/tickets` | User | My tickets |
| POST | `account/tickets` | User (5/h) | Open ticket (emails admin) |
| GET | `account/tickets/{id}` | User | Thread |
| POST | `account/tickets/{id}/reply` | User (20/10 min) | Reply (reopens; emails admin) |
| POST | `account/tickets/{id}/close` | User | Close |
| GET | `admin/tickets` | Admin | Queue (status, search, paging, counts) |
| GET | `admin/tickets/{id}` | Admin | Thread + customer's last orders |
| POST | `admin/tickets/{id}/reply` | Admin | Reply (+close), emails customer |
| POST | `admin/tickets/{id}/status` | Admin | Set status |

## 7. Admin catalogue: `api/v1/admin_catalog.php` (all Admin)

| Method | Path | Purpose |
|---|---|---|
| GET/POST | `admin/categories` | Tree / create |
| POST | `admin/categories/reorder` | Reorder and re-parent |
| POST | `admin/categories/{id}` | Update |
| GET | `admin/categories/{id}/images` | Candidate banner images |
| POST | `admin/categories/{id}/delete` | Delete |
| GET/POST | `admin/tag-groups` | List / create |
| POST | `admin/tag-groups/{id}`, `…/delete` | Update / delete |
| GET/POST | `admin/tags` | List / create |
| POST | `admin/tags/merge` | Merge tags |
| POST | `admin/tags/{id}`, `…/delete` | Update / delete |
| GET | `admin/catalog/categories-for-tags?tag_ids=` | Preview the categories a product would land in |
| GET | `admin/products` | List/filter/sort/paging |
| GET | `admin/products/{id}` | Detail (private file path hidden) |
| POST | `admin/products` | Create (sanitised HTML; file must be `uploads/files/<hex>` or https) |
| POST | `admin/products/{id}` | Update |
| POST | `admin/products/bulk` | publish/approve/reject/draft/feature/unfeature/add_tag/remove_tag/delete (delete refused if sold) |
| POST | `admin/products/{id}/review` | Approve/reject |
| POST | `admin/upload` | Multipart upload: image / video / archive (60 per 5 min) |

## 8. Admin sales: `api/v1/admin_sales.php` (all Admin)

| Method | Path | Purpose |
|---|---|---|
| GET | `admin/orders` | List/search/filter |
| GET | `admin/orders/{id}` | Detail + items + proofs |
| GET | `admin/proofs/{id}/file` | Stream a payment-proof image (legacy) |
| POST | `admin/orders/{id}/verify` | Approve (fulfil) / reject, with email (legacy manual flow) |
| GET | `admin/users` | List/search |
| POST | `admin/users/{id}` | Role (BUYER/ADMIN), ban; keeps at least one admin |
| GET | `admin/reviews` | List |
| POST | `admin/reviews/{id}` | Hide/show |
| GET/POST | `admin/promos` | List / create-update |
| POST | `admin/promos/{id}/delete` | Delete |

## 9. Admin site: `api/v1/admin_site.php`, `api/v1/admin_articles.php` (all Admin)

| Method | Path | Purpose |
|---|---|---|
| GET | `admin/dashboard` | KPIs and charts |
| GET/POST | `admin/homepage` | Homepage sections |
| GET/POST | `admin/faqs` | FAQs |
| GET/POST | `admin/settings` | Allowlisted `site_settings` keys (validated socials and video) |
| GET | `admin/search?q=` | Global search |
| GET | `admin/activity` | Audit log |
| GET | `admin/payments/status` | LS config diagnosis (states only, never values) |
| GET | `admin/articles`, `admin/articles/{id}` | Articles list / detail |
| POST | `admin/articles`, `admin/articles/{id}/delete` | Upsert / delete |

## 10. Webhook

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `api/pay/lemonsqueezy-webhook.php` | HMAC-SHA256 `X-Signature` (raw body) | Subscriptions upsert (out-of-order safe), `order_created` (variant and amount checks → fulfil + email), `order_refunded` (revoke) |

## 11. Server-rendered PHP pages

| Path | Rewrite | Purpose |
|---|---|---|
| `legal.php?slug=` | `/terms`, `/privacy`, `/refunds`, `/refund-policy`, `/refund`, `/contact` | Legal pages from `documentation` |
| `sitemap.php` | `/sitemap.xml` | XML sitemap |
| `404.php` | fallback | Real 404 status |

## 12. External services called

| Service | From | Purpose |
|---|---|---|
| api.lemonsqueezy.com | gateways.php, subscription.php | Checkouts, subscription lookup |
| Lemon.js (app.lemonsqueezy.com) | js/store.js | Checkout overlay |
| Google OAuth/OIDC | google-*.php | Sign-in |
| Discord OAuth | discord-*.php | Sign-in / link |
| SMTP host or local MTA | mail.php | Email |
| YouTube-nocookie / Vimeo embeds, Google Fonts | frontend | Media, fonts |
| Discord widget | frontend | Community section |

## 13. Route count

store.php 6 · auth 8 · OAuth 4 · account/checkout 14 · pricing/subscription 4 · support 9 ·
admin catalogue 23 · admin sales 11 · admin site/articles 14 · webhook 1 · PHP pages 3 → **97 endpoints**.

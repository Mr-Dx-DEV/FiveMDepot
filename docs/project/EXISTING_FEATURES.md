# Existing Features

Inventory of what exists in the code at `067f838`. **"Exists" means the code is present. It does not
mean the feature works in production.** Production currently runs no backend (see PROJECT_AUDIT §1),
so every feature marked *needs API* is non-functional on the live site today.

Legend. Status: ✅ complete in code · 🟡 partial/unfinished · ⛔ dead/legacy.
Keep: **K** keep as-is · **P** port the logic to the Worker · **R** replace · **D** drop.

## 1. Public storefront pages

| Page | File(s) | Data source | Status | Keep |
|---|---|---|---|---|
| Home (hero, featured/new/free/popular rows, packs, reviews, FAQ, stats, popular tags, Discord section) | `index.html`, `js/home.js`, `css/hero.css` | `store.php?r=home`, `r=nav` | ✅ needs API | K (UI) / P (API) |
| Category / store listing (tree, tag filters, price range, search, sort, paging) | `category.html`, `js/category.js` | `store.php?r=category` | ✅ needs API | K / P + SSR |
| Product page (gallery, video embed, description, install guide, changelog, features, compatibility, reviews + distribution, related, pack details) | `product.html`, `js/product.js` | `store.php?r=product`, `v1 account/status` | ✅ needs API | K / P + SSR |
| Server packs landing | `server-packs.html`, `js/server-packs.js` | `store.php?r=packs` | ✅ needs API | K / P |
| Cart (localStorage cart, drawer, quote) | `cart.html`, `js/cart.js`, cart in `js/store.js` | `v1 checkout/quote` | ✅ needs API | K / P |
| Checkout (promo code, order, Lemon.js overlay, post-payment polling) | `checkout.html`, `js/checkout.js` | `v1 checkout/*`, `account/orders/{id}` | ✅ needs API | K (UI) / **R** (payment → Tebex) |
| Pricing / plans (monthly/yearly toggle, trial) | `pricing.html`, `js/pricing.js` | `v1 pricing/*` | 🟡 test mode only (no live variant IDs) | Decision needed (see MASTER_PLAN D3) |
| Welcome (post-plan checkout) | `welcome.html` | — | ✅ | K |
| Auth (login/register, Google/Discord buttons, background video/scene) | `auth.html`, `js/auth-scene.js` | `v1 auth/*` | 🟡 no reset or verification | K / P |
| Docs / blog / tutorials / tools (list + article) | `documentation.html` | `store.php?r=docs` | ✅ needs API | K / P + SSR |
| Legal: terms, privacy, refunds, contact (server-rendered, no-JS) | `legal.php` | `documentation` table | ✅ PHP | P (SSR in Worker) |
| Sitemap | `sitemap.php` | DB | ✅ PHP | P (clean URLs) |
| 404 | `404.html`, `404.php` | — | ✅ | K (served by assets `not_found_handling`) |
| Redirect stubs | `shop.html`, `admin.html`, `wishlist.html`, `free-assets.html`, `dashboard/admin.html` | — | ⛔ legacy URLs | Replace with Worker 301 redirects |

Shared shell (`js/store.js`, 60 KB): header/nav with categories mega-menu, resources menu, search,
theme toggle (dark/light + accent), promo bar with live coupon check, cart drawer, wishlist hearts,
auth modal, account menu, footer, toasts, reveal effects, Lemon.js loader.

## 2. Customer dashboard (`dashboard/buyer.html`, `js/account.js`)

| Tab | Function | Status |
|---|---|---|
| Library | Owned products (orders, free, plan-included), download, rate | ✅ needs API |
| Orders | History, items, pay now (resume checkout), cancel unpaid, request refund | 🟡 refunds are not processed by admin |
| Wishlist | List and remove | ✅ |
| Subscription | Current plan(s), Lemon Squeezy customer portal | 🟡 test mode only |
| Support | Open ticket (category, optional order), thread, reply, close | ✅ |
| Settings | Name, change password, connected accounts (Discord link/unlink, Google status) | 🟡 no email change, no session management |

## 3. Admin panel (`admin/`, hash routes)

| Section | Route | Capabilities | Status |
|---|---|---|---|
| Dashboard | `#/` | KPIs, charts (via `admin/dashboard`) | ✅ |
| Products | `#/products` | List/filter/sort, editor (rich text, screenshots, video, file upload, tags, SEO, server-pack meta), bulk actions | ✅ |
| Review queue | `#/review` | Approve/reject (from the seller era) | ⛔ mostly legacy |
| Categories | `#/categories` | Tree, drag reorder, banner, SEO, nav visibility, tag ownership | ✅ |
| Tags / tag groups | `#/tags` | CRUD, merge, filter groups | ✅ |
| Orders | `#/orders` | List/search, detail, approve/reject (manual payments), proof viewer | 🟡 manual flow is legacy |
| Users | `#/users` | Search, role change, ban/unban | ✅ |
| Reviews | `#/reviews` | Hide/show moderation | ✅ |
| Promos | `#/promos` | Coupon CRUD (percent/fixed, limits, expiry, minimum) | ✅ |
| Support tickets | `#/tickets` | Queue by status, thread, reply, close | ✅ |
| Homepage | `#/homepage` | Section builder (order, enable, content JSON) | ✅ |
| FAQs | `#/faqs` | CRUD/order | ✅ |
| Articles | `#/articles` | Blog/tutorial/tool/doc + legal pages CMS | ✅ |
| Settings | `#/settings` | Business details, socials, promo bar, payments status, email, login video, misc | 🟡 some settings unused |
| Activity log | `#/activity` | Audit trail search | ✅ |
| Global search | Ctrl+K | Products/orders/users/articles | ✅ |

## 4. Backend capabilities

| Capability | Where | Status | Keep |
|---|---|---|---|
| Email/password auth, lockout, session rate limit | `api/v1/auth.php` | 🟡 | P + harden |
| Google sign-in (OIDC) | `api/google-*.php`, `core/google.php` | ✅ | P + fix linking (H1) |
| Discord sign-in + account linking | `api/discord-*.php`, `core/discord.php` | ✅ | P + fix linking (H1) |
| Role-based access (BUYER/ADMIN) | `core/bootstrap.php` | ✅ | P |
| CSRF header token | `core/bootstrap.php` | ✅ | P |
| Audit log | `audit()` | ✅ | P |
| Catalogue (tag-driven category tree) | `core/catalog.php`, `api/store.php` | ✅ | P |
| Cart pricing + promos (server-side) | `price_cart()` | ✅ | P |
| Orders + idempotent fulfilment | `core/orders.php` | ✅ | P |
| Lemon Squeezy checkout + webhook | `core/gateways.php`, `api/pay/…` | ✅ (test) | R → Tebex |
| Subscriptions mirror + plan coverage | `core/subscriptions.php`, `core/plans.php` | 🟡 | Decision (D3) |
| Downloads (ownership check, streaming) | `account/download/{id}` | ✅ | R (R2 / Tebex delivery) |
| Uploads | `save_upload()`, `admin/upload` | ✅ | R (R2 multipart) |
| Reviews (owners only) | `account/reviews` | ✅ | P |
| Wishlist | `account/wishlist` | ✅ | P |
| Refund requests | `account/refunds` | 🟡 no admin side | P + finish |
| Support tickets + emails | `api/v1/support.php`, `core/mail.php` | ✅ | P (email via API) |
| Transactional emails (order approved/rejected/received, ticket reply, admin alert) | `core/mail.php` | ✅ | P (template) / R (transport) |
| HTML sanitiser | `clean_html()` | ✅ | P (equivalent) |
| Sitemap / legal SSR | `sitemap.php`, `legal.php` | ✅ | P |

## 5. Not present (requested in the brief)

- Tebex Headless integration, or any link to n3x.tebex.io.
- Cfx.re account login (needed for Tebex basket authorization on FiveM stores).
- Authorized-delivery model (Cfx.re asset escrow/Keymaster via Tebex) and licence records.
- Custom development and server-setup **service** ordering (only a DRAFT "FiveM Server Developer"
  product exists).
- Email verification, password reset, 2FA.
- SEO-grade server rendering of products, categories and articles.
- Automated tests, CI, staging environment, observability.
- Server-management SaaS (future).

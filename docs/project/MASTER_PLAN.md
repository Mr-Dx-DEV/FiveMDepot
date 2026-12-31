# FiveMDepot — Master Plan

**KM02B · permanent owner decision.** [Payment routing](KWELQ_PAYMENT_ROUTING.md) governs each item. Stripe is primary for eligible Kwelq services, software, SaaS, subscriptions and authorized digital products. Reserve Tebex for the 29 designated packages and required activities. Unverified items stay unavailable. MP34B remains on HOLD.

**19 December 2026 · Kwelq foundation.** [Current architecture and audit](KWELQ_FOUNDATION.md) and the [master board](TASK_TRACKER.md#main-master-task-board) govern brand, application boundaries and launch order. The original platform plan below remains the migration reference. Existing approval and commerce restrictions stand.

Status: **proposal, awaiting owner approval** · 2026-12-13
Inputs: [PROJECT_AUDIT](PROJECT_AUDIT.md), [SECURITY_AUDIT](SECURITY_AUDIT.md). Execution detail:
[MIGRATION_PLAN](MIGRATION_PLAN.md). Live checklist: [TASK_TRACKER](TASK_TRACKER.md).

## 1. Vision

A professional gaming-technology platform for FiveM server owners, later moving under the parent
company **Kwelq**:

- Original premium and free scripts, and authorized MLOs, vehicles, clothing and server templates,
  sold through **Tebex** in line with Cfx.re rules.
- Custom development and server setup/troubleshooting services.
- Customer accounts, ownership records and authorized delivery.
- Documentation, tutorials, a technical blog and support.
- A complete admin dashboard.
- Later: a server-management SaaS, and independent payment integrations **only where permitted**.

## 2. Guiding principles

1. **Compliance first.** Never bypass Cfx.re, Rockstar/Take-Two or Tebex monetization rules. Sell
   only original or licensed work, and record proof of rights for every product.
2. **Incremental, reversible migration.** The PHP implementation stays in the repo (tagged) as the
   reference until feature parity is signed off. No big-bang rewrite. Every URL keeps working or
   gets a 301 redirect.
3. **Keep what is good.** Port the domain rules and UI. Replace only the runtime.
4. **Secure by default.** Secrets only in Worker secrets, least privilege, verified identities,
   signed downloads, audited admin actions.
5. **Free-tier first, paid only with approval.** Anything that costs money is listed as a decision
   (§6).
6. **No invented completeness.** A feature is "done" only when it is tested on a preview deployment
   and ticked in TASK_TRACKER.

## 3. Target architecture

```
                        fivemdepot.com (Cloudflare zone)
                                   │
                    ┌──────────────▼──────────────┐
                    │  Worker "fivemdepot" (TS)   │
                    │  Hono router                │
                    │  ├─ /api/v2/*   JSON API    │──► D1  (catalogue, users, sessions,
                    │  ├─ SSR pages: /products/:s,│        orders/entitlements, tickets, CMS,
                    │  │   /c/:slug, /blog/:s,    │        audit log, webhook events)
                    │  │   /terms…, /sitemap.xml  │──► R2  (private: product files, uploads;
                    │  ├─ /webhooks/tebex         │        public-read via Worker: images)
                    │  ├─ legacy redirects (301)  │──► Tebex Headless API (listings,
                    │  └─ static assets fallback  │        baskets, auth, checkout links)
                    └──────────────┬──────────────┘──► Email HTTP API (provider TBD)
                                   │                 ──► Google / Discord OAuth
                     static assets (existing HTML/CSS/JS/images)
```

**Stack:** TypeScript · Hono · Cloudflare Workers with static assets · D1 · R2 · Wrangler (bundling,
local dev, D1 migrations) · Vitest with the Workers pool for tests · GitHub Actions for
typecheck, lint and tests. Optional later: Turnstile (free), Workers Rate Limiting binding, Queues
(emails/webhooks), and Vite for the admin SPA only.

**Frontend strategy:** keep the existing vanilla pages. Public SEO pages (product, category,
article, legal, server packs, home) get **server-rendered HTML from the Worker**, either from the
same templates through `HTMLRewriter` or from Hono JSX. The existing JS then progressively enhances
the page (cart, wishlist, filters). The admin and dashboard stay client-rendered (noindex).

**Clean URL scheme (new):** `/products/:slug`, `/c/:slug`, `/blog/:slug`, `/tutorials/:slug`,
`/docs/:slug`, `/server-packs`, `/pricing`, `/terms`, `/privacy`, `/refunds`, `/contact`,
`/account/*`, `/admin/*`. Legacy `product.html?slug=x` → 301 `/products/x`, and so on.

## 4. Commerce and delivery model (Tebex)

Historical FiveM scope only. Apply the [current provider decision](KWELQ_PAYMENT_ROUTING.md) across Kwelq and N3X. No activation approved.

| Concern | Design |
|---|---|
| Source of truth for price and checkout | **Tebex packages.** Each site product stores `tebex_package_id`. Prices shown on the site come from cached Tebex listings, so the two never disagree |
| Content and SEO | Site D1 (descriptions, media, docs, licence/provenance record) |
| Basket | Created through the Headless API (`/api/accounts/{token}/baskets`) with `complete_url`, `cancel_url`, and `custom` = `{site_user_id, site_order_ref}`. When the Worker creates it, the **customer's real IP must be supplied** (Tebex requirement), which needs the private key, stored only as a Worker secret |
| Buyer identity | Tebex basket authorization (`/baskets/{ident}/auth?returnUrl=`). Tebex says that "for most stores, the user must authorize their account before checkout"; for FiveM this is expected to be the Cfx.re account. **To be verified against the n3x.tebex.io store** |
| Checkout | Redirect to `links.checkout`, or Tebex.js embedded checkout |
| Confirmation | Tebex webhooks: verify `X-Signature` (HMAC-SHA256 of the SHA-256 of the raw body, keyed with the webhook secret), accept only Tebex's published source IPs, idempotent on the event id, **commit the event only after successful processing** |
| Events handled | `payment.completed` → grant entitlement; `payment.refunded`, `payment.dispute.opened/lost` → suspend or revoke; `payment.dispute.won` → restore; `recurring-payment.*` → plan state (if plans are kept) |
| Delivery of paid FiveM assets | Tebex's FiveM asset delivery to the buyer's Cfx.re account (escrow/Keymaster) where the asset is escrowed. **Verify the exact mechanism with Tebex docs and your store settings** |
| Delivery of non-escrowed or free files | Entitlement-gated, short-lived signed URLs to private R2 objects, with download logging and a SHA-256 shown per file |
| Cfx Marketplace | Optional extra channel for approved Tebex partners. Listing is free and needs Cfx Team review |
| Lemon Squeezy | Retired for FiveM content. Possibly kept for non-FiveM services after legal review (decision D3) |
| Services (custom dev, server setup) | Phase 1: request/quote form + ticket. Payment channel decided after legal review (D3) |

## 5. Security baseline (non-negotiable for every phase)

- Secrets only in `wrangler secret` and `.dev.vars` (git-ignored). CI secret scanning; GitHub push
  protection.
- Sessions: random 256-bit token in a `__Host-` cookie (HttpOnly, Secure, SameSite=Lax), stored
  **hashed** in D1, with idle and absolute expiry and revocation on password, email or role change.
- [Phase 4 decisions](PHASE4_APPROVED_DECISIONS.md) govern identity. Passwordless first, verified mailbox before activation, no automatic email linking or ownership claims. No legacy credentials or password reset in current scope.
- CSRF: keep the header-token pattern, plus an `Origin` check.
- Rate limiting in shared storage; Turnstile on register, login and reset.
- Headers: strict CSP (nonces), HSTS, `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy`, `frame-ancestors 'none'` (except where Tebex.js needs framing).
- Admin: role checks in middleware, audit log on every write, step-up re-auth for sensitive actions,
  mandatory MFA with factor and recovery policy pending OD-8.
- Products cannot be published without a licence/provenance record.
- Input validation with a schema library (e.g. Zod) on every route. Output escaping in SSR. An
  HTML allowlist for rich text.

## 6. Owner decisions required before or during implementation

| ID | Decision | Recommendation | Blocks |
|---|---|---|---|
| D1 | Approve the target stack (TS Worker + Hono + D1 + R2, incremental, no Vite on the storefront) | Approve | Phase 2 |
| D2 | Workers plan | Free controlled development only, no paid features | Reassess before capacity changes |
| D3 | Payments: Tebex for all FiveM products; fate of Lemon Squeezy and of service payments | Tebex only for FiveM; get legal advice on services | Phase 5 |
| D4 | Subscription plans (Starter/Pro/Advanced): keep as Tebex recurring packages, redesign, or drop | Pause until the catalogue is rights-cleared; then decide | Phase 5 |
| D5 | Catalogue: which products have documented rights | Unpublish all until each is cleared | Any selling |
| D6 | Transactional email | Resend intended, no activation approved | Phase 4 |
| D7 | Legacy data | No customer import now. Preserve future review | Before real migration |
| D8 | Live site until the new backend ships: leave as is, or show a maintenance/"store reopening" notice | Show an honest notice; keep blog/docs readable | Phase 1 |
| D9 | Public business identity (legal name, address, support email) now and after Kwelq | Decide what may be public; centralise in settings | Phase 3 |

## 7. Development phase roadmap

Each phase ships to a **preview environment first**, has explicit exit criteria, and needs your
approval before production. Effort sizes are relative: S < 1 day, M 1–3 days, L 1–2 weeks of
focused agent work. Calendar time depends on your manual steps.

| Phase | Goal | Key outputs | Exit criteria | Size |
|---|---|---|---|---|
| **0 Audit** ✅ | Understand the system | These documents | Owner approval | — |
| **1 Stabilise and decide** | Remove live risks; record decisions | Credentials rotated (manual), admin seed neutralised, branch protection, preview branch strategy, maintenance decision (D8), catalogue unpublish list (D5), legacy tag `legacy-php-v1` | C1, C2 and C5 closed; D1–D5 answered | S |
| **2 Foundation** | Worker skeleton with **no behaviour change** | `package.json`, `wrangler.jsonc`, `tsconfig`, `src/` Hono app, static assets served from the existing files, `.htaccess` parity (routes, redirects, headers, 404), CI (typecheck/lint/test), `.dev.vars.example`, AGENTS.md conventions | Preview deployment renders every current page identically; Lighthouse/SEO baseline recorded | M |
| **3 Data + read-only catalogue + SEO** | Catalogue, content and SEO from D1 | D1 schema v1 + migrations, content import (from MariaDB export or seeds), `/api/v2` catalogue (parity with `store.php`), SSR pages for product/category/article/legal/home, clean URLs + 301s, sitemap.xml, robots, JSON-LD | Storefront browsable on preview with real content; all legacy URLs redirect; parity items CAT-* ticked | L |
| **4 Identity** | Accounts and security baseline | Verified onboarding, opaque sessions, Google, Discord, magic links, abuse limits, Turnstile, profile, mandatory staff MFA | [Security gates](PHASE4_SECURITY_CORRECTION_PLAN.md), independent audit, explicit parity disposition, H1/H4/H5 closed | L |
| **5 Commerce (Tebex)** | Compliant checkout | Tebex listing sync/cache, product ↔ package mapping, basket + auth flow, checkout, webhook endpoint (signature, IP, idempotency), orders/entitlements, refunds/disputes, admin order view | Sandbox/test purchase end-to-end on preview; refund revokes access; H2, H3 closed | L |
| **6 Delivery and library** | Authorized delivery | R2 buckets, admin multipart uploads, signed downloads, file hashes, library UI, Tebex/Cfx.re delivery integration for escrowed assets, licence records | Owner can upload, buyer can download only what they own; downloads logged | M |
| **7 Admin dashboard** | Admin on the new API | Port all admin sections; refund-request handling; licence checklist; audit log; optional Vite for the admin | Admin parity items ticked; legacy manual-payment UI removed | L |
| **8 Support, content, email** | Customer care | Tickets, transactional emails, CMS (blog/tutorials/docs/legal), FAQ/homepage builder | Parity items ticked | M |
| **9 Services** | Sell services | Service pages, request/quote workflow, ticket integration, payment per D3 | Request → quote → (payment) flow works on preview | M |
| **10 Hardening and cutover** | Go live | Security review, load and abuse tests, observability (Workers Logs/analytics), backup/restore drill (D1 Time Travel + exports), runbooks, production deploy, PHP retirement plan | Owner sign-off; production smoke tests; rollback plan rehearsed | M |
| **11+ Future** | Growth | Server-management SaaS (separate Worker/project), Kwelq brand migration, Cfx Marketplace listings, permitted independent payments, i18n | Separate plans | — |

## 8. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Catalogue cannot legally be sold | High | Critical | D5 before any sales; build licence records into the schema |
| Tebex FiveM specifics (basket auth, delivery) differ from assumptions | Medium | High | Verify with the n3x.tebex.io store and docs at the start of Phase 5; spike first |
| Old MariaDB data lost or inaccessible | Unknown | High | D7 now; start fresh if needed (orders can be re-imported from payment provider records) |
| Free-plan CPU limits | High | Medium | Measure and disable over-budget paths. Spend requires approval |
| Push to `main` deploys untested code | Medium | High | Branch protection; production deploys only from approved merges |
| SEO loss during the move | Medium | Medium | 301 map, SSR, sitemap, Search Console monitoring |
| Scope creep (SaaS, Kwelq) | Medium | Medium | Strict phase gates |

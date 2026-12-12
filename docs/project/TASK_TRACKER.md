# Task Tracker

Single source of truth for progress. Agents update it in the same PR as the work. Status:
`[ ]` todo · `[~]` in progress · `[x]` done (verified on preview) · `[-]` dropped (with reason).
Owner-only tasks are marked **(owner)** and detailed in [MANUAL_SETUP](MANUAL_SETUP.md).
Parity IDs (PLT/CAT/AUTH/COM/DEL/SUP/ADM/SEC) refer to [MIGRATION_PLAN §7](MIGRATION_PLAN.md#7-feature-parity-checklist).

Last updated: 2026-12-13

## Phase 0: Audit ✅
- [x] Repository, pages, modules and technologies inventoried (PROJECT_AUDIT, EXISTING_FEATURES)
- [x] API routes mapped (API_INVENTORY)
- [x] Schema, auth, payments, uploads/downloads reviewed
- [x] Cloudflare incompatibilities listed
- [x] Security audit (SECURITY_AUDIT)
- [x] Master plan, migration plan, parity checklist, manual setup
- [x] AGENTS.md and CLAUDE.md
- [ ] **(owner)** Review and approve the audit and plan (decisions D1–D9)

## Phase 1: Stabilise and decide
- [ ] **(owner)** Rotate DB passwords and any reused credentials (C1) — MANUAL_SETUP A1
- [ ] **(owner)** Verify or disable the seeded production admin (C2) — A2
- [ ] **(owner)** Report the Cloudflare build/deploy settings (C5) — A3
- [ ] **(owner)** Branch protection, secret scanning, push protection on GitHub — A4
- [ ] **(owner)** Decide the live-site notice (D8) — A5
- [ ] **(owner)** Catalogue rights review; list of products allowed to sell (C4/D5) — A6
- [ ] **(owner)** Legal check on payment channels (C3/D3) — A7
- [ ] **(owner)** Old MariaDB status and export (D7) — B8/B9
- [ ] Tag the baseline `legacy-php-v1` at `067f838` (after owner OK)
- [ ] Remove the default-password comment and seed from `database.sql` (agent; owner approval since it changes a legacy file)
- [ ] (if D8 = notice) Static maintenance banner on the live site via preview → owner-approved deploy

## Phase 2: Foundation (no behaviour change)
- [ ] `package.json` (wrangler, hono, typescript, vitest, @cloudflare/vitest-pool-workers, zod), `tsconfig.json`
- [ ] `wrangler.jsonc`: assets (existing files), environments (preview/production), compatibility date
- [ ] Asset exclusions so repo-only files are never served + test (PLT-4)
- [ ] Hono app: error envelope, security headers middleware (PLT-6), routing parity with `.htaccess` (PLT-2, PLT-3, PLT-5)
- [ ] 301 redirects for legacy stubs (PLT-7)
- [ ] `.dev.vars.example`; `.gitignore` additions (`.dev.vars`, `.wrangler/`, `node_modules/`)
- [ ] GitHub Actions: typecheck, lint, test on PRs
- [ ] Preview deployment verified page by page (PLT-1); SEO/Lighthouse baseline recorded
- [ ] Update `docs/DEPLOY.md` for Workers (keep the Plesk section marked as legacy)

## Phase 3: Data, catalogue, SEO
- [ ] D1 schema v1 migrations (MIGRATION_PLAN §4.2)
- [ ] Offline transform script MariaDB dump → D1 SQL (content tables)
- [ ] Import to preview D1; verify counts
- [ ] `/api/v2/catalogue/*` parity with `store.php` (CAT-1…7)
- [ ] Sanitiser port + tests (CAT-8)
- [ ] SSR pages + JSON-LD (CAT-9); clean URLs + 301 map (MIGRATION_PLAN §5)
- [ ] sitemap.xml / robots (PLT-8)
- [ ] `store.js` API adapter switched to v2 on preview

## Phase 4: Identity
- [ ] **(owner)** Approve the Workers Paid plan (D2); choose an email provider (D6); OAuth redirect URIs; Turnstile keys
- [ ] Sessions table + middleware; CSRF + Origin check
- [ ] Register / verify email / login / logout / reset (AUTH-1…5, AUTH-10)
- [ ] PBKDF2 + legacy bcrypt verify-and-rehash (AUTH-9)
- [ ] Google + Discord OAuth with safe linking (AUTH-6, AUTH-7) — closes H1
- [ ] Shared-storage rate limits + Turnstile (AUTH-2, AUTH-11) — closes H4, H5
- [ ] User import to preview D1

## Phase 5: Commerce (Tebex)
- [ ] **(owner)** Tebex tokens, webhook secret, package list (MANUAL_SETUP D16–D19)
- [ ] Spike: verify FiveM basket authorization and delivery behaviour against n3x.tebex.io
- [ ] Listings sync/cache; product ↔ package mapping (COM-2)
- [ ] Basket, auth, checkout (COM-3)
- [ ] Webhook endpoint: signature, IP allowlist, idempotency after success (COM-4) — closes H3
- [ ] Entitlements; refunds/disputes (COM-5, COM-6, COM-8)
- [ ] Orders UI; refund request admin workflow (COM-7, COM-11)
- [ ] Decisions applied: promos (COM-9), plans (COM-10) — closes H2

## Phase 6: Delivery and library
- [ ] R2 buckets + bindings; admin multipart upload (DEL-4)
- [ ] Signed downloads + logging (DEL-2); library (DEL-1)
- [ ] Escrow/Cfx.re delivery where applicable (DEL-3)
- [ ] Reviews and wishlist (DEL-5, DEL-6)
- [ ] Licence/provenance records required to publish

## Phase 7: Admin
- [ ] ADM-1 … ADM-12

## Phase 8: Support, content, email
- [ ] SUP-1 … SUP-3

## Phase 9: Services
- [ ] Service pages, request/quote workflow, payment per D3

## Phase 10: Hardening and cutover
- [ ] SEC-1 … SEC-4
- [ ] Full DOM-XSS review of the storefront and admin JS
- [ ] Cutover rehearsal; **(owner)** approve production deploy
- [ ] Post-cutover: retire PHP from the deploy path (after 30 stable days, owner approval)

## Open questions log
| # | Question | Raised | Answer |
|---|---|---|---|
| Q1 | Which branch auto-deploys to production in Cloudflare? | 2026-12-13 | |
| Q2 | Does the old MariaDB still exist, and are there real customers? | 2026-12-13 | |
| Q3 | Was the DB password rotated after it was committed? | 2026-12-13 | |
| Q4 | Why does `/dashboard/buyer.html` return 404 on the live site? | 2026-12-13 | |
| Q5 | Exact Tebex FiveM basket-auth and delivery behaviour for n3x.tebex.io | 2026-12-13 | |

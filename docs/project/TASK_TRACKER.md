# Task Tracker

Single source of truth for progress. Agents update it in the same PR as the work. Status:
`[ ]` todo · `[~]` in progress · `[x]` done (verified on preview) · `[-]` dropped (with reason).
Owner-only tasks are marked **(owner)** and detailed in [MANUAL_SETUP](MANUAL_SETUP.md).
Parity IDs (PLT/CAT/AUTH/COM/DEL/SUP/ADM/SEC) refer to [MIGRATION_PLAN §7](MIGRATION_PLAN.md#7-feature-parity-checklist).

Last updated: 2026-12-13

## Hosted transition · 13 December 2026

See [hosted evidence](HOSTED_VERIFICATION_REPORT.md) and [Phase 3 handoff](NEXT_PHASE_HANDOFF.md).
`develop` is the active integration branch. Local catalogue work is technically ready with
synthetic fixtures under the next owner instruction. No Phase 3 implementation authorized
in this task. **HOLD PRODUCTION RELEASES.** Contain both public media paths first (MANUAL_SETUP J).
No hosted preview or preview parity has been approved.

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
- [~] Owner confirmed main-only deployment and build commands. Verify last deployed artifact and root (C5) — A3
- [~] **(owner)** Protect main and require CI. GitHub secret scanning and push protection verified enabled — A4
- [ ] **(owner)** Decide the live-site notice (D8) — A5
- [ ] **(owner)** Catalogue rights review; list of products allowed to sell (C4/D5) — A6
- [ ] **(owner)** Legal check on payment channels (C3/D3) — A7
- [ ] **(owner)** Old MariaDB status and export (D7) — B8/B9
- [ ] Tag the baseline `legacy-php-v1` at `067f838` (after owner OK)
- [~] Owner approved removal of the admin seed and password comment. Removed from local `database.sql` and regression tested. A2 remains open for existing imports.
- [ ] (if D8 = notice) Static maintenance banner on the live site via preview → owner-approved deploy

## Phase 2: Foundation (no behaviour change)
Branch `feat/phase2-foundation`. Verified locally (`npm run check`); **not yet on preview**, so the
items stay `[~]` until checked there (status rule above).
**2026-12-13:** Phase 2 commit `5427eab` is on `main`. The live Worker answers health requests
but serves different assets. Owner confirmed current commands and main-only deployment. Check the last successful build log.
- [~] `package.json` + `package-lock.json` (wrangler 4.173.1, hono 5.0.2, zod 4.6.7, typescript 6.0.3, vitest 5.1.2, @cloudflare/vitest-plugin 1.11.3, eslint 10), `tsconfig.json` + `tsconfig.node.json`, `eslint.config.mjs`
- [~] `wrangler.jsonc`: Worker `fivemdepot`, compatibility date 2026-12-08, verified `dist/public`, Worker first on `/api` and `/api/*`, development, preview, previews and production isolated
- [~] Allowlisted static build `scripts/build-assets.mjs` + `verify-assets.mjs` + manifest; tests for leaks (PLT-4)
- [~] Hono app: config validation, error envelope, request validation, body limit, structured redacted logging, API security headers (PLT-6 partial), `GET /api/health`, legacy `/api/*.php` → 503 envelope
- [~] Static parity via `_headers` / `_redirects`: clean URLs (PLT-2 pages; legal routes need Phase 3), real 404 (PLT-3), cache rules (PLT-5), `/dashboard` → buyer, noindex on private pages; end-to-end tests with `unstable_startWorker`
- [ ] 301 redirects for legacy stubs (PLT-7). Deferred: `admin.html` and other stubs still work client-side; add 301s once their destinations are confirmed on preview
- [~] `.dev.vars.example`; `.gitignore` additions (`.dev.vars*`, `.wrangler/`, `node_modules/`, `dist/`, `.env*`)
- [~] README.md; AGENTS.md/CLAUDE.md commands and test tooling updated
- [~] `docs/project/DEPLOYMENT_MIGRATION.md`: replacing the static-only Cloudflare build settings
- [ ] **(owner) URGENT** Restrict held-back media on apex and workers.dev, then reconcile served assets with the build history (MANUAL_SETUP J).
- [~] Windows CI passed on the feature branch and develop with 82 tests each. Hosted check enforcement on main remains pending.
- [ ] Preview deployment verified page by page (PLT-1); SEO/Lighthouse baseline recorded
- [~] `docs/DEPLOY.md` points to the Workers docs (Plesk section kept, marked legacy)
- [ ] Phase 3 follow-ups found in Phase 2: `robots.txt` still references `sitemap.php` (PLT-8); `images/products` + `images/articles` excluded until rights are recorded (C4); CSP/HSTS review (PLT-6)

## Cloudflare infrastructure setup (2026-12-13, branch `feat/phase3-cloudflare-infra`)
Cloudflare inspection was read-only. The owner approved Git publication on feature and develop only.
- [~] [Independent Cloudflare audit](CLOUDFLARE_AUDIT_REPORT.md) completed locally with read-only
  remote checks. Hold release pending branch protection, asset parity and recovery evidence
  (PLT-1/4/5/6, SEC-1–4). No preview parity signed off.
- [~] Applied `0002_platform_integrity.sql` locally. Fresh, upgrade, rollback, replay and
  synthetic restore checks passed. COM-4 still requires the Tebex handler and payment tests.
- [~] [Remediation](SECURITY_REMEDIATION_REPORT.md) and [tests](REMEDIATION_TEST_REPORT.md)
  complete locally. 82/82 passed. Hosted release hold remains in effect.
- [x] Environment audit: Node 26.13.0, npm 11.20.0, Git 2.56.0, Wrangler 4.173.1, Cloudflare plugin 1.0.4 (INFRASTRUCTURE_STATUS §1)
- [x] Read-only account audit: Worker `fivemdepot` (4 deployments), no D1, no KV, no secrets, R2 not enabled (INFRASTRUCTURE_STATUS §2)
- [x] Live-site check found an artifact mismatch and two publicly accessible held-back assets (INFRASTRUCTURE_STATUS §3)
- [x] Local D1: binding `DB` in `env.development` (no `database_id`, never deployed), `npm run db:migrate:local`, migration tests
- [x] `.dev.vars.example` and ENVIRONMENT_VARIABLES.md (names evaluated; payment/Stripe not configured)
- [x] `deploy:dry-run` script; preview dry run verified (no D1 binding would be provisioned)
- [x] Docs: CLOUDFLARE_SETUP, INFRASTRUCTURE_STATUS, ENVIRONMENT_VARIABLES, DEPLOYMENT_GUIDE; MANUAL_SETUP, DEPLOYMENT_MIGRATION, README, AGENTS.md, CLAUDE.md updated
- [ ] **(owner approval)** Defer remote D1. Request `fivemdepot-dev` for a data-backed preview and `fivemdepot-db` separately at cutover (CLOUDFLARE_SETUP §3).
- [ ] **(owner)** Enable R2 when Phase 6 starts (MANUAL_SETUP 14b); then buckets with approval
- [x] Owner-approved feature integration published to `develop` by fast-forward. Git verification recorded in [GIT_WORKFLOW](GIT_WORKFLOW.md).

## Phase 3: Data, catalogue, SEO
- [~] D1 schema v1 migrations (MIGRATION_PLAN §4.2): `0001_platform.sql` (site_settings, activity_log, webhook_events) applied locally and tested; remaining tables to follow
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
- [ ] R2 buckets + bindings; admin multipart upload (DEL-4). Names: `fivemdepot-private`, `fivemdepot-public`, optional `fivemdepot-backups` (+ `-dev` copies for preview); needs R2 enabled (MANUAL_SETUP 14b)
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
| Q1 | Which branch auto-deploys to production in Cloudflare? | 2026-12-13 | Owner confirmed only main deploys. Non-production builds are off. |
| Q2 | Does the old MariaDB still exist, and are there real customers? | 2026-12-13 | |
| Q3 | Was the DB password rotated after it was committed? | 2026-12-13 | |
| Q4 | Why does `/dashboard/buyer.html` return 404 on the live site? | 2026-12-13 | |
| Q5 | Exact Tebex FiveM basket-auth and delivery behaviour for n3x.tebex.io | 2026-12-13 | |
| Q6 | Branch model and preview builds | 2026-12-13 | develop published for daily work, optional feat/* branches. No hosted previews without approval. |
| Q7 | Which hosts and paths are covered by Cloudflare Access? | 2026-12-13 | Active version URL health challenged. Apex and default workers.dev served excluded images anonymously. Effective policies need owner verification. |

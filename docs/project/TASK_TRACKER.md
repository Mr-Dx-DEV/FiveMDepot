# Task Tracker

Single source of truth for progress. Agents update it in the same PR as the work. Status:
`[ ]` todo · `[~]` in progress · `[x]` done (verified on preview) · `[-]` dropped (with reason).
Owner-only tasks are marked **(owner)** and detailed in [MANUAL_SETUP](MANUAL_SETUP.md).
Parity IDs (PLT/CAT/AUTH/COM/DEL/SUP/ADM/SEC) refer to [MIGRATION_PLAN §7](MIGRATION_PLAN.md#7-feature-parity-checklist).

Last updated 2026-12-16. **15C GO — checkpoint commit authorized by MP15D submission.** BF-1 corrected: `identityRoutes`, `sessionView`, `granted` accept injected `providerEnabled`; `index.ts` passes `hostedProviderEnabled`; BF-1 regression test added (`hosted-integration.test.ts` now 15 tests). `npm run check` exits 0: **750/750 tests in 81 files.** Push to `origin/develop` pending CI. See [section 15C](NEXT_PHASE_HANDOFF.md#15c-independent-acceptance). **Commit `0441166` authorization gap:** recorded in [section 14](NEXT_PHASE_HANDOFF.md#14-hosted-authentication-engineering-candidate); no retrospective approval inferred from MP15D. **15B:** Hosted Worker integration wired; wiring `index.ts` now committed as part of 15C checkpoint. **14:** Hosted auth engineering candidate, now committed as part of 15C checkpoint. **14 (local, unreviewed):** hosted authentication readiness code (config, native `none` attestation, Resend, Turnstile, live OAuth transport, Access keys, count-only scheduler), 735/735 on Node 22.24.0, native Chrome enrollment without a shim, raw manifest `68c9e91c...1706`. **Not wired, not accepted, not published.** See [section 14](NEXT_PHASE_HANDOFF.md#14-hosted-authentication-engineering-candidate). **[13D independent GO](NEXT_PHASE_HANDOFF.md#13d-independent-disposition)** for the four-file 13C freeze. Owner confirmed eligibility. All four 13B failures closed, Windows Node 22 passed 706/706. Owner accepted 13C and authorized checkpoint `0441166`. Published to develop as `0441166`. **Both exact-revision CI events green** (push 49661856375, PR 49661866661, 76 files). Main and both Workers unchanged. PR #1 open. **4I accepted locally and published. CI HOLD.** [12B results, owner actions and assignment](NEXT_PHASE_HANDOFF.md#12b-disposition). PR #1 failed three Windows tests. Formal 4J, hosted identity, Phase 5 and production remain blocked.

## Hosted transition · 13 December 2026

See [hosted evidence](HOSTED_VERIFICATION_REPORT.md) and [Phase 3 handoff](NEXT_PHASE_HANDOFF.md).
`develop` is the active integration branch. **Phase 3 (local) implemented 2026-12-13** on
`develop` with local D1 and synthetic fixtures only: see [PHASE3_CATALOGUE_REPORT](PHASE3_CATALOGUE_REPORT.md).
[Independent review](PHASE3_INDEPENDENT_REVIEW.md) passed locally with 223 tests and four browser sizes. [CI evidence and scope](PHASE3_TEST_REPORT.md). [Synthetic hosted QA passed](PREVIEW_HOSTED_VERIFICATION.md#authenticated-application-results) on the earlier version. The owner accepted the [synthetic engineering milestone](PHASE3_SIGNOFF_REPORT.md#approved-interim-scope). [Deployment 286732e](PREVIEW_HOSTED_VERIFICATION.md#protected-deployment-of-286732e) passed anonymous verification. **HOLD PRODUCTION RELEASES.** [Production anonymous protection restored on sampled routes](SECURITY_AUDIT.md#production-access-recheck). Media removal and deployment reconciliation remain open.
The owner approved conditional preview activation. A preview-only deployment succeeded. After an initial rollback, the protected endpoint passed 34/34 cases on retry. [Preview policy verified](PREVIEW_SECURITY_REPORT.md). [Latest hosted browser acceptance](PHASE3_SIGNOFF_REPORT.md#owner-chrome-checklist) remains open.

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
- [~] Owner disabled automatic production builds. Trigger inventory excludes develop. Verify last deployed artifact and root (C5) — A3
- [~] **(owner)** Protect main and require CI. GitHub secret scanning and push protection verified enabled — A4
- [ ] **(owner)** Decide the live-site notice (D8) — A5
- [ ] **(owner)** Catalogue rights review; list of products allowed to sell (C4/D5) — A6
- [ ] **(owner)** Legal check on payment channels (C3/D3) — A7
- [ ] **(owner)** Old MariaDB status and export (D7) — B8/B9
- [ ] Tag the baseline `legacy-php-v1` at `067f838` (after owner OK)
- [~] Owner approved removal of the admin seed and password comment. Removed from local `database.sql` and regression tested. A2 remains open for existing imports.
- [ ] (if D8 = notice) Static maintenance banner on the live site via preview → owner-approved deploy

## Phase 2: Foundation (no behaviour change)
Branch `feat/phase2-foundation`. Verified locally (`npm run check`); **hosted page parity still pending**, so the
items stay `[~]` until checked there (status rule above).
**2026-12-13:** Phase 2 commit `5427eab` is on `main`. Earlier public checks found an artifact mismatch before Access containment. Check the last successful build log.
- [~] `package.json` + `package-lock.json` (wrangler 4.173.1, hono 5.0.2, zod 4.6.7, typescript 6.0.3, vitest 5.1.2, @cloudflare/vitest-plugin 1.11.3, eslint 10), `tsconfig.json` + `tsconfig.node.json`, `eslint.config.mjs`
- [~] `wrangler.jsonc`: Worker `fivemdepot`, compatibility date 2026-12-08, verified `dist/public`, Worker first on `/api` and `/api/*`, development, preview, previews and production isolated
- [~] Allowlisted static build `scripts/build-assets.mjs` + `verify-assets.mjs` + manifest; tests for leaks (PLT-4)
- [~] Hono app: config validation, error envelope, request validation, body limit, structured redacted logging, API security headers (PLT-6 partial), `GET /api/health`, legacy `/api/*.php` → 503 envelope
- [~] Static parity via `_headers` / `_redirects`: clean URLs (PLT-2 pages; legal routes need Phase 3), real 404 (PLT-3), cache rules (PLT-5), `/dashboard` → buyer, noindex on private pages; end-to-end tests with `unstable_startWorker`
- [~] 301 redirects for legacy stubs (PLT-7). Catalogue stubs done locally in Phase 3 (`product.html`, `category.html`, `shop.html`, `free-assets.html`, `sitemap.php`). Guide links now redirect for known resources. Admin, wishlist and account mappings await their destinations.
- [~] `.dev.vars.example`; `.gitignore` additions (`.dev.vars*`, `.wrangler/`, `node_modules/`, `dist/`, `.env*`)
- [~] README.md; AGENTS.md/CLAUDE.md commands and test tooling updated
- [~] `docs/project/DEPLOYMENT_MIGRATION.md`: replacing the static-only Cloudflare build settings
- [x] Production anonymous restoration check passed at 07:59–08:00 UTC. All 30 first responses challenged on six hosts, including every previously failing request.
- [ ] **(owner)** Confirm effective policy, allowed and denied identities, approved 15-minute shared override and exceptions. Keep Access enabled. Reconcile deployed assets, previous versions, cache and Git distribution. Verify removal with authenticated 404s and build evidence (MANUAL_SETUP J).
- [~] Windows CI passed on the feature branch and develop with 82 tests each. Hosted check enforcement on main remains pending.
- [ ] Preview deployment verified page by page (PLT-1); SEO/Lighthouse baseline recorded
- [~] `docs/DEPLOY.md` points to the Workers docs (Plesk section kept, marked legacy)
- [~] Phase 3 follow-ups found in Phase 2: `robots.txt` is now generated by the Worker and links `/sitemap.xml` (PLT-8, local); `images/products` + `images/articles` stay excluded and are also rejected by the catalogue media policy (C4); CSP/HSTS rollout still open (PLT-6)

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
- [x] Earlier read-only account audit before provisioning: Worker `fivemdepot` (4 deployments), no D1, no KV, no secrets, R2 not enabled (INFRASTRUCTURE_STATUS §2)
- [x] Live-site check found an artifact mismatch and two publicly accessible held-back assets (INFRASTRUCTURE_STATUS §3)
- [x] Local D1: binding `DB` in `env.development` (no `database_id`, never deployed), `npm run db:migrate:local`, migration tests
- [x] `.dev.vars.example` and ENVIRONMENT_VARIABLES.md (names evaluated; payment/Stripe not configured)
- [x] `deploy:dry-run` script; initial dry run verified before remote D1 provisioning
- [x] Docs: CLOUDFLARE_SETUP, INFRASTRUCTURE_STATUS, ENVIRONMENT_VARIABLES, DEPLOYMENT_GUIDE; MANUAL_SETUP, DEPLOYMENT_MIGRATION, README, AGENTS.md, CLAUDE.md updated
- [x] Approved remote development D1 created in APAC. Production D1 remains deferred to a separately approved cutover.
- [ ] **(owner)** Enable R2 when Phase 6 starts (MANUAL_SETUP 14b); then buckets with approval
- [x] Owner-approved feature integration published to `develop` by fast-forward. Git verification recorded in [GIT_WORKFLOW](GIT_WORKFLOW.md).

## Phase 3: Data, catalogue, SEO
Owner instruction 2026-12-13: start Phase 3 with local D1 only. Implemented locally and verified
with `npm run check` (223/223 after independent review). See [test report](PHASE3_TEST_REPORT.md).
Hosted parity items stay `[~]` until restricted application checks pass.
- [~] D1 schema v1 migrations (MIGRATION_PLAN §4.2): `0001_platform.sql`, `0002_platform_integrity.sql`, and `0003_catalogue.sql` (categories, tag groups, tags, products, link tables; publish gate on `rights_status`) applied locally and to development D1, tested. Reviews, files, Tebex mapping, homepage sections and promo tables follow in their phases
- [~] Synthetic development fixtures `worker/fixtures/catalogue.synthetic.sql` + `npm run db:seed:local`; guarded by tests (no e-mails, no held-back media, `fx-` ids, synthetic rights on published fixtures)
- [ ] Offline transform script MariaDB dump → D1 SQL (content tables); needs the per-product rights review (A6) first
- [x] [Remote development D1](PREVIEW_DATABASE_REPORT.md) migrations 0001–0003 and independent preview seed. 25 visible synthetic, 3 hidden.
- [x] [Private Worker](PREVIEW_SETUP_REPORT.md) provisioned, endpoints disabled and remote bindings checked. Local regression 223/223.
- [x] Read-only [preview recheck](SECURITY_AUDIT.md#production-access-recheck) confirmed 8/8 anonymous 404s, matching DB binding, migrations, fixture counts and foreign keys. See the later authenticated synthetic checkpoint.
- [x] [Read-only D1 fixture comparison](PREVIEW_HOSTED_VERIFICATION.md) matched all six tables. Local 227/227 including four preview tests.
- [x] [Account API](PREVIEW_SECURITY_REPORT.md#verified-account-inventory) confirmed the preview owner-only attachment and 15-minute override. The third app is attached to its preview deployments. Leave version URLs disabled.
- [x] [Develop trigger isolation](PREVIEW_HOSTED_VERIFICATION.md#git-and-ci) verified. Production Worker lists main only. No preview triggers, deployment workflow or active repository hooks. [CI for 8c90f46 passed](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49085658761).
- [x] Additional signed-out coverage passed on 12 new preview paths. Disabled version URL returned 404. [Local preview fixture](PREVIEW_BROWSER_TEST_REPORT.md) passed 32 HTTP and 28 browser page checks.
- [x] Rechecked the local QA baseline after retiring automated sign-in. Typecheck, lint, 227/227 tests in 17 files, generated types drift check, preview build and 74-file asset verification passed.
- [x] Owner confirmed successful manual sign-in using regular Chrome.
- [x] [Machine QA preflight](PREVIEW_HOSTED_VERIFICATION.md#approved-machine-qa-attempt) verified management credential status, preview fixture parity (78 rows), anonymous Access redirects (3/3) and local regression (227/227). Access API reads returned 401 before provisioning.
- [x] Fixed [local store layout shift, contrast, heading levels and accessible names](PREVIEW_BROWSER_TEST_REPORT.md#local-storefront-regression). All 28 responsive page checks and 44 targeted regression tests passed. Local mobile and desktop CLS measured zero.
- [x] [Hosted synthetic QA](PREVIEW_HOSTED_VERIFICATION.md#authenticated-application-results) passed after the owner saved the Service Auth attachment. 32 HTTP checks, 25 cards and details, all six sort orders and 28 responsive cases passed. Three anonymous paths still challenged.
- [x] [QA cleanup](PREVIEW_HOSTED_VERIFICATION.md#post-qa-cleanup) confirmed by owner on Cloudflare, including owner-only restoration. Windows QA entry deleted and verified absent. Anonymous Access checks passed on preview (3/3) and production (2/2).
- [x] Reviewed the [deployment gap and readiness](PHASE3_SIGNOFF_REPORT.md#preview-deployment-plan). Preview build, asset checks and dry run passed on `9576608`.
- [x] Owner approved isolated deployment and rollback. Verified [286732e](PREVIEW_HOSTED_VERIFICATION.md#protected-deployment-of-286732e) on preview version `317459ca` at 100%, Access 8/8 before and after, production deployment unchanged. CI passed 232 tests.
- [x] Local targeted checks passed for dynamic home, packs, links, guide highlights, canonicals, JSON-LD, preview pricing notice and noindex. 21 responsive cases and four focused anchor checks passed.
- [ ] **(owner)** Complete the [remaining browser observations](PHASE4_READINESS_CHECKLIST.md#owner-browser-record). API health confirmed.
- [x] Verified production All traffic via REST, deployed the [protected preview](PREVIEW_SECURITY_REPORT.md#protected-deployment) with version URLs off, and confirmed 17 GET and 17 HEAD login challenges after a startup retry.
- [~] Basic CAT-1–6 catalogue behavior verified on synthetic fixtures. New read-only resource highlights, homepage rows and pack rendering await owner checks. Keep unverified real media and rich-text parity open.
- [~] CAT-7/9 and PLT-7/8. Read-only resource indexes and articles, SSR, redirects and sitemap coverage passed locally. Legal content, unmapped legacy slugs and full parity remain open. See the [parity checklist](MIGRATION_PLAN.md#7-feature-parity-checklist).
- [~] CAT-8 sanitizer tested locally. Representative hosted evidence pending.
- [~] Storefront adapter and clean catalogue URLs passed earlier hosted QA. Updated layout, labels and SSR navigation pending authenticated verification.
- [ ] `Offer` JSON-LD with Tebex prices (Phase 5); organisation identity after D9
- [~] [Local Playwright verification](PHASE3_BROWSER_TEST_REPORT.md) passed at four sizes. [Hosted browser and performance checks](PREVIEW_BROWSER_TEST_REPORT.md#hosted-browser-and-lighthouse) completed on the earlier deployment.
- [~] PLT-6 review recorded in [independent review](PHASE3_INDEPENDENT_REVIEW.md). CSP work starts with identity, HSTS before cutover after HTTPS checks.

## Phase 4: Identity

**4A architecture approved on 14 December 2026. Owner moved browser gate under OD-0.** Production HOLD. D5 and D9 remain open.
- [x] 4A architecture and research documents drafted 2026-12-14 for owner review: [architecture](PHASE4_AUTH_ARCHITECTURE.md), [provider comparison](AUTH_PROVIDER_COMPARISON.md), [database](AUTH_DATABASE_DESIGN.md), [threat model](AUTH_SECURITY_THREAT_MODEL.md), [API](AUTH_API_DESIGN.md), [cost](AUTH_COST_ANALYSIS.md), [email](EMAIL_PROVIDER_COMPARISON.md), [owner setup](PHASE4_PROVIDER_SETUP_GUIDE.md), [plan](PHASE4_IMPLEMENTATION_PLAN.md). Docs only; no code, dependency, account or Cloudflare change.
- [x] Independent review by Codex of the 4A architecture, security, cost, database, owner decisions and the UI/UX plan. Owner accepted 4A for review on 2026-12-14. Original review status superseded by the approvals below.
- [x] OD-4 isolated hash benchmark, assigned to Codex. [Local results](AUTH_LOCAL_BENCHMARK_REPORT.md) only. No hosted test or CPU budget approval.
- [x] 2026-12-14 [Independent findings](PHASE4_INDEPENDENT_REVIEW.md), [UI reconciliation](PHASE4_UIUX_ARCHITECTURE_REVIEW.md), [recommendations](PHASE4_FINAL_RECOMMENDATIONS.md), [decision matrix](PHASE4_DECISION_MATRIX.md) and [readiness gates](PHASE4_READINESS_CHECKLIST.md) recorded. Owner reports API health verified. Full authenticated browser follow-up remains open. Initial hold superseded below. AUTH-1 through AUTH-11 remain unverified.
- [x] [OD-0 through OD-5 and OD-10](PHASE4_APPROVED_DECISIONS.md) recorded. Free only. Other recommendations await owner decisions at the listed gates.
- [x] [R1-R11 correction plan](PHASE4_SECURITY_CORRECTION_PLAN.md) approved. All findings remain open.
- [x] 2026-12-14 Revised OD-0 and completed [local 4B preparation](PHASE4B_LOCAL_SETUP_REPORT.md). 232 regression tests plus 6 new checks passed. No installation or live setup.
- [ ] Mandatory before Phase 4 hosted deployment and final security verification, complete and review the [authenticated browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record). No MCP retry.
- [x] OD-6 and OD-11 approved, OD-14 provisionally approved for development, OD-10 reaffirmed, explicit local 4C authorization (2026-12-14).
- [~] **4C local implemented 2026-12-14.** `0004_identity_core.sql` (7 tables, 19 triggers) applied to isolated local D1 only; session, atomic guard, proof, CSRF/Origin, rate-limit, telemetry and retention foundations, not wired to any route. `npm run check` 283/283 (45 new). [Database](PHASE4C_DATABASE_REPORT.md) · [security](PHASE4C_SECURITY_FOUNDATION.md) · [tests](PHASE4C_TEST_REPORT.md) · [migration](PHASE4C_MIGRATION_VALIDATION.md). R1–R11 open (partial foundations only). Stays `[~]` until hosted verification.
- [x] [Independent 4C review](PHASE4C_INDEPENDENT_REVIEW.md) with 0005 forward guards, [security matrix](PHASE4C_SECURITY_AUDIT.md) and [final tests](PHASE4C_FINAL_TEST_REPORT.md). Restricted 15 min / 1 h and onboarding 24 h confirmed. OD-13 technical design approved and OD-15 approved in principle.
- [x] [4C develop isolation](PHASE4C_INDEPENDENT_REVIEW.md#develop-publication-gate) verified before publication. Local recheck passed 309/309. Cloudflare returned one main-only production trigger and no preview triggers. GitHub runs verification only.
- [x] **4C local sign-off and develop synchronization.** [6e59875](https://github.com/Mr-Dx-DEV/FiveMDepot/commit/6e59875c7ffae9f4f224b67d6cf0c58cea065b6e) includes 4A–4C and the independent corrections. [Windows verification](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49184256417) passed all 15 steps and 309/309 tests. Owner dashboard evidence agrees with the recorded trigger checks. See the [handoff](NEXT_PHASE_HANDOFF.md#phase-4c-sign-off). Hosted verification remains open.
- [x] Owner authorized Phase 4D local implementation only (2026-12-14). Its [readiness report](PHASE4D_READINESS_REPORT.md) is kept.
- [x] **4D local implementation and independent review.** [Implementation](PHASE4D_IMPLEMENTATION_REPORT.md), [baseline](PHASE4D_TEST_REPORT.md) 365/365, [independent review](PHASE4D_INDEPENDENT_REVIEW.md), [R1-R11](PHASE4D_SECURITY_AUDIT.md) and [final tests](PHASE4D_FINAL_TEST_REPORT.md) 388/388 across 30 files. 0006 consent and login plus 0007 activation safeguards verified locally. Eight routes available only under test injection. Develop isolation confirmed.
- [x] [Phase 4D implementation and independent corrections](https://github.com/Mr-Dx-DEV/FiveMDepot/commit/868ab903f06a1544fd16769dd69a6f26f5122847) reached develop. [Windows verification](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49190514631) passed 15/15 steps, including 388/388 tests across 30 files, 74 assets, binding checks, double local migration replay and preview bundling without upload.
- [~] [OD-15](PHASE4D_OD15_RECOMMENDATIONS.md) accepted as the local controlled-development policy only (4E authorization). Hosted configuration, remaining [recovery blockers](PHASE4E_RECOVERY_REPORT.md#remaining-blockers), delivery reconciliation, legal review, authenticated browser QA and hosted gates remain. All AUTH and R1-R11 closure decisions remain open.
- [x] Owner authorized Phase 4E local implementation and `oauth4webapi@3.8.9` (2026-12-14). The [readiness report](PHASE4E_READINESS_REPORT.md) is kept.
- [x] 4E [implementation](PHASE4E_IMPLEMENTATION_REPORT.md), [OAuth report](PHASE4E_OAUTH_SECURITY_REPORT.md), [recovery](PHASE4E_RECOVERY_REPORT.md) and [original tests](PHASE4E_TEST_REPORT.md). Reproduced 462/462 locally.
- [x] 4E [correctness review](PHASE4E_CORRECTNESS_REVIEW.md) and [local corrections](PHASE4E_REMEDIATION_REPORT.md) for AUTH-1/4/6/7/11. [472/472 across 33 files](PHASE4E_FINAL_TEST_REPORT.md), migration replay and local bundle isolation passed. Work remains uncommitted.
- [x] Recorded [controlled-development decisions](PHASE4_APPROVED_DECISIONS.md#consolidated-checkpoint-decisions) and reconciled milestones. 4E OAuth, 4F email and recovery, 4G profiles and sessions, 4I frontend integration.
- [~] [Consolidated local verification](PHASE4E_CHECKPOINT.md#verification-evidence) passed 472/472 including all 43 Node tests. Both builds verified 74 assets each. Ten [AGY views](../design/auth-prototypes/README.md) checked offline and kept outside shipping assets. No hosted acceptance or AUTH-1–11 closure.
- [x] Captured the [local review inventory and backup](NEXT_PHASE_HANDOFF.md#local-review-inventory) separately from commerce. The 33-file digest matches the prior checkpoint. Recheck the two shared documents before any Git checkpoint.
- [x] Prepared the local [4E review package](PHASE4E_CHECKPOINT.md#review-package-14-december-2026) (2026-12-14). It holds the manifest, the reconciled `6eee5af` digest, the full 52-path fingerprint, read-only backup verification, the [proposed decision matrix](PHASE4E_CHECKPOINT.md#proposed-owner-decisions) and the [migration numbering proposal](PHASE4E_CHECKPOINT.md#migration-numbering). No source, test or dependency changes. Tests not rerun.
- [x] Owner [approved](PHASE4_APPROVED_DECISIONS.md#review-package-approvals) review-package decisions 1–8 (2026-12-14). AUTH_DATABASE_DESIGN is aligned to next-free migration numbering. The subsequent approval is recorded below.
- [x] [Initial security pass](PHASE4E_CHECKPOINT.md#independent-review-and-corrections) of `8540e0fd…` found F1 (Medium). The owner authorized C1–C3 and approved the recovery boundary. C1–C3 and migration 0009 were implemented locally. 477/477 tests, fresh and populated migrations, and shipping isolation verified. C4 moved to 4I acceptance. Uncommitted. (2026-12-14)
- [x] [Final local engineering verification](PHASE4E_CHECKPOINT.md#engineering-acceptance-and-4f-brief) matched incoming `d543ecc9…`, repeated 477/477, verified upgrade, isolation and prepared a 53-path inventory. Index empty.
- [x] 4E accepted for local engineering scope and published as `8611e30`; CI passed, main and Worker deployments unchanged ([decisions](PHASE4_APPROVED_DECISIONS.md#batch-a-authorization-on-14-december-2026)). E3 open, E4 disabled, C4 required in 4I. No hosted closure.
- [x] [4F independent GO and local acceptance](PHASE4F_IMPLEMENTATION_REPORT.md) including migrations 0010 and 0011. All three corrections passed. Local evidence only.
- [x] Owner approved the [local mail limits](PHASE4_APPROVED_DECISIONS.md#phase-4f-local-mail-limits).
- [ ] Review capacity and schedule held notices before real delivery.
- [x] [4F checkpoint](https://github.com/Mr-Dx-DEV/FiveMDepot/commit/4cf14ab1110ece69c0af493835865b7cc7752488) published only to develop. [Windows push CI](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49250591538) passed 15/15 steps on `4cf14ab1110ece69c0af493835865b7cc7752488`. Main and both Worker deployments stayed unchanged.
- [x] Claude implemented [isolated local 4G](PHASE4G_IMPLEMENTATION_REPORT.md) (2026-12-14). Migrations 0012 (account lifecycle) and 0013 (forward 0009 `proof_requests` time correction), test-mounted `/api/v2/account` reauth grants, profile, identities, events, sessions, notifications, export and the deletion lifecycle. `npm run check` 580/580 in 41 files. Local D1 upgraded with a backup, replay and isolated restore verified. Uncommitted, nothing hosted. Local evidence for AUTH-5 (name) and AUTH-8 (immediate status) without closure.
- [x] Independent review of the frozen 4G candidate `f02b5752…` by Codex: **NO-GO**, with three blocking findings (lifecycle integrity, hold ordering, event output contract). Grace-period `logout-all` decided: allow it.
- [x] Claude corrected all three findings and the two reviewer recommendations locally. [Corrections](PHASE4G_IMPLEMENTATION_REPORT.md#independent-disposition) cover migration 0014 (lifecycle seals and hold ordering), fail-closed reads, the public event allowlist, grace `logout-all` and claim-time notice eligibility. `npm run check` passed 595/595 in 44 files. Local D1 was backed up and upgraded to 14; replay, integrity and isolated restore verified. Shipping isolation verified. Uncommitted, nothing hosted.
- [x] Independent 4G round 1 review returned HOLD. The subsequent unfrozen 0015 snapshot passed 593/598 tests across 46 files. Local restore through 0015, replay, integrity and preview dry run passed. [Owner checklist](MANUAL_SETUP.md#authentication-and-test-store-owner-checklist) consolidated. No hosted or parity closure.
- [x] Corrected the 0015 migration tests (reachability, isolated databases, bounded upgrade steps). `npm run check` 601/601 in 49 files. Round 2 candidate frozen for review.
- [x] Historical workaround at 580c786, superseded by ed279a3. Fixed [Windows CI run 49357354476](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49357354476) timing out at the 5-second default during the populated 0013 lifecycle test by giving that test a 30-second limit. Local `npm run check` passed 601/601; hosted rerun pending.
- [x] [Independent local GO](PHASE4G_IMPLEMENTATION_REPORT.md) for round 2. All hosted gates and AUTH parity remain open.
- [x] Published `2409bb716d2aee34ae5bc7765ec12bd7aaf309ac` only to develop. Main and both Worker deployments unchanged.
- [x] [Windows CI closure](PHASE4G_WINDOWS_CI_FIX.md#closure-review--15-december-2026). Independent engineering GO, 51/51 focused and 610/610 local, published ed279a3 on develop. Both Windows runs passed 15/15 steps on Node 22.23.5 with 610/610 tests, migrations through 0015, empty replay and preview dry run.
- [x] 4H entry cleared for isolated local implementation at ed279a3. [OQ12 evidence and OQ13 to OQ17](PHASE4_APPROVED_DECISIONS.md#phase-4h-owner-decisions). No installation or implementation during review.
- [x] [4H isolated engineering](PHASE4H_IMPLEMENTATION_REPORT.md) accepted after independent GO and owner acceptance. All five findings resolved on 0018 with E3 and 0017 preserved. Focused 77/77 and reviewer check 652/652 across 74 files, Windows Node 22, unchanged timeouts. Fresh installation, populated upgrade, rollback, backup restores, replay, dependency integrity and isolation verified. Published 58 paths to develop at `84c2c4a7e062dcc75999facb09d7a7f8e922335b` with separate authorization. Windows Node 22.23.5 on [push](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49470346455) and [PR #1](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49470353031) produced different results on the same revision. Push failed 651/652 when `staff-recovery-quorum.test.ts` took 5,103 ms against the 5,000 ms limit. PR passed 652/652 in 74 files and 15/15 steps, with that case at 4,294 ms. No retry. Main and both Cloudflare deployments stayed unchanged.
- [x] [4H Windows correction](PHASE4H_IMPLEMENTATION_REPORT.md#four-timeout-candidate). After `fac0afe` failed push 648/652 but passed PR #1, independent GO and separate owner approvals covered five test paths only. 109/109 focused and 652/652 isolated. Published `a11c3d180a98b75268e9b2c80046e5d9e1b0c3dd`. Windows Node 22.23.5 passed 652/652 and 15/15 steps on both [push](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49517390884) and [PR #1](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49517404931). Main and both Worker versions unchanged. [Closure](PHASE4H_IMPLEMENTATION_REPORT.md#final-closure).
- [x] **4I isolated engineering only** (16 December 2026). Owner confirmed independent 12A reviewer and accepted [local limitations](PHASE4I_IMPLEMENTATION_REPORT.md). Separate checkpoint and develop publication approvals covered exactly 37 paths at `945af1544a7ce270646a9b622a4f180424d2c8fa`. Local Windows 693/693 and Chrome passed. Native assertion passed with fixture enrollment. Certificate-bearing registration failed closed.
- [~] **4I CI HOLD.** [Push](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49652555708) passed 693/693 and 15/15 steps. [PR #1](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49652569918) passed 690/693. Resolve three timeouts under unchanged limits with independent review and separate approvals. Require both events green on the same accepted revision. No retry. Main and both Worker deployments unchanged.
- [~] **4J supporting evidence only.** Local focused 77/77, dependency and audit checks passed. Read-only configuration audit found unresolved Access coverage. Keep R1–R11 and AUTH-1–11 open. [Owner checklist](NEXT_PHASE_HANDOFF.md#owner-sequence) applies before hosted work. No E4 or release approval.
- [~] **MP15B hosted Worker integration (local, unreviewed, 2026-12-16).** `createHostedRuntimeFactory` (async, WeakMap key cache), `resolveHostedRuntime` (preview isolation gate), `hostedProviderEnabled`, `hostedWebhookRoutes` (Svix POST `/resend`), `createHostedScheduledHandler` (D1 audit rows), migration 0019 (`identity_scheduled_runs`), `index.ts` wired with all hosted routes. `IdentityRuntimeFactory` widened to allow async return. `resolveRuntime` / `runtimeGate` made async; `RuntimeResolver` type exported. `staffRouter` accepts `development | preview`. `HOSTED_OD15_LIMITS` explicit. Stage C: 14 integration tests in `hosted-integration.test.ts`. 749/749 in 81 files. `npm run check` exits 0. Known limitation: `defer` uses fire-and-forget; `ctx.waitUntil` requires Phase 15C. Not committed. See [section 15B](NEXT_PHASE_HANDOFF.md#15b-hosted-worker-integration).
- [ ] 4C-G sessions, immediate revocation, CSRF, verified signup, OAuth, magic links, abuse controls and profile. Password portions of AUTH-1/5/10 deferred. AUTH-9 excluded pending parity disposition.
- [ ] 4H-J mandatory staff MFA, UI and independent audit. Verify H1/H4/H5 before closure.

## Phase 5: Commerce (Tebex)
**Entry HOLD (2026-12-16).** [One conditional assignment](NEXT_PHASE_HANDOFF.md#phase-5-assignment). Design only. The [architecture proposal](../design/commerce/PHASE5_COMMERCE_ARCHITECTURE.md)
and [synthetic prototype](../design/commerce/prototypes/README.md#verification-14-december-2026)
are ready for owner review. Independent offline checks passed after prototype corrections. Both local
builds verified 74 assets and excluded all ten design files. COM-1–11 and DEL remain open.

- [ ] COM-9 integration decision. Confirm coupon sequencing in the approved spike and decide when the buyer reviews refreshed basket totals. The mock previews discounts before authorization.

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
| Q1 | Which branch auto-deploys to production in Cloudflare? | 2026-12-13 | Only main listed in Builds. No develop trigger. Main enabled state unavailable through the sanitized API output. |
| Q2 | Does the old MariaDB still exist, and are there real customers? | 2026-12-13 | |
| Q3 | Was the DB password rotated after it was committed? | 2026-12-13 | |
| Q4 | Why does `/dashboard/buyer.html` return 404 on the live site? | 2026-12-13 | |
| Q5 | Exact Tebex FiveM basket-auth and delivery behaviour for n3x.tebex.io | 2026-12-13 | |
| Q6 | Branch model and preview builds | 2026-12-13 | develop published for daily work, optional feat/* branches. No hosted previews without approval. |
| Q7 | Which hosts and paths are covered by Cloudflare Access? | 2026-12-13 | [Production challenged 30/30](SECURITY_AUDIT.md#production-access-recheck) after the owner repair. Both All traffic rules verified via REST. Standard preview protected, version URLs off. |

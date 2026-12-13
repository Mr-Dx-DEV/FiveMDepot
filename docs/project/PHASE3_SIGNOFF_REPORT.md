# Phase 3 sign-off review

13 December 2026 · **BLOCKED**. Local development GO. [Remote D1 evidence](PREVIEW_HOSTED_VERIFICATION.md) passed. [Preview policy](PREVIEW_SECURITY_REPORT.md) verified. Anonymous runtime checks passed. The [hosted synthetic catalogue](PREVIEW_HOSTED_VERIFICATION.md#authenticated-application-results) and [browser matrix](PREVIEW_BROWSER_TEST_REPORT.md#hosted-browser-and-lighthouse) passed on version `9a9f1b2a`. Phase 4 is blocked and production remains on hold.

[Develop deployment isolation](PREVIEW_HOSTED_VERIFICATION.md#git-and-ci) passed. Before QA, the named preview had one owner Allow rule with a saved 15-minute override. The third application covers only its preview deployments. The first activation stopped after three Access challenges and an inconclusive HEAD /store 404. The [protected deployment](PREVIEW_SECURITY_REPORT.md#protected-deployment) subsequently passed all 34 anonymous cases after a startup retry. Only the named endpoint is enabled. [Production anonymous containment](SECURITY_AUDIT.md#production-access-recheck) passed 30/30 after the owner repair. The refreshed API inventory verified both All traffic attachments. Twelve further anonymous challenges and the disabled version URL check also passed. [CI for 8c90f46](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49085658761) passed. The automated login failed before reaching the storefront. Owner sign-in succeeded in regular Chrome. The dedicated machine identity later succeeded. Content scope decisions remain open.

The [master plan](MASTER_PLAN.md) requires a browsable restricted preview with real cleared content, redirect coverage and signed-off [parity items](MIGRATION_PLAN.md). No real-data import is authorized. A synthetic checkpoint cannot satisfy those exit criteria without an explicit scope decision.

| Item | Classification | Evidence and remaining work |
|---|---|---|
| CAT-3 | PROPOSED DEFERRAL | Hosted details and related products passed on synthetic data. Rich media remains unverified. Defer reviews, rating distribution and ownership state to DEL-5 after identity and entitlements. |
| CAT-4 | REQUIRES IMPLEMENTATION | Hosted featured, free and pack rows passed. Dynamic homepage sections, genuine reviews, FAQ and builder remain incomplete. |
| CAT-5 | REQUIRES IMPLEMENTATION | Hosted navigation counts passed. Resource highlights and active-coupon promotion logic remain open. |
| CAT-7 | REQUIRES OWNER DECISION | No article, tutorial, tool, documentation and legal parity. Decide approved source, public identity and content schedule before publishing. |
| CAT-9 | REQUIRES IMPLEMENTATION | Product, store and category SSR passed on preview. Home, article and legal SSR and relevant structured data remain. |
| PLT-1 | REQUIRES OWNER DECISION | Seven hosted pages passed at four sizes. Complete remaining page parity. Decide how held-back or unlicensed assets are replaced. Never restore restricted images solely for parity. |
| PLT-6 | PRODUCTION RELEASE BLOCKER | Hosted static and Worker samples passed noindex and nosniff checks. CSP report-only work starts with identity, enforcement follows testing. HSTS follows HTTPS and subdomain review before cutover. |
| PLT-7 | REQUIRES IMPLEMENTATION | Six hosted catalogue redirects passed. Check all §5 mappings including documentation, account, dashboard, legal aliases and admin. Verify actual hosted first responses. |
| PLT-8 | REQUIRES IMPLEMENTATION | Authenticated robots and sitemap checks passed. Finish coverage for outstanding content routes and verify hosted canonical origin, noindex, exclusions and redirects. |

The items in the table remain open. CAT-2 and CAT-6 passed the synthetic preview checkpoint. CAT-1 orphan promotion and auto covers and CAT-8 rich-text parity still need representative hosted evidence.

## Machine QA and Phase 4 decision

The owner saved the [preview-only Service Auth attachment](PREVIEW_HOSTED_VERIFICATION.md#dashboard-service-auth-check) after the initial 403. Anonymous enforcement passed on all three checks. The owner confirmed a one-year credential lifetime. The owner confirmed deletion of the temporary token and dedicated policy and restoration of owner-only preview Access. [Post-QA verification](PREVIEW_HOSTED_VERIFICATION.md#post-qa-cleanup) confirmed the local credential is absent and anonymous requests reached Access on preview (3/3) and production (2/2). No production or shared policy changes were made. The samples cannot establish exact policy membership.

All 32 HTTP checks passed. All 25 public cards and details matched reviewed fixture fields, building on the earlier 78-row database comparison. All 28 responsive page checks passed. Both hosted Lighthouse runs found accessibility issues on the deployed revision. The [develop CI run](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49113553521) passed 227 tests for `9576608`.

**Local PLT-1, CAT-1/2/9 regression.** The [storefront fixes](PREVIEW_BROWSER_TEST_REPORT.md#local-storefront-regression) passed the local responsive matrix. The new store and category HTML includes links to child categories. The tested layouts measured zero cumulative layout shift. The deployed preview version predates the fixes. Keep hosted parity items open until the tested version and deployment match.

**Phase 4 remains blocked.** The owner must resolve the content and parity scope below and approve Phase 3 exit before authorizing identity work. The [authentication prerequisites](PHASE4_PREREQUISITES.md) cover the compute budget and benchmarks, sender, OAuth callbacks, Turnstile, session secrets, legacy accounts and admin MFA. No Phase 4 implementation began.

## Preview deployment plan

**Ready for a preview deployment decision. No upload performed at this checkpoint.** Four [deployed files](PREVIEW_HOSTED_VERIFICATION.md#authenticated-application-results) match `8c90f46`. The single intervening code commit `9576608` changed HTML, styles, storefront scripts and Worker rendering, plus tests, a QA runner and documentation. No change to Wrangler settings, dependencies, D1 migrations, seed or CI. [CI](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49113553521) passed typecheck, lint, tests, generated types, local migration replay, preview build, asset verification and preview dry run.

1. Obtain owner approval for the named preview deployment and rollback to the prior protected version if needed. Use a clean, CI-passing develop checkout with no changes outside documentation since `9576608`. Record the current preview version and confirm the rollback target (last verified `9a9f1b2a-98bd-46bb-b30d-eac236dbd75e`). Stop on unexpected drift.
2. Keep All traffic and the shared owner policy intact. Confirm the target is `fivemdepot-preview`, binding `DB` is `fivemdepot-dev`, the named origin is unchanged, routes are empty and version URLs are off. Run only `npm run deploy:preview` for the upload. No seed, migration, new credentials or production action.
3. Check the three [anonymous preview paths](PREVIEW_HOSTED_VERIFICATION.md#post-qa-cleanup) before and immediately after upload. Require Access redirects without following them. Stop on unexpected exposure, alert the owner and contain the preview. For an application regression use the approved preview rollback and verify protection again.
4. In a [regular guest browser](PREVIEW_BROWSER_TEST_REPORT.md#supported-owner-sign-in) the owner signs in directly. Match `/api/health` to preview and the new version. With browser cache disabled compare the four changed assets, inspect store and category child links before hydration, then check breadcrumbs, headings, contrast, Add to cart and Sign in labels at mobile and desktop widths. Measure store CLS and accessibility again on both presets with noindex intact. Reject Access-page measurements. Record the new version and results separately.
5. For the outstanding human checks, observe Access reevaluation after the 15-minute override and denial for an authorized non-owner test identity in a separate guest session. Record only outcomes. Leave these checks open if the identity or expiry evidence is unavailable.

## Proposed boundaries requiring an owner decision

1. Keep search, listing, filters, pagination, publication protection, catalogue SSR, corresponding redirects, sitemap, robots and preview security in the current milestone. Verify the corrected storefront on an approved preview deployment. Decide whether synthetic parity can support a limited engineering checkpoint before D5 rights, D7 data and D9 identity decisions. Retain real-content verification before release.
   Decide which cleared assets and examples will cover CAT-1 orphan and cover behavior, CAT-3 galleries and embeds, CAT-8 sanitized rich text and PLT-1 visual parity. Decide whether to authorize a separate offline content transform after rights review.
2. Resolve the CAT-3 review timing conflict explicitly. Phase 4 supplies identity. Phase 5 supplies Tebex prices, coupons, offers, orders, claims and entitlements. Phase 6 supplies entitled downloads, owner-checked reviews, rating aggregates and wishlist (DEL-1–6). Do not fabricate interim reviews, prices or ownership.
3. Propose Phase 7 for administrative publishing controls and Phase 8 for the CMS, homepage editor, FAQ, articles and advanced customization. The public read-only content pages, basic homepage, associated SSR and redirects remain Phase 3 unless individually deferred. Account and dashboard redirects should ship with their actual destinations.
4. Require explicit acceptance of each scope change, reconciliation of the tracker and parity checklist, Phase 3 exit evidence and a separate start decision for [Phase 4](PHASE4_PREREQUISITES.md). No deferrals have been applied.

## Production hold

Keep production Access intact. Outstanding issues include historical credential rotation, old admin and session containment, media removal and rights, Git distribution, build mismatch, effective policy verification, branch protection and deployment triggers, security headers, recovery evidence and owner release approval. See the [security audit](SECURITY_AUDIT.md).

# Phase 3 sign-off review

13 December 2026 · **BLOCKED**. Local development GO. [Remote D1 evidence](PREVIEW_HOSTED_VERIFICATION.md) passed. [Preview policy](PREVIEW_SECURITY_REPORT.md) verified. Anonymous runtime checks passed. Hosted catalogue verification remains incomplete. [Hosted browser tests](PREVIEW_BROWSER_TEST_REPORT.md) remain pending. Phase 4 is blocked and production remains on hold.

[Develop deployment isolation](PREVIEW_HOSTED_VERIFICATION.md#git-and-ci) passed. The named preview has a single owner Allow rule with a saved 15-minute override. The third application covers only its preview deployments. The first activation stopped after three Access challenges and an inconclusive HEAD /store 404. The [protected deployment](PREVIEW_SECURITY_REPORT.md#protected-deployment) subsequently passed all 34 anonymous cases after a startup retry. Only the named endpoint is enabled. [Production anonymous containment](SECURITY_AUDIT.md#production-access-recheck) passed 30/30 after the owner repair. The refreshed API inventory verified both All traffic attachments. Twelve further anonymous challenges and the disabled version URL check also passed. [CI for 8c90f46](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49085658761) passed. The automated login failed before reaching the storefront. Owner sign-in succeeded in regular Chrome. Hosted testing with the approved machine identity and scope decisions remain open.

The [master plan](MASTER_PLAN.md) requires a browsable restricted preview with real cleared content, redirect coverage and signed-off [parity items](MIGRATION_PLAN.md). No real-data import is authorized. A synthetic checkpoint cannot satisfy those exit criteria without an explicit scope decision.

| Item | Classification | Evidence and remaining work |
|---|---|---|
| CAT-3 | PROPOSED DEFERRAL | Local product pages, detail and related products work. Verify hosted parity. Defer reviews, rating distribution and ownership state to DEL-5 after identity and entitlements. |
| CAT-4 | REQUIRES IMPLEMENTATION | Local catalogue rows exist. Dynamic homepage sections, genuine reviews, FAQ and builder remain incomplete. |
| CAT-5 | REQUIRES IMPLEMENTATION | Tree and public settings work locally. Resource highlights and active-coupon promotion logic remain open. |
| CAT-7 | REQUIRES OWNER DECISION | No article, tutorial, tool, documentation and legal parity. Decide approved source, public identity and content schedule before publishing. |
| CAT-9 | REQUIRES IMPLEMENTATION | Product, store and category SSR tested locally. Home, article and legal SSR and relevant structured data remain. |
| PLT-1 | REQUIRES OWNER DECISION | Restricted preview authorization and page-by-page evidence still needed. Decide how held-back or unlicensed assets are replaced. Never restore restricted images solely for parity. |
| PLT-6 | PRODUCTION RELEASE BLOCKER | Local baseline headers exist. Verify hosted static and Worker responses. CSP report-only work starts with identity, enforcement follows testing. HSTS follows HTTPS and subdomain review before cutover. |
| PLT-7 | REQUIRES IMPLEMENTATION | Catalogue legacy routes work locally. Check all §5 mappings including documentation, account, dashboard, legal aliases and admin. Verify actual hosted first responses. |
| PLT-8 | REQUIRES IMPLEMENTATION | Local robots and sitemap generation pass. Finish coverage for outstanding content routes and verify hosted canonical origin, noindex, exclusions and redirects. |

No listed item is fully signed off. The earlier local CAT-1/2/6/8 work also awaits hosted evidence.

## Machine QA and Phase 4 decision

The [approved QA attempt](PREVIEW_HOSTED_VERIFICATION.md#approved-machine-qa-attempt) stopped before provisioning. The replacement management token verified as active but the three Access endpoints returned HTTP 403. Database parity passed for all 78 fixture rows. Three anonymous preview checks reached Access. The owner confirmed personal sign-in. Authenticated catalogue responses, rendered layouts, SEO, redirects, hosted performance and application parity remain unverified. Production and owner-only policy comparison also remain pending. The runner created no temporary resources.

**Local PLT-1, CAT-1/2/9 regression.** The [storefront fixes](PREVIEW_BROWSER_TEST_REPORT.md#local-storefront-regression) passed the local responsive matrix. The new store and category HTML includes links to child categories. The tested layouts measured zero cumulative layout shift. The deployed preview version predates the fixes. Keep hosted parity items open until the tested version and deployment match.

**Phase 4 remains blocked.** The owner must resolve the content and parity scope below and approve Phase 3 exit before authorizing identity work. The [authentication prerequisites](PHASE4_PREREQUISITES.md) cover the compute budget and benchmarks, sender, OAuth callbacks, Turnstile, session secrets, legacy accounts and admin MFA. No Phase 4 implementation began.

## Proposed boundaries requiring an owner decision

1. Keep search, listing, filters, pagination, publication protection, catalogue SSR, corresponding redirects, sitemap, robots and preview security in the current milestone. Complete the authorized browser and performance checks. Decide whether synthetic parity can support a limited engineering checkpoint before D5 rights, D7 data and D9 identity decisions. Retain real-content verification before release.
2. Resolve the CAT-3 review timing conflict explicitly. Phase 4 supplies identity. Phase 5 supplies Tebex prices, coupons, offers, orders, claims and entitlements. Phase 6 supplies entitled downloads, owner-checked reviews, rating aggregates and wishlist (DEL-1–6). Do not fabricate interim reviews, prices or ownership.
3. Propose Phase 7 for administrative publishing controls and Phase 8 for the CMS, homepage editor, FAQ, articles and advanced customization. The public read-only content pages, basic homepage, associated SSR and redirects remain Phase 3 unless individually deferred. Account and dashboard redirects should ship with their actual destinations.
4. Require explicit acceptance of each scope change, reconciliation of the tracker and parity checklist, Phase 3 exit evidence and a separate start decision for [Phase 4](PHASE4_PREREQUISITES.md). No deferrals have been applied.

## Production hold

Keep production Access intact. Outstanding issues include historical credential rotation, old admin and session containment, media removal and rights, Git distribution, build mismatch, effective policy verification, branch protection and deployment triggers, security headers, recovery evidence and owner release approval. See the [security audit](SECURITY_AUDIT.md).

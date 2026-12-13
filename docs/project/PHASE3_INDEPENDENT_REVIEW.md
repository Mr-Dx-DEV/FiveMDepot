# Phase 3 independent review

13 December 2026 · `develop` · Base `387ad90`

| Decision | Verdict | Scope |
|---|---|---|
| Local development | GO | Local D1 and synthetic resources |
| Phase 3 verification | PASS | Assigned local catalogue and SEO milestone. Full migration parity remains open. |
| Phase 4 authentication | BLOCKED | Preview exit criteria, identity prerequisites and separate owner approval remain outstanding. |
| Production release | HOLD | Existing urgent security items and release gates remain open. |

See [regression evidence](PHASE3_TEST_REPORT.md), [browser evidence](PHASE3_BROWSER_TEST_REPORT.md) and [preview prerequisites](MANUAL_SETUP.md#l-isolated-catalogue-preview). This review supersedes the initial implementation snapshot where they differ.

## Implementation reviewed

- Additive migration 0003, one development fixture, five Hono GET/HEAD endpoints, shared catalogue queries, sanitisation, SEO helpers, SSR templates, redirects, crawl files, static build policy, vanilla JS adapter and links, asset versions, tests and project guidance. No changes to the PHP implementation, 0001/0002, package lock, Actions workflow, production bindings or remote infrastructure.
- CAT-1/2/6 cover the active tree, parent promotion, deduplicated counts, listings and pack landing. Filter frameworks through `tags=qbcore,esx`. There is no separate framework endpoint or query parameter. Search uses literal SQLite substring matching on title and stored description, with SQLite's limited case folding. Unknown tag slugs are ignored for legacy compatibility. Five effective orderings exist. Rating uses featured until reviews exist. The pack landing returns at most 12 cards.
- CAT-3/4/5 remain partial. There is no review service, buyer state, dynamic homepage builder, FAQ, coupon validation or resource highlights. CAT-7 articles, documentation and legal/contact destinations await migration. CAT-8 uses an allowlist. CAT-9 covers store, product and category SSR with Product, CollectionPage and BreadcrumbList JSON-LD. Home, articles and legal SSR remain pending. No Offer or verified seller schema. The brand is a display label. D9 business identity and Phase 5 Tebex pricing are unresolved.
- PLT-7/8 cover catalogue 301s, sitemap and robots. The Worker sets canonical and Open Graph URLs, excludes unpublished products, uses genuine 404s and blocks non-production indexing. Preview and local static builds also request noindex. Sign-in, legacy documentation, pricing and other legacy pages can still serve shells without functioning backends. Review all remaining legacy marketing, identity defaults and routes before any release.

## Confirmed issues corrected

| Finding | Resolution |
|---|---|
| Fixture replay deleted prefix-matched data and overwrote settings | Conflict-aware inserts preserve local values. Use a fresh local state to refresh changed fixtures. |
| Production simulations could reveal fixture taxonomy, settings or a fixture accidentally marked verified | Exclude reserved fixture product and category IDs and fixture settings. Public queries also reject future or unparseable publication dates. |
| Pack JSON could expose arbitrary keys and break rendering | Project permitted fields and types on both detail and pack reads. |
| Absolute and rich-text URLs could refer to held-back media or private file paths | Check decoded paths, credentials and private URL patterns. Restrict screenshot and banner URLs to image forms without signed queries. Editorial review of all external content remains required. |
| Non-decimal page values accepted, free row omitted zero-price sales, SSR paging lost filters and legacy map accepted inherited names | Tighten decimal validation, use the effective price, preserve accepted filters and check own properties. |
| Storefront URL, image, filter, metadata, error and drawer defects | See [browser report](PHASE3_BROWSER_TEST_REPORT.md). Added explicit preview messaging and removed unsupported claims on the reviewed catalogue surfaces. |

## Data integrity and security

0003 creates six tables with non-null primary keys including composite link keys, unique slugs, checked flags, JSON shapes, integer cents and a bounded lower sale price. Foreign keys restrict structural deletes and cascade link cleanup. Indexes cover parent, active sorting, groups, reverse tag lookups, publication, type and featured ordering. Search, some sorts, the tree and counts still scan data. The tree limits candidate images to 2,000 and the sitemap caps product rows at 10,000. Benchmark and revisit batching, pagination and sitemap size before a large import.

D1 uses bound values, fixed sort expressions and JSON arrays expanded by `json_each`. The tag cap keeps even 20 distinct groups below the 100-parameter ceiling. GLOB patterns fit the 50-byte ceiling. See [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) and [migration tracking](https://developers.cloudflare.com/d1/reference/migrations/). The schema's publication timestamp check is a shape check. The read layer checks SQLite date interpretation and visibility. A verified flag is **not proof of rights**. Do not import or sell real products until provenance and proof are recorded and checked. Formal licence relations and delivery enforcement remain pending.

API projection retains public product IDs needed by the storefront, excluding internal rights, raw pack fields and delivery data. Failed DB operations use generic envelopes. Asset verification covers the allowlist, forbidden paths, secret patterns, source and manifest. No new public files or media. Prior production findings are independent of local controls.

### PLT-6

During Phase 4, inventory inline code, remove unsafe handlers, and test a restrictive report-only CSP on the protected preview before enforcing it on identity and admin routes. Use per-response nonces for dynamic HTML and hashes or external scripts for static shells. Revisit approved origins for Tebex in Phase 5. Extend enforcement across public pages before Phase 10 cutover. Cover both [asset headers](https://developers.cloudflare.com/workers/static-assets/headers/) and [Worker responses](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/). See [CSP guidance](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP).

Stage HSTS only after HTTPS, certificates, redirects, alternate hosts and recovery have been verified, with owner approval before live traffic in Phase 10. Start with a short lifetime. Defer subdomain coverage and preload until every affected host is ready. Do not test HSTS on local HTTP. See [HSTS guidance](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security). Neither header was enabled in this review.

### Stop conditions

Urgently contain the known public media exposure and reconcile Cloudflare Access on all hostnames. Rotate historical credentials, revoke stale sessions and address the legacy administrator seed per [owner actions](MANUAL_SETUP.md#i-credential-containment-checklist). Protect main, reconcile the deployed build, verify recovery, rights, restricted preview parity and release approval. No critical Phase 3 defect remains known in the reviewed local scope. No production remediation or Phase 4 work was attempted.

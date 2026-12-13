# Restricted preview verification plan

13 December 2026 · **Hosted verification pending**. The [protected endpoint](PREVIEW_SECURITY_REPORT.md#protected-deployment) passed all 34 anonymous checks. Authenticated checks require the owner session.

## Completed evidence

- [Setup and isolation](PREVIEW_SETUP_REPORT.md) and [remote development DB](PREVIEW_DATABASE_REPORT.md) passed. Anonymous default and version hosts returned 404 with no application request ID before activation.
- Local preview-seed smoke checks used a separate development Miniflare state. The real Worker served 25 products, one on page 2, 24 scripts, 2 jobs, 1 pack, 1 free item and an empty category. QBCore returned two products and ESX one. Featured, free, pack and related reads passed. Sitemap included 25 product URLs. All three hidden controls returned 404 on API and page routes. Local noindex checks passed. Local request metadata is simulated.

## Owner gate

Follow [MANUAL_SETUP L](MANUAL_SETUP.md#l-isolated-catalogue-preview). Record only redacted policy scope, decision, application duration, policy override, effective session and endpoint state. Keep version URLs, routes and custom domains off. Only the named workers.dev address is enabled. If the dialog requires activation, billing or changes to a shared application, stop and review. Do not change production Access.

## After policy verification only

1. Reconfirm the development UUID, deployed version, isolated bindings, no secrets, noindex build and effective Worker-specific Access policy. Review origin and endpoint changes separately. Keep the endpoint closed if any prerequisite is uncertain.
2. Only after approved activation, record the actual hostname and version. With redirects disabled, test signed-out requests to `/`, `/api/health`, `/store`, `/api/v2/catalogue/home`, `/admin/`, `/dashboard`, a static script, robots and sitemap. Expect Access challenge or denial before any content. Test a disallowed identity separately. Verify version URLs and unapproved aliases remain off. On application content exposure, immediately disable only the preview workers.dev endpoint, preserve Access and report.
3. In an authorized owner session verify health identifies preview, record the effective session lifetime and any automatic renewal, static and dynamic headers deny indexing, crawl policy blocks all, and canonical URLs use only the approved origin. Check allowed pages, static assets, PHP/SQL/environment exclusions, unavailable legacy APIs and held-back media. Record no cookies, tokens, personal identity or session data.
4. Run the catalogue matrix against the [expected counts](PREVIEW_DATABASE_REPORT.md). Test search for ferry, sale price 19.99, grouping, sorting, page 2, breadcrumbs, related products, featured, free assets, server packs and missing products. Confirm hidden slugs `preview-draft`, `preview-unverified` and `preview-archived` are absent and return 404. Check 422 validation, 405 method handling and no private response fields.
5. Repeat the [browser matrix](PHASE3_BROWSER_TEST_REPORT.md) at 1440×900, 1280×800, 768×1024 and 390×844 with the preview seed. Verify themes, keyboard and mobile controls, redirects, metadata, structured data, 404s, empty and simulated error states. Record Lighthouse and performance observations, including any Free CPU limits. Avoid live orders, account creation and file claims.
6. Update PLT and CAT parity evidence only after observed results. Keep production on hold and await separate approval before Phase 4.

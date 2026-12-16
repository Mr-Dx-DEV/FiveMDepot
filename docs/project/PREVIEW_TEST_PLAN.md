# Restricted preview verification plan

13 December 2026 · **[Hosted synthetic QA completed](PREVIEW_HOSTED_VERIFICATION.md#authenticated-application-results) on version `9a9f1b2a`.** Use the checklist below for future authorized versions. The [protected endpoint](PREVIEW_SECURITY_REPORT.md#protected-deployment) passed all 34 anonymous checks. Use the [supported manual login](PREVIEW_BROWSER_TEST_REPORT.md#supported-owner-sign-in) for hosted UI checks. The temporary authorization ended with [cleanup](PREVIEW_HOSTED_VERIFICATION.md#post-qa-cleanup). Use the [targeted deployment checks](PHASE3_SIGNOFF_REPORT.md#preview-deployment-plan) for the fixes. No new machine access is authorized.

## Completed evidence

- [Setup and isolation](PREVIEW_SETUP_REPORT.md) and [remote development DB](PREVIEW_DATABASE_REPORT.md) passed. Anonymous default and version hosts returned 404 with no application request ID before activation.
- Local preview-seed smoke checks used a separate development Miniflare state. The real Worker served 25 products, one on page 2, 24 scripts, 2 jobs, 1 pack, 1 free item and an empty category. QBCore returned two products and ESX one. Featured, free, pack and related reads passed. Sitemap included 25 product URLs. All three hidden controls returned 404 on API and page routes. Local noindex checks passed. Local request metadata is simulated.

## Owner gate

Follow [MANUAL_SETUP L](MANUAL_SETUP.md#l-isolated-catalogue-preview). Record only redacted policy scope, decision, application duration, policy override, effective session and endpoint state. Keep version URLs, routes and custom domains off. Only the named workers.dev address is enabled. If the dialog requires activation, billing or changes to a shared application, stop and review. Do not change production Access.

## Resume hosted verification

1. Use the [recorded infrastructure and signed-out results](PREVIEW_HOSTED_VERIFICATION.md#protected-deployment) for this deployment. The 34 method/path checks, 12 additional paths and disabled version URL check are complete.
2. Use the [approved service credential](MANUAL_SETUP.md#hosted-qa-authentication) for automated QA. Owner sign-in already succeeded in regular Chrome. Match the preview environment and deployed version on the health page. Stop this checkpoint if either differs. Denial for a disallowed identity remains a separate owner-operated check.
3. Record human session lifetime and renewal separately with the owner. With machine authentication, verify preview health, static and dynamic noindex headers, crawl policy blocking all, and the approved canonical origin. Check allowed pages, static assets, PHP/SQL/environment exclusions, unavailable legacy APIs and held-back media. Record no cookies, tokens, personal identity or session data.
4. Run the catalogue matrix against the [expected counts](PREVIEW_DATABASE_REPORT.md). Test search for ferry, sale price 19.99, grouping, sorting, page 2, breadcrumbs, related products, featured, free assets, server packs and missing products. Confirm hidden slugs `preview-draft`, `preview-unverified` and `preview-archived` are absent and return 404. Check 422 validation, 405 method handling and no private response fields.
5. Repeat the [browser matrix](PHASE3_BROWSER_TEST_REPORT.md) at 1440×900, 1280×800, 768×1024 and 390×844 with the preview seed. Verify themes, keyboard and mobile controls, redirects, metadata, structured data, 404s, empty and simulated error states. Record performance only on the actual authorized store. Stop on a login challenge. Avoid live orders, account creation and file claims.
6. Update PLT and CAT parity evidence only after observed results. Keep production on hold and await separate approval before Phase 4.

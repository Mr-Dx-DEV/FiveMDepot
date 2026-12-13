# Hosted preview checkpoint

13 December 2026 · **Protected endpoint active. Authenticated catalogue verification pending**. See [Access evidence](PREVIEW_SECURITY_REPORT.md) and [browser checklist](PREVIEW_BROWSER_TEST_REPORT.md). No HTTP application or performance result can be inferred from database queries.

## Verified remote data

At 03:25 UTC the live binding and local preview configuration matched `DB` → `fivemdepot-dev` → `142c2bc5-b4ed-4b07-b231-cfccac50188b`. Read-only D1 queries confirmed the exact migration ledger 0001–0003 in order and zero foreign-key violations. No database or fixture writes ran remotely.

The reference was the [reviewed seed](../../worker/preview/catalogue.synthetic.sql) applied to a separate in-memory SQLite schema. For each table, two-way SQL set comparison matched every fixture field except generated creation and update timestamps. Counts matched, including link rows.

| Table | Rows | Unexpected | Missing |
|---|---:|---:|---:|
| products | 28 | 0 | 0 |
| categories | 5 | 0 | 0 |
| tags | 6 | 0 | 0 |
| tag_groups | 3 | 0 | 0 |
| product_tags | 32 | 0 | 0 |
| category_tags | 4 | 0 | 0 |

All 28 IDs and slugs were distinct. The visibility predicate selected 25 published synthetic products, excluding two drafts and one archived product. No verified production products, duplicates or orphan links found. Settings, activity and webhook tables had zero rows and no additional application tables were found. No customer or production records identified in this scope. The deployed application still needs independent authorization and visibility tests.

## Local and deployment evidence

- `npm run cf-typegen`, `npm run check`, `npm run cf-typegen -- --check`, `npm run build:preview`, `npm run verify:assets` and `npx --no-install wrangler deploy --dry-run --env preview` passed. TypeScript and ESLint passed. **17 files, 227 tests passed**, including all 223 baseline tests.
- Four new local workerd tests exercise preview fixture replay, paging, SSR canonical and Open Graph origin, noindex, hidden rows and production exclusion using an isolated local DB. No application code changes.
- Verified 74 build files and global noindex. The dry run listed development D1, assets, version metadata and three preview variables with an initially empty origin. Bundle 881.74 KiB, 151.08 KiB gzip.
- No new billable service or subscription. Expected incremental cost $0 within the [existing allowance](PREVIEW_SETUP_REPORT.md#cost-boundary). Actual invoices and account-wide remaining usage were outside this check.

The activation configuration with the confirmed origin also passed type generation, drift check, 227 tests, typecheck, lint, preview build, verification of 74 assets and the preview deployment dry run. The preview deployment succeeded. The [anonymous guard](PREVIEW_SECURITY_REPORT.md#activation-and-containment) disabled the endpoint after an inconclusive HEAD response. Both flags were initially restored to off.

## Git and CI

**Develop isolation verified.** At 07:47 UTC the restricted user token resolved the prior OAuth HTTP 403 on both [Worker trigger listings](https://developers.cloudflare.com/api/builds/triggers/methods/list/). The only production Worker trigger matched the expected repository and Worker tag and included exactly `main`, with no exclusions. No preview Worker triggers were present. No listed trigger accepts `develop`. This resolves the earlier conflicting Previews Base evidence for this branch. The production trigger response did not establish its enabled state or classify the command. Keep production builds disabled and do not infer that a push to main is safe.

GitHub reconfirmed that remote `develop` matches local `e2c4e1c`, the only active workflow matches the reviewed Windows checks and preview dry run, and there are zero active repository hooks. The [previous successful CI](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49056560469) covers that base only. Check GitHub Actions for the revision under review. A passing base run does not establish the new result. The [production containment retest](SECURITY_AUDIT.md#production-access-recheck) passed on all 30 requests after the owner repair.

## Protected deployment

At 08:03 UTC a fresh read-only account inventory verified `worker` coverage for both production and the named preview. Each had one Allow matching the owner, the approved 15-minute policy override and zero public path exceptions. No separate hostname destinations appeared. The additional preview-only application still targets preview deployments of the named preview. No policy, application or production changes were made by the reviewer.

At 08:05 UTC the approved `npm run deploy:preview` installed version `9a9f1b2a-98bd-46bb-b30d-eac236dbd75e` at 100% on [the protected preview](https://fivemdepot-preview.taneon88.workers.dev/). The guard verified the approved HTTPS origin, preview environment, development D1, ASSETS, version metadata, no custom domains, workers.dev enabled and version URLs disabled. Local routes are empty.

The first GET / returned 404 at the edge without an application request ID. After a bounded retry it redirected to Access. The complete matrix reached **34/34** distinct method and path pairs with 302 Access redirects, 17 GET and 17 HEAD, including HEAD /store. The startup 404 is additional to those 34 responses and did not count as a pass. No application response was observed. No redirects were followed. The named endpoint remained protected and enabled.

Type generation, TypeScript, lint, all 227 tests in 17 files, generated types drift check, preview build, 74-file verification and the isolated dry run passed again on the activated configuration.

## Pending

Complete the [restricted application plan](PREVIEW_TEST_PLAN.md) in an authorized browser. No Lighthouse, application CPU or latency claim from the challenge page.

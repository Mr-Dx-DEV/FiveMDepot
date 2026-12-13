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

GitHub reconfirmed that remote `develop` matches local `e2c4e1c`, the only active workflow matches the reviewed Windows checks and preview dry run, and there are zero active repository hooks. The [previous successful CI](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49056560469) covers that base only. Commit `8c90f46` was pushed to develop. [GitHub Actions 49085658761](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49085658761) passed the Windows job including clean install, checks, types, migration replay, preview build, verification and dry run. Main remained `5427eab`. The [production containment retest](SECURITY_AUDIT.md#production-access-recheck) passed on all 30 requests after the owner repair.

## Protected deployment

At 08:03 UTC a fresh read-only account inventory verified `worker` coverage for both production and the named preview. Each had one Allow matching the owner, the approved 15-minute policy override and zero public path exceptions. No separate hostname destinations appeared. The additional preview-only application still targets preview deployments of the named preview. No policy, application or production changes were made by the reviewer.

At 08:05 UTC the approved `npm run deploy:preview` installed version `9a9f1b2a-98bd-46bb-b30d-eac236dbd75e` at 100% on [the protected preview](https://fivemdepot-preview.taneon88.workers.dev/). The guard verified the approved HTTPS origin, preview environment, development D1, ASSETS, version metadata, no custom domains, workers.dev enabled and version URLs disabled. Local routes are empty.

The first GET / returned 404 at the edge without an application request ID. After a bounded retry it redirected to Access. The complete matrix reached **34/34** distinct method and path pairs with 302 Access redirects, 17 GET and 17 HEAD, including HEAD /store. The startup 404 is additional to those 34 responses and did not count as a pass. No application response was observed. No redirects were followed. The named endpoint remained protected and enabled.

Type generation, TypeScript, lint, all 227 tests in 17 files, generated types drift check, preview build, 74-file verification and the isolated dry run passed again on the activated configuration.

## Additional signed-out tests

At 08:24 UTC on 13 December 2026, 12 additional first-response GET requests all redirected to Access. They covered navigation, packs, page 2, a product API response, three hidden product paths, empty and free categories, server packs and two legacy routes. HEAD on the deployed version hostname returned 404 without a Location header or application request ID. The 12 challenges supplement the original 34 cases. They establish no protected content behavior.

## Approved machine QA attempt

**Replacement credential, 13:01 UTC.** The Windows entry had been updated at 12:59 UTC. Cloudflare verified the replacement as active. Wrangler matched the named preview and production Worker IDs within the same account. The replacement credential received **403 / 10000** on each of the three account-level reads (Access applications, reusable policies and service tokens). Its effective account grants could not be established. The earlier 401 results below apply to the previous credential. Provisioning stopped before any write. Follow the [Dashboard procedure](MANUAL_SETUP.md#dashboard-fallback-for-preview-qa).

No QA token or attachment was created by the runner. Production and Owner Access received no writes. Their current configuration could not be compared. The existing D1 and signed-out results remain the latest evidence. The [local storefront fixes](PREVIEW_BROWSER_TEST_REPORT.md#local-storefront-regression) need their own hosted verification after a separately authorized preview deployment.

13 December 2026, 12:45–12:51 UTC. The named Windows credential passed Cloudflare user-token verification. Wrangler resolved the Worker mapping. The management credential returned HTTP 401 with Cloudflare code 10000 on the owning account's Access applications, policies and service-token list endpoints. Reloading the credential after the reported update gave the same result. A second HTTPS client also received 200 for token verification and 401 for Access applications. The verification response omitted expiry. Wrangler lacked permission to inspect the management token's scope. The exact cause of the authorization failure is unresolved.

Provisioning stopped before the first write. There was no service credential, policy or attachment to remove. No production or shared policy write ran. Current production comparison and preview owner-only confirmation require working Access reads. The previously verified settings above are historical evidence.

At 12:46 UTC the six preview D1 tables again matched all 78 expected rows, excluding generated creation and update timestamps. The three unauthenticated GETs to `/api/health`, `/store` and `/api/v2/catalogue/categories/all` returned first-response 302 Access redirects without an application request ID. No redirects were followed.

## Pending

Local simulations exercised cleanup after token issuance, policy creation, attachment, health and browser failures, plus successful completion. Each simulation ended with only the original owner attachment and no temporary resources. Offline transport checks rejected six disallowed URL variants and POST, stripped cookies and Access headers from browser responses and stopped on an external redirect. These checks used synthetic credentials.

The HTTP runner passed three network-free checks using synthetic credentials. A redirect to another origin, a challenge response and a mismatched deployment version each stopped the run after one request. Diagnostic output contained neither credential field value. A separate local run intercepted all 32 runner requests and exercised the local Worker and preview seed with simulated version and origin metadata. Typecheck, lint and 44 targeted regression tests passed after the storefront changes. The previous full baseline was 227 tests.

The automated login stopped before any authenticated request. The owner later confirmed regular Chrome sign-in. The [machine QA run and cleanup](MANUAL_SETUP.md#hosted-qa-authentication) are approved and await provisioning. No Lighthouse, application CPU or latency claim from the challenge page.

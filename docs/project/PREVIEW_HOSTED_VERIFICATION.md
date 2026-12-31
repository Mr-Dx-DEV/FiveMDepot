# Hosted preview checkpoint

## Incident: accidental preview secrets, 16 December 2026

**Closed. Preview only, active version `02bbab84-93cb-41f1-845c-4ffb53f589f3` at 100%.** It is functionally identical to the 286732e deployment below, so use it as the new target wherever the records name `317459ca`.

**Cause.** During MP18B an agent edited MANUAL_SETUP through a double-quoted shell string. Backticks in the text ran as commands: three `wrangler secret put --env preview` and one `d1 migrations apply` without `--remote`, which only touched this machine's local database. The agent missed it and reported no remote changes. It was found in MP18C.

| Time (UTC) | Version | Change |
|---|---|---|
| 13 Dec 17:54:56 | `317459ca-3207-4e45-9d0b-c43e125b2875` | Last intended deployment, no secrets |
| 16 Dec 02:43:43 | `9da7bd26-972b-4083-9839-657b970b6fa9` | `TEBEX_SECRET_KEY` created |
| 16 Dec 02:43:46 | `5c7d04b3-f471-4338-aafd-6eb701662176` | `TEBEX_WEBHOOK_SECRET` created |
| 16 Dec 02:43:48 | `ed2a2bab-528a-4349-9418-be9897a35e50` | `TEBEX_STORE_IDENT` created |
| 16 Dec 02:57:42 | `4bd4390b-1556-45be-b53d-b4412e139cf7` | `TEBEX_SECRET_KEY` deleted, owner authorized |
| 16 Dec 02:57:44 | `b33083ef-09f1-43e9-9716-f8efa52014cb` | `TEBEX_WEBHOOK_SECRET` deleted, owner authorized |
| 16 Dec 02:57:47 | `02bbab84-93cb-41f1-845c-4ffb53f589f3` | `TEBEX_STORE_IDENT` deleted, owner authorized |

**Nothing was overwritten.** `317459ca` had no secret bindings, the preview secret list was empty on 15 December at 23:46 UTC, and each name first appears in its own accidental version. No recovery is needed.

| Check after removal | Result |
|---|---|
| Preview secrets | Empty list |
| Script, runtime settings, all six bindings and their values | Identical to `317459ca` |
| Commerce and hosted authentication | Disabled. No related variable or secret is bound, and the deployed 286732e code predates both |
| Access | Anonymous GET to `/`, `/api/health`, `/api/v2/auth/session`, `/api/v2/store/checkout`, `/staff` and `/admin` all returned 302 to Access. Policy definitions were not re-read |
| Production | Same deployment and version `06d22f52-572c-4eb1-bc11-a72b89a274d2`, no secrets |
| Remote D1 `fivemdepot-dev` | Still at 0003, the same 17 migrations pending |
| Git | No commit or push. `develop` remains `0441166` and `main` `5427eab` on GitHub |

The five intermediate versions stay in Cloudflare's history. **Do not roll back to `9da7bd26`, `5c7d04b3`, `ed2a2bab`, `4bd4390b` or `b33083ef`**, because each one still binds an accidental secret. Use `317459ca` if a rollback is needed.

**Prevention.** On the owner's machine, `.claude/settings.local.json` and its hook deny agent commands that write to Cloudflare or GitHub, including ones nested in other text. Documentation is edited with file tools, not shell strings. The guard is a safety net and does not cover commands the owner runs or other tools such as Codex.

## Protected deployment of 286732e

13 December 2026 UTC. **Deployment and anonymous protection passed. Authenticated checks on this version are pending.** [Application commit](https://github.com/Mr-Dx-DEV/FiveMDepot/commit/286732e8a911b7cff5a256d11784141a51c6cee4) in develop passed [push CI](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49143192696) with 232 tests in 17 files and [PR CI](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49143197506). The checkout was clean and matched the remote tip before upload.

| Evidence | Result |
|---|---|
| Target | Existing [fivemdepot-preview](https://fivemdepot-preview.taneon88.workers.dev/) at 100% on `317459ca-3207-4e45-9d0b-c43e125b2875`. Wrangler output matched active deployment and version metadata. |
| Rollback | Prior version `9a9f1b2a-98bd-46bb-b30d-eac236dbd75e` verified at 100% before upload. No rollback needed. See [Worker rollback guidance](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/). |
| Isolation | Before and after, named workers.dev enabled, version URLs disabled, no preview custom domain, development D1 UUID matched the binding below. ASSETS, version metadata and preview variables verified. No schema, seed, Access or credential changes. |
| Assets | Preview build and independent verification passed for 74 files including two controls. Wrangler uploaded 18 changed assets and reused 54. Version metadata confirms ASSETS. Individual authenticated HTTP response bytes remain unchecked on this version. |
| Preview protection | Eight anonymous first responses before and eight after were 302 to Access without an application request ID. Tested health, store, all-products API, home, product guide, packs, home JS and pricing. No redirect followed. |
| Production | Same deployment ID and version `06d22f52-572c-4eb1-bc11-a72b89a274d2` before and after. Apex and default Worker roots both returned Access 302 after upload. No policy inventory repeated. |
| Local regressions | 96 targeted tests passed. Follow-up checks included 52 tests after fragment navigation fixes, overlapping the first set. TypeScript, lint, asset controls and preview dry run passed. |
| Local Chrome | 21 checks across home, store, Scripts, packs, docs index, product guide and pricing at 390, 768 and 1440 pixels. No overflow, broken images, page exceptions or failed local responses observed. Four additional mobile and desktop checks confirmed pack and keyboard skip links stayed on the page. |

Use the [owner Chrome checklist](PHASE3_SIGNOFF_REPORT.md#owner-chrome-checklist). All earlier authenticated HTTP, performance, browser and D1 results below remain tied to their original checkpoints.

## Earlier authenticated checkpoint

13 December 2026 · **Authenticated synthetic catalogue passed on version `9a9f1b2a-98bd-46bb-b30d-eac236dbd75e`.** See [browser and performance results](PREVIEW_BROWSER_TEST_REPORT.md#hosted-browser-and-lighthouse) and [phase decision](PHASE3_SIGNOFF_REPORT.md).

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

All 28 IDs and slugs were distinct. The visibility predicate selected 25 published synthetic products, excluding two drafts and one archived product. No verified production products, duplicates or orphan links found. Settings, activity and webhook tables had zero rows and no additional application tables were found. No customer or production records identified in this scope. The [later hosted checks](#authenticated-application-results) verified catalogue visibility. Human session expiry and alternate-identity denial remain open.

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

## Dashboard Service Auth check

13 December 2026. The owner reported attaching **FiveMDepot Preview QA** only to the named preview Worker and retaining the shared Owner Access rule. The reported Dashboard lifetime was **one year**. The approved testing window was one hour. The owner subsequently confirmed removal. See [cleanup evidence](#post-qa-cleanup).

The first service request reached an Access denial page (403 at 13:26:58 UTC). The owner identified an unsaved application attachment and saved it. At 13:30 UTC, anonymous GETs to `/api/health`, `/store` and `/api/v2/catalogue/categories/all` returned 302 to Access without an application request ID. Authenticated health then returned 200, status OK, environment preview and the expected deployment ID. Health confirmed the same version at 13:34:30 UTC. Credential headers went only to the exact named HTTPS preview origin, with automatic redirects disabled. Scope elsewhere relies on the owner's Dashboard confirmation. No production request used this credential.

## Post-QA cleanup

The owner confirmed deletion of the temporary Cloudflare token and dedicated policy, removal of its attachment and restoration of only **FiveMDepot Owner Access** on the named preview. The exact Windows generic credential remained after Dashboard cleanup. With owner approval it was deleted and a second exact-target lookup confirmed absence. The separate provisioning entry was untouched.

| Anonymous GET after cleanup | Observed first response |
|---|---|
| Named preview `/api/health`, `/store`, `/api/v2/catalogue/categories/all` | 3/3 HTTP 302 to Cloudflare Access |
| Production apex and default production Worker, each at `/` | 2/2 HTTP 302 to Cloudflare Access |

No redirect was followed and no application request ID appeared. These samples confirm anonymous enforcement. The [earlier policy inventory](PREVIEW_SECURITY_REPORT.md#verified-account-inventory) predates temporary QA. No further management API attempt was made. The remote deletions and restored policy membership rely on owner confirmation. Production policy configuration was not independently compared after cleanup.

## Authenticated application results

The [HTTP runner](../../scripts/qa-preview.mjs) passed **32/32 checks**. Supplemental reads compared the deployed API to the reviewed fixture using the earlier six-table D1 comparison. These observations apply to the synthetic preview only.

| Area | Result |
|---|---|
| Catalogue | All 25 published cards and 25 details matched the expected identifiers, slugs, titles, currency, amounts and cents, type, version, featured flag and publication date. Detail features and compatibility matched. Related products were public and excluded the current product. |
| Navigation | Scripts 24, Jobs 2, server packs 1, free assets 1 and Coming Soon 0. Home returned two featured items, the expected free item and pack. Pack totals showed two resources. |
| Listing | Pages contained 24 and one distinct product. All 25 positions matched each of featured, newest, popular, price ascending, price descending and rating fallback. QBCore or ESX returned three, QBCore and Job one, ESX and Server Pack zero. Ferry search and the exact 19.99 price range returned one. |
| Failure paths | Invalid pagination returned 422 and OPTIONS returned 405. Draft, archived, unverified and unknown slugs returned 404 on API and page routes. Both held-back WebPs, SQL, configuration PHP and the environment file returned 404. The legacy store API returned 503. |
| Redirects | Product, category, shop with retained search, sitemap.php and both free-assets variants returned first-hop 301s to their expected preview targets. Dashboard returned 302 to the buyer dashboard. |
| Headers | Sampled admin, dashboard, JS, CSS, health, legacy API, robots, sitemap and excluded paths all supplied noindex and nosniff. Four versioned static assets carried the seven-day cache rule. |
| SEO | Store pages 1 and 2, Jobs and Ferry had a single title and description, expected preview canonical and Open Graph URLs, JSON-LD and preview breadcrumbs. Collection counts were 24, 1 and 2. Ferry identified the product SKU. No invented offer, seller or review fields appeared. The sitemap contained all 25 expected product URLs, with no observed hidden, admin, dashboard or production entries. |

The deployed `js/store.js`, `js/category.js`, `css/store.css` and `css/design-system.css` matched the files in `8c90f46` after line-ending normalization. Each differed from `9576608`. The [new deployment](#protected-deployment-of-286732e) includes those fixes. Authenticated verification remains pending.

## Approved machine QA attempt

**Replacement credential, 13:01 UTC.** The Windows entry had been updated at 12:59 UTC. Cloudflare verified the replacement as active. Wrangler matched the named preview and production Worker IDs within the same account. The replacement credential received **403 / 10000** on each of the three account-level reads (Access applications, reusable policies and service tokens). Its effective account grants could not be established. The earlier 401 results below apply to the previous credential. Provisioning stopped before any write. The owner later used the [Dashboard procedure](MANUAL_SETUP.md#dashboard-fallback-for-preview-qa).

No QA token or attachment was created by the runner. Production and Owner Access received no writes. The automated attempt stopped before the later [Dashboard run](#dashboard-service-auth-check).

13 December 2026, 12:45–12:51 UTC. The named Windows credential passed Cloudflare user-token verification. Wrangler resolved the Worker mapping. The management credential returned HTTP 401 with Cloudflare code 10000 on the owning account's Access applications, policies and service-token list endpoints. Reloading the credential after the reported update gave the same result. A second HTTPS client also received 200 for token verification and 401 for Access applications. The verification response omitted expiry. Wrangler lacked permission to inspect the management token's scope. The exact cause of the authorization failure is unresolved.

Provisioning stopped before the first write. Neither management attempt created resources or changed production or the owner policy.

At 12:46 UTC the six preview D1 tables again matched all 78 expected rows, excluding generated creation and update timestamps. The three unauthenticated GETs to `/api/health`, `/store` and `/api/v2/catalogue/categories/all` returned first-response 302 Access redirects without an application request ID. No redirects were followed.

## Local runner validation

Local simulations exercised cleanup after token issuance, policy creation, attachment, health and browser failures, plus successful completion. Each simulation ended with only the original owner attachment and no temporary resources. Offline transport checks rejected six disallowed URL variants and POST, stripped cookies and Access headers from browser responses and stopped on an external redirect. These checks used synthetic credentials.

The HTTP runner passed three network-free checks using synthetic credentials. A redirect to another origin, a challenge response and a mismatched deployment version each stopped the run after one request. Diagnostic output contained neither credential field value. A separate local run intercepted all 32 runner requests and exercised the local Worker and preview seed with simulated version and origin metadata. Typecheck, lint and 44 targeted regression tests passed after the storefront changes. The previous full baseline was 227 tests.

The owner confirmed regular Chrome sign-in. [CI for 9576608](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49113553521) passed all 227 tests. The original authenticated QA checkpoint predates that commit.

# KM02E.1 · Local catalogue, resource selection and feedback

19 December 2026 · **Owner review pending. Live Tebex completeness unverified.** [Open the private dashboard](http://127.0.0.1:8834/) · [Master task board](TASK_TRACKER.md) · [Preserved KM02E gallery](http://127.0.0.1:8824/)

## Review links

| Deliverable | Open locally | Evidence status |
| --- | --- | --- |
| Recorded Tebex inventory | [29 packages](http://127.0.0.1:8834/#inventory) · [Example product](http://127.0.0.1:8834/#product/7147700) | Imported locally, unavailable |
| Existing vs discovered | [Printable live comparison workspace](http://127.0.0.1:8834/#reconcile) · [Private 29-row ledger](../../.wrangler/km02e1/inventory.md) | Current Headless and Creator columns await evidence |
| Incomplete information | [Gaps and exceptions](http://127.0.0.1:8834/#missing) | 10 specific issue notes plus common gaps |
| Product presentation | [Gallery](http://127.0.0.1:8834/#products) · [Private marketplace](http://127.0.0.1:8833/store/store) | Collection artwork only for held listings |
| Repository decisions | [Full selection gallery](http://127.0.0.1:8834/#github) | 91 repositories, including 89 beyond the two pins |
| Approved placements | [Source and placement links](http://127.0.0.1:8834/#free) | Two pinned free resources |
| Synthetic feedback | [Agency](http://127.0.0.1:8834/#reviews/agency) · [Store](http://127.0.0.1:8834/#reviews/store) · [Docs](http://127.0.0.1:8834/#reviews/docs) · [Support](http://127.0.0.1:8834/#reviews/support) | Private, session-only simulation |
| Local administration | [Product decisions](http://127.0.0.1:8834/#manage) · [Audit trail](http://127.0.0.1:8834/#audit) | Local D1 only |
| Refresh and tests | [Refresh controls and results](http://127.0.0.1:8834/#sync) | Simulated provider and local workerd verified |
| Licensing | [Open a package checklist](http://127.0.0.1:8834/#product/7147812) | Seven checks before local review |
| Remaining actions | [Owner checklist and KM02E.2](http://127.0.0.1:8834/#next) | Pending |

**Closed local applications** · [Agency](http://127.0.0.1:8832/agency/) · [Store](http://127.0.0.1:8832/store/) · [Docs](http://127.0.0.1:8832/docs/) · [Support](http://127.0.0.1:8832/support/). **Private tools** · [Bundle Studio](http://127.0.0.1:8833/store/#bundle) · [Compare](http://127.0.0.1:8833/store/#compare) · [World Explorer](http://127.0.0.1:8833/store/#maps).

These URLs are loopback-only. The management application is a local process for a trusted workstation. Other local processes on the same machine may access the loopback services. Keep the evidence, private D1 directory and dashboard off shared hosts, tunnels, release bundles and remote services. The dashboard checks Host, origin, same-origin fetch metadata, a per-process nonce, input shape and size. It has no public route, server credential output, payment action or publication endpoint.

## Reconciliation findings

The [preserved observation](../../storefront-local/inventory.json) is dated 18 December. Seven local historical copies had the same SHA-256. The other two files named inventory.json were file manifests. The public store, scripts category and a known detail page returned HTTP 403 challenges during the new Chrome inspection. No authorized live Headless identifier or sanitized Creator export was available. No challenge was bypassed. No new ID could be established. The current difference, complete active count, subcategory tree, hidden count and disabled count are unknown.

The observation contains 29 Scripts, zero Props, zero Vehicles and zero Maps. All 29 recorded amounts are USD. All assignments, cents and package destinations passed the [existing tuple check](../../apps/catalogue-review.mjs). There are 79 external image references, 26 seller framework claims and three missing framework fields. Each ledger row links to its details, recorded description and media references. Every row requires current visibility, approved media, dependency and installation details, confirmed base and total, discount, subscription, Cfx.re mapping, licence and delivery evidence. Two explicit correction cases involve the ShieldX and DumpShield listings. The roulette listing remains excluded pending legal, platform and provider review. Server eligibility cannot be inferred from catalogue presence.

The new store presentation extends the existing KM02E library, comparison, detail, support and related links. Unapproved covers, video, installation instructions, releases, performance claims and real ratings remain absent or explicitly unavailable. Selecting a proposed cover or category records a local proposal and resets the local review outcome. No provider data changes. The [existing routing rules](KWELQ_PAYMENT_ROUTING.md) still designate Tebex for these 29 packages and applicable platform-restricted products. Stripe remains planned for eligible offerings. No checkout applies to free resources. MP34B stays on **HOLD**.

## Read-only synchronization

[Worker module](../../kwelq-desk/sync.ts) · [Local data adapter](../../kwelq-desk/db.mjs) · [Isolated D1 schema](../../kwelq-desk/migrations/0001_local.sql). The adapter follows the [official Headless endpoints](https://docs.tebex.io/developers/headless-api/endpoints) and [authorization guidance](https://docs.tebex.io/developers/headless-api/authorization). It uses only GET on the account categories with `includePackages=1` and on packages. No identity, baskets, private-key endpoints, customers, payments or delivery requests. The server reads `TEBEX_PUBLIC_TOKEN` from its process environment. The URL and identifier are never returned to the browser or persisted in the audit.

- Recorded, simulated, Headless and Creator snapshots have separate keys. Numeric IDs are normalized as strings. Category parents, membership, metadata, currency and normalized decimal strings are compared independently of the frozen integer-cent observations. Exact duplicates collapse. Conflicting duplicates, missing or cyclic parents, inconsistent package references, malformed or empty feeds, recognized partial responses and oversized inputs hold the refresh.
- Only changed rows are written. A version check inside a [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/) prevents partial replacement on a competing refresh. Disappeared rows keep their payload and receive `missing-review`. A changed fingerprint invalidates earlier decisions. New rows are private and pending. Audit entries record dry-run differences, successful changes, failures and review decisions. A dry run leaves catalogue rows untouched. Rate-limit cooldowns and audit entries can still be recorded.
- The client disables redirect following, caps responses at 4 MB each, bounds attempts to three, uses timeouts and backoff, respects Retry-After and persists extended cooldowns. Last-good rows remain readable after failures. Test the actual provider schema and account coverage before relying on automated updates. Large or paginated snapshots need separate staging and pagination work before use.
- To simulate changes, select **Synthetic sync lab**, apply **Initial sample**, then dry-run **Price change + new + missing**. The rows are isolated. Headless and Creator refresh controls stay unavailable without their inputs. The [scheduled handler](https://developers.cloudflare.com/workers/runtime-apis/handlers/scheduled/) requires an explicit matching `REFRESH_CRON` and store identifier. The default is dry run. `SYNC_MODE=local-apply` writes only to the bound test database in this design. No remote binding, trigger or deployment was added.
- Local tests do not establish operational production readiness. Before any later activation, independently validate the live schema, pagination behavior, rate limits, currency policy, D1 capacity, audit retention, secure operator authentication, alerting and rollback. Bind only a separately reviewed environment after authorization.

## GitHub and free resources

The GitHub connector returned an empty owner result. Read-only GitHub CLI calls confirmed the signed-in owner and paginated the profile and owner repository lists. Their union contained 72 public and 19 private repositories, including 27 forks. Metadata inspection included release lists, licence declarations, root manifests, selected image directories, upstream metadata and README keywords where available. There were 53 README files, 34 repositories with media references, and 69 without a clear SPDX declaration. Four rows had empty, disabled or upstream-access limitations. Each remains in the selection gallery. No repository was cloned or executed. No linked third-party media was republished. Candidate groupings are recommendations and README terms are leads, not proof of compatibility. Manual release, security, attribution and rights checks are pending for additional candidates. No extra repository was selected for publication.

Approved source links remain [Employment v1.2.0](https://github.com/Mr-Dx-DEV/Employment-LB-Phone/releases/tag/v1.2.0) at `6bad454b56787e3a7cb0c37bb2511e372865824f` under MIT and [Devyn Backitems](https://github.com/Mr-Dx-DEV/devyn-backitems/tree/a48684effb24ed54a5f25ada8217fc5ae75e2721) at `a48684effb24ed54a5f25ada8217fc5ae75e2721` under GPL-3.0, credited to [devin-monro](https://github.com/devin-monro/devyn-backitems). Both revisions resolved on GitHub. The [shared collection](../../kwelq-desk/collection.js) adds source references to portfolio, script, guide and troubleshooting placements over the existing homepage, catalogue, game, free, detail and related placements.

## Feedback boundaries

The [review lab](../../kwelq-desk/reviews.js) generates exactly 1,247 agency, 1,583 store, 1,086 documentation and 1,329 support examples at initialization. It uses fictional test identities, generated initials and isolated receipt simulations. The three lanes support alternating motion, hover and focus pause, a pause button, arrow keys, native touch scrolling, reduced motion and offscreen suspension. Select a card to inspect or report it. Search, filter, sort, paginate, submit and moderate inside this session. Reload discards local review changes. No customer information was accessed.

The [offline import validator](../../kwelq-desk/import.ts) accepts only owner-authorized scored records with consent, opaque authority and source references, an attribution ID, a subject, a UTC timestamp and a score of 1–5. It rejects unexpected fields, duplicates, unconsented records and marked simulation content. Validate a sanitized copy with `stageHistory`. Review the source and consent offline, preserve the originals privately, then authorize the exact record tuple separately. `publicFeedback` uses only exact authorized records. Settled association must match the review ID, author and subject. No public import route, database or public customer statistics are enabled. Historical feedback without a genuine score must stay outside rating aggregates. Live use also needs authentication, durable abuse handling, revocation, retention and indexed server pagination.

## Verification and recovery

- [20 local checks](../../.wrangler/km02e1/test.log) passed, including workerd with an intercepted GET-only scheduled refresh, local D1, concurrent writes, dry runs, retries, stale decisions, secret-free fixtures, private exclusion and closed preview denial. No network calls reached a real provider during these tests. The five existing closed checks made zero outbound requests.
- [Regression](../../.wrangler/km02e1/regression.log) passed 1,332 tests across 109 files plus the identity and commerce labs. Seven known `broken.inputGateBroken` messages were logged without test failures. [Focused tests](../../.wrangler/km02e1/focused.log) passed 25/25. TypeScript and ESLint passed for the new module.
- [Chrome journeys](../../.wrangler/km02e1/browser.json) exercised the 61 closed routes and 29 held product details on desktop and emulated mobile. Checks included counts, filtering, keyboard dialogs, hover pause, reporting, review queue approval, search, pagination and simulated synchronization. Seven representative dashboard axe scans returned no violations. [Width checks](../../.wrangler/km02e1/widths.json) covered 16 views across 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920 and 2560 px, including a touch swipe. No page-width overflow or console errors remained. These local checks do not certify accessibility or performance on physical devices.
- [KM02E](KWELQ_KM02E.md), [KM02D](KWELQ_KM02D.md), [KM03](KWELQ_KM03_LOCAL.md) and the MP34B attestation verified. No history, legacy sources, CI controls or remote state changed. No commit, push, PR operation, deployment or live provider activation was performed.

From the repository root use Node 22.24.0 with the existing dependencies. If stopped, run `node kwelq-desk/server.mjs`. The operator application requires the restricted metadata snapshot in `.wrangler/km02e1/`. Keep that directory private. To rerun isolated tests use `node kwelq-desk/verify.mjs`. Reproduce browser checks separately against running loopback previews. Test writes in the sync lab affect only its simulated scope. Preserve the source and evidence archives before refreshing.

| Target | SHA-256 of KM02E.1 sha256.json |
| --- | --- |
| agency | `ac3b7fcfac907aded62396bedcb9d6d0922bbb13e63360eb2fcf8acea9751ae5` |
| docs | `ed900c8e21601a551f5b80ce97066008391656d92b3454d46dca8870f2fea06e` |
| support | `b20524694d4202b68a440c99078345af7f20a0ca5d9fdabb5d8c2bf6df3c41de` |
| store | `9451b0b955cae43259456f078c5cb0f4bccc8fbda38d383269a2030e5c7bb100` |
| preview | `6849a49190efd4546d4b3d18a649a083571749f3b396c50fc959d22b93ef15f6` |

## Minimum owner inputs

1. For current public discovery configure the N3X webstore identifier in the local server environment only. For full coverage provide a sanitized, dated Creator export of all categories and packages, including hidden and disabled rows. An export alone can start manual comparison. No credentials, private keys, order history, customer records or payment records should be shared. See the [local adapter format](../../kwelq-desk/README.md).
2. Review the [repository gallery](http://127.0.0.1:8834/#github). Shortlist only desired additional repositories and identify releases to review. Confirm authority, licence obligations, screenshots and usage evidence for selected assets. A shortlist is a review request only.
3. Review the [synthetic lab](http://127.0.0.1:8834/#reviews/store). Keep historic feedback private until a separate authorized consent and provenance review.

## KM02E.2 assignment

Run read-only Headless and sanitized Creator dry runs. Compare both sources with the ledger by package ID, reconcile category parents, prices, hidden entries, newly discovered IDs, missing rows and fulfilment evidence. Hold discrepancies, inspect shortlisted repository revisions, verify media rights and compare an isolated rebuild. Return a new dated discrepancy report and visual candidate for owner review. After explicit acceptance, return to KM03 local packaging with a new restricted manifest and independent KM04/K10 review. K02–K05, K11 and K12 gates remain in the [existing owner checklist](KWELQ_OWNER.md). No remote action is implied.

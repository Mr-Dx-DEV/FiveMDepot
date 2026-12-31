# N3X — A Kwelq Brand

19 December 2026 · [Kwelq foundation](../docs/project/KWELQ_FOUNDATION.md). Keep [the store plan](../apps/store/app.json) alongside this source when testing an isolated copy. The archived FiveMDepot preview remains historical evidence and must not be deployed.

**Local preview ready. Sales and publication remain closed.** See the [single launch checklist and private policy drafts](../docs/project/STOREFRONT_LAUNCH.md).

The existing public pages rely on shared cart and account JavaScript and a catalogue API. The normal root build also copies legacy admin, buyer and checkout assets. Switching off the payment flag alone would leave those files in the release. This separate entry uses the existing Hono runtime, original brand mark, design system, credited category photos, guide paths and pure SEO helpers. It never mounts the application router. It requires no identity or commerce service, migration, register, secrets, outbound Worker request or scheduled process.

## Run from the project root

Use the installed dependencies and Node 22.24.0 or newer. To browse the [N3X inventory](inventory.json) locally, run the following command and open [the catalogue](http://127.0.0.1:8796/store). Stop with Ctrl+C. Omit `--review` for the closed storefront with the two free links and zero paid products.

```text
node --experimental-strip-types storefront-local/scripts/local.mjs --review
```

```text
node node_modules/typescript/bin/tsc -p storefront-local
node node_modules/eslint/bin/eslint.js storefront-local
node --experimental-strip-types --test apps/hosts.test.mjs storefront-local/scripts/test.mjs
node storefront-local/scripts/browser.mjs
node --experimental-strip-types storefront-local/scripts/browser.mjs --review
```

The test harness bundles the local entry in memory and serves exactly the resources in [its asset policy](scripts/asset-policy.mjs). The original policy remains unchanged. There is no deployment command, Wrangler configuration or root build change here. The browser test uses a new disposable profile and blocks external traffic.

## Updating the N3X inventory

1. Open [N3X](https://n3x.tebex.io/) signed out. Follow each category, every page and every distinct package link. Compare against the owner's dashboard list privately. Record public facts only. Never copy a dashboard export, cookies, login links, customer data, private package details or raw HTML here.
2. Edit [inventory.json](inventory.json). Keep one row per numeric package ID in its primary category. Update an existing row in place or copy a row for a new ID and replace every field. Use the full page title, exact observed URL, concise factual summary, integer cents and displayed currency, package-specific compatibility and accessible image URLs (cover first, then unique previews). Preserve the original category URL. Use null for unknown facts and [] for missing images. Describe conflicts in `issue`. Leave rights pending. Never infer support from a category banner. Record the observation date after a full refresh.
3. Keep confirmed empty categories. For a new category, add its name, source and route key to the inventory and corresponding section, reviewed tile and route test. Keep existing route keys stable. Reconcile removed items privately and exclude them from the next snapshot. Treat failed requests as incomplete verification. For a changed or withdrawn live item follow the [stop-sale procedure](../docs/project/STOREFRONT_LAUNCH.md#one-ordered-owner-checklist).
4. Run the checks above, compare category counts, search by ID or framework and open changed records in review mode. The validator rejects ambiguous IDs, unsafe destinations and unexpected fields. A new media host or nonnumeric destination needs separate review. No sync service or provider keys are involved. The regression test pins the sorted package ID, cents and currency list by SHA-256. If the owner adds or removes packages or approves a price change, compare the full diff with Tebex before updating the expected count and checksum in scripts/test.mjs. Never update the expected digest to clear an unexplained failure.
5. Only the [owner checklist](../docs/project/STOREFRONT_LAUNCH.md) can lead to a separate release review. Keep all unverified records out of `listings`. Recheck evidence for every change. A data edit cannot turn on a package.

## Owner selection of free resources

Only the owner selects additions. There is no automatic GitHub feed. Check public access while signed out, the specific revision, upstream credits, licence and asset scope, dependencies, security and any official release digest. Record the decision in the [launch plan](../docs/project/STOREFRONT_LAUNCH.md#free-resource-decisions). Hold ambiguous or private items.

For each selected entry update [free.ts](free.ts), the exact GitHub links, expected paths and count in scripts/test.mjs and the browser checks. Keep a stable slug, reviewed commit, author, licence, setup requirements and testing caveats. Include the upstream repository for forks. A release tag is optional. Never use an unverified download or a moving latest link. Remove withdrawn entries and recheck sitemap, navigation and search. Run both modes before separate release review.

## What can be reviewed

- Seven routes retain the original sections and add Props with the credited city photo. Only Scripts, Props, Vehicles and Maps were observed on N3X. Maps uses the existing `/c/mlos-maps` path. The other three sections remain FiveMDepot navigation only.
- The loopback review shows unavailable details, prices, image counts and issues. External image and package URLs stay in the inventory. No draft enters the sitemap. The default entry receives no inventory and [the release record](catalogue.ts) stays empty. Synthetic approved links run in memory only.
- Links go only to selected GitHub source, licence, release and credit pages or Tebex support. A separately approved paid record requires a matching numeric package URL, USD cents, compatibility and review evidence. No embedded checkout, tracking or payment state. Services and contact remain informational until an approved monitored channel is supplied.
- Canonical URLs use https://store.kwelq.com in both local modes. The preview always denies indexing. Unapproved policy pages and unknown products return 404. The known legacy guide, category, product, support and sitemap aliases redirect internally. The retired account, cart, download, PHP application and administrative paths remain unavailable. No automatic production mode.

## N3X verification on 18 December 2026

The public [Scripts](https://n3x.tebex.io/category/scripts) category supplied 29 distinct IDs. All 29 detail URLs and USD prices matched the cards. 79 distinct image URLs loaded. [Props](https://n3x.tebex.io/category/props), [Vehicles](https://n3x.tebex.io/category/fivem-ready-vehicles) and [Maps](https://n3x.tebex.io/category/maps) each explicitly showed no packages. No further public categories or pagination were visible. Package behaviour, dashboard completeness and distribution rights remain unverified.

Focused Node 26.13.0 checks passed strict typecheck, ESLint and 12/12 groups covering 24 default pages, 22 sitemap entries, the same 12 assets, free attribution and links, all private paid product pages, price integrity, filtering and isolation. Chrome 159 passed both modes at 320, 390 and 1440 px. Screenshots are in .wrangler/storefront/qa-QGJFQy and qa-3uQRGR. No new full regression or hosted test.

## Earlier isolated baseline on 18 December 2026

| Check | Observed result |
| --- | --- |
| Strict typecheck and ESLint | Passed |
| Local workerd and validation tests | 8/8 groups passed, including 20 HTML paths, 12 allowed assets, 18 sitemap entries, internal redirects, query escaping, denied paths and methods, link tampering and an in-memory synthetic product |
| Chrome 159 | Home, store, category, guide and contact fit 320, 390 and 1440 px. Skip link, keyboard search, image loading, browser storage, network and console checks passed |
| Independence | Repeated storefront tests, strict typecheck, lint and Chrome with only selected dependencies and assets from authentication base `dc6c14d`. No custom commerce source or database in that export |
| Repository regression | Default Windows `npm run check` passed 1,332/1,332 and both browser labs in a separate export of the frozen MP34A tree with this local option present. The standalone tests above are separate. The [MP34B HOLD](../docs/project/MP34B_ACCEPTANCE.md) still applies |
| Preservation | Original tree `5f2b2331914f4c2f5cdc4449aaf7f216ac115594` and sealed review evidence rechecked with the existing attestation. No changes to application source, migrations, deployment settings or live systems |

Local evidence is under `.wrangler/storefront/` in `verified-tests.log`, `verified-browser.log`, `base-tests.log`, `base-browser2.log`, `regression.log` and `regression.exit`. Chrome screenshots are under `qa-jAoS8d/`. Earlier harness runs are excluded. No live store, product, ownership, payment, legal, hosted or physical-device verification is claimed.

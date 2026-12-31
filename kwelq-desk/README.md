# KM02E.1 · Local operator workspace

Read the [handoff](../docs/project/KWELQ_KM02E1.md) first. The source is split between the closed [collection build](build.mjs), [sync module](sync.ts), local [dashboard server](server.mjs) and [synthetic feedback demo](reviews.js). Only the reviewed collection and its stylesheet extend site assets. Preserve the entire repository base and keep the restricted owner metadata outside release inputs.

## Start and verify

From the project root on Node 22.24.0, start the three loopback services together using `node kwelq-desk/server.mjs`. The current snapshot and isolated local D1 live under `.wrangler/km02e1/`. No setup is required for the historical and synthetic views. Open [the dashboard](http://127.0.0.1:8834/). Keep the local machine and browser profile private.

- `node node_modules/typescript/bin/tsc -p kwelq-desk` and `node node_modules/eslint/bin/eslint.js kwelq-desk` check the new module.
- `node kwelq-desk/verify.mjs` creates disposable databases and isolated closed builds. It replaces the latest test summary. Preserve the frozen evidence first. The scheduled test intercepts both requests in Miniflare.
- The [GitHub reader](repositories.mjs) and [media indexer](media.mjs) use read-only owner-scoped CLI access. Their snapshot files are write-once. For a future refresh use a fresh private evidence directory and carry over changes only after review. Only direct links to source files are provided. Private repository names stay outside the public applications.

## Catalogue inputs

**For a public Headless check**, set `TEBEX_PUBLIC_TOKEN` only in the local server's process environment using a trusted local credential tool. Do not enter the value in a prompt, query string, file in source control or dashboard. Restart the local process to inherit the setting. Select **Tebex Headless → Dry run**. The adapter accepts no other credentials. Confirm account ownership and the corresponding store before enabling this input.

**For complete creator evidence**, supply the catalogue-only export to the owner-controlled local workspace. A raw export may require normalization. Do not include customer information, transactions, webhooks, authorization headers, staff details, private links, secrets or payment records. Convert the reviewed catalogue-only fields to UTF-8 JSON at `.wrangler/km02e1/creator.json` outside tracked source. It is parsed only on an explicit Creator run. A missing attribute stays unknown. Do not guess a price, subscription, eligibility or discount.

| Input | Requirement |
| --- | --- |
| Root | Object with `store` equal to `n3x.tebex.io`, `captured` as an ISO UTC timestamp, `categories` array and `packages` array. |
| Category | Positive numeric `id`, `name`, optional `slug` and `parent` object containing the actual parent ID. Supply all parents. Optional `packages` entries carry an `id`. A nested `children` or `subcategories` array is accepted. |
| Package | Positive numeric `id`, `name`, three-letter uppercase `currency`, decimal `base_price` and `total_price` in major units, `category` object containing its ID and a required `evidence` object. Provide actual decimal strings for exact amounts. Keep zero values explicit. |
| Additional fields | `description`, `image`, `media` with type and url or src, `type`, `sales_tax`, numeric `discount`, `recurring`, `period`, `period_frequency`, `hidden`, `disabled` and dependency IDs where available. Media URLs must be HTTPS without credentials, queries or fragments. |
| Evidence | `availability` is active, hidden, disabled or unknown. `delivery` is eligible, ineligible or unknown. `dependencies` is an array of documented names. Empty means no confirmed list. Optional `framework`, `cfx_asset`, `subscription`, `discount`, `video`, `installation` and `licence_reference` carry reviewed evidence only. |

Each complete snapshot must have coherent category and package membership. Preserve any incomplete rows in the original private export and report them before importing. A malformed feed is held intact for review without replacing the earlier good snapshot. The normalized view retains allowlisted catalogue fields. Keep the original dated export for all other evidence.

Use **Creator evidence → Dry run** to inspect incoming rows, then **Refresh local snapshot** to apply to that source alone. The [comparison](http://127.0.0.1:8834/#reconcile) shows the union of recorded and imported IDs. Review every price difference and missing row, including any previous records which lose visibility. Category and product decisions are tied to the exact record version. No local status can publish or enable checkout.

## Historical feedback

The [validator](import.ts) has no network route. In a separately authorized private workflow, use a sanitized array of consented scored entries. Allow only `id`, `subject`, `source`, `consentRef`, `authorityRef`, `author`, `submitted`, `score`, `text`, `consent` and `origin`. Subject is agency, store, docs or support, optionally followed by a slash and a verified lowercase product or article slug. Use opaque identifiers and keep the identity mapping off the review platform. Set `origin` to `owner-authorized` only after verifying permission. Consent must be true. The validator requires 20–800 characters of plain text and a real integer rating between one and five.

Call `stageHistory` offline. Independently review the staged text and rights. The exact approval tuple for `publicFeedback` is the JSON encoding of the ordered array of ID, subject, source, pseudonymous author, consent reference, authority reference, submitted milliseconds, score and text. Maintain authorizations in a trusted separate store. A corrected entry requires a new authorization. Remove authorization on withdrawal. A separate trusted verifier must associate a settled receipt with the exact author, subject and review before any verified label. Never derive evidence from a browser flag. Current site builds supply no approved records.

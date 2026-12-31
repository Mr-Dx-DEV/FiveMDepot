# KM02E.2 · Catalogue and owner review

19 December 2026 · Local candidate · Visual acceptance open · MP34B HOLD

[Inventory summary](http://127.0.0.1:8834/#summary) · [Workspace](http://127.0.0.1:8834/#work) · [New draft](http://127.0.0.1:8834/#edit/new) · [Visual acceptance](http://127.0.0.1:8834/#visual) · [Import](http://127.0.0.1:8834/#imports) · [Reconcile](http://127.0.0.1:8834/#reconcile) · [Sync](http://127.0.0.1:8834/#sync)

## Inventory at handoff

| Inventory | Count | Decision |
| --- | ---: | --- |
| Current public GitHub IDs | 72 | Fresh owner enumeration matched the signed-off selection file by ID, name, owner and public visibility. |
| Assigned | 60 | [29 Agency](http://127.0.0.1:8834/#github/Agency) and [31 N3X](http://127.0.0.1:8834/#github/N3X). |
| Pending | 1 | [superpowers](http://127.0.0.1:8834/#resource/1460777060) remains locked. |
| Retained | 61 | [All candidates](http://127.0.0.1:8834/#github) include the pending record. |
| Excluded | 30 | All 11 public exclusions and 19 previously inventoried private sources stay outside the candidate list. |
| Eligible resources | 2 | Existing free pins only. Employment v1.2.0 and Devyn Backitems retain their approved revisions and attribution. |
| Evidence or approval required | 59 | 58 other assigned sources and one pending. 43 have absent or unclassified licence labels. 21 server collections remain private. Groups overlap. |
| Paid inventory | 29 | Original IDs, USD cents, descriptions, categories, URLs, assignments and media references preserved. Zero live checkout paths enabled. |
| Missing media rights | 29 paid | 79 source image references. No authorized product-specific image galleries or gameplay clips supplied. 59 repository covers use original editorial illustrations. |
| Missing metadata | 29 paid | All require current visibility, fulfilment and rights evidence. Three also lack framework claims. [Field gaps](http://127.0.0.1:8834/#missing). |
| Total starting workspace | 90 | 61 retained GitHub records plus 29 Tebex records. The free pins are counted once. |

The [previous inspection](KWELQ_SELECTION.md) remains hash-verified. Its 653 sampled text files across 59 readable repositories include 54 README samples. The original inspection targeted fixed revisions. This pass revalidated public IDs and reused the pinned evidence. It did not redownload moving branches or establish ownership from the GitHub publisher alone. Food_Props still needs an accessible revision and CSE438-LAB needs reviewable topology notes. [Evidence register](http://127.0.0.1:8834/#register) · [13 key alerts](http://127.0.0.1:8834/#github/priority) · [Placement notes](http://127.0.0.1:8834/#github/flags). No values were tested or displayed.

## Minimum owner input for live reconciliation

The official [Tebex Headless catalogue endpoints](https://docs.tebex.io/developers/headless-api/endpoints) require the store identifier. The existing read-only connector returned `no-store-identifier` before network access. No Creator file or connected Tebex source was available. No storefront challenge was bypassed. A 403 stops the reader. Current total, hidden listings, prices, discounts, delivery and eligibility remain unverified.

1. Open the correct N3X store in Tebex Creator. Review all categories, subcategories, packages, disabled entries and hidden entries. Use a catalogue-only export if provided, or copy the catalogue fields to the [CSV template](http://127.0.0.1:8834/template.csv) or [JSON template](http://127.0.0.1:8834/template.json). Remove the example row. No passwords, private keys, tokens, orders, customers, transaction records or account exports.
2. Use UTF-8. JSON accepts an array with string values. CSV uses the template headings and standard quoting. Enter one UTC capture time in `captured` such as `2026-12-19T03:00:00Z`. Fill `category_id`, `category`, optional `parent_id`, `package_id`, `title`, `currency`, `base_price`, `total_price`, `availability` and `delivery`. Store IDs as digits and amounts as decimal strings with no currency sign. Use the actual base and displayed totals. Availability accepts `active`, `hidden`, `disabled` or `unknown`. Delivery accepts `eligible`, `ineligible` or `unknown`.
3. Use one package row per ID. Repeat the category ID and name across its packages. For empty categories and parents add a row with only the timestamp, category ID, name and optional parent. Use a vertical bar between dependency names. Supply framework, installation, description, Cfx asset, subscription, discount, licence reference and safe media URLs if available. Reference links do not confer display rights. The flat format accepts a single primary category, image and video per package. Preserve any additional references separately for review. Maximum 1.5 MB and 2,000 rows. Do not split a snapshot and apply fragments.
4. Select the sanitized file in [Import catalogue](http://127.0.0.1:8834/#imports) and choose **Preview import**. Compare new IDs, changes, currencies, prices and absences. Cancel partial or questionable input. **Save Creator snapshot locally** records only the reviewed observation. The preview confirmation is tied to the file and current snapshot version. Absent prior entries remain flagged. The historical 29 are immutable.
5. For a separate Headless cross-check, configure the store’s public identifier in the local server environment as `TEBEX_PUBLIC_TOKEN` and restart the local studio. Keep it out of chat and source. Select **Tebex Headless** in [Synchronization](http://127.0.0.1:8834/#sync), choose **Dry run** and inspect results before any local refresh. Creator-only evidence is still needed for non-public records. Leave schedules off.

## How to review

- [Agency](http://127.0.0.1:8832/agency/) · [Store](http://127.0.0.1:8832/store/) · [Documentation](http://127.0.0.1:8832/docs/) · [Support](http://127.0.0.1:8832/support/) · [Private marketplace](http://127.0.0.1:8833/store/) · [Operator console](http://127.0.0.1:8834/)
- Open a title in the workspace to preview its current local revision. Use **Edit** for title, description, source, compatibility, category, guide, release notes, visibility, feature and lifecycle controls. The [sample guide](http://127.0.0.1:8834/#guide/g-1495715048) illustrates the per-product documentation route. Incomplete packages display pending information. Setup text is guidance only. No new installation is certified.
- Create categories or remove unused local categories. Select products for atomic bulk changes. Archiving hides an item and clears its featured flag. Restore to Draft and unhide to return it. All featured items stay in the private workspace. [Audit history](http://127.0.0.1:8834/#audit) is distinct from upstream version claims.
- GitHub destination and source are fixed. The earlier N3X listing for [Devyn Backitems](http://127.0.0.1:8834/#resource/741899314) remains visible in the preserved baseline while the candidate is assigned to Agency. Confirm disposition before release. Additional products remain private. Stripe is planned only for eligible Agency offerings. Gaming eligibility needs separate review. Recorded packages stay with Tebex. GitHub references require no checkout.
- To test new rights-cleared media locally, put approved files in `.wrangler/km02e2/media/` and list the exact filenames in `approved.json` as a JSON string array. Use a unique stem containing only letters, digits, hyphens or underscores. JPG, PNG, WebP, MP4 and WebM up to 35 MB per file are accepted. Restart the studio. Select images in display order and choose a clip in the editor. This trusted local allowlist requires separate licence evidence. Do not add unreviewed uploads.
- [Review lab](http://127.0.0.1:8834/#reviews/agency) retains the 5,245 synthetic examples across the four sites. Public builds exclude demo data, studio assets, unpublished paid IDs and private GitHub metadata.

## Verification

The existing five build targets use the same approved content with a local CSS refinement for product summaries, mobile navigation, card wrapping and touch controls. [Fresh hashes](../../.wrangler/km02e2/outputs.json) are separate from the historical manifests. The [gallery](http://127.0.0.1:8834/#visual) includes desktop and mobile screenshots for 61 site routes, 29 paid pages and 61 repository profiles. Screens are first-viewport captures. Open their titles to inspect the live pages.

- `npm.cmd run check` exited 0, including typecheck, lint, JS syntax, build, 1,332 tests across 109 files, identity and commerce checks. Seven previously seen Miniflare `broken.inputGateBroken` messages occurred without failures. [Focused tests](../../.wrangler/km02e2/focused.log) passed 34/34 and [local integration checks](../../.wrangler/km02e2/results.json) passed 20/20.
- [Capture results](../../.wrangler/km02e2/screens.json) covered 302 desktop and mobile views. [Studio checks](../../.wrangler/km02e2/qa.json) covered 160 screen and width combinations from 320 to 2560 pixels plus 90 preview and 90 guide routes. No reported horizontal overflow or browser errors. Automated axe sampling covered 14 site and candidate states and 12 studio states, with additional summary checks. This is partial accessibility coverage.
- [Interactive tests](../../.wrangler/km02e2/journey.log) covered sorting, search, quick look, saved items, comparisons, bundles, maps, keyboard interaction and phone navigation at four widths. Particle and quick-preview checks ran at 1440 and 390 pixels. The synthetic wall, moderation, search and pagination passed. Disposable local D1 tests exercised imports, bulk actions, media, drafts and editing. [Video playback](../../.wrangler/km02e2/video.log) used an earlier Agency demonstration on isolated ports, with no product association or new media authorization.
- The selection, KM02D, KM02E, KM02E.1, KM03 and MP34B integrity checks passed. No production, preview deployment, provider, repository or infrastructure change was made.

## KM02F assignment

Use `node kwelq-final/server.mjs` from the root with the project Node 22 toolchain to restart only when ports 8832–8834 are free. This launcher uses the existing loopback studio database, adds two independent local tables and extends the sealed interface at build time. The old launcher is for historical recovery only. Treat `.wrangler/km02e2` as restricted. Keep original evidence intact.

Next, implement centralized administration locally behind role-based access and step-up checks. Integrate the existing catalogue, revisions, bulk operations, media rights and feedback moderation. Require audited, version-bound decisions, CSRF and origin tests, explicit rollback and failure-path coverage. Replace local media trust with per-product provenance checks before any hosted use. Keep remote bindings, publishing, checkout, review intake and customer records disconnected. Finalize the Creator comparison and resolve the earlier placement and credential findings separately. Obtain visual approval and a fresh independent K10 review before any infrastructure handoff. No approval is implied here.

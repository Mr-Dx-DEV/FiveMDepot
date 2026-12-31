# KM02F.1 · N3X Classic Motion

**Local candidate awaiting owner review.** Only block 01 of the owner's local sequence was undertaken. The [KM02F report](KWELQ_KM02F.md) and its candidate remain separate. No subsequent block has approval.

## Review

Open [N3X](http://127.0.0.1:8841/store/), [FiveM](http://127.0.0.1:8841/store/games/fivem), [catalogue](http://127.0.0.1:8841/store/store) or [free resources](http://127.0.0.1:8841/store/c/free-assets). The existing local path maps to the single store.kwelq.com storefront. [Agency](http://127.0.0.1:8841/agency/), [Docs](http://127.0.0.1:8841/docs/) and [Support](http://127.0.0.1:8841/support/) keep their original designs.

Sign in at [Administration](http://127.0.0.1:8840/) in Chrome. Select `E:\Project\FiveMDepot\.wrangler\km02f1\owner.key` in the file picker. The owner file is local, rotates on use and expires after 24 hours. Never share its contents. Use the same browser session for the following private links.

- [Before and after gallery](http://127.0.0.1:8840/#store/classic) includes the storefront and FiveM page at 1366 × 900 and 390 × 844. Select an image to open it at full size. The [15.7-second silent Chrome recording](http://127.0.0.1:8840/classic-review/motion.mp4) covers the particle field, pointer response, changes of artwork, inert terminal and discovery tabs.
- [Theme studio](http://127.0.0.1:8840/#store/themes) has a one-click **Restore KM02F** action. Refresh the store. **Use N3X Classic Motion** reapplies this candidate. Owners and scoped administrators can switch the preset. The older KM02E preset below it remains the separate base theme.
- [Games and hosting](http://127.0.0.1:8840/#store/games) has enable, disable and ordering controls. FiveM starts first. A game also needs an approved link to a verified revision before discovery. Hosting drafts are private. The [private bundle review](http://127.0.0.1:8833/store/#bundle) still requires the owner session.

## Source comparison and disposition

The original at `88f12316163e3f86896d7f3fb671022372cdb349` was inspected with read-only Git commands. The working tree contained 223 status entries at intake. The working index is a later migration shell. No reset, checkout, stash or legacy application execution was used.

| Evidence | Found | Decision |
| --- | --- | --- |
| `index.html` | Fallback photo and art layers, a store kicker, “Premium FiveM Resources”, subtitle and a single primary link. | Rebuilt a multi-game root with “Build your next game server.” FiveM has its own heading at its existing route. Only Browse resources is primary. |
| `js/home.js` | Admin-defined hero, terminal typing loop, features, showcase, trust, categories, featured, new, free, server pack, about, community, reviews and FAQ renderers. | Preserved the builder's discovery sequence. Replaced repeated rows with one tabbed grid. New releases filters for a tagged release, with no invented release date. Free sorts alphabetically. The terminal uses a newly written, non-executable Lua label example with one finite reveal and no simulated server output. No legacy scripts or claims transferred. |
| `css/hero.css` | Dotted grid, curved linework, offset split layout, white-to-grey metallic text, badges, terminal title bar, Discord card and feature grid. | Reimplemented dots, fine curves, headline gradient and crimson underline. The terminal has three indicators and numbered syntax-coloured lines. Promotional badges, presence counters and an unverified Discord invitation were omitted. |
| `css/modern.css` | Near-black #09090c, #f5f1f2 type, #db244d accent, warm highlights, rounded surfaces, dark borders, compact mobile layout and reduced-motion rules. | Reused colour values and the floating navigation concept in scoped CSS. Brightened small accent text and used a deeper crimson gradient endpoint for button contrast. |
| Archived `.wrangler/p3qa/1440-0.png` and `390-1.png` | Desktop shows the compact bar, red emphasis, underline and angled terminal. The phone capture shows category controls on the catalogue. | Used the first as a desktop reference and the second for category density. No matching original phone hero capture was established. Existing KM02D, KM02E and KM02E.1 source ZIPs were located and left untouched. No old media directory was imported. |
| Current `apps/store/index.ts`, `theme.css`, `theme.js`, `apps/media.json`, `apps/local.mjs`, `kwelq-studio`, `kwelq-desk`, `kwelq-final` and `kwelq-admin` | Full-frame reel, wordmark, Drive headings, search, saved shelf, comparison, gallery, private studio, editorial source pins, existing particle physics and local fallback. | Reused the allowlisted `n3x.webp` sunset and covers, wordmark, DM and Drive fonts, product components and the original Canvas field. The artwork is concept illustration. No product screenshots, customer statistics or gameplay were inferred. The first frame has its own field, and other automatic cover effects are suppressed in Classic. |

## Scope and design

The existing admin runtime is composed from verified KM02F files by `kwelq-classic/server.mjs`. It checks hashes and adapter anchors, then writes only to a restricted local runtime folder. The isolated profile has its own D1 revisions, media and session keys. The prior operator instance had no revised content, custom product edits or backups at handoff. No historical database was modified in place. No new frontend framework, paid dependency, remote auth, GitHub refresh, provider call or scheduled task was needed.

- `store.mjs`, `classic.css` and `display.js` coordinate the adaptive header, view controls, original field, pointer tilt, numbered artwork, swipe and keyboard navigation. Code stops the particle field. Pause resolves the active animation and keeps the content readable. Reduced motion and constrained devices show static content. The phone hierarchy places the main action before the image. Focus, touch and swipe keep independent controls.
- The existing catalogue router now receives URL filter parameters in the managed store. This corrects the earlier unfiltered result after submitting a GET request. The heading, visual categories, single results grid, framework strip, FAQ and ecosystem links use current eligible content. Saved and bundle storage keys are unchanged.
- `model.mjs` separates the approved resource, revision, provider, licence, visibility and asset type from game, framework and platform membership. The join requires the recorded revision. Both current resources are FiveM scripts. The role-checked admin manages game order and enabled state without source edits. RedM, Minecraft, Rust, ARK and Other games start disabled. Empty groups stay undiscoverable even if enabled. Existing direct empty routes remain available. A selector is conditional on two populated groups.
- The hosting family is separate from server packs. Private VPS and game hosting drafts have region, CPU, RAM, storage, transfer, OS, interval, currency and availability fields. Publishing is refused. `/hosting` is reserved and returns 404. No billing, credentials, provisioning, DNS or service claims were added.
- All 29 historical Tebex IDs and exact USD prices stay on their existing provider. Employment for LB Phone v1.2.0 and Devyn Backitems retain approved source revisions and attribution. MP34B HOLD continues. No purchase, discount, new package, hosting offer, publication or remote change is authorized.

## Verification and limits

| Check | Result |
| --- | --- |
| TypeScript, local ESLint, 47 focused Node tests | Passed, including five new Classic groups. Coverage includes game membership, role checks, stale preset writes, restore simulation, price mapping, contrast pairs and prior catalogue/review boundaries. |
| Chrome local route checks | All 61 existing pages returned 200. Classic scope was absent on the other three sites. The 26 store pages passed 130 layout checks at 360, 390, 768, 1366 and 1920 px. No detected horizontal overflow or browser errors in this pass. All 16 checked local homepage links returned 200. |
| Accessibility | Twelve automated axe samples covered the root, Code, FiveM, catalogue, product and empty category at phone and desktop widths. Final run found zero violations for the sampled tags. The slide number mismatch found during development was fixed. Selected text pairs meet 4.5:1. This is not a comprehensive accessibility certification. |
| Input and motion | Tested keyboard view and slide changes, mouse field activation, pause, touch switching, swipe, reduced motion, simulated two-core fallback, filters, search submission and Back. The first phone test exposed an overlapping inherited carousel style. Separate controls fixed it. |
| Persistence and pricing | Wishlist survived reload. A private two-item test total matched 2,998 cents, persisted and allowed removal. Checkout stayed disabled. The original homepage matched byte-for-byte after the one-click rollback in QA. Reapplication, game order, hidden empty games, FiveM disable/restore, hosting publication denial and role restrictions passed. |
| Private evidence | All eight images decoded in Chrome and the video played for the authenticated owner. Anonymous API, studio state, evidence and private preview requests were denied. Three management screens passed the five requested widths after viewport layout settled. An immediate mid-resize reading showed 74 pixels of transient overflow before the sidebar finished adjusting. |

Only one collection has verified inventory. Empty server packs, public bundle offers, map markers, community destinations and real reviews have no eligible section on the new homepage. No genuine gameplay video was supplied for playback testing. Existing video support is preserved. The broader KM02F built-in visibility script limitation remains open. No live Tebex reconciliation, hosted verification, full legacy regression rerun or later-block work was performed.

## Operational rollback and resumption

1. For a visual reversal use **Restore KM02F** in Theme studio. Local preset changes are versioned. Reload any already-open store tab. This affects the managed storefront without changing saved selections.
2. For complete process rollback, sign out and stop only the local process identified by `.wrangler/km02f1/server.pid` after checking its command line ends in `kwelq-classic/server.mjs`. Keep its D1, media and evidence folders. From the project root run `.wrangler\32b\node22\node.exe kwelq-admin/server.mjs` and use the previous profile's newly rotated `.wrangler\km02f\owner.key`. Profiles have separate revision histories. Do not run both on the same ports.
3. To resume Classic after stopping the other profile, run `.wrangler\32b\node22\node.exe kwelq-classic/server.mjs` from the project root. Owner ports stay 8840 and 8841 with the existing 8832–8834 compatibility ports. QA uses `--qa` with separate ports and data. Never run the mutation tests against the owner profile.
4. The restricted `.wrangler/km02f1/` folder holds `owner-sequence.txt`, `resume.md`, the separate source ZIP, acceptance manifest, browser checks and recordings. The ZIP contains only this overlay and report. Restoring it requires the unchanged KM02F project and dependencies. Existing KM03 signatures and previous evidence do not certify this candidate.

**Next decision** — Review KM02F.1. No approval is assumed for any later block.

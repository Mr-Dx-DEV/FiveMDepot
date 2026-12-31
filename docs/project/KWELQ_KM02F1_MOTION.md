# KM02F.1 · N3X Classic Motion interaction revision

**Local only · awaiting owner review.** This is the revised block 01. The [earlier Classic Motion comparison](KWELQ_KM02F1.md) and [KM02F record](KWELQ_KM02F.md) are unchanged. The full sequence, including the later directory brief, is saved privately at `.wrangler/km02f1-motion/owner-sequence.txt`. Later blocks remain unexecuted.

## Review the storefront

1. Open the [storefront](http://127.0.0.1:8841/store/) in Chrome. Switch slides and try Code, Showcase and pause. Open [FiveM](http://127.0.0.1:8841/store/games/fivem) or [Scripts](http://127.0.0.1:8841/store/c/scripts). Move the pointer across All categories, Scripts and Free resources. Try Tab and Enter.
2. At [local admin](http://127.0.0.1:8840/) select `E:\Project\FiveMDepot\.wrangler\km02f1\owner.key` with the file picker. Use the latest file each time. It rotates on login. Keep it local.
3. Open the [private comparison gallery](http://127.0.0.1:8840/#store/classic). Four KM02F screenshots sit beside four new captures of the homepage and FiveM at 1366 × 900 and 390 × 844. The [23.7 s motion study](http://127.0.0.1:8840/motion-review/sweep.mp4) and [19.1 s reduced-motion study](http://127.0.0.1:8840/motion-review/reduced.mp4) include two slide changes and a 142% close-up. A white ring identifies the pointer in the recordings only. The original [Showcase and Code study](http://127.0.0.1:8840/classic-review/motion.mp4) remains available.
4. Open [Theme studio](http://127.0.0.1:8840/#store/themes). Change Letter dance or Image particles independently, then reload the store. Both default on in Classic. Motion preferences still take priority. [Games and hosting](http://127.0.0.1:8840/#store/games) retains the existing ordering and visibility controls.

## What changed

| Evidence | Implementation |
| --- | --- |
| Local Git `88f1231`, `js/store.js` | `danceNav(root)` wrapped the first text of primary links with `.nl-txt` and `.nl-ch`, kept a single accessible name and preserved spaces. The new component leaves the original shaped text and anchor in place. It measures grapheme ranges with `Intl.Segmenter`, hides their ink temporarily with a custom highlight and animates only an inert, screen-reader-hidden overlay. Delegation survives replaced links. |
| `css/design-system.css` at the same revision | Matched `nl-dance` and `nl-dance-glow` with 550 ms per character, 32 ms steps including spaces, `cubic-bezier(.3,1.6,.5,1)`, alternating glow and ±6° turns, 6 px lift at 35%, 1.12 scale, reverse 3° rotation and 2 px overshoot at 65%, then rest. Touch uses a shorter 230 ms response. The N3X highlight stays bright on dark artwork. |
| Interaction coverage | Primary links, the conditional game selector, category headings, chips, product links and resource tabs share the effect. Leaving a target, scrolling it away, switching motion preference or replacing its text cancels the overlay. Zoom correction avoids applying the same scaling twice. Unsupported text APIs keep the original static label. |
| Existing N3X artwork | Reused the approved sunset and illustrations and the Canvas field in `kwelq-studio/field.js`. The independent particle switch gates actual image sampling, dispersion and reconstruction. No newly sourced artwork, statistics or playable product claims. |
| Category accuracy | The Scripts link previously led to an empty list because the two approved scripts were filed under Free resources. Both URL and form views now draw on the same pinned script records before normal visibility filtering. The existing All categories link moved into the category rail. That is a return control, not another type of inventory. |

The [original comparison](KWELQ_KM02F1.md) documents `index.html`, `js/home.js`, `css/hero.css`, `css/modern.css`, archived screenshots, unavailable footage and excluded legacy elements. This revision adds only `kwelq-dance/` to the local runtime. It checks prior Classic source hashes and integration anchors before composing an isolated runtime. No prior candidate code was rewritten. The operator uses the existing F.1 local data and URLs. QA uses a separate profile. No new database migration or dependencies.

## Verification

| Check | Observed result |
| --- | --- |
| Local development | Typecheck and scoped ESLint passed. 49 focused Node tests passed including versioning, restricted roles, rollback simulation, inventory, pricing and host boundaries. Both new tests passed again after the catalogue refinements. |
| Final Chrome sweep | All 61 paths returned 200. All 26 store routes fit 360, 390, 768, 1366 and 1920 px, 130 measurements. No recorded page or console errors. Sixteen selected axe scans at 390 and 1366 reported no violations under the selected WCAG A/AA tags. This is a laboratory sample. |
| Motion | Checked 4,641 sampled particles on initial and subsequent artwork, changing occupied canvas pixels and return to the sharp image. The same two slide changes and ten label interactions produced no canvas or animated glyphs with reduced motion. Verified all four admin flag combinations. |
| Input and discovery | Verified stable label dimensions and accessibility snapshots, Bangla clusters and joined emoji, keyboard focus, rapid transition cleanup, DOM replacement, touch, swipe, low-power fallback, zoom alignment and missing segmentation support. Checked category clicks and Back, eight filtered result sets, search, wishlist and comparison. A temporary browser-only copy of the existing FiveM link exercised the conditional selector. No second game was enabled for visitors. |
| Private controls | Restored and reapplied the preset in QA. Repeated rollback yielded identical HTML. Checked empty games and ordering, disabling and restoring FiveM, hosting denial and out-of-scope roles. The private two-item selection persisted at USD 29.98, permitted removal and exposed no checkout. The 29 historical Tebex IDs and prices remain held. |
| Final operator | Chrome decoded eight images and started all three recordings. Anonymous evidence, state and private studio requests were denied. Three admin screens fit all five widths. Prior seals rechecked separately. |

Only FiveM currently has eligible entries. Additional game settings remain hidden without verified inventory. Hosting is separate and disabled. Authentic reviews, gameplay video, server packs and public map or bundle offers still lack eligible material. The earlier built-in visibility controller limitation remains for a separately authorized phase. No full legacy suite rerun, live provider reconciliation, physical-device testing, independent release review or hosted verification is claimed. Payment routing, MP34B HOLD and frozen evidence are unchanged.

## Rollback and resume

- **Visual rollback.** Use **Restore KM02F** in Theme studio and refresh. **Use N3X Classic Motion** restores Classic with the saved motion choices.
- **Process rollback.** Sign out, check the PID in `.wrangler/km02f1-motion/server.pid` still runs `kwelq-dance/server.mjs` in this project, then stop only that process. From the project root run `.wrangler\32b\node22\node.exe kwelq-classic/server.mjs`. Keep both data directories. The earlier runtime ignores the extra flags. Saving the old preset from that runtime can reset the flags on a later return.
- **Resume.** Once ports are free run `.wrangler\32b\node22\node.exe kwelq-dance/server.mjs`. Use `--qa` only with the separate local QA profile. The restricted `.wrangler/km02f1-motion/` directory holds the progress record, tests, evidence and incremental source ZIP. Verify with `python .wrangler/km02f1-motion/record.py`. The ZIP depends on the preserved earlier sources, local manifests and packages. It excludes operator data, key files and runtime databases.
- **Decision.** Review this local motion revision. No subsequent block, launch or external change has been approved.

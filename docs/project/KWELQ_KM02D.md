# KM02D · Cinematic interaction review

19 December 2026 · **Local candidate ready for one owner visual decision.** KM02C remains the approved baseline. No infrastructure, commercial or release approval is implied.

[Open the private gallery](http://127.0.0.1:8814/) · [Desktop recording](http://127.0.0.1:8814/desktop.mp4) · [Touch recording](http://127.0.0.1:8814/mobile.mp4) · [Local gallery file](../../.wrangler/km02d/index.html)

| Experience | What to try |
| --- | --- |
| [Kwelq](http://127.0.0.1:8812/agency/) | Replay the glass assembly with the dot control, switch between booking, AI repair and automation, then scroll through the service directory to the K mark |
| [N3X](http://127.0.0.1:8812/store/) | Switch the three covers with arrows, keys or swipe. Move over the artwork to repel particles or drag to attract. Open the resource viewer or compare free resources |
| [Documentation](http://127.0.0.1:8812/docs/) | Focus the three stack links, use slash to search, move through suggestions with arrow keys and copy a configuration path |
| [Support](http://127.0.0.1:8812/support/) | Search for a refund, explore both service groups and test the draft checker. No intake |
| [Private catalogue](http://127.0.0.1:8813/store/store) | Filter and sort the two free links and 29 held products. Compare up to three items, inspect framework claims, open a detail page and follow related products |
| [Bundle studio](http://127.0.0.1:8813/store/#bundle) | Search for Shield and add both results. Confirm USD 29.98, remove one, reload and reopen the studio. Local selections persist when storage is available. No checkout |
| [World explorer](http://127.0.0.1:8813/store/#maps) | Change between Maps, MLOs and Props. The contours are abstract. There are zero verified locations, so marker selection and interior media cannot be demonstrated |

## Direction and implementation

The browser study covered the [benchmark homepage](https://oxlynsoftware.com/), [scripts](https://oxlynsoftware.com/scripts), [bundle creator](https://oxlynsoftware.com/bundles) and [maps](https://oxlynsoftware.com/maps). Interactions included pointer travel, hover, scrolling, navigation, product selection and narrow layouts. The useful patterns were a visible relationship between art and selection, persistent selection context and direct spatial discovery. Kwelq retains the bright projected glass model, N3X the wide illustrated reel, docs the blueprint and support the conversation artwork. No reference assets, copy, code, promotional claims or listings enter the apps or owner gallery.

- [Motion renderer](../../kwelq-motion/field.js) uses Canvas 2D texture tiles and sampled RGB particles. It keeps the previous image for dispersion, reassembles the next image and returns to the original raster at rest. Spring displacement, drag attraction, scroll-triggered assembly and silhouette sampling use the approved media and original inline marks. A frame budget reduces the next grid on sustained slow frames. Visibility, intersection and page lifecycle events stop work. Static content stays usable under reduced motion, data saving, low reported device capacity or missing canvas support.
- [Shared controls](../../kwelq-motion/motion.js) and [styles](../../kwelq-motion/motion.css) add directional highlights, spring movement, optical depth, navigation progress, a service signal path, illustration response, keyboard feedback and footer assembly. Native scrolling and the existing switchers, menus, forms and dialogs remain in place. No new runtime, WebGL, paid asset or animation dependency. The existing browser APIs cover these effects without a GPU context requirement.
- [Marketplace](../../kwelq-motion/market.js) uses integer cents from the pinned inventory and a deduplicated set. Only slug selections are stored, only in the private preview. Framework warnings compare documented text and explicitly flag pending evidence. They cannot certify joint compatibility. The empty preset registry permits future reviewed product lists without overriding prices. The explorer accepts product-linked locations and room assets only after rights and coordinates are established. No invented products, locations, discounts, reviews, statistics, credentials or provider actions.
- [Local harness](../../kwelq-motion/serve.mjs) supplies the restricted catalogue only to the in-memory 8813 variant. Keep both servers bound to loopback. The 8812 candidate excludes every paid title and slug. Free resources remain attribution links. Original GitHub media remains linked at source. No approved gameplay video or private-package gallery was available. Illustrations are explicitly identified, paid rows use initials, and reviews remain empty until authenticated evidence exists. Stripe-first eligible offerings, designated Tebex products and MP34B restrictions are unchanged.

## Verification

- [46 gallery screenshots and two films](http://127.0.0.1:8814/) include four before/after pairs at both desktop and phone widths, particle states, the private marketplace and control states. Chrome screencast frames were time-sampled at 30 fps and encoded with existing FFmpeg. Desktop is 1440 × 900 for 44.37 s. Touch is 780 × 1688 for 38.13 s at a 390 × 844 CSS viewport. Both decoded and sought in Chrome. These are browser demonstrations, not gameplay. Films precede the final addition of ordering on the main catalogue, which has separate gallery captures.
- [183 final route checks](../../.wrangler/km02d/routes.json) cover 61 pages at 1440, 768 and 390 px with reduced motion. Every page returned 200 with one H1, four ecosystem links, no overflow, no active animation, no paid package links and zero console or script errors. Earlier normal-motion browser checks also exercised 320 and 1024 px. [Studio journeys](../../.wrangler/km02d/journey.log) passed at 1440, 768, 390 and 320 px including touch, keyboard, selection, persistence, comparison limits, framework and price filters, empty categories and closed-server exclusion. All 29 detail pages were checked separately on 8813 with three related links each and returned 404 on 8812.
- Replay, pointer displacement and attraction, artwork reconstruction, logo assembly and the low-core fallback were checked in Chrome. The duplicate suggestion tray found during development was removed. A test also caught an unintended fifth top-level app directory. The shared implementation now lives outside `apps/` and the original four-app assertion passes unchanged.
- [Integrated checks](../../.wrangler/km02d/regression.log) passed 1,332 tests across 109 files plus identity and commerce labs. Seven known workerd `broken.inputGateBroken` messages were logged without failing the suite. No MP34B acceptance is implied. [25 focused tests](../../.wrangler/km02d/verified-tests.log), scoped lint and both app typechecks passed. [Closed package verification](../../.wrangler/km02d/acceptance.log) passed all five outputs, 58 internal destinations, 47 anonymous denials plus signed test assertions and zero egress. Historical KM03 signatures, 49 Git-normalized checkpoint blobs, containment digests and 39 MP34B review records reverified.

## Measured performance

Chrome 159 on Windows, headless, one fresh context per combination. Cache disabled, loopback with 40 ms modeled latency, 20 Mbps down and 10 Mbps up, 2× CPU slowdown. Desktop 1440 × 900 and emulated touch 390 × 844. Entrance frame intervals sampled over 1.6 seconds. [Raw observations](../../.wrangler/km02d/performance.json) and [measurement script](../../.wrangler/km02d/perf.cjs).

| App | Width | LCP ms | Interaction ms | CLS | Frame interval p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Agency | 1440 | 548 | 136 | 0.0005 | 14 |
| Store | 1440 | 432 | 128 | 0.0345 | 14 |
| Docs | 1440 | 252 | 16 | 0.0040 | 7 |
| Support | 1440 | 320 | 24 | 0.0043 | 7 |
| Agency | 390 | 264 | 40 | 0 | 7 |
| Store | 390 | 320 | 56 | 0 | 7 |
| Docs | 390 | 232 | 24 | 0 | 7 |
| Support | 390 | 260 | 24 | 0 | 7 |

All eight sessions met the requested thresholds. The interaction column is a lab INP estimate using the longest Event Timing duration with a nonzero interaction ID and 16 ms observer threshold, across short scripted sessions. These are single observations without a physical phone, public network, Access login or field percentile. See [INP measurement](https://web.dev/articles/inp) and [Core Web Vitals](https://web.dev/articles/vitals). Chrome accessibility trees showed zero unnamed links, buttons, textboxes, searchboxes or comboboxes in those snapshots. A complete assistive-technology audit remains outstanding.

The store loaded the most subresource bytes, about 573 KB. The shared preview adds 8,328 bytes of gzip JavaScript and 4,163 bytes of gzip CSS in the final comparison against the approved bundle. The four independent outputs omit unused store code where applicable. Agency had the largest observed long task at 166 ms under throttling. Prioritize measuring that work on a physical midrange phone before release. [Separate unthrottled store trace](../../.wrangler/km02d/trace.json.gz) captured 267 animation frame callbacks with p95 2.85 ms and maximum 4.87 ms. Callback duration excludes painting and presentation.

## Candidate identity and infrastructure handoff

[Build layer](../../kwelq-motion/build.mjs) · [Verification](../../kwelq-motion/check.mjs) · [Earlier KM03 decision](KWELQ_KM03_LOCAL.md) · [Independent review assignment](KWELQ_KM04.md)

| Target | SHA-256 of final sha256.json |
| --- | --- |
| agency | `2e3c9a6f271694e7dd654399ff0aeefca4d6d462df16499a60ae6ed2804e8fbe` |
| store | `e8857fce17316021b875cdc4ab3730670665276b1ee68fa01c2fd2b75a218cde` |
| docs | `70a6460ab59298746cf4d7c71ab011228fdfe69948338881af8f7c6fe2eab185` |
| support | `57aad017fc2f07829a9c5d9051170a52ef91ae1c762bbabc9d57c4151f35b617` |
| preview | `0c41619f53151195666a820c38886e5ee87445e59ae46b1843c5d4b5a96b8ea2` |

1. From the project root use Node 22.24.0. Run `node kwelq-motion/check.mjs` to generate a fresh isolated package set and execute the unchanged closed verification. Compare the five hashes above. `node kwelq-motion/serve.mjs` starts both local variants if stopped. `node .wrangler/km02d/gallery-server.cjs` restarts the private evidence gallery. No new live route or public evidence file was added.
2. After owner acceptance return to the KM03 infrastructure checkpoint. Keep the old signed candidate and its pins immutable. Build a **new** restricted source manifest from the previous approved input set plus reviewed motion sources and a separately reviewed CI hook. Never include the private harness, evidence directory, workbench inventory, operational scripts or test fixtures in public artifacts. The current new build layer remains local. Existing KM03 CI and standalone packages still target the older design.
3. Reproduce on the clean base, verify the same five new hashes, pin new independent package hooks and rerun dry runs with only ASSETS. Review the new outgoing files for rights, privacy, routing and preserved Access denial. Replace only the prospective inputs to KM04 independent K10 review, keeping prior attestations intact. No earlier signature transfers to these outputs. Resolve K02–K05 using the [existing owner checklist](KWELQ_OWNER.md). K11 publication and K12 protected preview still require separate authorization and independent review. No staging, commit, push, merge, DNS, Cloudflare mutation, provider activation or deployment occurred.

**Owner visual decision requested** · Approve the four KM02D experiences together for local infrastructure repackaging, or identify the site, viewport and interaction needing revision. This decision covers visuals and interaction design only.

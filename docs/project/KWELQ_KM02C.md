# KM02C · Visual acceptance

19 December 2026 · **Local verification passed. Owner visual approval pending. Stop before KM03.**

[Compare KM02B and KM02C](../../.wrangler/km02c/visual-review.html) · [Watch the 18-second motion demo](../../.wrangler/km02c/motion.mp4) · [Design and motion system](KWELQ_DESIGN_SYSTEM.md) · [Master board](TASK_TRACKER.md#main-master-task-board)

The private offline gallery contains 101 Chrome captures. Choose a journey to compare both versions at 1440, 768 or 390 px. Choose an interaction for a single view. Select a screenshot to zoom. The recording uses 439 frames from local Chrome at 1360 × 844, encoded to H.264 without audio. The recording and gallery stay outside served packages.

## Review path

| App | Pages | Try this |
| --- | ---: | --- |
| [Kwelq](http://127.0.0.1:8800/agency/) | 17 | Select AI repair, then Automation. Follow the example into a service. Scroll to the project notes and try the [case chapters](http://127.0.0.1:8800/agency/portfolio/employment). |
| [N3X](http://127.0.0.1:8800/store/) | 26 | Choose a reel thumbnail. Filter the [catalogue](http://127.0.0.1:8800/store/store) by QBox, then ESX. Try Artwork, Screenshots and Dependencies on [Employment](http://127.0.0.1:8800/store/resources/employment-lb-phone). |
| [Docs](http://127.0.0.1:8800/docs/) | 9 | Press slash, type config and use an arrow key to choose a guide. Try [copying a path](http://127.0.0.1:8800/docs/configuration) and collapsing guide sections. |
| [Support](http://127.0.0.1:8800/support/) | 9 | Search for a receipt, change topic, open an FAQ and check a [sample note](http://127.0.0.1:8800/support/contact). Nothing is submitted or saved. |

### Art direction and evidence

I rendered the preserved KM02B sources in local Chrome and reviewed the original [FiveMDepot header and hero](../../.wrangler/p3qa/1440-0.png). The owner’s category symbols, red action emphasis, heavy headlines and terminal cue informed N3X. The old header’s account and cart actions remain excluded.

- **Kwelq.** The static sculpture did little to explain the service. The new cobalt drawing changes with a concrete example. A quiet paper background, an italic second line, asymmetric service index and split case study separate the agency from the store. [Service example](../../.wrangler/km02c/states/agency-process-390.png) · [Payslips](../../.wrangler/km02c/states/case-payslips-1440.png)
- **N3X.** The single poster and static resource rows gave little indication of what a visitor could inspect. The owner-paced reel uses the original local art, then passes into category navigation and a live filter preview. Product pages separate framework, availability, source, credit and requirements. [Hover](../../.wrangler/km02c/store-hover.png) · [Viewer](../../.wrangler/km02c/states/store-viewer-1440.png) · [Source gallery](../../.wrangler/km02c/states/store-screenshots-390.png) · [No matches](../../.wrangler/km02c/states/store-empty-390.png)
- **Docs.** The flat index now groups technical guides and product references. The layer illustration marks the overview. Quiet reading pages keep file paths and the copy action together. [Suggestions](../../.wrangler/km02c/states/docs-suggest-390.png) · [Copy](../../.wrangler/km02c/states/docs-copy-390.png) · [Fallback](../../.wrangler/km02c/states/docs-manual-1440.png)
- **Support.** Two equal columns competed for attention. Topic selection now brings the relevant journey into one reading column. Cream, deep green and coral separate help from technical documentation. [Journey](../../.wrangler/km02c/states/support-journey-1440.png) · [Error](../../.wrangler/km02c/states/support-error-390.png) · [Local success](../../.wrangler/km02c/states/support-draft-1440.png)

**Source material.** The repository allows links to the two credited resources. I checked the pinned [Employment README](https://github.com/Mr-Dx-DEV/Employment-LB-Phone/tree/6bad454b56787e3a7cb0c37bb2511e372865824f#readme) and [Devyn Backitems README](https://github.com/Mr-Dx-DEV/devyn-backitems/tree/a48684effb24ed54a5f25ada8217fc5ae75e2721#readme). Employment links to four tagged project screenshots. Backitems links to the pinned README containing the creator’s images. No upstream screenshots, historical product media or binaries were mirrored. Local covers are concept illustrations. In-game behavior, external image availability and rights to republish remain unverified.

## Verification

| Check | Result |
| --- | --- |
| [Focused checks](../../.wrangler/km02c/focus.log) | Both TypeScript projects and ESLint passed. 22 test groups passed. All 61 sitemap pages and 58 distinct internal targets resolved. Five independent build manifests including the protected configuration [verified](../../.wrangler/km02c/rebuild.log). |
| [Chrome 159](../../.wrangler/km02c/browser.log) | Every page at 390, 768 and 1440 px plus ten journeys at 320 and 1024. Checked overflow, images, keyboard skip and menu, focus, Escape, search, draft cooldown, links, storage and primary control contrast. Final runs had no observed page exceptions, console errors, security violations or unexpected requests. |
| [Interaction checks](../../.wrangler/km02c/motion.log) | 320, 390, 768 and 1440 px. Touch emulation on the two phones. Tested switchers, pending filters, gallery, native modal dismissal, index, search suggestions, FAQ and validation. Clipboard success and denial used browser stubs. Also checked hover, one-shot reveal, switching to reduced motion mid-animation and mobile fallback with scripting disabled. |
| [Accessibility scan](../../.wrangler/km02c/audit.json) | axe-core 4.14.1, WCAG 2.0 and 2.1 A/AA tags and best practices. No automated violations across 122 page and width combinations at 390 and 1440. Contrast needed manual review in 40 samples. Primary control and screenshot checks supplement this scan. Full assistive technology testing, cross-browser review and contrast certification remain open. |
| Root integration | One isolated offline installation and npm run check exited 0. Verified 71-file build, 1,332 tests across 109 files and both local browser labs. Seven existing local D1 input-gate diagnostics recurred. The final app-only transition correction was checked separately with lint, builds, focused tests and both Chrome suites. |
| Gallery and private review | Decoded all 101 images and exercised selection, resize and zoom. The private loopback harness showed 29 held cards and unavailable detail at 320, 390 and 1440. Automated checks verified every detail price and absence of purchase destinations. |

### Local performance

[12 homepage samples](../../.wrangler/km02c/metrics.json) in unthrottled Chrome. Load event ranged from 27 to 131 ms. Body sizes below include subresources in the combined harness after the screenshot test forced all images to decode, including the fallback. The JS column measures independent package files before compression.

| Home | Desktop load | Phone load | Subresources | JS |
| --- | ---: | ---: | ---: | ---: |
| Kwelq | 131 ms | 37 ms | 296,326 B | 11,149 B |
| N3X | 55 ms | 32 ms | 346,992 B | 11,493 B |
| Docs | 32 ms | 28 ms | 54,244 B | 8,938 B |
| Support | 27 ms | 31 ms | 54,245 B | 8,938 B |

The [drawing test](../../.wrangler/km02c/animation.json) sampled 97–98 frame intervals per width over about 670 ms, with a 7 ms 95th percentile and an 8 ms maximum. During the accessibility sweep the largest sum of observed layout shifts without recent input was 0.027. These short local measurements predate removal of cross-document snapshots for the layout scan. The final motion and load samples include that correction. Hosted results and physical phone performance are unmeasured.

## Local reproduction

Use Node 22.24.0 with installed dependencies. The server listens on loopback only. If the preview stops, restart from the repository root.

```powershell
$env:Path="$PWD\.wrangler\32b\node22;$env:Path"
node apps/build.mjs build
node apps/local.mjs
```

Run focused verification from a second shell with the same Node version. Browser checks refresh local evidence.

```powershell
node apps/build.mjs verify
node node_modules/typescript/bin/tsc -p apps
node node_modules/typescript/bin/tsc -p storefront-local
node node_modules/eslint/bin/eslint.js apps storefront-local
node --experimental-strip-types --test apps/hosts.test.mjs apps/providers.test.mjs apps/test.mjs storefront-local/scripts/test.mjs
node apps/browser.mjs
node apps/motion.mjs
```

## Approval boundary

[Payment routing](KWELQ_PAYMENT_ROUTING.md) is unchanged. Stripe remains primary for eligible offerings. The 29 designated Tebex packages retain their price digest and stay unavailable outside private review. The two credited free resources remain link-only. [MP34B](MP34B_ACCEPTANCE.md) stays on HOLD. No checkout, accounts, mail, ticket delivery, paid resources, infrastructure changes, repository publication or deployment. Owner visual approval is the next decision. KM03 has not started.

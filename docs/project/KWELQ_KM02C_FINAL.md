# KM02C · Final visual acceptance

19 December 2026 · **Owner approved the local design and authorized KM03 readiness work.**

[Comparison gallery](../../.wrangler/km02c-final/visual-review.html) · [27-second motion reel](../../.wrangler/km02c-final/motion.mp4) · [All 61 pages](../../.wrangler/km02c-final/all-pages.html) · [Private synthetic review demo](../../.wrangler/km02c-final/review-demo.html)

[Master task board](TASK_TRACKER.md#main-master-task-board) · [Design and motion system](KWELQ_DESIGN_SYSTEM.md) · [Provider decisions](KWELQ_PAYMENT_ROUTING.md) · [First KM02C pass](KWELQ_KM02C.md)

## Review the candidate

The current preview uses port 8802. The earlier preview and its frozen evidence remain separate. Use the four-square menu or the footer to move between applications. Each public target comes from the same typed list and uses the corresponding HTTPS origin in the independent app. The local adapter rewrites all four destinations. Future platforms stay absent until approved and reachable.

| Preview | Pages | Suggested review |
| --- | ---: | --- |
| [Kwelq Agency](http://127.0.0.1:8802/agency/) | 17 | Move across the glass K, select AI repair and Automation, then follow the linked workflow. Scroll through the six practices. Open the [Employment case study](http://127.0.0.1:8802/agency/portfolio/employment) and switch chapters. |
| [N3X Store](http://127.0.0.1:8802/store/) | 26 | Swipe the reel, visit [RedM](http://127.0.0.1:8802/store/games/redm), then filter the [catalogue](http://127.0.0.1:8802/store/store) by QBox and ESX. In [Employment](http://127.0.0.1:8802/store/resources/employment-lb-phone) compare artwork, source previews, dependencies and licence. |
| [Documentation](http://127.0.0.1:8802/docs/) | 9 | Press slash, type “config” and move through the suggestions with the arrow keys. In [Configuration](http://127.0.0.1:8802/docs/configuration), jump between headings, copy a path and follow the article feedback links. |
| [Customer Support](http://127.0.0.1:8802/support/) | 9 | Switch topics, open the FAQ, then choose “Not yet” in [Existing orders](http://127.0.0.1:8802/support/orders). Check an incomplete [support note](http://127.0.0.1:8802/support/contact) and correct it. The draft stays local. |

### What changed and why

- The earlier agency drawing gave little sense of depth. An original projected assembly now separates the branded plates, nine service tiles and floating cubes. Selecting an example changes both the geometry and the workflow. The selected practice stays visible as the reader scrolls, with keyboard focus following the same visual language.
- N3X keeps the [owner's FiveMDepot reference](../../.wrangler/p3qa/1440-0.png) in its angular headlines, action color, category symbols and terminal cue. Category photos, illustrated desert scenery, product prerequisites and a split article layout give the secondary pages their own hierarchy. The two free resources retain source attribution. [Hover example](../../.wrangler/km02c-final/store-hover.png) · [Source links](../../.wrangler/km02c-final/states/store-screenshots-390.png)
- Docs separates navigation within a page from navigation between guides. Icons, keyboard search, copy feedback and an active section marker reduce the need to scan long lists. Support uses an illustrated conversation over curved color layers, numbered instructions and direct help choices. [Mobile platform menu](../../.wrangler/km02c-final/states/platforms-390.png) · [Support follow-up](../../.wrangler/km02c-final/states/support-feedback-390.png)
- Motion uses CSS, native disclosures, the Web Animations API and a projected canvas. Incoming pages animate without intercepting navigation. Reduced motion, touch and script-disabled layouts keep the core destinations available. No new library, dependency, WebGL runtime or external font was introduced.

The comparison gallery contains 137 decoded PNGs. Its ten journeys have 1440, 768 and 390 px views with a choice of KM02B or the first KM02C pass as baseline. There are 47 interaction captures. The all-page index uses 244 separate JPEGs for desktop and phone comparisons against the first pass. Keep that index beside its old and new directories. The silent H.264 recording uses 648 actual Chrome captures at 1360 × 844. All evidence stays in the ignored local folder.

## Trust and restrictions

No publication-ready customer feedback or purchase proof was available. The portfolio and free resource detail pages display honest empty states. Docs and Support offer local next steps without recording a vote. Neither scores nor customer identities are fabricated on the sites.

The [private demo](../../.wrangler/km02c-final/review-demo.html) is a separate offline file with a persistent synthetic-data notice. Use test text only. Queue a submission and approve, reject or remove it. Ratings, counts and the five-bin distribution use only approved, attributed records with permission for the selected subject. Filtering and sorting operate on the matching list in pages of five. The demo blocks network connections and form actions, uses in-memory state and resets on reload. Its input checks include a trap field, a cooldown, duplicate detection, length limits and link screening.

The [model](../../apps/feedback.ts) requires a separate settled record matching review, author and resource before returning a purchase flag. No such evidence is provided to the demo. The model was tested with 10,000 synthetic entries. Public intake and moderation are **disabled**. Real use still needs trusted server-side identity, evidence, permission, abuse controls, moderation access, storage, audit and withdrawal procedures. Client checks alone provide no production protection.

The [credited photographs](../../images/photos/CREDITS.txt) and existing cover concepts illustrate categories and products. Actual previews link to the pinned upstream sources. Local gameplay captures still await rights clearance. No external preview availability or customer data was checked during the local tests.

All 29 held package IDs, prices and currencies and both approved free resources remain intact. Stripe remains primary for eligible Kwelq work. Tebex is reserved for designated eligible gaming products. No active checkout, purchase grant, customer submission, new public route or account action was added. The [MP34B hold](MP34B_ACCEPTANCE.md) and frozen evidence remain in force. No commit, push, deployment, remote configuration or paid resource was created.

## Engineering verification

| Evidence | Findings |
| --- | --- |
| [Focused tests](../../.wrangler/km02c-final/focus.log) and [manifests](../../.wrangler/km02c-final/rebuild.log) | Both app typechecks and scoped ESLint passed. 25 focused tests passed, including all 61 pages, 58 internal targets, provider and review gates. All five builds reproduced. The four bundle and routing tests passed again after removing an unused binding. |
| [Browser checks](../../.wrangler/km02c-final/browser.log) | Chrome 159 checked all 61 routes at 390, 768 and 1440 px plus ten journeys at 320 and 1024. The support illustration initially changed the viewport scale. Clipping its horizontal overflow corrected the issue. Final checks covered viewport scale, overflow, navigation, keyboard focus, storage, images and primary action contrast. No observed page exceptions, console errors or unexpected requests in the final runs. |
| [Motion](../../.wrangler/km02c-final/motion.log) and [pointer and swipe checks](../../.wrangler/km02c-final/react.log) | 320, 390, 768 and 1440 px. Tested disclosure, dialog, Escape, search, copy success and denial with clipboard stubs, filter states, draft feedback and touch. Swipes succeeded over the reel and artwork. Use the image area away from the Enlarge control. Also checked script-disabled mobile navigation, hover, scroll reveal and changing motion preference during animation. |
| [Accessibility scan](../../.wrangler/km02c-final/audit.json) and [support recheck](../../.wrangler/km02c-final/support-audit.json) | axe-core 4.14.1 reported zero violations for the WCAG 2.0 and 2.1 A/AA and best-practice rules across 122 desktop and phone samples. Support passed a further four widths. Contrast required review in 102 samples. [Supplemental checks](../../.wrangler/km02c-final/contrast.json) sampled background pixels behind 1,019 text rectangles on 11 representative pages at two widths. All met the sampled thresholds. Manual assistive technology, full contrast and other browser engines remain unverified. |
| Gallery and review | Chrome decoded all images in both galleries. Verified baseline switching, zoom and mobile selection. Verified all 29 private cards and an unavailable paid detail at 320, 390 and 1440 px. Tested the [private demo](../../.wrangler/km02c-final/review-demo-390.png) at 390 and 1440 px through submission, approval, filtering and removal. |
| Root integration | The initial lint run included a temporary Chrome test profile. It was moved into ignored evidence and the clean offline export passed npm run check with exit 0. The 71-file build, 1,332 tests in 109 files and local identity and commerce labs passed. Seven previously observed D1 input-gate diagnostics recurred. No hosted verification was run. |

### Performance

[Local navigation samples](../../.wrangler/km02c-final/metrics.json) measured homepage load events between 27 and 108 ms across three sizes. Encoded resource totals after requesting lazy assets were approximately 304 KB for Agency, 560 KB for Store and 62 KB each for Docs and Support. These figures use the combined preview. Across the desktop and phone scan, the largest observed early layout shift score was 0.030 and the latest sampled largest contentful paint was 680 ms. These are short, unthrottled local observations with potential cache reuse. They do not predict field performance.

[Frame samples](../../.wrangler/km02c-final/animation.json) during agency selection had a 7 ms p95 interval and 14 ms maximum on this machine. A pointer event triggered 29 canvas draws and the renderer then stopped. Touch emulation does not establish performance on physical devices.

### Local restart

From the project root using the project Node 22 environment with installed dependencies, run these commands if the preview process has stopped.

```powershell
node apps/build.mjs build
node apps/build.mjs verify
node apps/local.mjs
```

To rebuild just the private review exercise, run `node apps/review-demo.mjs`. The public sites never link to this file.

**Decision recorded** — visual approval received on 19 December 2026. [KM03 readiness](KWELQ_KM03_READINESS.md) records the remaining independent and owner decisions.

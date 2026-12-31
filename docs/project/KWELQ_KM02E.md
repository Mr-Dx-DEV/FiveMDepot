# KM02E · Visual acceptance and infrastructure handoff

19 December 2026 · Local candidate · **Owner decision pending**

[Open the review gallery](http://127.0.0.1:8824/) · [Eight recordings](http://127.0.0.1:8824/#films) · [Interaction states](http://127.0.0.1:8824/#states) · [Measurements](http://127.0.0.1:8824/#lab) · [Task board](TASK_TRACKER.md)

## Preview guide

| Experience | Closed candidate | Additional local review |
| --- | --- | --- |
| Kwelq | [Agency](http://127.0.0.1:8822/agency/) · [Portfolio](http://127.0.0.1:8822/agency/portfolio) | [Film](http://127.0.0.1:8824/agency.mp4) · [17 comparisons](http://127.0.0.1:8824/#agency) |
| N3X | [Store](http://127.0.0.1:8822/store/) · [Free catalogue](http://127.0.0.1:8822/store/store) · [Resource](http://127.0.0.1:8822/store/resources/employment-lb-phone) | [Private home](http://127.0.0.1:8823/store/) · [31 entries](http://127.0.0.1:8823/store/store) · [Film](http://127.0.0.1:8824/marketplace.mp4) · [26 comparisons](http://127.0.0.1:8824/#store) |
| Documentation | [Guides](http://127.0.0.1:8822/docs/) · [Checklist](http://127.0.0.1:8822/docs/installation) · [Diagnostics](http://127.0.0.1:8822/docs/troubleshooting) | [Film](http://127.0.0.1:8824/docs.mp4) · [9 comparisons](http://127.0.0.1:8824/#docs) |
| Support | [Help](http://127.0.0.1:8822/support/) · [Order guidance](http://127.0.0.1:8822/support/orders) | [Film](http://127.0.0.1:8824/support.mp4) · [9 comparisons](http://127.0.0.1:8824/#support) |

Private tools on this computer only · [Bundle Studio](http://127.0.0.1:8823/store/#bundle) / [film](http://127.0.0.1:8824/bundle.mp4) · [Compare](http://127.0.0.1:8823/store/#compare) / [film](http://127.0.0.1:8824/compare.mp4) · [World Explorer](http://127.0.0.1:8823/store/#maps) / [film](http://127.0.0.1:8824/explorer.mp4) · [Touch session](http://127.0.0.1:8824/mobile.mp4) · [Clearly labelled synthetic review demonstration](http://127.0.0.1:8824/review-demo.html).

All three servers bind to 127.0.0.1. The examples in the private catalogue, synthetic demo and gallery must stay on this machine. Do not tunnel, upload or forward them. The underlying catalogue and previews are separate from the closed build. Local browser data is scoped to its origin. Bundle selections, bookmarks, recent views and the reading theme stay in browser storage where available.

## Creative and technical decisions

The browser study of [Oxlyn](https://oxlynsoftware.com/), [scripts](https://oxlynsoftware.com/scripts), [bundles](https://oxlynsoftware.com/bundles) and [maps](https://oxlynsoftware.com/maps) informed how artwork reacts to selection and how to retain context while browsing. The Kwelq work uses its own artwork, code, copy and layouts. No reference media enters the candidate or gallery.

- **N3X.** The hero splits sampled artwork into colour fragments, disperses the earlier image, reconstructs the selection and restores a sharp image. Drag or hold Shift for attraction, move for displacement and use the manual slide, pause and replay controls. There is no timer advancing slides. The marketplace adds saved and recently viewed resources, previews, framework information, visual search, comparison, fullscreen zoom and related links. The mobile studio keeps the count and list total visible while moving the selection into a separate drawer. It checks selection uniqueness and compatibility and calculates totals in integer cents.
- **Agency.** The existing cobalt K and editorial typography anchor six service configurations. Each projected tile responds to proximity and scroll depth. Select a service or use arrow keys and step through its labelled demonstration. The portfolio links to the Employment case study and uses its documented jobs, duty and payslip flows.
- **Documentation.** Use Ctrl+K or Cmd+K, type a topic, navigate with arrows and open with Enter. Ranked guide matches and highlighting use local content. A persistent theme switch, visit-only checklist, troubleshooting paths, responsive guide index, section tracking, adjacent links, version evidence and copy feedback support technical reading.
- **Support.** Conversation artwork reacts to input. Topic and symptom choices lead to receipt, delivery, billing and setup guidance. FAQ, local draft feedback and existing provider paths remain available. No ticket, delivery promise or support backend is implied.
- **Shared motion.** [Native modules](../../kwelq-studio/motion.js) and [Canvas 2D](../../kwelq-studio/field.js) use bounded springs, responsive sampling, observer-driven suspension and static fallbacks. The existing bundler and CSS suffice. No animation package, WebGL dependency, autoplay, forced scrolling or new runtime licence. A native cross-document transition produced a Chrome error during recording. The final version uses a short CSS entrance with normal navigation and history, including under the existing no-referrer policy. Reduced motion retains content and controls without particle effects.

## Verification

- [Layout results](../../.wrangler/km02e/sweep.json) cover 61 routes at 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920 and 2560 CSS pixels. All 610 page loads returned 200 with one main heading, four ecosystem destinations and no page-width overflow, console exceptions, running reduced-motion animations or private package links. All 61 distinct local link targets resolved. External destinations were outside this local link check. The width heuristic flagged 72 occurrences of intentionally enlarged active category artwork. Bounding checks found no cut label text or overlapping adjacent tested controls.
- The gallery holds **244 full-page PNGs** in matched 1440 and 390 pairs, 16 state captures and eight silent H.264 films recorded from real Chrome frames. Mobile uses touch emulation at 390 × 844 with 2× device scale for the film. The 30 fps encoding rate describes playback. Full-page stills use reduced motion. [Desktop](../../.wrangler/km02e/contact1440-s.png) and [mobile](../../.wrangler/km02e/contact390-s.png) overviews support visual review. [Playback verification](../../.wrangler/km02e/gallery-test.log) checked all eight players, gallery allowlist and the private moderation flow.
- [Journey](../../.wrangler/km02e/journey.log) covered mouse, touch, keyboard, search, ordering, filters, empty results, stored selections after reload, removal, comparison limits, gallery zoom, theme, menu, dialog escape, back and forward. [Private checks](../../.wrangler/km02e/private.log) visited each additional held detail at 1440 and 390, checked prices, three related links per detail, unavailable commerce, full-selection sum and clear, plus clipboard feedback. [Service recheck](../../.wrangler/km02e/services.json) exercised all three stages on all six service pages at every width after a visual contrast correction.
- [Axe results](../../.wrangler/km02e/access.json) covered 83 route and interaction states with WCAG 2 A, AA, 2.1 AA and 2.2 AA tags. Zero reported violations. No unnamed tested controls in the eight homepage accessibility trees. Automated checks missed a dark label on patterned blue, corrected on the six service pages. The mobile preview image also needed a bounded height to clear the heading. No assertion of full conformance, real-device testing or manual screen-reader certification.
- [Integrated regression](../../.wrangler/km02e/regression.log) passed 1,332 tests in 109 files with the identity and commerce browser labs. Seven historical `broken.inputGateBroken` log entries remained without test failures. [25 focused checks](../../.wrangler/km02e/focused.log), both application TypeScript checks and candidate ESLint passed. The integrated suite preceded the final visual fixes. Targeted browser, lint and closed-build checks covered subsequent changes. [Closed package verification](../../.wrangler/km02e/verified.log) checked 53 agency, 81 store, 35 docs, 35 support and 47 protected-preview cases with zero outbound requests. The preview check is local denial testing only.

## Performance and limitations

[Cold-start samples](../../.wrangler/km02e/performance.json) · [Motion and memory samples](../../.wrangler/km02e/stress.json). Chrome 159 on Windows, headless loopback, one cold-cache run per homepage and viewport. CDP simulated 40 ms latency, 20 Mbps down, 10 Mbps up and 2× CPU slowdown. Desktop 1440 × 900 and emulated mobile 390 × 844. Interaction is the longest recorded interaction event duration in a short scripted session with a 16 ms reporting threshold. It is a lab proxy. Field INP, field percentiles and physical-device frame rates remain unmeasured.

| Site · width | LCP ms | CLS | Interaction ms | Startup p95 frame interval ms | Long tasks / longest ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Agency · 1440 | 556 | 0.0237 | 144 | 21 | 3 / 205 |
| N3X · 1440 | 472 | 0.0317 | 120 | 28 | 3 / 98 |
| Docs · 1440 | 260 | 0.0246 | 16 | 7 | 1 / 100 |
| Support · 1440 | 324 | 0.0176 | 24 | 7 | 1 / 95 |
| Agency · 390 | 276 | 0 | 40 | 7 | 1 / 113 |
| N3X · 390 | 300 | 0 | 56 | 7 | 1 / 66 |
| Docs · 390 | 240 | 0 | 24 | 7 | 1 / 70 |
| Support · 390 | 240 | 0 | 24 | 7 | 1 / 70 |

All eight samples were within the requested LCP and CLS thresholds. The throttled desktop startup p95 exceeded the 16.7 ms frame budget on Agency and N3X. Recorded LCP can precede completion of a particle sequence. In a separate unthrottled two-transition test, N3X averaged 127 and 142.1 animation callbacks per second with p95 intervals of 13.9 and 7 ms across desktop and emulated mobile. The initial fields held 5,184 and 1,472 particles. No long tasks were recorded during those two transition samples. Low-core, blocked storage and unavailable canvas cases retained navigation and usable selections. Offscreen suspension, 2× browser scaling and pause were exercised.

After warm-up and eight repeated dialog and explorer cycles, forced-GC JS heap grew from 3,580,088 to 3,672,836 bytes on desktop and 2,666,736 to 2,766,596 on mobile. Node counts stayed at 619 and 613 respectively, with 132 listeners each. This short sample cannot rule out longer-term growth or measure GPU memory.

## Evidence and commercial boundaries

- [Review model](../../apps/feedback.ts) retains consent, attribution, moderation states, draft validation, spam controls, aggregate distribution, sorting, filters and five-item pages. A verified claim requires settled evidence matching author, review and subject. No real review feed was provided. Synthetic examples are isolated from all app outputs. Live intake would require a reviewed, rate-limited backend, audit trail and indexed persistent store.
- World Explorer has zoom, bounded pan, keyboard controls, categories, list and detail rendering. The abstract contour drawing carries no real coordinates. Before adding pins supply a rights-cleared base and projection, coordinate bounds, verified locations mapped to approved product slugs, category, location names, room descriptions, preview files, usage rights and attribution. Actual marker selection remains untested because the location set is empty. For gameplay, provide per-release cleared footage, captions, approval record, asset allowlist and media CSP review. No synthetic screens, unsupported statistics or fabricated listings.
- [Routing](KWELQ_PAYMENT_ROUTING.md) remains Stripe-first for eligible offerings. All 29 designated Tebex assignments retain the existing IDs, USD prices, destinations and unavailable state. Tuple SHA-256 `05e26efa741f7ee05e64eaeda7625a3d97d3a33a50141acfb30e75e72ef3cc78`. The two approved GitHub resources remain free. No provider switching for restricted products. Bundle Studio is local-only with no discounts, offers or checkout. MP34B stays on **HOLD**. Existing issuer, rights, seller, mail and infrastructure decisions remain in the [owner checklist](KWELQ_OWNER.md).

## Infrastructure handoff

KM02E lives in [kwelq-studio](../../kwelq-studio/) over the existing application sources. [KM02D](KWELQ_KM02D.md) stays runnable on 8812–8814. [KM03](KWELQ_KM03_LOCAL.md) remains a separate historical checkpoint. The KM02D evidence verifier, KM03 record and local review checks and MP34B attestation passed again. No legacy implementation, remote resource, protected build, Access configuration, PR, branch rule, signed pin or deployment was modified. No commit, push, merge, payment or intake activation.

The private [KM02D source archive](../../.wrangler/km02e/km02d-source.zip) has SHA-256 `e5c3b9870483b159cfcbdf1a50b1145167356377b75afd74ec95d14596b927aa`. The [KM02E overlay archive](../../.wrangler/km02e/km02e-source.zip) has SHA-256 `be6f47f769957afd0359db283827ab9923ad05b6dbc250d6e6ff02227f0aea4c`. Both depend on the preserved application base. Extract into a separate local directory for recovery. The archive and evidence are excluded from the gallery server and release builds.

| Target | New SHA-256 of sha256.json |
| --- | --- |
| agency | `68dc5b02b8ea24acebaf4c27b3e2c59d23440c33b6104a8e25c8dbcbb385cc1c` |
| docs | `b2c564274525dbc788817fd0d0c25807b659eb54af9afa752f07420aa75333e3` |
| support | `b20524694d4202b68a440c99078345af7f20a0ca5d9fdabb5d8c2bf6df3c41de` |
| store | `5b5db01c4f9c35865aff088b20ea46d01701fcc502968e5c03901831fb04a02d` |
| preview | `996eb69d8fe969f8e548b1e73e7799e95039090b37949cd47d24ba79750d9e66` |

1. From the repository root with Node 22.24.0, run `node kwelq-studio/check.mjs` for a new isolated package set. Compare the five hashes above. Restart stopped local services with `node kwelq-studio/serve.mjs` and `node .wrangler/km02e/gallery-server.cjs` in separate terminals. Verify frozen local evidence using `node .wrangler/km02e/seal.cjs`. Keep this gallery and its inputs immutable after review.
2. **After owner visual acceptance**, resume KM03 local packaging. Create a fresh restricted manifest based on the reviewed historical input set plus reviewed KM02E sources and new independent package hooks. Exclude private inventory, test harness, gallery, demo fixtures and operational tools from public artifacts. Existing CI hooks still refer to the previous checkpoint. Rebuild from a clean base, compare the new digests, repeat ASSETS-only dry runs and confirm anonymous preview denial.
3. Issue a new scoped [KM04 independent K10 assignment](KWELQ_KM04.md) using those new pins. An independent reviewer must reproduce and sign a decision. Earlier acceptance and signatures do not transfer. Keep K02–K05 evidence gates, K11 publication and K12 protected preview blocked pending their respective owner decisions and explicit authorization.

**Owner visual decision requested** · Approve KM02E across the four local experiences for subsequent local repackaging, or identify the site, viewport and interaction needing revision. This covers visual design and interaction only.

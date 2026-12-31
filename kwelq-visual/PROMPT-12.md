# KWELQ — PROMPT 12 COMPLETION REPORT

20 December 2026 · develop · Final design and performance pass verified locally. [Prompt 11](PROMPT-11.md) remains intact. Prompt 13 is ready for separate local authorization. No release approval.

## Visual evidence

Open [the offline gallery](gallery-12/index.html) in a local browser. Keep both image folders beside the HTML file. Select the screen, viewport and theme. Each image opens at its captured resolution. The gallery has 32 matched pairs covering Agency, project enquiry, Store catalogue, N3X games, Lua code, Docs, Support and the empty owner dashboard. The two viewports are 1440 × 940 and 390 × 844. Both themes use reduced motion for repeatable stills. The code view is centered on its interactive region. Motion was checked separately.

Before editing, I inspected captures from the individual in-memory public build candidates and the private synthetic dashboard. I inspected updated renders during refinement, compared the saved images and verified the gallery locally. No held catalogue items, real customer records or live services were used.

## Changes

- Shared controls use consistent spacing, borders, focus treatment and elevation. The existing animated KQ mark remains in place. The local DM font loads earlier, controls reserve space while scripts start and navigation links enter the tab order immediately. The page entrance keeps text at full contrast. The public build checks the readable assets before compacting scripts and stylesheet whitespace with the existing esbuild dependency, then screens the compacted output again.
- Agency groups service selection and the interactive walkthrough. Mobile artwork leaves more space for controls. The project form has a clearer availability notice, field states and focus treatment. FAQs and reviews have more separation.
- Store improves search alignment, filter visibility, topic links, hover and keyboard states, card reveals and preview dialogs. The N3X showcase retains the original local terrain, nine games and manual controls. It reserves both control rows, skips redundant canvas redraws and gives the Lua view a line-number gutter. The code loop measures on entry and resize, skips repeated pixel writes and keeps the repeated listing outside the accessibility tree.
- Docs balances the heading and search area with numbered guide cards. Narrow guide pages start collapsed. Desktop opens the side rail without moving the article. A native disclosure remains available without JavaScript. Support adds larger quick-link targets, clearer search focus and distinct dark illustration colors.
- The private dashboard reuses the KQ drawing, with a brief tail animation for motion-enabled sessions. Mobile navigation now uses two rows. Queue states, form focus, tile spacing and panel hierarchy were refined. No data, retention, authorization or decision rules changed.

## Measurements

These are local Chrome observations. Timing varies with process load. No hosted performance score or field result is implied.

| Measurement | Before | After |
| --- | ---: | ---: |
| Median observed largest contentful paint across 29 matching observations | 96 ms | 88 ms |
| Encoded response sizes summed over 27 matched public page loads | 5,259,000 B | 4,986,517 B |
| Private overview per capture | 59,995 B | 63,138 B |
| Largest observed sum of unexpected shifts in the short screenshot window | 0.07551 | 0 |
| Guide heading movement during deferred script startup at 390 px | 256.25 px | 0 px |

[Before samples](gallery-12/before/samples.json) and [after samples](gallery-12/after/samples.json) are from the gallery runs. The performance observer sampled after font readiness and two rendering frames plus 350 ms. It recorded paint for 29 baseline and 30 updated cases. Only matched readings entered the median. Public payload totals omit one Agency load with an extra image request and all four owner captures. Comparable public samples used about 5.2% fewer bytes. The private dashboard grew by 3,143 B. Some timings rose, including the light mobile Store directory from 60 to 324 ms. The observations are single runs and do not establish a consistent speedup.

A longer [28-page local audit](gallery-12/audit.json) then caught a layout jump in the mobile troubleshooting article. After fixing guide navigation, the observed shift sum for that page dropped from 0.16852 to 0.01816. The final audit measured a 60 ms median observed paint, a 44–776 ms range and a maximum unexpected shift sum of 0.01824. These sums are short observation windows, not field CLS scores. The final Docs rule added 121 B per Docs home load after the gallery run. All four regenerated Docs home images matched their saved JPEGs byte for byte.

## Verification

- Type checks and lint passed. 80/80 targeted tests passed, including five deterministic in-memory public builds, held-content exclusions, closed routes and private workflow regressions.
- The new comparison check passed 384 layout cases at 320, 360, 390, 480, 600, 768, 940, 1024, 1280, 1440, 1600 and 1920 CSS pixels. It exercised both themes and motion preferences, 120 immediate keyboard menu sequences, 32 automated accessibility scans and four guide startup checks with and without JavaScript. The baseline geometry probe also counted off-screen links inside a closed disclosure. The check now tests visible controls and explicitly opens the menus.
- Fixed and retested immediate Tab skipping the Docs and Support platform links, a transient Support contrast failure and a partially obscured Agency FAQ target at 320 pixels. All 64 gallery images decoded, matched their links and dimensions, and passed 32 comparison checks and four gallery accessibility scans.
- Public regressions passed 180 page checks, 224 responsive checks, 24 menu checks, 16 reflow cases, 208 appearance checks, 16 interaction journeys and 32 keyboard transfers. Agency passed 75 steps and 12 brief journeys. Catalogue passed 98 layouts. N3X passed 117 layouts and nine links. Its continuous 612 px code cycle wrapped in 24,454 ms with a maximum observed step of 1 px.
- Owner, support, recruitment and review journeys passed 116 layout checks and 108 automated accessibility scans. Six Agency client cases, capture-only replies and owner reopening passed.
- The separate general audit reported no automated violations. Color contrast was marked incomplete on 26 of 28 pages. Manual contrast and assistive technology review are still needed.

```powershell
npm.cmd run typecheck
node node_modules/typescript/bin/tsc -p apps/tsconfig.json
npm.cmd run lint
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs apps/catalogue.test.mjs kwelq-admin/recruitment.test.mjs kwelq-admin/reviews.test.mjs kwelq-admin/support.test.mjs kwelq-admin/owner.test.mjs
node kwelq-visual/compare.mjs check
node kwelq-visual/gallery-check.mjs
node kwelq-visual/browser.mjs --sources
node kwelq-visual/service-journey.mjs
node kwelq-visual/catalogue-journey.mjs
node kwelq-visual/game-stage.mjs
node kwelq-visual/four-sites.mjs --sources
node kwelq-visual/appearance.mjs --sources
node kwelq-visual/interactions.mjs
node kwelq-visual/audit.mjs --sources
node kwelq-admin/owner-browser.mjs
node kwelq-admin/recruitment-browser.mjs
node kwelq-admin/reviews-browser.mjs
node kwelq-admin/support-browser.mjs
node kwelq-admin/enquiry-browser.mjs
```

For local interaction use `node kwelq-visual/sources.mjs` and open `http://127.0.0.1:8802/agency/`, `/store/`, `/store/store`, `/docs/` or `/support/`. For the separate synthetic owner dashboard use `node kwelq-admin/owner-local.mjs`. Capture modes `before` and `after` in `compare.mjs` create new evidence folders exclusively and will refuse to overwrite existing ones. Use `check` for repeatable testing.

## Exact files

The [audit manifest](gallery-12/audit.json) lists all 89 paths. The following 23 source, test, gallery and documentation files accompany 64 JPEGs and two `samples.json` files under `kwelq-visual/gallery-12/before/` and `kwelq-visual/gallery-12/after/`.

- `apps/agency/theme.css`
- `apps/asset-policy.mjs`
- `apps/docs/public.ts`
- `apps/docs/theme.css`
- `apps/route.ts`
- `apps/site.css`
- `apps/site.js`
- `apps/store/catalogue.css`
- `apps/store/showcase.css`
- `apps/store/showcase.js`
- `apps/support/theme.css`
- `apps/ui.ts`
- `docs/project/TASK_TRACKER.md`
- `kwelq-admin/owner.css`
- `kwelq-admin/recruitment-local.mjs`
- `kwelq-admin/shell.js`
- `kwelq-visual/PROMPT-12.md`
- `kwelq-visual/compare.mjs`
- `kwelq-visual/details.css`
- `kwelq-visual/gallery-12/audit.json`
- `kwelq-visual/gallery-12/index.html`
- `kwelq-visual/gallery-check.mjs`
- `kwelq-visual/guides.css`

## Remaining gates

Desktop Chrome emulation does not cover real touch hardware, other browser engines, screen readers or production network conditions. The root legacy build and full root suite were not run. No credentials, downloads, installation, external communication, staging, commits, cloud or GitHub changes, deployment or destructive operations. Existing rights restrictions, security findings and production verification gates remain. Payments, live intake, messaging and external delivery stay disabled. Prompt 13 has not started.

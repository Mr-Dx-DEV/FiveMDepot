# KM02B · Visual acceptance report

19 December 2026 · **Local checks passed. Owner visual acceptance pending.** Stop before [KM03](KWELQ_KM03.md). Keep [the owner checklist](KWELQ_OWNER.md) and [master board](TASK_TRACKER.md#main-master-task-board) open.

## Review the candidate

Open the [offline comparison gallery](../../.wrangler/km02b/visual-review.html). Choose a page, switch widths and zoom. Ten journeys have [before](../../.wrangler/km02b/before/) and [after](../../.wrangler/km02b/after/) views at 1440 and 390 px, plus after views at 768 px. All 50 images are embedded. Keep the gallery private.

| Local preview | Pages | What to review |
| --- | ---: | --- |
| [Kwelq](http://127.0.0.1:8800/agency/) | 17 | Cobalt sculpture, editorial type, service index, Employment case study and quote draft |
| [N3X](http://127.0.0.1:8800/store/) | 26 | Sunset racing scene, illustrated category rail, catalogue filters, compatibility and related resources |
| [Documentation](http://127.0.0.1:8800/docs/) | 9 | Search, guide sidebar, highlighted technical paths, version and installation notes |
| [Support](http://127.0.0.1:8800/support/) | 9 | Help search, order and agency pathways, FAQ and local draft states |

KM02 lost much of FiveMDepot’s category iconography, crimson emphasis and terminal styling. Review of the original index.html, css/hero.css, css/store.css, css/design-system.css and archived p3qa captures 1440-0 and 390-1 informed N3X’s new navigation, contrast and status text. The store omits inactive cart controls. [Artwork and design details](KWELQ_DESIGN_SYSTEM.md) describe the original concept covers. Authentic gameplay screenshots still need version-specific rights and approval. No fabricated product instructions or executable examples.

## Local restart

From the repository root in PowerShell with installed dependencies, use the following if the preview has stopped. The older port 8798 serves the prior candidate.

```powershell
$env:Path="$PWD\.wrangler\32b\node22;$env:Path"
node -v
node apps/build.mjs build
node apps/local.mjs
```

Use Node 22.24.0. Stop with Ctrl+C. Optional private review in another Node 22.24.0 shell uses `node --experimental-strip-types apps/local.mjs --review` and [the paid filter](http://127.0.0.1:8801/store/store?kind=paid). Keep both servers on loopback only.

## Verification

- Both TypeScript projects, ESLint, 22 focused tests, 61 sitemap pages and 58 distinct internal link targets passed. Host and redirect, closed preview, asset allowlist, leak, isolation and disabled-feature checks passed. [Five output hashes](../../.wrangler/km02b/rebuild.log) matched a clean rebuild. The preserved storefront source matched the KM02 export.
- Chrome 159 checked all pages at 390, 768 and 1440 px, plus ten journeys at 320 and 1024. Checked layout, loaded images, visible button contrast, focus, Escape, menus, reduced motion, search, FAQ and draft validation with cooldown. No observed console errors, CSP violations or broken internal navigation. This is a focused accessibility check. Full assistive technology review remains open.
- [Twelve local homepage samples](../../.wrangler/km02b/metrics.json) measured 17–70 ms to load and 45,377–338,125 bytes of subresource bodies in unthrottled Chrome. Hosted performance is unmeasured.
- One offline-installed, isolated root `npm run check` passed with the verified 71-file build, 1,332 tests in 109 files and both browser labs. Seven local D1 input-gate diagnostics match [KM02](KWELQ_KM02.md). No change to the MP34B HOLD.

Focused reproduction after building, with Chrome installed. Browser verification refreshes local after captures and metrics.

```powershell
node apps/build.mjs verify
node node_modules/typescript/bin/tsc -p apps
node node_modules/typescript/bin/tsc -p storefront-local
node node_modules/eslint/bin/eslint.js apps storefront-local
node --experimental-strip-types --test apps/hosts.test.mjs apps/providers.test.mjs apps/test.mjs storefront-local/scripts/test.mjs
node apps/browser.mjs
```

## Decision requested

Approve the four visual directions together or identify the site, page, width and change needed. [Provider routing](KWELQ_PAYMENT_ROUTING.md) preserves 29 private Tebex packages at unchanged prices. Review at 320, 390 and 1440 confirmed disabled purchases. Only two credited free resources appear in release builds. Payments, accounts, intake, email, automatic builds and publication remain closed. Visual acceptance grants no release or infrastructure authority.

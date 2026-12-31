# Prompt 04 · Visual interaction checkpoint

20 December 2026. Local source review following [Prompt 03](PROMPT-03.md). This is not release approval.

## Review

Use http://127.0.0.1:8884/agency/ and the site switcher. Other roots are /store/, /docs/ and /support/. Only if stopped, launch from the repository root with `node kwelq-visual/sources.mjs --interactions`. Port 8883 retains the prior preview.

1. With normal motion, reload and watch the KQ ring, K and tail settle. Hover the mark or Tab from the skip link. The wordmark stays aligned.
2. In Agency, focus Web apps. Use the arrow keys to change examples. The plate uses the same KQ paths as the header and a single reflection during selection. Scroll to the closing banner and focus its link.
3. Resize between desktop and phone while focused on the navigation. Check the menu, Tab and Escape. On Support use Tab to highlight each help route. On /docs/compatibility use Space to check a step, then clear the checklist.
4. With reduced motion, reload and repeat. Expect a static brand and immediate state changes. Leave public intake and purchases closed.

## Source record

- Shared navigation, pressed feedback, focus transfer and consolidated one-shot scroll effects in `apps/site.css` and `apps/site.js`. The previous parallel reveal observer was removed from `kwelq-visual/motion.js`, retaining temporary sample clearing.
- Existing KQ drawings and banner wave in `apps/identity.ts` and `kwelq-visual/identity.css`. Agency canvas projection and camera reset in `apps/agency/theme.js`.
- Service, guide and help feedback in `apps/agency/theme.css`, `apps/docs/theme.css` and `apps/support/theme.css`. The Docs progress line follows the existing page-local count.
- Loopback launch option in `kwelq-visual/sources.mjs`, new test `kwelq-visual/interactions.mjs`, this note and `docs/project/TASK_TRACKER.md`.
- No changes to catalogue, N3X slideshow, code showcase, imagery, particles, public routes, enquiry backend, private owner tools or production settings.

## Verification

Commands executed from the repository root

```powershell
npm.cmd run typecheck
node node_modules/typescript/bin/tsc -p apps/tsconfig.json
npm.cmd run lint
node --test apps/public.test.mjs
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs
node kwelq-visual/interactions.mjs
node kwelq-visual/appearance.mjs --sources
node kwelq-visual/four-sites.mjs --sources
node kwelq-visual/browser.mjs --sources
node kwelq-visual/search.mjs --sources
node kwelq-visual/enquiry.mjs --sources
node kwelq-visual/audit.mjs --sources
node kwelq-admin/enquiry-browser.mjs
```

- Type checks and lint passed. 55 tests passed including seven public candidate tests. Five in-memory builds preserve existing disk output. No full legacy build or npm test.
- New Chrome interaction checks passed 16 journeys across four sites, light and dark, normal and reduced motion, 32 transfers of focus at the menu breakpoint and a live motion preference change. The initial resize probe lost focus in Chrome. The fix covers both early blur and media-query events. The test waits for CSS starts and settled Docs geometry before comparing layouts.
- 224 layouts, 24 menu checks and 16 reflow equivalents passed. Appearance tests passed 208 checks and 16 contrast runs. Source browser passed 180 page cases, 18 game links and 78 disclosures. Eight Docs search states and four links passed. All 18 draft cases and 18 visual states passed with a minimum sampled CTA contrast of 8.00 to 1.
- 28 automated accessibility scans reported no violations. Manual contrast review, physical devices and other browser engines remain outside this evidence.
- Enquiry regression passed six synthetic client cases, database reopening and private owner journey with seven local captures. No real email or customer data.

Ignored screenshots are in `.wrangler/p04-interactions/before/` and `.wrangler/p04-interactions/after/`. Combined preview JS increased by 969 bytes and CSS by 3,593 bytes in local HTTP response bodies. No additional requests, animation library or new assets were required. This comparison does not measure production performance.

Production access, privacy, delivery, rights and activation gates from Prompt 03 remain unchanged. Dedicated N3X work is deferred.

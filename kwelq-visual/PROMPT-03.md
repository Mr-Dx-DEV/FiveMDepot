# Prompt 03 · Four-site refinement

Local review on develop, 20 December 2026. This records work on top of an already dirty tree. No release approval. [Prompt 02](../kwelq-admin/AGENCY-ENQUIRIES.md) remains the reference for synthetic persistence, private owner review and captured replies. No change to its database, migrations, owner runtime, authentication or delivery. Public enquiries and sales remain closed.

## Review

Run `node kwelq-visual/sources.mjs --refined` only if the loopback review is stopped. Open http://127.0.0.1:8883/agency/ and use the four-site switcher. The other roots are /store/, /docs/ and /support/. Port 8802 is the older source snapshot, 8864 is the separate draft and 8882 is the earlier synthetic client. Use fictional values only.

- Agency has a more direct introduction, technical service labels that stay on one line for the index, a brief-to-handover explanation and a clear jump from /agency/quote to the separate draft checker. The capture form retains its real handler, with field-level validation help and focus recovery.
- Store retains the illustrative showcase and example code. Test a search with no matches and clear it, then open /store/free/fivem and expand Free items. All categories remain empty. Compatibility and installation planning are available without a product.
- Docs has a searchable guide index, mobile disclosure, current page, previous and next navigation. On /docs/compatibility use Space on a checkbox and clear the checklist. The counter is page-local, with no added storage.
- Support separates agency work, N3X orders and troubleshooting. Try /support/search?q=agency in dark mode and an unmatched query. The prior washed-out dark search panel was corrected.
- All sites use early same-origin palette selection, focus offsets, a short-viewport header fallback, current navigation and a grouped footer. Only the exact public contact text is excepted by the email screening rule. Mail delivery is unverified. Saved theme is per origin.

## Verification

Commands from the repository root, using existing dependencies and in-memory candidates, with public output directories left intact.

```powershell
npm.cmd run typecheck
node node_modules/typescript/bin/tsc -p apps/tsconfig.json
npm.cmd run lint
node --test apps/public.test.mjs
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs
node kwelq-admin/enquiry-browser.mjs
node kwelq-visual/appearance.mjs --sources
node kwelq-visual/browser.mjs --sources
node kwelq-visual/enquiry.mjs --sources
node kwelq-visual/search.mjs --sources
node kwelq-visual/audit.mjs --sources
node kwelq-visual/four-sites.mjs --sources
```

- Both type checks and lint passed. Public suite 7/7, included in 55/55 aggregate. Five deterministic in-memory candidate builds, 66 sitemap routes and 113 internal targets. No full legacy npm test or disk build.
- Prompt 02 regression passed six client journeys with synthetic data, database reopen, private owner journey and seven captures. No outbound mail.
- Appearance 208 checks, 16 automated contrast runs. Source browser 180 page checks, 18 game links and 78 category disclosures. Enquiry 18 draft cases and 18 visual states, sampled minimum contrast 8.00 to 1. Docs search eight states and four result links. Audit 28 scans with no reported violations and some manual contrast review still needed.
- Four-site test passed 224 layouts across 14 paths in both palettes at 320, 375, 400, 768, 1024, 1280, 1440 and 1920 CSS pixels, 24 launcher or menu cases and 16 reflow equivalents. These use desktop Chrome viewport emulation, no real devices or assistive technology certification.
- Ignored evidence under `.wrangler/p03-four-sites/before/` and `.wrangler/p03-four-sites/final/` includes 40 full-page PNGs per set at 400 and 1440 in light and dark, thumbnails and metrics.json. Intermediate captures are separate. Each metrics entry records horizontal overflow in pixels, page height, encoded HTML bytes and a local paint sample in milliseconds. No field performance conclusions. New pre-paint script adds one 399-byte same-origin request locally.

## Source record

Modified existing files in this working tree

- `apps/asset-policy.mjs`
- `apps/site.ts`
- `apps/ui.ts`
- `apps/public.test.mjs`
- `apps/site.css`
- `apps/site.js`
- `apps/agency/index.ts`
- `apps/agency/enquiry.ts`
- `apps/agency/theme.css`
- `apps/agency/theme.js`
- `apps/store/public.ts`
- `kwelq-visual/storefront.css`
- `kwelq-visual/showcase.js`
- `apps/docs/public.ts`
- `apps/docs/theme.css`
- `kwelq-visual/guides.mjs`
- `apps/support/index.ts`
- `apps/support/theme.css`
- `kwelq-visual/sources.mjs`
- `docs/project/TASK_TRACKER.md`

Created

- `apps/appearance.js`
- `kwelq-visual/four-sites.mjs`
- `kwelq-visual/PROMPT-03.md`

## Remaining boundaries

No new brand or game assets. Keep the KQ reference and existing assets pending final production approval. The illustrative driving scene and authored landscapes are illustrative only. No game screenshots, game logos, actual item pages, prices or third-party rights clearance were added. The attributed Employment for LB Phone resource remains held in the FiveM source data. No changes to access controls, catalogue, provider activation, indexing gates, cloud, credentials, commits or deployment. Real identity, storage, retention, delivery, permissions and launch checks remain outstanding. Any later interaction work must preserve reduced motion and leave dedicated N3X media work separate.

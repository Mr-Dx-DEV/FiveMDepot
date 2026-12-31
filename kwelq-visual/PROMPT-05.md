# Prompt 05 · N3X showcase

Local checkpoint on develop, 20 December 2026. Follows [Prompt 04](PROMPT-04.md). The revised hero is integrated into the public Store entry point. The older illustration preview on 8884 and review overlay on 8864 are separate snapshots. No publication or release approval.

## Review locally

Open http://127.0.0.1:8885/store/ or run `node kwelq-visual/sources.mjs --showcase` only if stopped. This is a loopback-only in-memory preview with remote requests disabled. Use no real data.

- With normal motion the Games view advances every three seconds while visible. The abstract canvas scatters and reassembles. It does not depict a particular game. The pointer and keyboard can trigger a brief localized ripple. Coarse pointers use a lighter static field for each game.
- View categories opens the active directory route. Entering the link with the pointer or keyboard pauses the rotation so its destination stays stable. Previous, Next, Left, Right, Home and End give manual control. Play resumes after a manual step or pause. Pause persists across view switches.
- Choose Code for a static Lua example with syntax highlighting and continuous scrolling. The repeat used for looping is hidden from assistive technologies. Focus, touch or wheel interaction with the listing switches to manual reading. Step controls move by part of a page. Play returns to scrolling. No code executes.
- With reduced motion enabled both views stay manual. With JavaScript disabled the first category link and all nine directory links remain available.

## Media decision

Reviewed `apps/media`, `apps/public-media.mjs`, `apps/media.json`, [project art notes](../docs/project/KWELQ_DESIGN_SYSTEM.md), relevant local filenames and the provenance notes in [REVIEW.md](REVIEW.md). No local evidence matched a specific gameplay capture or official game logo to permission for this commercial storefront.

| Directory | Evidence gap |
| --- | --- |
| FiveM, RedM | No confirmed permission for this use of Rockstar or Cfx imagery or marks. Legacy product and article images are outside the public allowlist. The owner's fan-use lead is insufficient. |
| Minecraft | No identified approved capture or logo. The owner's promotional-use lead remains unresolved. |
| Luanti | No matching local Mineclonia or Minetest capture. The supplied Antimundo and 2012 Minetest leads lack independent confirmation of versions, authors, underlying texture and mod credits, privacy, edits and applicable share-alike terms. |
| Terraria, Valheim, Rust, ARK, Factorio | No local capture, official game mark or corresponding commercial-use record approved for this placement. |

Before inclusion, match exact file and version, creator, rights holder, source, branding terms and allowed placement. Record commercial display, editing and particle-treatment permission, any player privacy decisions and all required visible credits, links and changes. These open questions are not legal clearance. No external sources were contacted.

The previous generated driving illustration remains at `apps/media/n3x.webp`. The authored landscapes remain in `kwelq-visual/showcase.mjs`. Neither is paired with game names or shipped in the new candidate. The Store returns 404 for /n3x.webp. Existing KQ and N3X identity, fonts, notices and decorative directory contours remain. All products, downloads and purchases stay closed.

## Verification

```powershell
npm.cmd run typecheck
node node_modules/typescript/bin/tsc -p apps/tsconfig.json
npm.cmd run lint
node --test apps/public.test.mjs
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs
node kwelq-visual/game-stage.mjs
node kwelq-visual/browser.mjs --sources
node kwelq-visual/four-sites.mjs --sources
node kwelq-visual/appearance.mjs --sources
node kwelq-visual/interactions.mjs
node kwelq-visual/audit.mjs --sources
```

- Both type checks and lint passed. Seven public tests included in 55/55 passing tests. Five deterministic in-memory candidates cover 66 pages and 113 internal destinations. No disk rebuild or full legacy npm test.
- Game-stage browser test passed 117 game layouts at 13 widths from 320 to 1920, all nine link destinations, empty category counts, normal and reduced motion, pause/resume, keyboard handling and pointer response. Two consecutive automatic transitions measured 3,009 ms apart. Observed the 604 px code repeat cross its seam after 24,088 ms, maximum sampled step 2 px. The pointer test compares two settled frames because readback antialiasing varied between initial and settled samples.
- Source browser passed 180 page checks, 18 links and 78 disclosures. Four-site checks passed 224 layouts, 24 menus and 16 reflow equivalents. Appearance passed 208 checks and 16 contrast runs. Interaction regression passed 16 journeys and 32 focus transfers. The 28 automated accessibility scans reported no violations. Manual contrast review remains necessary.
- Additional local Chrome checks covered standalone Store candidate links and Code at 320 and 1440, reduced-motion switching while scrolling, script-free fallback, and the separate draft filter. Physical devices, other engines and screen-reader behavior were not certified.
- Ignored screenshots in `.wrangler/p05-showcase/before/`, `after/` and `widths/`. Local response comparison against port 8884 found 15,047 fewer HTML bytes, 23 more shared JS bytes and 7,095 more shared CSS bytes. The former 161,728-byte driving image is no longer requested. These are loopback body sizes, not field metrics.

## File record

Modified existing working files

- `apps/store/public.ts`
- `apps/asset-policy.mjs`
- `apps/public-media.mjs`
- `apps/public.test.mjs`
- `kwelq-visual/browser.mjs`
- `kwelq-visual/local.mjs`
- `kwelq-visual/showcase.js`
- `kwelq-visual/sources.mjs`
- `kwelq-visual/storefront.css`
- `docs/project/TASK_TRACKER.md`

New files

- `apps/store/showcase.css`
- `apps/store/showcase.js`
- `kwelq-visual/game-filter.js`
- `kwelq-visual/game-stage.mjs`
- `kwelq-visual/PROMPT-05.md`

The directory filter was extracted unchanged for reuse by the deployed-source candidate and legacy review overlay. Prior enquiry, owner workflow, catalogue records and release restrictions are untouched.

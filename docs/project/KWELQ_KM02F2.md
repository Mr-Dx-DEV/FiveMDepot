# KM02F.2 · Visual editor and visibility review

19 December 2026 · local candidate awaiting owner review. KM02F.1B was accepted for local development. The launch freeze and MP34B HOLD continue.

[Admin](http://127.0.0.1:8840/) · [Visual editor](http://127.0.0.1:8840/#store/layout) · [Recordings and comparison](http://127.0.0.1:8840/#store/tour) · [Agency](http://127.0.0.1:8841/agency/) · [N3X](http://127.0.0.1:8841/store/) · [Docs](http://127.0.0.1:8841/docs/) · [Support](http://127.0.0.1:8841/support/)

Use the file chooser with `.wrangler/km02f1/owner.key`. The local login rotates this file. Never paste or share its contents. The server binds loopback. The 8832 alias and protected studio keep the existing routing. The admin and its evidence remain outside public builds.

## Review in the dashboard

1. In Visual editor, search for Browse resources. Edit the label and select a destination. Wait for the draft indicator and use the viewport controls. Compare with the separate managed site before publishing.
2. Filter for Slide, move a slide by dragging or using the order buttons, then hide one. Test the remaining picker and Code. Use Undo and Redo. A confirmed local publish creates a numbered revision. Select an older one, restore it into the draft and confirm a new publication to roll back. Use Reset component to restore the template value.
3. Compare [previous queue](http://127.0.0.1:8840/evidence/previous.png) and [new queue](http://127.0.0.1:8840/evidence/queue.png). Watch [editor](http://127.0.0.1:8840/evidence/editor.mp4) and [review](http://127.0.0.1:8840/evidence/queue.mp4) in an authenticated owner session. The recordings show isolated QA changes. The existing storefront artwork and motion are retained. Direct links require the same signed-in browser.
4. Open [Games](http://127.0.0.1:8840/#store/games) and [Community](http://127.0.0.1:8840/#store/community). Create a profile for discovery terms and preferred frequency. Link a Game record by its profile slug for artwork, summary and compatibility. Use the media library to upload rights-cleared files first. A disabled or hidden linked game blocks its collection. An archived override returns control to the profile. Profiles with no eligible items stay absent. Native paid and pinned compatibility still requires recorded evidence.
5. Review [Themes and motion](http://127.0.0.1:8840/#store/themes), [SEO](http://127.0.0.1:8840/#store/seo) and [Assistant settings](http://127.0.0.1:8840/#store/assistant). Assistant settings and the existing simulation stay private. No widget, audio or AI retrieval was started.

## Inventory and boundaries

The complete local index is `.wrangler/km02f2/inventory.json`. It contains the page, region, stable key, label, kind and field list for each detected target. 6,170 occurrences on 123 routes include recurring navigation and footer elements. The denominator is the 61 previous pages, the directory root, nine game pages and 52 detail pages. Counts describe exposed controls, not individual test assertions.

| Target | Occurrences | Editing surface |
|---|---:|---|
| Links and category links | 2,910 + 36 | Text, visibility, eligible local destinations, order within supported groups |
| Sections and cards | 217 + 187 | Order within parent, background, paired colors, video and poster, visibility dates, CSS motion |
| Headings, copy and text runs | 208 + 1,710 + 461 | Text and visibility. A whole heading override supersedes inner text runs |
| Images, slides, terminal lines, controls | 55 + 3 + 9 + 5 | Published artwork, alt text, ordering, inert text, selected control labels |
| Metadata | 369 | Existing title, description and Open Graph text. Use page settings for canonical and social image |
| Content library | Per site | Existing page, menu, footer, service, portfolio, FAQ, knowledge, product, SEO, section, scheduling, history and bulk record operations |
| Themes | Per site | Existing preset controls and rollback. Store includes Classic Motion, letter dance and image particles |
| Hosting | Store only | Private drafts for VPS, game hosting and dedicated servers. Location, region, CPU, RAM, storage, bandwidth, OS, interval, currency, monthly and annual minor-unit values and visibility preference. No public plans or provisioning |
| Community | 156 distinct IDs | 52 imported, 89 pending, 3 duplicates and 12 rejected. 82 pending fail an evidence gate and seven can be reviewed manually. No decisions changed in the owner profile |

### Remaining fixed or constrained behavior

| Area | Limit |
|---|---|
| Template code | Controller-generated dialogs, search suggestions, forms, feedback text, icon paths, code syntax, visual effects and some nested strings remain implemented in code. Mode controls and legal, attribution or commerce constraints are protected. No arbitrary DOM, HTML, JS, CSS or iframe injection |
| Local presentation | Hiding a placement changes that page only. Hide the source page, record, media asset or directory item to revoke access across surfaces. New targets use structural keys. A changed source template or renamed anchor can require reconciling unavailable overrides. Reordering stays within supported siblings. Component motion controls affect CSS, while the preset controls handle canvas and letter choreography |
| Visibility | Listed is discoverable. Unlisted keeps the direct page available while removing discovery links and indexes. Private removes the page from the managed preview. Schedule dates are UTC, evaluated on the next request. Independently published assets have their own access controls. Existing browser tabs may need a reload |
| Editorial operations | The visual editor is limited to Owner and scoped Administrator. Other roles retain scoped record tools. Changes are page revisions, with no live collaborative merge. Conflicting saves require reopening the page. The 30-minute editing token is session-bound |
| Providers | Only local directory decisions and profile preferences are writable. Live rechecks, imports, refresh execution and cron are off in this candidate. The two pinned resources, 72 owner selections and 29 known Tebex packages keep their existing evidence and routing. The live inventory total remains unverified. No payment, provisioning, public review or AI activation |
| Backup | The D1 simulation covers revision data, including layout namespaces. Media bytes, local authentication and directory preference files are outside the D1 dump. Preserve those separately in protected local storage. No live restoration or hosted test |

## Implementation and security

`kwelq-compose/server.mjs` verifies inherited inputs, composes a sibling runtime from the approved modules and starts the existing application. `extend.mjs` binds the additional dashboard, offline queue, permissions and rendering. `layout.mjs` performs validation, versioning and HTML projection. `layout.js` and `layout.css` implement the editor. Local D1 uses the existing parameterized revision and audit tables under separate draft and layout namespaces per site. Publication checks the session, role, site, preview token, base version, draft version, known target fields, route allowlist, media type and ownership, order, schedule and contrast. Private previews require the initiating session. Authenticated writes retain origin and CSRF checks. Responses are no-store and noindex.

The old renderer removed all scripts when one block was absent and also served an empty script. This candidate filters the rendered nodes and embedded search/product rows, prunes unavailable saved items and pairs surviving artwork and selectors. The Support topic listener tolerates its section being missing. Scripts remain available to unrelated controls. The source-level adapter depends on the frozen bundle shape. Revalidate controller and index extraction when upstream inputs change. There is no AI index or retrieval endpoint to test. Future retrieval must consume the same authorized view and remove revoked records before lookup.

## Local verification

- Typecheck and lint passed. 61 focused application, provider, directory, build-boundary and component checks passed. Prior seals passed for admin, Classic, Motion and directory. Original signed checkpoints remain separate.
- 1,183 Worker tests passed. All seven `broken.inputGateBroken` messages reproduced in a nine-test subset on three local files. One came from the identity claim guard, five from lifecycle seal checks and one from upgraded deletion records. See `worker/test/workers/account-lifecycle-seals.test.ts` lines 76–79, `identity-review.test.ts`, `account-seals-upgrade-lifecycle.test.ts` and `.wrangler/km02f2/isolated.log`. These tests intentionally reject incomplete writes at deferred foreign-key commit. The stack names Miniflare D1 entry line 111. No constraint or warning was suppressed. An initial filtered run omitted the required setup stage and failed. Including the prepared stage reproduced all seven with the rollback assertions passing. This remains a local runtime diagnostic.
- Isolated browser tests exercised draft isolation, invalid input, stale writes, seven non-owner roles, missing CSRF, workspace separation, local refresh refusal, media playback and archive checks, scheduled visibility, linked RedM artwork and compatibility, subcategories, private plan validation, community bulk hide and restore, profile changes and evidence gates. No real approvals were made.
- Hiding and restoring 11 built-in blocks kept the client loaded. A separate sweep covered 48 sections and cards. One missing Support listener and an offset bug in filtered JavaScript were corrected and retested. A concurrent test run returned 409 as designed. The sequential rerun passed. The final isolated restart retained the video, CTA and slide changes. Restore simulation in disposable D1 reproduced the 900-row dump hash and exercised migration reversal.
- Chrome opened 61 routes, measured 130 store layout combinations from 360 to 1,920 pixels and ran 16 selected store axe scans. The admin had 21 width and axe checks at 390, 768 and 1,440 pixels across seven views. No overflow or reported violations in those samples. Admin scans excluded iframe content. These are local automated samples, with no claim of exhaustive accessibility or field performance.

- The final operator check verified all 52 community detail destinations, ten listings at five widths, both ranking modes, keyboard and touch, empty search, saved items, back navigation, Unicode letter dance and real particle pixel changes. No outbound browser requests, overflow or script errors were recorded in the directory test. An owner login opened all four editors. Anonymous requests for all six new recording and still-image files were denied. No QA edits were published to the operator profile.
- Detailed local evidence in `.wrangler/km02f2/` includes `workflow.log`, `verify.log`, `special.log`, `auth.log`, `ui.log`, `qa-matrix.json`, `axe.json`, `operator-browser.json`, `interaction.json`, the isolated warning log, the inventory and private gallery. Negative tests retain their original logs. The diagnostic and integration tests are local. The entire separate legacy Node/commerce workflow was not rerun. There is no claim that every one of the 6,170 placements, all role permutations or future retrieval sources were individually exercised.

## Recovery

Use Node 22 from `.wrangler/32b/node22` in the project root. Check the PID in `.wrangler/km02f2/server.pid` and its full command line before stopping only this local server. Run `node kwelq-compose/server.mjs` to start the candidate, or `node kwelq-community/server.mjs` to run the prior operator. Never run two writers on one profile. An older runtime ignores layout namespaces and the new directory preferences. Shared D1 records and media remain shared, so use revision restore for record edits. The directory preferences in `.wrangler/km02f2/controls.json` are created on first change and override the inherited defaults locally. Prior signed artifacts, accepted archives and evidence were left intact. For test isolation use `node kwelq-compose/server.mjs --qa` with the separate QA profile and ports increased by 10000. Stop the QA process after tests. Test media and revision history belong only to that isolated test profile.

## Owner checkpoint and next assignment

Review the four page previews, visual editor, visibility behavior and pending queue together. Confirm the local editor scope or return specific changes. No automatic acceptance or authorization for another block follows.

KM02G remains unstarted. After explicit authorization, connect the four existing assistant settings to a local-only English and Bangla text widget. Design a scoped read interface that projects only listed authorized content, checks page and source status on each retrieval, enforces kill switches and limits, and invalidates removed records. Test cross-workspace denial, unlisted and private exclusion, hostile text, no results, consent, microphone refusal and phone layouts. Preserve silent defaults, local mocks, no accounts, financial actions or external services.

# KM02F.1B · External community resources

**Local candidate for owner review** · 19 December 2026. The owner accepted [Classic Motion](KWELQ_KM02F1_MOTION.md) for local visual use. That acceptance does not cover this directory. Block 02 remains unopened.

[Store](http://127.0.0.1:8841/store/) · [Community directory](http://127.0.0.1:8841/store/free) · [Pinned resources](http://127.0.0.1:8841/store/c/free-assets) · [Example detail](http://127.0.0.1:8841/store/free/resource/219180652) · [Owner controls](http://127.0.0.1:8840/#store/community)

Sign in at [local administration](http://127.0.0.1:8840/) with the local file picker and `E:\Project\FiveMDepot\.wrangler\km02f1\owner.key`. Keep the rotating file private. In **N3X Store → Community directory**, expand **Game inventory & verified destinations** to inspect the links. The private CSV exports are `.wrangler/km02f1b/inventory.csv` and `games.csv`. The first includes all 156 dispositions, revisions and 52 outbound URLs. Use `outbound.json` for the API response status, check time and uploaded asset counts.

## Catalogue

| Game | Found | Eligible | Imported | Duplicate | Rejected | Pending |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [FiveM](http://127.0.0.1:8841/store/free/fivem) | 27 | 10 | 10 | 2 | 1 | 14 |
| [RedM](http://127.0.0.1:8841/store/free/redm) | 29 | 12 | 12 | 0 | 1 | 16 |
| [Minecraft](http://127.0.0.1:8841/store/free/minecraft) | 29 | 12 | 12 | 0 | 5 | 12 |
| [Terraria](http://127.0.0.1:8841/store/free/terraria) | 13 | 2 | 2 | 0 | 2 | 9 |
| [Valheim](http://127.0.0.1:8841/store/free/valheim) | 13 | 5 | 5 | 0 | 0 | 8 |
| [Luanti](http://127.0.0.1:8841/store/free/luanti) | 19 | 6 | 6 | 1 | 3 | 9 |
| [Rust](http://127.0.0.1:8841/store/free/rust) | 11 | 3 | 3 | 0 | 0 | 8 |
| [ARK](http://127.0.0.1:8841/store/free/ark) | 9 | 2 | 2 | 0 | 0 | 7 |
| [Factorio](http://127.0.0.1:8841/store/free/factorio) | 10 | 4 | 4 | 0 | 0 | 6 |
| **Unique IDs** | 156 | 52 | 52 | 3 | 12 | 89 |

The game rows count distinct IDs associated with each game. Four projects support both FiveM and RedM. Those are EasyAdmin, txAdmin, pma-voice and ox_target. They each have one detail page. The unique total counts each once.

- Started with all 36 supplied IDs. Ran 32 public GitHub repository searches across nine games, sorted by stars descending, with five results requested per query on the first page. GitHub returned 156 search hits. Together with the supplied IDs and one upstream resolution there were 193 observations. Collapsing 37 repeated observations left 156 IDs. No search page in the saved snapshot reported incomplete results. This is a bounded sample, not a global ranking.
- The 52 imports comprise 15 seeds and 37 additional discoveries. All have public metadata, README evidence, a source revision and an accepted license identifier. Forty-six use original editorial annotations with automated evidence checks. Six additional projects entered through generic game and category rules. No third-party code, README bodies, screenshots or release files are distributed. Original category illustrations are generated locally.
- The three duplicate dispositions are the already represented qb-core and illenium-appearance upstreams and the Luanti mapper fork. The upstream mapper is recorded separately and held for licensing evidence. GitHub denied a lineage request for one historically disabled, excluded owner fork. It was left excluded, without a retry or alternate access. Its upstream remains unconfirmed. Available public owner lineage and the entire 72-ID owner selection are excluded from independent import. The two previously approved pins retain their attribution and destinations.
- The 89 holds comprise 38 unresolved licensing or access cases, 17 provenance or safety checks, 14 stale projects, 12 maintenance or access caveats, seven suitability checks and one game or edition uncertainty. Twelve were excluded on scope or risk rules. A rule flag is a review disposition, never a finding that an author acted improperly.
- Final targeted refresh ended 19 December at 05:38:16 UTC. All 52 destinations had matching GitHub API HTML URLs. Twenty-two release pages had uploaded assets and 30 link directly to the upstream repository. No file was downloaded or tested. Compatibility comes from available upstream evidence. Check prerequisites and exact game versions before installation. The project-version selector distinguishes release tags from source-only revisions. This directory does not certify software safety, guarantee free dependencies or offer N3X support.

## Operator guide

The browser reads the local snapshot. Only the explicit importer makes public metadata and README requests. No provider key belongs in this application. Use the installed GitHub CLI in its existing authenticated environment. No GitHub write action exists in the importer.

1. Use **Game profiles & search aliases** to add or edit games, order and visibility. An enabled profile needs eligible records to appear. Profiles accept category and search aliases such as `Mods|topic:luanti-mod`, one per line. Limits are 250 profiles and 16 queries per profile. FiveM stays first by default. Factorio is the additional game chosen on the strength of repository evidence. Native collections and external directory profiles have separate controls.
2. Use **Discovery & update history** to start a refresh, check status, resume a paused job or review the staged difference. Inspect the list of new, changed, missing and star-count changes before applying a snapshot. All eligible projects enter as a batch. A targeted recheck uses the same staging step. Restore snapshot exchanges the active and preceding local catalogues. Owner decisions live separately and survive refresh and recovery.
3. Use **Repository queue** to search, filter, select pages and hide or restore selected records. Inspect one record to edit its summary, pin the current verified revision, approve where evidence permits, feature, reject or recheck. Revision drift holds pins for review. Rejection persists. Restore acts on hidden items. No button overrides a missing licence, blocked owner identity or unsafe link. Editor picks appear only after featuring a visible item.
4. The following alternatives run from the project root in PowerShell. Run one job at a time. The first command stages a fresh bounded scan. The second continues a saved cursor after a budget or rate-limit stop. The third reuses evidence less than 24 hours old. The final commands verify eligible destinations and regenerate the reports after applying a snapshot.

```powershell
.wrangler\32b\node22\node.exe kwelq-community/discover.mjs --refresh --pages=1 --size=5 --budget=790
.wrangler\32b\node22\node.exe kwelq-community/discover.mjs --budget=790
.wrangler\32b\node22\node.exe kwelq-community/discover.mjs --incremental --budget=190
.wrangler\32b\node22\node.exe kwelq-community/verify.mjs
.wrangler\32b\node22\node.exe kwelq-community/report.mjs
```

Search pages are capped at four, page size at 25 and a job budget at 1,400 requests. Rate-limit reset and retry headers control backoff. A non-rate access denial stops discovery for operator review. Never work around a challenge. If the process is interrupted, check for an active importer before retiring a stale `.wrangler/km02f1b/running` marker. Scheduled discovery stays disabled. No background network activity is required for browsing.

## Verification and boundaries

- TypeScript checks, scoped lint and 55 focused Node tests passed. The six directory tests cover stable IDs, owner separation, forks, untrusted markup, URL rules, visibility decisions, pinned revisions, budget resumption, rate limits and refusal handling. HTTP 429 recovery and refusal branches used isolated mock transport. Real search, README assessment and destination verification used public GitHub metadata.
- Chrome checked all 61 prior routes and 130 legacy store width combinations. The all-games list and nine game lists were checked at 360, 390, 768, 1366 and 1920 pixels. Detail pages were checked at phone and desktop width. Search, all six filters, both rankings, saved items, empty states, touch, keyboard, history navigation, letter dance and reduced motion were exercised. The filtered view uses actual star counts and GitHub push times. A transient filter contrast failure was fixed by keeping label opacity constant.
- The isolated QA profile exercised admin controls, role and CSRF denial, empty games, batch hide and restore, pinning, approvals, persistent rejection and restart. All 104 non-imported detail paths returned 404, alongside four invalid or reserved paths. No QA record is in the active operator profile. Browser activity did not call GitHub. Checkout, MP34B HOLD, disabled hosting, the 29 historical Tebex products and owner review restrictions are unchanged.
- Scope is local Chrome with emulated touch, sampled accessibility and focused regression checks. No third-party software was executed, hosted environment tested or launch approval granted.

## Recovery

The extension lives in `kwelq-community/`. All mutable records, staging snapshots, browser evidence and the incremental archive stay outside public assets in `.wrangler/km02f1b/`. Older reports, KM03 signatures and source evidence remain independent.

To revert the running candidate, verify that `.wrangler/km02f1b/server.pid` identifies the local `kwelq-community/server.mjs` command in this workspace. Stop only that process, then run `.wrangler\32b\node22\node.exe kwelq-dance/server.mjs`. To resume the directory once those ports are free, use `.wrangler\32b\node22\node.exe kwelq-community/server.mjs`. Both reuse the approved local operator profile and its rotating owner key. No database migration is required.

**Owner decision pending** · Review the nine local collections and any held resources with additional provenance. No reselection of the original owner inventory is needed. Stop before Block 02.

# KWELQ — PROMPT 13 COMPLETION REPORT

20 December 2026 · develop · Local verification complete within the exclusions below. **Release remains blocked.** Prompt 14 has not started.

Reviewed the [Prompt 12 checkpoint](PROMPT-12.md), [gallery](gallery-12/index.html), [audit](gallery-12/audit.json), repository instructions, project plans, security audit and tracker. Preserved earlier edits, build directories and gallery evidence. The initial grouped Git status had 88 modified paths, one deletion and 157 untracked entries. Nothing staged. No runtime, schema, configuration, rights, commerce or delivery changes.

## Findings and corrections

- **Existing package checks failed.** The closed verifier expected 61 pages and stopped on 16 Agency routes versus 17 expected. Three of four older app tests failed. They expected retired media, an unpublished Minecraft category and the previous price presentation. Further inspection found outdated listing, pagination and fragment checks. The tests now require the exact current asset sets including appearance.js, 16 Agency, 34 Store, 7 Docs and 9 Support routes, valid anchor destinations, a genuine category with a separate unknown-game 404 and closed public filters. The local-only catalogue check collects the 29 paid records across four pages and verifies source, price, unavailable state and absence of delivery links. Held records remain excluded.
- **Five existing Worker assertions failed** in the first full run, with 1,178 passes. Four identity, staff and commerce checks stopped at 0031. The recovery fixture removed the last migration, which now removed Agency intake and left both commerce prerequisites intact. The ordered chain includes 0032_agency_enquiries.sql and reserves 0029. Replay counts track the full chain. Separate negative cases now remove 0030 and 0031 by name. Both full retests passed all 1,184 tests in 95 files. No migration or recovery rule changed.
- **Isolation setup failures resolved.** The first runner pointed one directory too high for Vitest and omitted the parent TypeScript config. The local D1 CLI guard then shadowed the installed Wrangler API for recovery and server tests. Corrected the path and config, forwarded both installed API functions and reran the affected suites. These failures belonged to the new runner.
- **No unresolved failing assertion or reproduced application regression in the executed scope.** Seven workerd `broken.inputGateBroken` diagnostics occurred on each passing Worker run. The count matches [the earlier negative-path review](../docs/project/KWELQ_KM041.md). Interleaved output cannot independently identify each cause. A positive-path recurrence or changed count needs investigation.

## Verification

| Area | Observed results |
| --- | --- |
| Build integrity | All five isolated builds verified twice against their manifests. All five hashes matched the in-memory candidates. Closed-package verifier passed 245 checks, 110 internal targets excluding same-page main skips and zero outbound calls. The source sweep covered 66 sitemap pages and 176 unique links including main skips. All four disk-package tests passed, including synthetic preview denial and signed test assertions. |
| Type and style | Root Worker and Node TypeScript projects, app TypeScript, ESLint and all 16 legacy JavaScript syntax checks passed. |
| Integrated tests | 80/80 passed, covering current source packages, private modules and earlier integration fixtures. Seven additional legacy admin tests passed in isolated storage. |
| Agency | 75 service steps, 12 briefs, 97 layouts and four scans passed. Six client cases, persistence after reopening, manual acceptance, pricing, scope, assignment, captured replies, retry, duplicate, rollback and access controls passed. |
| Catalogue and N3X | Four catalogue journeys, 98 layouts and 12 scans passed. Search, category, filters, sort order, paging, preview and detail checks covered the closed directory and explicit local review. Employment for LB Phone remained a third-party FiveM free resource with attribution and licensing caveats. All 31 held records stayed out of public builds. N3X passed 117 layouts, nine links, rotation, manual controls, pause, resume and reduced motion. The 612 px code loop wrapped after 24,428 ms with a maximum observed 1 px step. |
| Recruitment, reviews, support and owner | Four journeys per suite, 116 layouts and 108 automated scans passed. Covered private PDF and link access, manual hiring and assignment, expiry, moderation, rating eligibility and totals, owner responses, notes, search, workspace denials, conversation history, stale writes, meeting decisions, daylight-saving gaps and folds, fractional offsets, conflicts, restart and recovery. |
| Documentation and navigation | Search, guide contents, anchors, breadcrumbs, code copy and manual fallback passed. Public checks covered 180 page cases, 18 links, 78 disclosures, 224 responsive cases, 24 menus, 16 reflow cases, 208 appearance checks, 16 interaction journeys and 32 keyboard transfers. |
| Rendered candidates | 384 cases across 320, 360, 390, 480, 600, 768, 940, 1024, 1280, 1440, 1600 and 1920 CSS pixels, both themes and both motion preferences, 120 menu keyboard sequences, 32 scans and four guide startup checks passed. Gallery validation passed 64 images, 32 comparisons and four scans. |
| Legacy | Production-format and preview-format local builds each verified 71 files, 1.92 MiB. Worker suite passed as above. Node passed 63 tests in 11 files with two exclusions. Covered assets, containment, storefront adapter, local server and catalogue D1, identity separation, offline staff, owner guard, product import refusal, hosted page assembly and synthetic recovery. All 11 ignore paths matched in the separate root check. |

## Contrast follow-up

The general audit again reported zero violations and 26 incomplete color-contrast cases across 28 route and width pairs. The matching light-theme pass measured 294 text targets on those 26 pages. Docs search had no incomplete targets at either width.

The [per-target evidence](contrast-13.json) includes both themes across 84 page states. The 390 px reduced-motion cases contributed 298 measurements. The 1440 px cases contributed 290 with normal motion and 292 with reduced motion. **All 880 measurements had visible pixel samples and met their thresholds. The lowest ratio was 5.77:1.**

The local source preview uses the installed Chrome, axe and Sharp. The check finds indeterminate elements, reads foreground color, opacity, text size and weight, then compares paired full-page captures before and after making text fill transparent. For pixels with at least 12 levels of channel difference it compares the computed foreground with the exposed background. It applies 4.5:1 to ordinary text and 3:1 to large text, rounding observed minima down to two decimals. Desktop animations are paused for sampling. This resolves the sampled text follow-up locally. Axe still reports the underlying incomplete checks. Other animation frames, control boundaries, focus indicators and assistive technology require separate review. No palette change was justified.

## Commands and isolation

Ran from the repository root with installed Node v26.13.0, PowerShell and desktop Chrome. The repository pins Node 22. The following reproduces the final checks. Output filtering limits log disclosure and preserves process exit codes. Choose a new evidence filename on repeat because the contrast script exclusively creates the output.

```powershell
$env:npm_config_offline='true'; $env:npm_config_update_notifier='false'; npm.cmd run typecheck; if($LASTEXITCODE){exit $LASTEXITCODE}; node node_modules/typescript/bin/tsc -p apps/tsconfig.json; if($LASTEXITCODE){exit $LASTEXITCODE}; npm.cmd run lint; if($LASTEXITCODE){exit $LASTEXITCODE}; npm.cmd run check-js-syntax
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs apps/catalogue.test.mjs kwelq-admin/recruitment.test.mjs kwelq-admin/reviews.test.mjs kwelq-admin/support.test.mjs kwelq-admin/owner.test.mjs
node kwelq-visual/browser.mjs --sources
node kwelq-visual/service-journey.mjs
node kwelq-visual/catalogue-journey.mjs
node kwelq-visual/game-stage.mjs
node kwelq-visual/four-sites.mjs --sources
node kwelq-visual/appearance.mjs --sources
node kwelq-visual/interactions.mjs
node kwelq-visual/compare.mjs check
node kwelq-visual/gallery-check.mjs
node kwelq-visual/audit.mjs --sources
node kwelq-admin/owner-browser.mjs
node kwelq-admin/recruitment-browser.mjs
node kwelq-admin/reviews-browser.mjs
node kwelq-admin/support-browser.mjs
node kwelq-admin/enquiry-browser.mjs
node kwelq-visual/contrast.mjs kwelq-visual/contrast-13.json
node kwelq-visual/isolate.mjs apps 2>&1 | ForEach-Object { $line = $_.ToString(); if ($line.Length -lt 220 -and $line -notmatch '(?i)token|password|secret|assertion[:=]|cookie|@.*\.|<html|mailto|key:|jwt|bearer') { $line } }; exit $LASTEXITCODE
node kwelq-visual/isolate.mjs admin 2>&1 | ForEach-Object { $line = $_.ToString(); if ($line.Length -lt 220 -and $line -notmatch '(?i)token|password|secret|assertion[:=]|cookie|@.*\.|<html|mailto|key:|jwt|bearer') { $line } }; exit $LASTEXITCODE
node kwelq-visual/isolate.mjs preview 2>&1 | ForEach-Object { $line = $_.ToString(); if ($line.Length -lt 220 -and $line -notmatch '(?i)token|password|secret|assertion[:=]|cookie|@.*\.|<html|mailto|key:|jwt|bearer') { $line } }; exit $LASTEXITCODE
node kwelq-visual/isolate.mjs workers 2>&1 | ForEach-Object { $line = $_.ToString(); if ($line.Length -lt 220 -and $line -notmatch '(?i)token|password|secret|assertion[:=]|cookie|@.*\.|<html|mailto|key:|jwt|bearer') { $line } }; exit $LASTEXITCODE
node kwelq-visual/isolate.mjs legacy 2>&1 | ForEach-Object { $line = $_.ToString(); if ($line.Length -lt 220 -and $line -notmatch '(?i)token|password|secret|assertion[:=]|cookie|@.*\.|<html|mailto|key:|jwt|bearer') { $line } }; exit $LASTEXITCODE
git --no-optional-locks check-ignore --no-index .env.local .dev.vars.preview config.local.php tmp/test.pem db.sqlite-wal customer.dump credentials.json backups/users.sql uploads/proofs/test.png local.key db.sql.gz
```

The two preliminary contrast runs used `node kwelq-visual/contrast.mjs .wrangler/p13-contrast-a.json` and `node kwelq-visual/contrast.mjs .wrangler/p13-contrast-b.json` during development. The final JSON supersedes both.

[The isolation runner](isolate.mjs) creates new ignored directories below `.wrangler/prompt13-*` with local-only child settings and fresh output paths. No install. It copies required source and existing local dependencies, guards Node connections, denies outbound Worker requests in the scratch Vitest config and restricts the test CLI to local development D1 in disposable paths. It invokes the following child commands according to mode.

```text
node apps/build.mjs build
node apps/build.mjs verify
node apps/verify-closed.mjs
node --test apps/test.mjs
node --test "--test-skip-pattern=one-time keys" ../../kwelq-admin/admin.test.mjs
node scripts/build-assets.mjs --env=preview
node scripts/build-assets.mjs
node ../../node_modules/vitest/vitest.mjs run --project workers --maxWorkers=4
node ../../node_modules/vitest/vitest.mjs run --project node --maxWorkers=4 --testNamePattern "^(?!.*(?:keeps local secrets|does not provision a shared legacy administrator))"
```

Successful scratch directories under `.wrangler/` include `prompt13-apps-imZl2l`, `prompt13-admin-8opvYA`, `prompt13-preview-itqAs1`, `prompt13-workers-czZ2c5` and `prompt13-legacy-gzEHdY`. Earlier attempts remain isolated. Keep all test output private.

## Exact changed files

- `apps/test.mjs`
- `apps/verify-closed.mjs`
- `docs/project/TASK_TRACKER.md`
- `kwelq-visual/contrast.mjs`
- `kwelq-visual/contrast-13.json`
- `kwelq-visual/isolate.mjs`
- `kwelq-visual/PROMPT-13.md`
- `worker/test/workers/commerce-cases-upgrade.test.ts`
- `worker/test/workers/commerce-recovery-check.test.ts`
- `worker/test/workers/identity-upgrade.test.ts`
- `worker/test/workers/staff-authority-upgrade.test.ts`
- `worker/test/workers/staff-upgrade.test.ts`

## Exclusions and release blockers

- The aggregate root `npm test` and `npm run check` commands rebuild existing output and include out-of-scope operations. Ran their safe components in isolation. Excluded hosted-browser, hosted-commerce-browser and hosted-workerd because their shared harness invokes a deployment dry run. Excluded the separate identity and commerce browser labs and the legacy one-time owner-key case. Did not open the historical database seed. The root ignore rule was checked separately since the entire scratch tree is ignored.
- Historical `apps/browser.mjs` and `apps/motion.mjs` write to earlier evidence locations. They were left alone. The older browser sweep still assumes 61 routes and retired Employment pages. Current source journeys and the closed packages were checked instead.
- No physical device, alternate browser engine, screen reader, hosted authentication, real customer, calendar, mail or payment verification. Only synthetic submissions, isolated identities, fictional documents and local mocks were used. Existing product metadata stayed local.
- Existing rights and provenance restrictions, security findings, independent review, production identity and MFA, private storage, retention, recovery and provider verification remain open. All live intake, uploads, external communications, checkout, delivery and deployment remain disabled. No staging, commits, pushes, downloads, installations or remote changes. Stop at Prompt 13.

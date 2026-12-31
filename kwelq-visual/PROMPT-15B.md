# KWELQ — PROMPT 15B COMPLETION REPORT

20 December 2026 · develop · Independent clean release preparation

**Local candidate prepared. Publication remains blocked.** The four public Workers reproduce the reviewed Prompt 15A artifacts. All runs shared a Windows machine, local toolchain and evidence custody. Independent external attestation is outstanding. Two Critical and ten High findings remain open.

## Location and custody

The separate workspace is `E:\Project\Kwelq-15B-ngNy6q\`. It contains 109 files. All paths below are relative to that workspace.

| Location | Purpose |
| --- | --- |
| `candidate/kwelq.com/` | Agency, 6 assets, 16 sitemap routes, 92 checks |
| `candidate/store.kwelq.com/` | N3X Store, 7 assets, 34 routes, 146 checks |
| `candidate/docs.kwelq.com/` | Documentation, 5 assets, 7 routes, 65 checks |
| `candidate/support.kwelq.com/` | Support, 5 assets, 9 routes, 71 checks |
| `source/` | Proposed private GitHub monorepo root, 70 files, 666,772 bytes. No Git metadata. |
| `cloudflare-plan.json` | Proposed four independent build jobs with automatic builds and deployments disabled. This is a review document. The four Wrangler files are the actual closed configurations. |
| `routes.json` | Per-host route inventory and local execution counts |
| `release-manifest.json` | SHA-256 for every source file, candidate file, plan and route record. Includes excluded paths, tool requirements, replay references and all twelve open findings. |
| `SHA256SUMS.txt` | Local manifest checksum |

**Manifest SHA-256** `5c814cd7bfafde8dd08ec2d28218102d0cfc4a5ac02d4033e178c24fd1c80174`

Every host directory contains only `wrangler.jsonc`, `dist/index.js`, `dist/sha256.json` and the approved files in `dist/assets/`. The four configurations and four checksum records are control files. The 35 candidate files total 2,807,185 bytes. Only the Worker entry and its own static assets belong in a future authorized Worker release. Never serve the workspace, source tree, candidate root, manifest or operator tooling as a static site. The candidate directories are evidence copies. The configured verification commands run from the proposed source root with its matching build outputs.

| Host | SHA-256 of `dist/sha256.json` |
| --- | --- |
| kwelq.com | `527048b86f804012735750133e174371d070b641bfac30272844de93f38af8db` |
| store.kwelq.com | `24e5fae3d935859ca8798435b4bc881128c3835dab1f2e47d910908cd65919be` |
| docs.kwelq.com | `14830b2fa2e853de7f68839e6724dff81dd651bb696db5a4b671addce9b945ac` |
| support.kwelq.com | `c9b04539ea2bbfdb1371b64cc639fe4d762de309a0b7bb8550c1f63be3075fe6` |

## Source selection and proposed monorepo

Reviewed [Prompt 15A](PROMPT-15A.md), [retirement actions](RETIREMENT-15A.md), [the pinned ledger](exports-15A.json), [tracker](../docs/project/TASK_TRACKER.md), [repository instructions](../AGENTS.md), master plan, migration plan, security audit, Git workflow and current working tree. Rechecked the 15A evidence digest and all 75 approved input hashes before and after building. No historical export supplied build input. Old exports and all three Prompt 15A comparison sets were rehashed and retained.

- Use `source/` as the proposed private monorepo root. Keep `apps/{agency,store,docs,support}/`, shared `apps/` code and approved media, scoped `kwelq-visual/` modules, `kwelq-classic/classic.css`, `scripts/asset-policy.mjs` and `worker/src/domain/sanitize.ts`. See the exact `source` allowlist in the manifest. Do not import the current repository wholesale. No tracked files currently establish the full app tree.
- Of 75 pinned paths, 65 were copied unchanged. Seven preview or rehearsal paths were omitted. Three files were derived locally. `apps/media.json` contains five approved assets including font notices. The private `package.json` and minimal lockfile select only Hono, Zod, esbuild and the locked optional esbuild platform packages. Legacy scripts were excluded. Added `.node-version` and a restrictive `.gitignore`. No installation or lockfile resolution was performed.
- Keep build credentials, private data, seeds, PHP, database files, applicant documents, product inventory, restricted media, historical distributions, operator scripts, lab profiles, preview, internal administration and private services outside both trees. Only the configuration and approved output files enter the candidate. Exclusions are default-deny, with exact omitted inputs, historical media names and broader excluded path classes recorded in the manifest. No personal file inventory was collected.
- Store `app.json` still names the historical `storefront-local` source. Preserved this metadata for byte parity. The job uses `apps/store/public.ts` with an empty public records module. No historical Store implementation or inventory is copied. The existing business mailbox text in the footer is inert and requires owner verification before publication. PDF input markup remains disabled. The pre-existing Tebex support link was not followed.
- Keep the proposal private until the owner clears exposure and repository policy. Require protected review, minimal read permissions, pinned actions, disabled credential persistence, approved dependency provenance, isolated clean runners and separately controlled artifact signing. Do not enable build triggers. No workflow was installed or connected. The supplied source slice supports only the four explicit targets. Full typechecks and the broader regression harness still use the existing checkout.

## Cloudflare proposal and deployment dependencies

Each job runs in a fresh copy of `source/` from its root. Use `node apps/build.mjs build <id>` then `node apps/build.mjs verify <id>`. Always name the target. The existing builder's no-argument default also expects a preview, which this proposal excludes. Changes to shared code, policy, metadata, assets or dependency locks require all four comparisons. Keep outputs separate and require a combined link check before approval.

| ID | Worker | Source entry | Closed configuration |
| --- | --- | --- | --- |
| agency | kwelq-agency | `apps/agency/index.ts` | `apps/agency/wrangler.jsonc` |
| store | kwelq-store | `apps/store/public.ts` | `apps/store/wrangler.jsonc` |
| docs | kwelq-docs | `apps/docs/public.ts` | `apps/docs/wrangler.jsonc` |
| support | kwelq-support | `apps/support/index.ts` | `apps/support/wrangler.jsonc` |

- All four configurations require Worker-first handling and package verification. Development URLs and preview URLs are disabled. No production routes or custom domains are configured here. Confirm domain ownership, TLS, routing, the Agency www redirect, headers and cache behavior separately.
- Required binding name is `ASSETS`. **No application environment variables or secrets are required.** No DB, KV, R2, service, identity, payment, mail or calendar wiring. Keep protected preview, admin and FiveMDepot separate. Do not change existing root Wrangler configuration, route ownership or the named FiveMDepot preview `DB` binding.
- Repository runtime target is Node 22, minimum 22.19.0. This machine used Node 26.13.0 on Windows x64. Dependencies are Hono 5.0.2, Zod 4.6.7 and esbuild 0.28.2. Local execution used Miniflare 5.20261208.1 and workerd 1.20261208.1. Existing installed tool binaries were used and selected hashes are in the manifest. The build roots mirrored only local Hono and Zod JS/JSON dependencies and resolved esbuild from the checkout. No dependency directories enter the proposal. Validate the derived lock, dependency integrity and native executable on a separately trusted pinned runner. Fresh installation, hosted builder behavior, current advisories and independent signatures are unverified.

## Verification

- One joint build and four fresh single-target builds ran in `.wrangler/prompt15b-zGTY2c/`. All outputs and configurations matched the pinned 15A records. A new `restore/` under the same scratch root matched all 35 files and repeated the same route results. Scratch directories and dependencies are outside the candidate.
- Per pass, 374 checks covered 66 sitemap pages, 110 internal targets including fragments, canonical tags, GET/HEAD, POST denial, protected routes, search validation, approved asset bytes, security headers, alternate-host denial and the Agency redirect. Zero Worker outbound requests. Externally linked services were excluded. No live DNS or provider checks.
- Three new tests passed for exact scope and rejection of extra, hidden, missing, renamed, changed and invalid paths. PowerShell separately matched the 70 source hashes, 35 candidate hashes, two evidence hashes, configurations and each 15A package. The standalone [PowerShell checker](check-15b.ps1) parsed successfully but local policy blocked script execution. Policy was left unchanged. Direct PowerShell hash commands passed and a separate Node check matched the complete 109-file tree.
- Root and application typechecks, lint and 16 syntax checks passed. Integrated tests 84/84, remediation tests 4/4. Legacy build and preview profile each produced 71 files in isolation. Worker suite 1,185 passed in 95 files. Legacy Node 63 passed, two excluded. The filtered aggregate output showed six `inputGateBroken` lines. Unfiltered per-process diagnostic checks reproduced the historical 1 + 5 + 1 in negative tests and zero in the other 92 files. The aggregate discrepancy is unexplained. Do not use filtered text as an authoritative count.
- Isolated runs under `.wrangler/` were `prompt13-workers-RTg4Ll`, `prompt13-legacy-ZUetA4`, `prompt13-preview-0B2mMv` and `prompt13-diagnostics-ybindA`. The legacy seed and scratch ignore cases remained excluded. No aggregate build into existing dist, hosted dry run, credential-dependent lab, remote CI or fresh browser visual pass. Production identity and real data were not used.

### Local commands

Run from the original repository root. The generator creates a different sibling directory on each run and never updates this checkpoint. The PowerShell console-output filter for isolation runs is omitted. Re-run the final read-only command to verify this exact workspace without creating a new build.

```powershell
node kwelq-visual/release-15b.mjs
node --test kwelq-visual/release-15b.test.mjs
$env:npm_config_offline='true'; $env:npm_config_update_notifier='false'; npm.cmd run typecheck; if($LASTEXITCODE){exit $LASTEXITCODE}; node node_modules/typescript/bin/tsc -p apps/tsconfig.json; if($LASTEXITCODE){exit $LASTEXITCODE}; npm.cmd run lint; if($LASTEXITCODE){exit $LASTEXITCODE}; npm.cmd run check-js-syntax
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs apps/catalogue.test.mjs kwelq-admin/recruitment.test.mjs kwelq-admin/reviews.test.mjs kwelq-admin/support.test.mjs kwelq-admin/owner.test.mjs
node --test kwelq-visual/remediation.test.mjs
node kwelq-visual/isolate.mjs workers
node kwelq-visual/isolate.mjs legacy
node kwelq-visual/isolate.mjs preview
node kwelq-visual/isolate.mjs diagnostics
node --input-type=module -e "import {read,exactTree,digest,expectedFiles} from './kwelq-visual/verify-15b.mjs';import assert from 'node:assert/strict';const base='E:/Project/Kwelq-15B-ngNy6q/';const raw=read(base+'release-manifest.json');assert.equal(digest(raw),'5c814cd7bfafde8dd08ec2d28218102d0cfc4a5ac02d4033e178c24fd1c80174');const m=JSON.parse(raw);assert.deepEqual(m.candidate,expectedFiles());const files={...m.evidence,'release-manifest.json':digest(raw),'SHA256SUMS.txt':digest(digest(raw)+'  release-manifest.json\n')};for(const dir of ['candidate','source'])for(const [p,h] of Object.entries(m[dir]))files[dir+'/'+p]=h;exactTree(base,files);console.log('Matched',Object.keys(files).length,'files')"
```

## Approval gates and rollback

All twelve entries in `release-manifest.json` matched the historical KM04.2 IDs, names and severity. Every entry remains **OPEN**.

1. **01–05** — Obtain dated retirement or non-use evidence for database access, administrator seed imports, NextAuth trust, Resend and Google, historical hosts and repository access. Follow the [separate owner plan](RETIREMENT-15A.md).
2. **06 and 12** — Require independent custody, signed input and output hashes, locked clean-runner reproduction, tested offsite recovery and recovery objectives. This exercise restored the current candidate only. No known-good production rollback target has been established.
3. **07–09** — Verify authentication, MFA, sessions, alternate origins, private storage, consent, deletion, audit and assistant isolation under separate approval. Keep private functionality disconnected.
4. **10–11** — Resolve revision-specific rights, policies, contact ownership and provider eligibility. Keep all 29 paid and two free records held. Employment for LB Phone remains a third-party FiveM free script credited to Mr-Dx-DEV with the archive licence and UI/font notice gaps. Preserve the Devyn Backitems placement dispute, devin-monro attribution and GPL review. Keep MP34B, Stripe, Tebex transactions, downloads, real submissions and external delivery on hold.
5. **Before any release** — Identify the approved previous Worker version, assets, checksums, routes, cache policy, bindings and restoration authority for each host. Preserve FiveMDepot separately. Rehearse rollback into a fresh target and verify the four-host link set, asset hashes, headers and closed paths. On failed validation leave the existing deployment untouched. After any separately authorized change, restore only the approved prior version and matching assets/configuration if necessary. If no prior approved version exists, require an agreed closed fallback before cutover. Never roll back to the five stale exports. No migration is required by this candidate.

## Repository changes and next decision

Added `kwelq-visual/release-15b.mjs`, `kwelq-visual/verify-15b.mjs`, `kwelq-visual/release-15b.test.mjs`, `kwelq-visual/check-15b.ps1` and `kwelq-visual/PROMPT-15B.md`. Updated `docs/project/TASK_TRACKER.md`. No existing application source, provider configuration, historical export or earlier report was changed. No Git index, history, cloud or GitHub changes.

**Ready for owner review and a separately authorized independent rebuild.** No publication, hosted preview, rollout or further phase has been authorized by this checkpoint.

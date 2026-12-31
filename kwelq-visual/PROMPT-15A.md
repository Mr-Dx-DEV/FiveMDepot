# KWELQ — PROMPT 15A COMPLETION REPORT

20 December 2026 · develop · Local defensive remediation

**Decision — HOLD.** Local remediation and comparison are complete within the approved scope. **Two Critical and ten High remain open. Zero externally dependent findings closed.** The clean-build procedure is ready for an independent preparation exercise under separate authorization. No current export, protected preview, private service, public release or rollback target has production approval. MP34B remains on hold.

## Evidence and scope

Source of the exact IDs, severity and component names is the local KM04.2 register at `E:\Project\K10-042-20261219\results\Findings.csv` and the accompanying `KM04.2.md`, dated 19 December. They concern an earlier candidate. This review uses their unresolved decisions, the [owner actions](../docs/project/KM041_OWNER.md), [KM04.1](../docs/project/KWELQ_KM041.md), [Prompt 14](PROMPT-14.md), [tracker](../docs/project/TASK_TRACKER.md), repository instructions, project plans, security audit and current source. This is a same-machine engineering check. No remote or issuer state was queried.

## Remediation matrix

All statuses apply only to local work. [Separate credential retirement plan](RETIREMENT-15A.md) covers findings 01–05, including distinct Resend and Google records. No real credential was used or changed.

| ID | Severity | Affected component | Current evidence | Required correction | Local remediation status | External dependency | Verification result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Critical | Historical database credentials | KM04.2 lacks grant and reuse retirement evidence. Closed packages have no DB binding. | Retire affected grants and reuse, switch remaining consumers and end sessions. | Contained in build only. Database identifiers and connection patterns screened. | Database custodian records across grants, jobs, replicas and recovery images. | Synthetic exclusions passed. Five closed profiles passed. Issuer status unknown. |
| 02 | Critical | Legacy administrator seed | Import and replica coverage unknown. Legacy seed excluded from input set. | Reconcile every import, disable shared identities, revoke sessions and tokens, secure named MFA recovery. | Seed and admin markers rejected. Legacy source untouched. | Replica and privilege audit or documented non-import. | Synthetic default and SQL cases denied. Actual seed deliberately unopened. |
| 03 | High | NextAuth signing trust | Historical disabled template does not establish withdrawal. No provider configuration in the five packages. | Withdraw old trust from every consumer and invalidate sessions. | Signing configuration excluded. | Key lifecycle and logout evidence or proven non-deployment. | Signing marker rejected and closed config checks passed. |
| 04 | High | Resend and Google integrations | No separate issuer disposition or usage evidence. | Reconcile alert 1 and alerts 2–3 separately. Revoke affected access, restrict approved replacements. | Provider identifiers and service destinations screened. No delivery enabled. | Two issuer reviews covering domains, permissions, usage and billing. | Synthetic markers rejected. Mock-only mail contract passed. |
| 05 | High | Historical hosting and GitHub exposure | Zero tracked files under `apps/`, `kwelq-admin/` and `kwelq-visual/`. Existing workflow and deployment edits remain. | Reconcile historical copies, access, reuse and publication controls. Select a minimal reviewed source set. | Curated comparison inputs and ignore checks. No Git or hosting mutation. | Dated provider dispositions, rules, installation scope, visibility, triggers and rollback inventory. | Eleven sensitive-path examples and four output examples ignored. Local Git cannot establish remote controls. |
| 06 | High | Build custody and independence | Five coherent older exports differ from current source. Toolchain and evidence share a host. | Pin reviewed inputs and dependencies, reproduce outputs independently and sign the mapping. | Two clean builds and a fresh-target restore matched. Stale writes refused. | Independent reviewer, trusted runner, independently held digest and provenance review. | 75 input hashes checked. All five restored packages matched. All five stale packages denied. |
| 07 | High | Hosted administration and sessions | In-memory authority and synthetic browser sessions only. | Enforce issuer-backed MFA, roles, site, revocation, expiry, CSRF, audit and recovery. | Owner enquiry assurance and idle handling tightened. Inbox checks database privacy settings before access. | Protected staging approval, persistent server-side sessions, recovery and role-change evidence. | Owner read/write denials, idle refresh, one-use decisions, revocation, shutdown and browser flows passed. |
| 08 | High | Access and alternate origins | Preview denies by default. No live policy or alternate-origin inventory. | Limit assertion age and subjects. Verify Access trust renewal, denial and revocation across hosts and assets. | Reviewed claim bounds enforced. Signed synthetic checks expanded. | Actual host inventory, MFA policy, issuer keys and origin restrictions. | Expired, oversized, future, invalid subject, wrong-origin and private-path cases denied. Valid fixture pages and CSS passed. |
| 09 | High | Preview assistant and service boundary | Separate lab. Closed public graph has no assistant service binding. | Keep service private, enforce per-site knowledge, quotas, privacy, erasure and emergency stop. | Service markers excluded, assistant path unavailable. | Provider approval, tenant and deletion evidence, billing limits, audio consent and failure handling. | Six assistant tests passed. Signed preview returned 404 for assistant path. No live service tested. |
| 10 | High | Distribution and business rights | Historical Agency selection and Store pin conflict for `devyn-backitems`. Held media in old exports. | Resolve placement and document revision-specific rights, upstream notices, policies and media permissions. | Both decisions preserved pending review. Held content excluded. | Owner and rights-holder clearance for each item and asset. | 29 paid and two free records excluded from public catalogue output. Old media absent from clean files. |
| 11 | High | Tebex and Stripe | 29 designated package mappings remain unavailable. Live completeness unknown. | Reconcile provider inventory, currency, integer prices, rights, entitlement, fulfilment, revocation and refunds. | No live destinations. Closed routes and service screening enforced. | Creator snapshot, independent provider eligibility and explicit activation approval. | All 29 local mappings checked, price change rejected, unknown and service routes closed, checkout path denied. |
| 12 | High | Backup protection and availability | Local synthetic encrypted recovery and package copies only. | Validate empty-target recovery, integrity, privacy, configuration, independent copies and rollback. | Timed public restore and private recovery rehearsed. | Separate key custodian, offsite storage, tested configuration recovery, retention and approved recovery objectives. | 31,330 ms package recovery and revalidation. 24 ms private fixture recovery and checks. Truncated and occupied-target restores denied. |

## Older exports and clean builds

[Comparison evidence](exports-15A.json) records each previous manifest digest, file-level comparison, 75 source/configuration/tooling hashes and the verified package hashes. SHA-256 of the evidence file is `518903c8ff2e90c8e9a9bbc4ef413da75b220dca5e2836f665037b7fc2651668`. This digest shares the same custody as the file.

All old manifests matched their own contents before and after comparison. Every old export lacks `assets/appearance.js`. In each pair `index.js`, `assets/site.js`, `assets/site.css` and `sha256.json` changed. Counts below exclude the Worker and manifest.

| Target and preserved directory | Assets old → clean | Old-only assets | Unchanged assets | Read-only verification of old files |
| --- | ---: | --- | ---: | --- |
| Agency · `apps/agency/dist` | 6 → 6 | `employment.webp` | 3 | Unlisted output |
| Docs · `apps/docs/dist` | 4 → 5 | None | 2 | Incomplete |
| Support · `apps/support/dist` | 4 → 5 | None | 2 | Incomplete |
| Store · `apps/store/dist` | 16 → 7 | Ten listed below | 4 | Unlisted output |
| Preview · `apps/dist` | 17 → 8 | Same ten | 5 | Unlisted output |

Store and preview each previously contained `backitems.webp`, `employment.webp`, `hero-city.jpg`, `n3x.webp`, `clothing-640.jpg`, `default-640.jpg`, `mlos-maps-640.jpg`, `scripts-640.jpg`, `server-packs-640.jpg` and `vehicles-640.jpg`. The comparison permits the historical city filename only for inert inspection. No old code was run. Unchanged files are shared fonts, licences and Agency artwork where applicable. The differences are consistent with earlier shared appearance and media policy changes. The files alone cannot identify the original builder or prove provenance.

The pre-change isolated build `prompt13-apps-MAj70U` matched all five Prompt 14 manifests in `prompt13-apps-pH1qZJ`. Compared with that baseline, **the four public outputs remain byte-identical**. Only preview `index.js` and its manifest changed for the claim checks. Catalogue data, routes, product pins, pricing, themes and visual sources were preserved.

Clean builds `prompt15a-clean-6DfU0C` and `prompt15a-clean-G0BNs3` and restore `prompt15a-restore-CJEfCw` are separate ignored directories under `.wrangler/`. Restore copies only approved package paths into a new destination, uses current local verification tools and compares source, configuration, output and runtime results. It does not execute archived tooling. PowerShell `Get-FileHash -Algorithm SHA256` separately matched all 75 inputs, preserved manifests and their listed files, and all files across the three isolated sets. No independent trust root exists. Node v26.13.0 was available, while the repository specifies 22. Current installed tooling, binaries and transitive package bytes remain outside the 75-input assurance.

## Exact changed files

| Files | Correction |
| --- | --- |
| `apps/asset-policy.mjs` | Expanded closed-package screening for private workflow, identity, issuer, service and document markers. Synthetic errors omit matched content. Pattern matching is a secondary safeguard. |
| `apps/build.mjs` | Exposed the permitted Worker graph to the isolated runner. Preflight complete file sets, reject stale and partial packages, exclusively create new files and leave identical files alone. |
| `apps/verify-closed.mjs` | Recompute each package and validate its deployment profile before runtime checks. |
| `apps/preview.ts`, `apps/check-preview.mjs` | Enforce a maximum 24-hour assertion lifetime, positive issuance time and bounded subject syntax. Exercise alternate origins, private paths, protected assets and malformed claims. |
| `worker/src/routes/agency-enquiries.ts`, `kwelq-admin/enquiry-local.mjs`, `kwelq-admin/enquiry.test.mjs` | Require synthetic mode, capture transport, HTTP loopback client or isolated owner origin and a sample payload. Require server-resolved owner assurance, MFA within five minutes of issuance, under 30 minutes idle, at most four hours absolute, explicit non-revocation, Agency scope and CSRF. Successful fixture operations alone refresh idle time. Configuration alone cannot activate production. |
| `kwelq-admin/intake.mjs`, `kwelq-admin/recruitment.test.mjs` | Fail closed before private access or purge on invalid clock or inactive SQLite foreign keys or secure deletion. Verify denials and recovery. SQLite settings cannot guarantee physical erasure of journals or backups. |
| `kwelq-visual/isolate.mjs`, `kwelq-visual/compare-exports.mjs` | Restricted public input copies, isolated clean and recovery modes, metadata comparison and exclusive evidence creation. Catalogue review fixtures enter only the separate app-test flow after closed verification. |
| `kwelq-visual/remediation.test.mjs` | Added independent synthetic screen, output-preservation, private authority and encrypted recovery tests. |
| `kwelq-visual/exports-15A.json`, `kwelq-visual/RETIREMENT-15A.md`, `kwelq-visual/PROMPT-15A.md`, `docs/project/TASK_TRACKER.md` | Local evidence, custodian actions, report and tracker. Keep these outside deployment packages. |

## Verification

- Root and app TypeScript checks, lint and all 16 syntax checks passed. Integrated tests **84/84**, focused remediation **4/4**, assistant **6/6**, packaged apps **4/4**, older admin **7 selected passes**. Configuration tests accepted five exact profiles and denied 65 invalid cases. Twenty synthetic marker cases failed safely.
- Closed package checks per run covered 66 pages, 245 checks, 110 internal targets and zero outbound requests. The first comparison stopped on an unrecognized historical city image. A verifier naming collision also stopped an early run. The comparison-only inventory and local import alias were corrected and the affected checks passed on rerun.
- Five private browser scripts passed. Owner, recruitment, reviews and support covered 116 layouts and 108 accessibility scans. Enquiries covered six client cases, reopening, the owner journey and seven local captures. The enquiry script passed again after the idle refresh change.
- Legacy production-profile and preview-profile asset builds produced 71 files each in isolation. Worker tests **1,185 passed in 95 files**, including the same seven `broken.inputGateBroken` diagnostics previously isolated by [Prompt 14](PROMPT-14.md). The count was checked, the full case attribution drill was not repeated. Selected Node tests **63 passed, two skipped in 11 files**, including recovery and closed-store checks.
- Private recovery used a fictional CV link, note, test principals, synthetic SQLite and four generated media objects. The existing encrypted backup service used ephemeral test material in memory. Recovered media digests, integrity, foreign keys, owner-only access, cross-site denial and expiry passed. Timing excludes backup creation. The package timing includes fresh setup, restoration and verification. Neither measurement establishes production recovery objectives. Scratch fixtures and staging copies contain synthetic data only.
- App, Worker, legacy Node, admin and preview runs used `.wrangler/prompt13-` with suffixes `apps-mg4HmE`, `workers-Gho2WA`, `legacy-0B3Bug`, `admin-MSrC5z` and `preview-9wX8uG`. Existing exports, historical reports and unrelated changes were retained. No changes to installed dependencies, legacy code, cloud, GitHub, branch, index or live functionality.

### Commands from the repository root

The isolation commands below omit the console-only filter used in [Prompt 13](PROMPT-13.md). The evidence command creates its output exclusively. For a repeat use a new unused filename or omit the destination to print only the summary. Never overwrite the checkpoint.

```powershell
$env:npm_config_offline='true'; $env:npm_config_update_notifier='false'; npm.cmd run typecheck; if($LASTEXITCODE){exit $LASTEXITCODE}; node node_modules/typescript/bin/tsc -p apps/tsconfig.json; if($LASTEXITCODE){exit $LASTEXITCODE}; npm.cmd run lint; if($LASTEXITCODE){exit $LASTEXITCODE}; npm.cmd run check-js-syntax
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs apps/catalogue.test.mjs kwelq-admin/recruitment.test.mjs kwelq-admin/reviews.test.mjs kwelq-admin/support.test.mjs kwelq-admin/owner.test.mjs
node --test kwelq-visual/remediation.test.mjs
node --test kwelq-assist/test.mjs
node kwelq-visual/isolate.mjs apps
node kwelq-visual/compare-exports.mjs kwelq-visual/exports-15A.json
node --input-type=module -e "import {check} from './apps/build.mjs';import {targets} from './apps/asset-policy.mjs';import assert from 'node:assert/strict'; for(const id of targets){await assert.rejects(check(id),e=>{const reason=e.message.split('.')[0]; if(!/^(Unlisted output for [a-z]+|Incomplete output|Output mismatch)$/.test(reason))return false;console.log(id,reason);return true})}"
node kwelq-visual/isolate.mjs workers
node kwelq-visual/isolate.mjs legacy
node kwelq-visual/isolate.mjs preview
node kwelq-visual/isolate.mjs admin
node kwelq-admin/owner-browser.mjs
node kwelq-admin/recruitment-browser.mjs
node kwelq-admin/reviews-browser.mjs
node kwelq-admin/support-browser.mjs
node kwelq-admin/enquiry-browser.mjs
git --no-optional-locks check-ignore --no-index .env.local .dev.vars.preview config.local.php tmp/test.pem db.sqlite-wal customer.dump credentials.json backups/users.sql uploads/proofs/test.png local.key db.sql.gz
git --no-optional-locks check-ignore --no-index apps/agency/dist/index.js apps/dist/index.js .wrangler/prompt15a-fixture-test/source/d1/sample.sqlite .wrangler/prompt15a-clean-6DfU0C/apps/dist/index.js
```

The root aggregate commands rebuild existing output and include checks outside this authorization. Excluded deployment dry-run and hosted suites, credential-dependent labs and the one-time key case. Legacy seed and checkout ignore tests were filtered in scratch. Ignore examples were checked separately at the root. No downloads, installs, real user data, credentials, external requests, deployment, staging, commit, push or destructive cleanup.

## Owner decisions and rollback readiness

1. Prioritize 01 and 02, then 03–05 with the [retirement plan](RETIREMENT-15A.md). Keep each unverified consumer open. Preserve evidence and protect recovery access.
2. For 06 and 12, approve an explicit source inventory and independent toolchain, build and recovery custodians. Establish current dependency provenance, signed source-to-output mapping, separate key storage, protected configuration backups, tested alternate equipment, retention, acceptable data loss and recovery time. The source inventory alone cannot recreate a trusted checkout.
3. For any future rollback rehearsal, select an independently approved prior package, matching configuration and migration compatibility record. Restore into a new isolated destination, compare all hashes and bindings, verify owner denial, expiry, media and closed writes, and require independent review before any cutover. On any mismatch keep services closed and preserve both copies. Never use the old exports, reintroduce retired credentials or replace the existing FiveMDepot Worker with a Kwelq package. The named FiveMDepot preview expects its own DB binding.
4. For 07–09 require separate approval for protected identity and origin testing, abuse limits, audit access, private upload quarantine, deletion including backups and provider privacy. Confirm contact and support ownership before enabling intake. No real submissions, notifications, assistants, uploads or calendars.
5. For 10–11 retain both free records and all paid items on hold. Employment for LB Phone remains a third-party FiveM free script by Mr-Dx-DEV with the recorded MIT claim, missing archive root licence and unresolved UI/font notices. Preserve devin-monro attribution and GPL-3.0 review for the Devyn Backitems fork. Designated and Cfx-governed sales remain Tebex-only. Stripe remains deferred for independently eligible approved services or products. No checkout, payments, downloads or automatic delivery.

**Next decision** — Independent clean release preparation may be planned. No production authorization, hosted testing or subsequent phase is implied.

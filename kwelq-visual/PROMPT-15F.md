# KWELQ — PROMPT 15F · Critical remediation and local CI

20 December 2026 · **Local preparation passed. GitHub publication and production remain HOLD. Two Critical and ten High findings remain open.**

## Owner decision

The owner confirmed personally and intentionally removing the `fivemdepot.com` zone, all five associated DNS records and the Workers `fivemdepot` and `fivemdepot-preview`. This resolves the authorization question in [15E](PROMPT-15E.md) under 05. No restoration, replacement, further deletion or incident escalation for those events. The earlier deletion inquiry is superseded. Keep legacy recovery mail, residual grants and retention under review. Neither the deletions nor the closed, inaccessible ZAP account establish retirement of credentials.

No network or provider checks in 15F. The Kwelq mail routing, support forwarding, Brevo DNS, surviving D1 and open PR #1 observations are dated 15E. No changes to those resources, public sites, designs, customer workflows, branch, index, history or existing automation. The prior working tree on develop was retained.

## 02 · Isolated correction for the administrator seed

**Review copy only** · `.wrangler/prompt15f-seed-Tuqtie/database.sql`. Keep this file outside the 70-file site proposal. It is a complete fresh-install schema, never an upgrade script. **Do not import it into an existing database.** No SQL from it was run.

[Preparation tool](preflight-15f/seed.mjs) uses the already corrected schema from `94a286886daf44c0dcf8de95db5ef46d8ca07a4f`. The cached origin/main tip matches the public snapshot recorded in 15E, `5427eab334b8f41efd624ab593e4783bf031b1fd`. The correction's parent and that main have the same original file object. The tool uses metadata and numeric diff statistics for the old file, never an old seed payload or a patch containing removed credentials.

| Review boundary | Verified result |
| --- | --- |
| Single proposed target | Replace only `database.sql` at the verified base. No merge or cherry-pick of the broader correction commit. |
| Delta | At old lines 290–295 remove the six-line shared administrator block. Substitute one comment instructing separate privileged provisioning. No other schema change. |
| Corrected blob | `57661f7aa7757381f917386e2e7f677276775cee`, already also the current develop index version. |
| Corrected file SHA-256 | `f1008c923856fa93d180a51bddd9eacd227470511d8409740f6287b5313df7bf`. |
| Migration integrity | All 20 legacy migrations have identical tree `3ffe3ba59cec9963d65cc88264c1afd062cefd6d` on cached main, the correction and current HEAD. No edits to PHP, existing schema, applied migrations or D1. |

**Initialization policy.** Fresh schema creates no user. Normal role defaults to BUYER, including the first signup. Only category and site-setting inserts remain. There is no bootstrap password, default login or automatic first-user promotion. Keep privileged access disabled until a separate operator-controlled process verifies a named identity, MFA, independent recovery, least privilege and an audited grant. This change adds no privilege endpoint. Existing installations require separate identity remediation.

**Safe review sequence.** Before any future Git action confirm remote base, file object, migration tree, required checks and PR #1 status again. On any drift stop and re-review. Require private review of the one-file correction with native MariaDB/PHP validation on disposable synthetic fixtures and a separately authorized protected publication path. Check how the required Windows verification will run on the old base, which had no workflow file. Keep existing rules and PR #1 intact. Do not publish raw diffs or copy alerts into review comments. A tip correction cannot withdraw prior clones or sessions. No Git action authorized here.

## Historical evidence and owner actions

Use [15A retirement criteria](RETIREMENT-15A.md), [15C provider locations](PROMPT-15C.md) and the [security audit](../docs/project/SECURITY_AUDIT.md). Keep dates, masked system labels, coverage, evidence reference, exceptions and reviewer decision privately. Never supply values, hashes of credentials, account lists, mailbox contents or backup contents. Old access must never be tried. No retirement or estate-wide non-deployment established here.

| Priority | Finding and established facts | Owner action and acceptable alternative evidence |
| --- | --- | --- |
| 1 | **02 Critical** · Shared administrator published on the last verified main. Actual import and session history unknown. | Start a private list of production, test, replica and recovery targets where the old SQL could have been imported. Use DBA import manifests, deployment logs, schema provisioning records and backup catalogues. Document positive non-import per target or mark unknown. For any import, first verify independent named MFA recovery. Under separate approval disable the default, review privileges, invalidate sessions, reset links and tokens, quarantine affected restores and record dated cutoff and reviewer sign-off. |
| 2 | **01 Critical** · Historical MariaDB material documented across four PHP revisions and two planning references. ZAP account inaccessible. Reuse elsewhere unknown. | Use retained cancellation notices and service IDs to identify the former Webspace. Seek a dated ZAP support disposition through its verified closed-account channel if needed. Request database, replica, grant, session, scheduled job, retention and restore coverage. Use former operator inventories, hosting or transfer records, deployment manifests and password-manager lifecycle metadata by label only for downstream reuse. Confirm each consumer retired or migrated to distinct least privilege with prior access withdrawn. A billing end date alone is insufficient. Preserve unrelated D1. |
| 3 | **03 High** · Historical NextAuth signing material documented. No integration in the four packages. | Check retained release manifests, hosting inventories, CI deployment records and setting-name histories for `NEXTAUTH_SECRET` and `AUTH_SECRET` across issuers, verifiers and restores. Require corroborated non-deployment or coordinated trust replacement and session withdrawal evidence with fresh sign-in and old-session rejection under approval. |
| 4 | **04 High, Resend** · Alert 1 historically dismissed as a false positive. Issuance unknown. | Resend → team → API Keys, Domains and Logs. Reconcile both historical references with masked issuer metadata or a support response. Require non-issuance or invalidation, domain and callback coverage and usage review. Cloudflare mail and Brevo do not settle this. |
| 5 | **04 High, Google** · Alerts 2 and 3 historically open. Browser references alone do not establish abuse. | Google Cloud → each applicable project → APIs & Services → Credentials and Metrics, then Billing → Reports. Obtain two separate masked dispositions for issuance, restrictions, referrers, APIs, possible server reuse, usage, billing and retirement or supported non-use. Use retained audit exports or verified issuer support where the original project is unavailable. |

Where records are missing, document the gap and affected recovery paths. Affected access requires a separately authorized remediation plan. The [unsent drafts](SUPPORT-REQUESTS-15E.md) for ZAP and issuers remain available. No reopening of the former account or provider contact occurred.

## Local CI results

[CI command](preflight-15f/ci.mjs) and [regression tests](preflight-15f/check.test.mjs) run from the trusted local checkout. No edits to `.github/workflows/ci.yml`. The source of truth is `E:\Project\Kwelq-15D-gOv90Z` with manifest SHA-256 `9534c3a28b25280123d9de530607d7dd8e770e567ae06eba546a75fe02817cc2`. The only proposed website files remain the 70 exact destination rows of its `publication.tsv`. No 15F files are part of that list.

- Checked the frozen 109-file workspace before and after. The runner checks the exact monorepo tree, byte hashes, case uniqueness, sizes and line endings, the Node 22.24.0 binary, pinned local esbuild files, runtime and lock versions and four disabled configurations. It uses pre-existing dependencies and a new scratch directory. An optional second path accepts an exported clean monorepo directory containing only `kwelq-public/`. Do not pass a live checkout containing Git metadata or dependencies.
- Four named build and verify pairs passed. **35/35** files including configurations matched the frozen candidate. Agency 9, Store 10, Docs 8, Support 8. A separate PowerShell hash comparison on this same machine matched all 70 sources, all 35 outputs and the clean schema. No independent attestation. No downloads, installs, deployment steps or hosted CI runs.
- **8/8 tests passed**, zero skipped. Verified refusal to overwrite a review copy, privileged identity and schema drift rejection, empty initial identity state and preservation of synthetic rows in a SQLite role model. Tested missing or extra paths, changed configuration, duplicate, traversal, line ending and digest errors, substitute manifest, workflow, SQL, environment, private document, restricted media, temp and stale export exclusions. ESLint passed on the three scripts.
- The first CI run rejected the scoped esbuild tool directory. The executable now lives outside the tested source subtree. The original tree rules remain intact. The first test run caught a generic digest rejection for REPLACE INTO. Explicit detection was corrected and retested. Node emitted its experimental SQLite warning. PHP, MariaDB and MySQL clients were unavailable on PATH. SQLite exercised the constrained role default only. Native schema execution, PHP login, migration replay, hosted branch checks and production identity behavior remain unverified.
- Passing scratch `.wrangler/prompt15f-ci-3bKndw` and `.wrangler/prompt15f-tests-D7EqfM`. Earlier isolated attempts `.wrangler/prompt15f-ci-5WIr8C` and `.wrangler/prompt15f-tests-59GcPR` retained. Scratch, review schema and evidence must stay outside publication.

Run from repository root in PowerShell. Each generator creates a new ignored directory. The scripts require the trusted local dependencies and pinned Windows Node runtime.

```powershell
$node = '.\.wrangler\32b\node22\node.exe'
$env:KWELQ_FROZEN_15D = 'E:/Project/Kwelq-15D-gOv90Z'
& $node kwelq-visual/preflight-15f/seed.mjs
if ($LASTEXITCODE) { exit $LASTEXITCODE }
& $node --test kwelq-visual/preflight-15f/check.test.mjs
if ($LASTEXITCODE) { exit $LASTEXITCODE }
& $node kwelq-visual/preflight-15f/ci.mjs $env:KWELQ_FROZEN_15D
if ($LASTEXITCODE) { exit $LASTEXITCODE }
& $node node_modules/eslint/bin/eslint.js kwelq-visual/preflight-15f
```

## Informational sites and GitHub readiness

**HOLD for kwelq.com, store.kwelq.com, docs.kwelq.com and support.kwelq.com.** Each package requires only ASSETS. No live database, owner identity, uploads, assistant, payment or sending integration is required for the informational scope. Preserve noindex and closed workflows. These technical distinctions do not waive the existing security gate.

| Applicability | Open findings and evidence required |
| --- | --- |
| Direct public release dependencies | **05** · Verify repository visibility decision, app selection and permissions, residual build grants, protected publication path and recovery mailbox control. **06** · Independent runner, dependency provenance, reviewer-approved source and artifact hashes and required CI coverage. **08** · Exact public route, TLS, alternate-host and private-path boundary evidence. **10** · Rights and notices for every included asset, link, description and business disclosure. **12** · Independent recoverable static package, configuration and safe rollback without restoring retired targets. |
| Shared security clearance before publication | **01, 02** · No database or seed in the public runtime. Existing public main, unknown imports and possible shared recovery or credential reuse block clearance. **03, 04** · No active consumer required in these builds. Establish separation and no shared access with publishing, mail or recovery accounts. Obtain documented disposition, never infer it from package exclusion. |
| Disabled capability only | **07** hosted administration, **09** assistant and **11** payments remain separately blocked. Private portions of 08 and 12 and item distribution under 10 remain unapproved. No CVs, customer submissions, live intake, paid or free downloads, payments or delivery. Keep both free records and all 29 paid mappings held. |
| Additional inherited reviews | Gate D remains failed. Preserve wider items 14 media privacy and 15 dependency and CI provenance, plus 16 for intake and 19 for protected preview where applicable. Obtain explicit independent scope decisions for disconnected capabilities. |

Agency needs approved service copy and contact ownership. Store needs Kwelq/N3X showcase and catalogue rights with all held materials excluded. Docs needs approved guide links, code and notices. Support needs verified control of the advertised support channel before reliance. None needs payment or hiring activation.

**GitHub publication is blocked.** The existing repository was public at 15E. A clean subtree would not remove its prior exposure. App installation scope was unavailable (403), main required zero approving reviews, develop accepted direct updates and the old CI did not validate the 70-file tree. Obtain separate owner decisions on the seed-only correction, exposure and grant review, base and PR #1 handling, byte-preserving checkout, independent CI and branch protections before any Git operation. The tools in this report are local validation, not an installed check. No hosted action is authorized.

## Files changed

Added this checkpoint, [seed.mjs](preflight-15f/seed.mjs), [ci.mjs](preflight-15f/ci.mjs) and [check.test.mjs](preflight-15f/check.test.mjs). Updated only the [task tracker](../docs/project/TASK_TRACKER.md) among pre-existing project files. Generated ignored outputs are listed above. No next phase initiated.

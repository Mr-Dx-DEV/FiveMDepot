# KWELQ — PROMPT 15G · Seed remediation and publication plan

20 December 2026 · Asia/Dhaka · **Local preparation complete. GitHub changes and launch remain on hold.**

## Dated owner declaration · 20 December 2026

The owner stated in this session, “I never imported or executed the historical database.sql on ZAP Hosting, localhost or any other database.” The owner also confirmed permanent closure of the former ZAP account and intentional deletion of the legacy Cloudflare zone, five DNS records and both legacy Workers. Preserve that retirement. No restoration or further deletion.

This establishes **owner-declared non-import** across all named and other databases. It resolves the question about the owner's own actions. It does not establish actions by automation, an operator, hosting service or someone who copied the public repository. It provides no evidence that a MariaDB grant or unrelated signing or API credential was never issued, reused or retired.

## 02 · Focused import evidence

The [15F checkpoint](PROMPT-15F.md) identified the previously corrected fresh-install schema and all 20 unchanged migrations. The [15E provider observations](PROMPT-15E.md) remain dated snapshots. No remote refresh was performed.

- Local Git history was non-shallow with 98 commits reachable from the available branches and cached remote branches. Read-only history searches checked executable source, deployment scripts, workflows, package metadata and Worker configuration for explicit database.sql references and common MariaDB import, initialization and SQL file execution patterns. Credential-bearing files, historical schema contents, provider logs and external accounts were outside scope. This search does not detect every dynamically constructed command or deleted/unavailable revision.
- Exact filename matches in the selected history were `scripts/asset-policy.mjs` (exclusion), `worker/test/node/assets.test.ts` (synthetic rejection), `worker/test/node/dev-server.test.ts` (denied route) and `worker/test/node/containment.test.ts` (schema text assertion). Wider matches included comments pointing to numbered PHP migrations and separate D1 upgrade tests. No executable import of the historical schema was identified.
- The cached main package had static builds, checks and a preview command. No checked-in main workflow or automatic MariaDB initialization step was identified. The develop workflow's two local migration calls target D1. Its separate local seed command names a synthetic Worker fixture. The [Cloudflare setup](../docs/project/CLOUDFLARE_SETUP.md) identifies the MariaDB schema as reference material. The earlier legacy build was a static image copy and Worker target. No recorded link to a MariaDB import.
- No affirmative deployment or import evidence was found in scope. A hosted scheduler, third-party import, prior operator or restore outside the retained history remains possible. An identifiable target requires a disposition. Unknown external clones are a residual exposure risk, not an assertion that every clone was deployed.

**Reassessment.** No confirmed running seeded administrator. Owner non-import recorded, repository automation search negative within scope, historical publication confirmed, correction ready locally, public tip correction pending. **02 remains Critical and OPEN.** Stop asking for the same owner declaration. Review only remaining operator or recovery paths. Where a target is identified, obtain import manifests or a dated non-import record. If imported, require named MFA recovery before disabling shared identities, invalidating sessions, reset links and tokens, reviewing privileges and excluding contaminated restores under separate authority. Where no further records are obtainable, document the gap for an independent, scoped risk decision. Never infer closure from missing evidence.

## Minimal correction ready for private review

The [machine-readable plan](publication-15g.json) separates `seed` from `sites`. The complete single-file replacement already exists at `.wrangler/prompt15f-seed-Tuqtie/database.sql` and as the corrected blob in local history. No credential-bearing reverse diff, SQL dump from a live system, new schema copy or Git object was generated.

| Property | Expected value |
| --- | --- |
| Repository and cached base | `Mr-Dx-DEV/Kwelq` · ID `1384783106` · `5427eab334b8f41efd624ab593e4783bf031b1fd` |
| Only proposed edit | Replace `database.sql`, mode `100644`, old lines 290–295 replaced by `-- No shared administrator. Provision privileged identities separately.` |
| Exact existing replacement | Blob `57661f7aa7757381f917386e2e7f677276775cee` · SHA-256 `f1008c923856fa93d180a51bddd9eacd227470511d8409740f6287b5313df7bf` |
| Unchanged migration tree | `3ffe3ba59cec9963d65cc88264c1afd062cefd6d` |
| Expected entire corrected main tree | `caf8f95e24f98755786a95aef43c14a7c8de4964` |

Use only that complete replacement on the verified base. No cherry-pick of the larger commit. Never import this fresh-install file over an existing database. It creates no privileged identity. New accounts default to BUYER. Separately controlled named provisioning with MFA and recovery remains required for any future privileged service. No D1 or PHP migration is needed for the source correction. The prior synthetic role checks stand. Native PHP and MariaDB execution remains unverified.

**Suggested private review title** · Remove shared administrator initialization from the legacy fresh-install schema

**Review description** · Fresh installations start with no preconfigured administrator. The ordinary buyer default, existing data and 20 migration files are unchanged. This source-only change performs no database operation and cannot invalidate accounts or sessions on systems that previously imported the file.

A hosting service can show deleted lines automatically even when the local proposal contains no old content. Review the correction under restricted visibility. Do not post a public removal patch, paste the historical diff or assume a normal public PR hides it. Confirm a protected review path before any upload.

## Exact GitHub proposal

**Next permission required** · Authorize a read-only GitHub and Cloudflare recheck of the repository, controls, current app installation and remaining build connections. No write permission is needed for that check. After that, obtain explicit decisions on review confidentiality, any visibility change, independent CI, and the two branch exceptions below. None is authorized by 15G.

1. Verify repository ID and canonical name, live base, PR #1, collaborator and GitHub App permissions, rulesets 29883552 and 29883558, scanning, push protection, Actions and retained deployment grants. Check private plan entitlements before any visibility decision. Keep automatic and preview deployments off. A 403 in 15E left installation access unsettled. A missing Worker does not prove a revoked grant.
2. Resolve the check dependency before publication. Last-known main required a PR, resolved threads and strict GitHub Actions **Windows verification** but had no workflow file. Zero required approvals does not replace owner review. Confirm that the genuine required check can run for each proposed PR. If a dedicated trusted workflow is needed, authorize it separately, preserve current rules, re-pin changed bases and regenerate the plan. No check bypass, fabricated status or bundling CI files into the site payload.
3. **Proposed exception to [normal develop flow](../docs/project/GIT_WORKFLOW.md)** · To keep the head of PR #1 unchanged, request explicit owner approval for two isolated branches based on successive verified main trees. Both require a separate clean environment. Keep develop, this checkout and PR #1 untouched. Integrating a correction into main would advance PR #1's base and require rechecking it. No automatic merge, branch deletion, direct main write, force-push or rewrite.
4. **Change A** · `security/remove-shared-seed` from the pinned main, one file only as above. Independently review the content, unchanged migrations, synthetic tests and native compatibility in an authorized isolated environment. Approve Git writes and protected review separately from integration. Recheck actual merged tree before B. Keep public rollout disabled.
5. **Change B** · `feat/kwelq-public-source` from the approved corrected main, add exactly the 70 files under `kwelq-public/`. Source `E:\Project\Kwelq-15D-gOv90Z\monorepo\kwelq-public\`. The JSON plan lists every destination, blob, SHA-256, size and line-ending class. No overwrites or removals. Use a byte-preserving clean import with automatic conversion disabled for that process. Compare prospective and checked-out bytes to `publication.tsv`. Stop on drift.
6. Require independent provenance and review of the proposed commit, all required checks and explicit publication and merge decisions. Give trusted CI read-only contents, pinned actions, no persisted checkout credentials or deploy secrets. Validate **only** an export of the approved subtree with the [15F runner](preflight-15f/ci.mjs) and separately trusted tooling. Check all four builds on shared changes. Do not use the dirty root workflow, copy this plan into the payload or execute arbitrary PR tooling with privileged access.

| Exact website addition | Expected value |
| --- | --- |
| Allowlist | 70 files · 666,839 bytes · 66 LF, one CRLF, three binary · regular mode `100644` |
| TSV SHA-256 | `18534032a3737aaba9feaa25e5b6a81ea0186217f8c1328ee7639031db76a775` |
| New `kwelq-public` subtree | `db0f0ea9bb6f14c139c4e2747a30fc3f8f4c951f` |
| Expected entire tree after A then B | `0ad744cc464b497f68552c7ddb77a8458a183a3c` |

These are predicted tree IDs, not commits or attestations. They assume no intervening tree changes. Keep everything outside the TSV out of the source addition, including SQL, PHP, old exports, evidence, workflows, administration, CVs, databases, secrets, dependencies, temporary files and restricted media. The existing repository retains unrelated paths and history. A clean nested addition does not sanitize the whole repository.

## Shortest safe informational launch

Run the access and historical evidence review in parallel with independent verification of the unchanged 15D candidate and approval of the limited content set. Obtain a written scoped security decision. Keep every disconnected service disabled. No further design pass or routine rebuild on this host is needed for unchanged inputs. After source approval and separate hosting authorization, verify each Worker independently before a coordinated domain cutover so cross-site navigation has four valid destinations.

| Host | Worker | Build ID | Entry | Config relative to `kwelq-public/` |
| --- | --- | --- | --- | --- |
| kwelq.com | kwelq-agency | agency | `apps/agency/index.ts` | `apps/agency/wrangler.jsonc` |
| store.kwelq.com | kwelq-store | store | `apps/store/public.ts` | `apps/store/wrangler.jsonc` |
| docs.kwelq.com | kwelq-docs | docs | `apps/docs/public.ts` | `apps/docs/wrangler.jsonc` |
| support.kwelq.com | kwelq-support | support | `apps/support/index.ts` | `apps/support/wrangler.jsonc` |

For every job use an isolated `kwelq-public/` root, approved Node 22.24.0 toolchain, `node apps/build.mjs build <id>` and `node apps/build.mjs verify <id>` with that row's ID. Compare the result to `jobs[].expectedManifestSHA256`. Use only its own `apps/<id>/dist/index.js` and `apps/<id>/dist/assets/`. Worker-first `ASSETS` only. No variables, secrets, D1, external sends, preview URLs, workers.dev, root Wrangler config or automatic deployment. Keep noindex until an explicit indexing decision.

Before any cutover require dated host, TLS, certificate, HTTPS and alternate-origin checks, an approved closed fallback per new site and a rehearsed rollback using independent configuration and package copies. Preserve all 12 previously observed Kwelq DNS records, both routing rules, `support@kwelq.com`, Brevo and `fivemdepot-dev`. No legacy service is a fallback. Under separately authorized hosted checks verify the 66 informational pages, cross-host links, canonical URLs, headers, blocked private paths and unavailable actions. Stop on any mismatch.

**Content evidence narrowed.** The frozen media index and candidate hashes agree on five files and their site scopes. DM Sans and its OFL notice appear on all four, Barlow Condensed and its OFL notice on Store only, and `agency.webp` on Agency only. The [design record](../docs/project/KWELQ_DESIGN_SYSTEM.md) documents font provenance and the generated illustration. This supports a focused review of those bytes, notices, copy, public links and disclosures. The ten withheld media files and catalogue distribution rights remain outside this approval. Preserve Kwelq branding and the N3X showcase.

## Remaining owner actions by finding

All twelve remain OPEN. Gate D has no new waiver. Technical exclusion permits a scoped review, never automatic approval. Keep the [15F evidence criteria](PROMPT-15F.md) and [15C provider locations](PROMPT-15C.md). Store original evidence privately and record only masked references, dates, coverage and reviewer conclusions.

| ID | Scope and remaining action |
| --- | --- |
| 01 Critical · MariaDB | Shared security clearance. Use service termination correspondence, DBA or deployment inventories and masked consumer history to reconcile grants, backups, reuse and sessions. If necessary seek a dated closed-account provider disposition. Never reopen ZAP or try former access. |
| 02 Critical · administrator | Owner non-import established by declaration. Complete the protected source correction, remaining operator and restore review and documented handling of untraceable copies above. |
| 03 High · NextAuth | No public runtime binding. Identity custodian must document non-deployment or withdrawal of former signing trust across instances and restores. Establish separation from publishing and recovery access. |
| 04 High · Resend and Google | No sending or Google integration required. Obtain distinct issuer records for Resend alert 1 and Google alerts 2 and 3, including use, restrictions, billing and withdrawal or supported non-use. Document any remaining shared access. |
| 05 High · hosting and repository | Deletion authority resolved. Verify registrar and recovery mail control, app grants, legacy build isolation, GitHub eligibility and protections, cached exposure and confidential review path. Confirm control of the support destination before relying on it. |
| 06 High · build custody | Independent custodian must authenticate sources and tools, reproduce and sign the four outputs under separate custody and establish enforceable CI. |
| 07 High · private administration | Keep offline. Hosted identity, MFA, durable sessions, authorization, audit, recovery and workspace denial evidence required before activation. |
| 08 High · origins | Verify intended public routes, TLS and alternate URL denial for launch. Private preview and owner Access policies need separate MFA and denial testing. |
| 09 High · assistant | Keep unbound. Require separate consent, deletion, privacy, limits, isolation and shutdown evidence before activation. |
| 10 High · rights | Approve the included five media files, corresponding notices, text, code, outgoing links, business and privacy disclosures. Hold both free resources and all paid distribution pending separate permissions. |
| 11 High · commerce | Keep all 29 paid mappings, checkout, payment and delivery inactive. Require provider reconciliation, rights, entitlement and revocation checks and MP34B clearance. No rerouting restricted sales. |
| 12 High · recovery | Approve independent static package and configuration custody, fallback and recovery exercise before launch. Separate private backup, encryption key custody, retention and restore obligations remain for stateful services. |

Private recruitment, CVs, reviews, enquiries, meetings and support submissions require a later privacy, storage, consent, abuse protection, deletion and messaging review. Informational publication needs no live customer data, assistant, sales, recruitment, outbound email or delivery. Preserve wider media and dependency review 14–15 and intake and protected preview checks 16 and 19 where applicable.

## Verification and handoff

The [offline verifier](plan-15g.mjs) checks the frozen inputs and calculates expected trees in memory. The [five tests](plan-15g.test.mjs) passed, covering one-file replacement metadata, known migration tree serialization, all 70 unfiltered Git blob comparisons without object writes, invalid paths and changed or missing content. ESLint passed. Reused 15F's four builds and 35 output matches. No rebuild, credential access, application changes, provider contact, SQL execution, Git writes or deployment.

```powershell
$node = '.\.wrangler\32b\node22\node.exe'
$env:KWELQ_FROZEN_15D = 'E:/Project/Kwelq-15D-gOv90Z'
& $node kwelq-visual/plan-15g.mjs $env:KWELQ_FROZEN_15D
& $node --test kwelq-visual/plan-15g.test.mjs
& $node node_modules/eslint/bin/eslint.js kwelq-visual/plan-15g.mjs kwelq-visual/plan-15g.test.mjs
```

Files added are this report, `kwelq-visual/plan-15g.mjs`, `kwelq-visual/plan-15g.test.mjs` and `kwelq-visual/publication-15g.json`. Updated [TASK_TRACKER.md](../docs/project/TASK_TRACKER.md). The isolated schema and prior checkpoints remain unchanged. Stop at 15G.

# Kwelq · 15I confidential local review

20 December 2026 · **HOLD** · Keep this handoff, local test data and review tools out of both proposed changes. No material was sent. [15H](PROMPT-15H.md) supplies the dated provider evidence. No live settings, permissions or remote tips were rechecked.

**Decision requested next.** Authorize an independent, confidential, local review of the exact administrator replacement and the revised inactive workflow as two separate decisions. Name the reviewer and approved custody location. Include the migration 010 prerequisite, the proposed exception to develop-first review, and the decision on who can see historical differences. No authority to upload, change visibility or grants, write Git objects or activate CI follows from that review.

**Clearance remains outstanding.** All 12 findings stay open. Gate D and MP34B remain on hold. This machine and its existing tools cannot provide independent custody. The 15H gates for historical access, recovery control, rights, external build verification, hosted boundaries and recovery still apply. Private administration, intake, assistant, sales and delivery remain disabled.

## Administrator correction

The isolated file at `.wrangler/prompt15f-seed-Tuqtie/database.sql` already contains the correction. Keep it byte-for-byte. The only proposed schema change removes the shared administrator initialization and leaves a provisioning comment. No change to the working schema, PHP, migrations, existing identities or D1 was made.

| Item | Local evidence |
| --- | --- |
| Replacement | Mode `100644`, blob `57661f7aa7757381f917386e2e7f677276775cee`, SHA-256 `f1008c923856fa93d180a51bddd9eacd227470511d8409740f6287b5313df7bf`. Only category and site setting inserts. No shared administrator, credential or privileged provisioning in this initialization. |
| Ordinary identity | The non-null role defaults to BUYER. Cached main's registration, Google and Discord creation statements each specify BUYER. The password column permits NULL. A passwordless fixture demonstrated storage behavior only. PHP authentication, MFA and recovery remain untested. |
| Compatibility | The [15G plan](PROMPT-15G.md) preserves the 20-file migration tree `3ffe3ba59cec9963d65cc88264c1afd062cefd6d`. Migration 009 changes SELLER to BUYER. Migration 010 contains **24** lookups of the earliest ADMIN for a mandatory foreign key on products. An empty or buyer-only installation cannot supply that owner. Multiple administrators introduce a risk of assignment to the wrong person. |

### Native evidence and migration stop

Used the existing MariaDB 13.0.2 Win64 executable in one-shot bootstrap mode with defaults, TCP, named pipes and binary logging disabled. Each run used a fresh data and temp directory under ignored `.wrangler/prompt15i-native-*`. No service registration, connection to an existing instance, software installation, historical dump or live catalogue import. Scratch directories remain local. Do not serve, publish or reuse them.

The tests loaded only the pinned corrected schema under strict mode. A preliminary required-owner probe failed as expected. Three fresh cases then exercised eight selected users/products ALTER statements from 001, 002 and 008. Assertions used enforced non-null test rows.

1. Fresh users and sessions were empty. Omitting role and password on one synthetic user produced a BUYER with a null password, unbanned after the relevant ALTERs. Administrator count stayed zero.
2. With only that buyer, the 24 actual owner subqueries in a synthetic draft product insert failed on the required `user_id`.
3. With one explicitly created synthetic, credential-free ADMIN fixture, all 24 draft rows referenced the intended identity. The buyer remained a buyer.

**Migration compatibility is conditional.** The source correction does not require a database operation. For informational publication leave legacy imports off. In any separately authorized legacy recovery, check the migration ledger and stop before 010 if it is pending. Require a verified, named and recoverable privileged identity with MFA and an approved product ownership record. Confirm exactly one eligible administrator in the isolated fixture and match its ID to the approved owner before testing 010. With zero, multiple or mismatched owners, stop for a separately reviewed migration design. Never promote the first buyer, seed a shared login, weaken the foreign key, rerun applied migrations or import a fresh schema over existing data. Full migration replay, real catalogue import and PHP login remain outside this test.

### Historical exposure

Do not circulate a reverse patch or display historical lines. A branch push, PR, merge, comparison, notification or build log could surface the deleted content even with a sanitized description. Existing copies, history and sessions could survive a tip correction. The owner's prior non-import declaration stands. Other operators, restores and credential reuse still need disposition.

Use the full corrected postimage and digests for restricted review. Before any upload, inventory reviewers, automation, forks and residual app access. 15H found Cloudflare authorized for all repositories. A private visibility change alone leaves that grant in scope. Obtain an explicit confidential review and disclosure decision, including preservation of rules, checks and scanning and a plan for any real credential or session retirement. If a protected path cannot be established, keep A blocked. Any change to visibility, installation scope, history or provider credentials requires separate approval. Do not publish a public removal diff, rewrite history, or disrupt the unrelated integration.

## Approvals for the independent reviewer

Record a separate disposition, UTC time, reviewer, exact digest, evidence reference and exceptions for each row. Retain the original evidence privately. No review packet was transmitted.

| Scope | Required approval and acceptance evidence |
| --- | --- |
| A1 · administrator | Accept the one-file postimage, operator and restore investigation, the 010 prerequisite and confidential handling of history. Independently reproduce the initialization and ownership tests. Approve the security branch exception from verified main and the schema-only commit independently of CI. No database change. |
| A2 · workflow | Approve the exact revised workflow, its temporarily restricted triggers, action pins, runner and dependency trust, independent comparison method and PR #1 reconciliation plan. Only then consider the separate CI-only commit. A1 alone cannot provide the required check on the observed main. |
| A · protected integration | After both decisions, separately authorize isolated Git preparation, protected push and PR for `security/remove-shared-seed` → main with exactly two changed files. Do not publish the intermediate state alone. Confirm no automatic deployment, the genuine current PR check, resolved threads and reviewed tree. Owner decides merge separately. If CI fails, keep the PR blocked. After integration, repair forward without restoring the seed or weakening rules. |
| B · websites | After actual A integration, approve the branch exception, rights, provenance and [exact 70 additions](publication-15g.json) under `kwelq-public/`. Independently reproduce four builds and 35 outputs. Separately authorize preparation and protected publication of `feat/kwelq-public-source` → main. No SQL, workflow, evidence or unrelated changes. Require current checks and distinct owner merge approval. Recheck PR #1 after each base advance. |
| Hosting | Separate approval for protected tests and recovery rehearsal, then owner authorization for production versions, domain/DNS and TLS changes, rollback operator and window. Indexing is a later decision. No approval for payment, delivery, private features or email activation. |

## Four-site rollback rehearsal · planned only

Use an independently controlled closed environment. Keep the [15H settings and manifest pins](PROMPT-15H.md#cloudflare-evidence-and-proposed-settings). Before exposure, record the four package and config hashes, known-good or closed version IDs, operator, witness, start time and agreed recovery objective. Require tested maintenance responses for first launch. No previous Kwelq production release was evidenced.

| Exact host | Worker | Checks after promotion and recovery |
| --- | --- | --- |
| kwelq.com | kwelq-agency | 16 pages, Kwelq identity, service links, closed enquiry and recruitment actions |
| store.kwelq.com | kwelq-store | 34 pages, N3X showcase, two free and 29 paid items held, no checkout or files |
| docs.kwelq.com | kwelq-docs | 7 pages, approved examples, notices and correct cross-host navigation |
| support.kwelq.com | kwelq-support | 9 pages, help links and closed submission paths, no mail sent |

1. Capture the pre-change configuration, public routes, certificate and HTTPS policy, 12 DNS records, both routing rules, support destination control, Brevo, D1 and unrelated build integration. Verify closed alternate URLs, Worker-first ASSETS only, no secrets, data bindings or automatic builds. No real customer input or live mail tests.
2. In rehearsal, return a closed 503 with no-store and noindex from each fallback. Promote the verified set behind protection. Test all 66 pages, assets, headers, canonicals, redirects, private path denial and cross-site links. Simulate a bad Store manifest before promotion. Expect zero promotions on mismatch.
3. Simulate failure after only Agency and Store have advanced. Freeze the rollout. Return promoted sites and any affected dependencies to their recorded closed versions. Leave untouched sites closed. Separately exercise recovery from independently retained packages if version rollback is unavailable. For later releases restore a compatible verified set. Check cached clients and asset availability during propagation.
4. Reverse only explicitly approved configuration deltas. Check DNS, TLS, alternate URLs, mail routing, Brevo, D1 and unrelated integrations against the baseline. Require no unexpected changes, no protected content and the expected response on every host. Record elapsed time, observed version IDs and exceptions. Any discrepancy keeps the sites closed until reviewed and reauthorized. Never restore the legacy zone, Workers or ZAP.

Runtime recovery is separate from Git rollback. A B removal would need a separately reviewed CI change allowing the exact recovered tree. Preserve the administrator correction and required checks. No history rewrite.

## Windows verification

[15I proposal](ci-15i.yml.proposal) and [offline validator](verify-15i.mjs) are new. The 15H proposal, committed develop workflow and pre-existing modified working workflow remain intact. **Use the 15I identities below for this alternative only.** The workflow is outside the Actions directory. No job was activated.

| Control | Review result |
| --- | --- |
| Required check | From 15H, main ruleset 29883552 requires a PR, resolved discussions and strict up-to-date **Windows verification** from GitHub Actions app 15368. Zero required approvals and no listed bypass actors. Preserve the human review requirement. Retain `CI`, future path `.github/workflows/ci.yml`, single job `verify`, exact job name and `windows-latest`. Observed workflow ID 451513190 is historical. No matrix suffix, job skip, alternate status or path filter. Timeout 30 minutes versus 15 on develop. |
| Scope | Main PRs on default opened, synchronized and reopened events. Pushes only to main and the two named branches. This temporary proposal deliberately narrows 15H's push and base filters. Develop keeps its own committed CI and ruleset 29883558. Both branches retain deletion and non-fast-forward protection. Other main PRs fail this guard if they run this proposal. Resolve the likely workflow conflict and approve successor CI before ordinary integration resumes. Keep PR #1 unchanged. |
| Corrections | 15H permitted unrelated root changes and accepted site-present revisions from unrelated branches. Before package commands, check repository ID, same-repository PR head, target, event, ref, checked-out SHA, expected A base, stage-specific site presence and every other root entry against corrected main. Require exactly one regular workflow file and the pinned site subtree for B. A later main push cannot silently remove the site. |
| Authority | Only `contents: read`. Pinned checkout and setup-node SHAs match committed develop. Shallow checkout, no persisted checkout credentials, package cache off, no deployment secret, OIDC, privileged PR event, artifact upload or external notification. A workflow cannot authenticate its own contents. An independent reviewer must compare workflow bytes and full trees outside the PR before trusting results. Review every intermediate commit for unrelated material. |
| Dependencies | Require x64 Node 22.24.0. Both v3 locks contain registry URLs and SHA-512 integrity for all 290 root and 29 site dependency entries. Applicable Windows x64 Node ranges passed. An optional ia32-only sharp package requires Node 20 and is excluded on x64. Windows x64 esbuild and workerd entries exist where needed. Both installs specify locked dev and optional packages, disable install scripts, audit, funding and update notices. Explicit project commands still run code. Script-free native package operation, runner image and dependency provenance need independent validation. |
| Failure and isolation | Explicit PowerShell stops and exit checks on the inline guard, installation, each named build, verification and digest comparison. Root commands use separate steps. Keep typecheck, lint, tests, asset checks, generated types, preview build and local preview dry-run only. The nested tree has separate build and hash checks, outside root lint. This base lacks a D1 migration path. Reject unexpected migration inputs and restore both local passes in future CI that introduces them. No live bindings or deployment authorization. |

### Independent comparison record

| Object | Expected identity |
| --- | --- |
| Repository and A base | `Mr-Dx-DEV/Kwelq` · 1384783106 · `5427eab334b8f41efd624ab593e4783bf031b1fd` |
| Schema-only intermediate tree | `caf8f95e24f98755786a95aef43c14a7c8de4964` |
| 15I workflow LF blob, mode 100644 | `c8fa7563ed8b2f17f5b3491280ce380c577b3b22` |
| 15I workflow SHA-256 | `04f12273bd5ce0f740b8b583e7bedb874a7cd984e4148fdca51517a295d1190b` |
| A including workflow | `8023d747a792046cd98db945ef00723eab02a358` |
| 70-file website subtree | `db0f0ea9bb6f14c139c4e2747a30fc3f8f4c951f` |
| B including A | `8777ce7050dbc0af6fe0541fe5fbcef1593d8387` |

Trees are predictions in memory. The actual merged A commit is unknown. B rejects the original A base but cannot prove the exact successor SHA in advance. Review the actual main tip and tree before B. Stop on any drift. Authenticate the runner, tools, package locks and evidence independently. The local validator uses the existing ignored Playwright YAML bundle and installed semver. It is not a trusted hosted check.

Local Node 22.24.0 validation passed six expected events and 24 rejection simulations, including wrong base stage, fork, checkout drift, root scripts, schema, migrations, extra workflow, missing files and unsafe file mode. YAML and 12 run blocks parsed. Seven separate PowerShell simulations with stubbed commands covered both site decisions, missing state, dependency, build, verify and checksum failures. Scoped ESLint passed. No package installation, hosted execution, rebuild, previous application suite or provider audit was repeated. To repeat only the offline validator from the repository root, set `KWELQ_FROZEN_15D` to `E:/Project/Kwelq-15D-gOv90Z` and run `.\.wrangler\32b\node22\node.exe kwelq-visual/verify-15i.mjs`.

# Kwelq · 15J confidential secondary review and recovery evidence

20 December 2026 · **Local exercises passed. Publication and deployment HOLD.** Keep this report, harnesses and scratch data outside A and B. The separate automated reviewer worked on this machine against the same evidence. No independent attestation, permission change, hosted run or release occurred. All 12 findings remain open. Gate D and MP34B remain on hold.

**Next authority requested:** designate an independent reviewer and approve a specific confidential, read-only review location and the minimum evidence set below for A1 and A2. Record separate decisions. No transfer, Git change, workflow activation or deployment is included. No new service or reviewer was engaged.

## 010 ownership and recovery

[Migration harness](migration-15j.mjs) · MariaDB 13.0.2, Node 22.24.0 · eight fresh data directories and 19 one-shot runs under `.wrangler/prompt15j-migration-C8h6bF/`. Defaults, TCP, named pipes, binary logging and replication startup disabled. Each fixture used its own data and temporary directory. Only directories created by this invocation were reopened. Existing databases and the historical migration files were untouched.

The harness pins the corrected [15I](PROMPT-15I.md) schema and cached migration tree. It uses the relevant eight ALTERs from 001/002/008, four table definitions from 001, and the 009 role conversion and ledger statement. It extracts all 24 owner selectors, the product insert columns, duplicate-key clause, product/tag relationships and ledger statement from 010. It substitutes synthetic product IDs, draft values and tag aliases by source position. No customer records, live catalogue, shared password, external identity, login or publishing operation was used.

| Scenario | Observed result |
| --- | --- |
| Explicit provisioning | A separate synthetic identity was inserted as ADMIN. Neither the ordinary buyer nor the former seller became an administrator. No password, external identity or session was created. |
| Missing, wrong, multiple, banned, unverified or mismatched identity | The gate stopped each case before writes to the catalogue. Reopening verified the role counts, buyers, no new products/links and no 010 ledger entry. |
| Occupied product slot | A buyer's existing synthetic draft retained its owner. The fixture refused the entire import. The original upsert can change product fields without changing ownership. |
| Interrupted transaction | After a missing-owner refusal, provisioned the separate fixture, verified all assignments inside the transaction and forced a failure after the ledger write, before commit. On reopen there were zero products, links and 010 entries. The separately provisioned owner remained. |
| Recovery and replay | Retried and committed. Reopened and checked each of 24 draft slots against the designated identity, 51 tag relationships and exactly one 010 entry. A second application was refused. Final reopen confirmed the same state. |

**Operating rule.** Leave all legacy imports off for the four informational sites. The historical SQL remains unchanged and cannot enforce this guard on its own. For any future separately authorized 010 recovery, isolate writers, verify the backup and migration ledger and confirm the owner designation outside the database. A named operator must verify the owner's MFA, recovery and product rights before any privileged provisioning. Count **every** ADMIN, including banned or ineligible accounts, because the historical selectors filter on role alone. Require exactly one, with the approved immutable ID, verified identity and eligible status. Never promote a buyer automatically. Stop on any ambiguity, prior application, missing predecessor or occupied catalogue. Require a separately reviewed mapping for existing products or multiple administrators. Wrap product, relationship and ledger writes in one transaction on transactional tables and verify the approved mapping before commit and after reopen. On failure roll back and reconcile before retry.

This is a synthetic compatibility demonstration. The strict guard is limited to an empty fixture and is not an authorization service. The test's verification timestamp and identity are synthetic. PHP login, real MFA, concurrent writers, all 20 migrations in sequence and production recovery remain unverified.

## Secondary automated review

A separate local context reviewed the corrected postimage, historical exposure, [15I workflow proposal](ci-15i.yml.proposal) and [validator](verify-15i.mjs). It confirmed the recorded postimage and workflow hashes, BUYER default, required owner foreign key, only category/settings inserts and no shared user or session initialization. The reviewer did not independently execute the new 15J rehearsals.

- **High · legacy recovery.** Earliest ADMIN is unsafe when multiple identities exist. The local gate above rejects that state. No production identity control was introduced.
- **High · disclosure.** A public removal diff or intermediate commit can reveal historical material. Copies, prior operators, sessions and restores remain unresolved. Use the corrected postimage only. Keep deleted lines out of patches, comments, CI logs and screenshots. Preserve the owner's prior declaration. Require a protected path, residual credential disposition and documented decision on the broad Cloudflare application grant before uploading. A visibility change by itself is insufficient.
- **High · CI trust.** The proposal checks the workflow path and mode but accepts any workflow blob there. For B the PR base need only differ from the original main, and the branch push lacks an exact predecessor check. The validator computes identities without comparing them to independently authenticated pins. Require an external comparison of every commit, exact workflow bytes, base and full trees before any authorized push and again before integration. Never rely on a PR's own code to vouch for itself.
- **Medium · execution.** Windows runner behavior and native dependencies with installation scripts disabled still need a trusted run. Preserve the exact required check and the current rules. No changes to either workflow proposal or the working workflow.

## Four-site local rollback

[Rehearsal harness](rollback-15j.mjs) · Node 22.24.0 and local Miniflare on loopback. Final run 10:19:10–10:19:16 UTC. The harness selected isolated directories in memory, loaded the checked Worker modules and used only the matching package's in-memory ASSETS binding. It denied outbound requests. Separate reserve directories were on the same host. No real version IDs, DNS changes, hosted security policies or mail tests were involved.

| Stage | Result |
| --- | --- |
| Closed start and damaged Store manifest | Four maintenance responses returned 503 with no-store and noindex. Rejected a deliberately altered Store checksum file before any promotion. All four stayed closed. |
| Partial promotion | Agency and Store opened locally. Seven navigation targets led to closed Docs or Support. Returned just the two advanced hosts to maintenance, leaving the others untouched. Verified all four closed in 493 ms. |
| Full set | Agency 16, Store 34, Docs 7 and Support 9 pages. All 66 pages, 23 assets and 110 distinct navigation targets passed, including cross-host links and fragments. |
| Version history unavailable | Reconstructed the closed set from the reserve in 499 ms. Previously referenced asset paths returned closed responses. Reconstructed all four packages from separate reserve copies in 1,165 ms including verification. All 35 file digests matched, with identical URL, link and asset inventories and zero unresolved targets. |
| End | Returned all sites to local maintenance and disposed the runtimes. 1,161 response checks across eight stages. Zero outbound Worker requests. |

Checked canonical URLs, GET/HEAD, POST refusal, the www redirect, private paths, alternate and wrong hosts, package isolation and response headers. An initial simulator run omitted asset MIME headers and returned 503 for Agency artwork. The harness now supplies the matching MIME types. Frozen content was unchanged. The observed local timings are measurements only. There was no independent witness or agreed hosted recovery target. No real browser cache, propagation, TLS, Access, provider version rollback or disaster recovery was tested. The seven partial-state failures support keeping all four hosts closed until coordinated verification.

Final results and configuration hashes are in `.wrangler/prompt15j-recovery-JXMWS2/results.json`, SHA-256 `185e1307ee73eb8f9e9b29b029d59432e9b59e8bf15fe905ae28550faf9fd29e`. Scratch copies and disposable databases remain under ignored `.wrangler/prompt15j-*` (about 1.21 GB). Exclude them from review transfers and releases. Scoped lint and syntax passed. A supplemental JS typecheck found no remaining diagnostics in the new scripts. It still reports buffer/string mismatches in unchanged `apps/asset-policy.mjs` lines 74 and 78 and `kwelq-visual/verify-15b.mjs` line 26. Prior application checks and provider audits were not repeated.

## Decision sequence and minimum evidence

Use [15I's comparison record](PROMPT-15I.md#independent-comparison-record) and [15H's dated provider evidence](PROMPT-15H.md). The working branch remains develop at `dc6c14d` with existing edits. Do not publish from this checkout. There is no current approval for any of the following.

| Decision | Required evidence and separate action |
| --- | --- |
| A1 · administrator correction | Independently accept the corrected single-file postimage, 010 prerequisite and protected disclosure plan. Resolve remaining operator/restore and shared credential risks. Approve the exception from verified main and schema-only commit. No database import. |
| A2 · Windows CI | Accept the exact LF workflow digest, pins, runner, permissions, temporary filters, script-free dependency behavior, external comparison procedure and PR #1 reconciliation plan. Approve the distinct CI-only commit and activation separately. Together A1 and A2 form a two-file protected PR. Require separate Git preparation, protected push and PR authority, successful genuine current Windows verification from GitHub Actions app 15368, resolved threads and owner merge approval. Never publish an intermediate state alone. |
| B · GitHub website publication | Verify actual merged A tip and predicted tree, protections, app isolation, no deployment automation, PR #1 impact, rights, disclosures and provenance. Independently reproduce the [70-file manifest](publication-15g.json) and four packages. Approve the exception and add-only branch, protected push and PR, current required check and owner merge separately. No other files. |
| Cloudflare | Obtain scoped independent clearance for historical access, custody, rights, hosting boundaries and recovery. Verify registrar, recovery and support destination control. Authorize protected testing separately. Recheck exact four hosts, alternate-origin denial, TLS, DNS and existing integrations. Rehearse rollback under independent custody and agree operator, target and cutover window. Owner separately approves versions, rollback, domain/DNS and HTTPS changes, then indexing if desired. Preserve all mail records, Email Routing, Brevo, D1 and unrelated builds. No paid or private activation. |

**Reviewer instructions.** Use a separate controlled machine, authenticated read-only inputs and independently sourced tools. Obtain the clean corrected postimage, approved base and migration identities, sanitized structural 010 fixture, 15I inactive workflow and action pins, relevant lockfiles and scripts, masked settings evidence and sanitized results. For B and recovery only, add the authorized 70-file source set, per-file digests, four configurations, closed fallback definitions and change inventory. Never send raw historical diffs, credentials, customer data, database directories or the dirty checkout. Keep any required examination of original objects in approved custody.

1. Verify source and tool provenance independently. Reproduce the negative ownership cases, rollback, retry and replay in fresh offline fixtures. Compare expected identities and counts by slot. Record limitations.
2. Compare workflow SHA-256 `04f12273bd5ce0f740b8b583e7bedb874a7cd984e4148fdca51517a295d1190b` against a separately approved copy. Validate exact event and branch scope, intermediate trees and effective rules. Stop on any drift. Only after separate authorization collect genuine hosted check evidence.
3. For later website clearance, reproduce hashes and exercise both partial and full recovery from independently retained copies. Record UTC date, reviewer, scope, exact digests, tool versions, failures, residual risks and a signed accept or hold decision per scope. Retain originals privately. No external clearance is inferred from this report.

Kwelq branding and N3X remain unchanged. All 29 paid mappings and both free downloads remain held. No activation of administration, intake, assistant, checkout, payment or delivery. Stop at 15J.

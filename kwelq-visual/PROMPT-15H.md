# KWELQ — PROMPT 15H · GitHub and Cloudflare preflight

20 December 2026 · **HOLD** · GitHub and Cloudflare metadata only. No hosted job, provider write, installation, Git change, SQL operation or deployment. Local work is limited to this report, [the inactive workflow](ci-15h.yml.proposal), [its validator](verify-15h.mjs) and [the tracker](../docs/project/TASK_TRACKER.md). The existing modified workflow and the [15G proposal](PROMPT-15G.md) were preserved.

## Decision and first owner action

**15H preflight complete. Publication and hosting remain on HOLD.** Next, authorize an isolated, confidential review of change A and its CI proposal, including the exception to the normal branch plan and treatment of the historical diff. This review can use the existing local replacement and inactive proposal without Git writes. Decide how to isolate the broad app grant before any upload. Keep PR #1 open and unchanged.

**Grant verified after resumption, 20 December 2026 at approximately 10:02 UTC.** The repository owner's [Installed GitHub Apps](https://github.com/settings/installations) → Cloudflare Workers and Pages → Configure showed an active installation with **All repositories** selected. This includes Kwelq and future repositories owned by the same owner. GitHub showed read access to metadata and read/write access to administration, checks, code, deployments and pull requests. Cloudflare was also listed under [Authorized GitHub Apps](https://github.com/settings/apps/authorizations). No setting was saved. This resolves the installation question. No private checkout, end-to-end build or deployment was tested.

The two prior **HTTP 403** responses to `GET /user/installations` applied to the API caller. The endpoint requested GitHub App authorization. The owner settings above provided the evidence directly. No token change or reconnect is needed for this check. See [installation review](https://docs.github.com/en/apps/using-github-apps/reviewing-and-modifying-installed-github-apps) and [Cloudflare's integration guide](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/).

**Owner decision on access.** For manual artifact delivery, prefer excluding Kwelq from the app. Before any separately approved change, inventory every repository using this installation and record the prior selection. In Configure, review **Only select repositories** with all required existing integrations retained. Save only after approval of the exact list and recovery plan. Verify the resulting scope and the unrelated trigger. Stop if dependencies are uncertain. Alternatively document acceptance of the wider grant and its exposure to private review material. A visibility change alone would leave all-repository access in place. Do not suspend or uninstall the shared app.

## GitHub evidence

Read-only repository connector and GitHub REST GETs, approximately 07:45–07:56 UTC. The live repository was [Mr-Dx-DEV/Kwelq](https://github.com/Mr-Dx-DEV/Kwelq), ID `1384783106`, public, unarchived, default `main`. Connector reported admin access for its session. Pages and auto-merge disabled. Secret scanning and push protection enabled. No returned repository webhooks, deploy keys, GitHub deployments or queued or running Actions runs. These observations do not cover all external grants.

| Branch | Tip and protection |
| --- | --- |
| main | `5427eab334b8f41efd624ab593e4783bf031b1fd`, tree `6d30246b1c4dabcc0d8356eb27091b50d47b5fb0`. Active [ruleset 29883552](https://github.com/Mr-Dx-DEV/Kwelq/rules/29883552). PR, resolved discussions and strict up-to-date Windows verification required. Zero required approving reviews. |
| develop | `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`, tree `eefa4edddd4473893e1a32759bfc4ac104a111a2`. Active [ruleset 29883558](https://github.com/Mr-Dx-DEV/Kwelq/rules/29883558) permits direct updates. |
| feat/phase3-cloudflare-infra | `387ad90`, unprotected. Neither proposed branch exists. |

Both effective branch rule endpoints confirmed blocked deletion and non-fast-forward updates. Neither ruleset listed bypass actors. [PR #1](https://github.com/Mr-Dx-DEV/Kwelq/pull/1) remains the only open PR, develop → main, non-draft, mergeable and clean at inspection, auto-merge off. Leave it open. No PR approval implied.

Actions enabled, all actions allowed, repository-wide SHA pinning not enforced. Default workflow permission read, workflow approval of PRs disabled, fork approval policy `first_time_contributors`. CI and dynamic Copilot listed active. Keep protections and least privilege. No need to relax a rule.

### Why Windows verification is missing

Main's untruncated root tree has no `.github` or `kwelq-public`. Its schema object still matches the 15G historical baseline by metadata. Its only returned check was a failed legacy Workers Builds check dated 12 December, app `cloudflare-workers-and-pages` ID 85455. That check has no authority to satisfy the Windows requirement and does not establish a current grant.

The live develop tree contains [CI](https://github.com/Mr-Dx-DEV/Kwelq/blob/dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761/.github/workflows/ci.yml), blob `e74692a1c08a8cb992a741469b8d6848a3479247`, matching the locally inspected committed version. Workflow ID 451513190, file `.github/workflows/ci.yml`, job key `verify`, job name **Windows verification**, provider **GitHub Actions** (`github-actions`, integration 15368), `windows-latest`, 15 minutes. The rule selects the exact context and app. The workflow ID is observed provenance.

- PR target branches main and develop, default opened, reopened and synchronize events. Pushes to main, develop and `feat/**`. No security branch push trigger in the original. The [PR event](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request) tests a merge ref when mergeable.
- [PR #1 run 49936439359](https://github.com/Mr-Dx-DEV/Kwelq/actions/runs/49936439359/job/153913025966) succeeded. Check 153913025966 matched app 15368, PR #1 and the develop head. [Push run 49936429017](https://github.com/Mr-Dx-DEV/Kwelq/actions/runs/49936429017) also passed. This demonstrates a PR bringing the workflow from develop. Neither result covers a new commit.
- Pinned checkout with credential persistence off and setup-node using `.node-version` (22), cache off, read-only contents, Wrangler telemetry off. Locked dependencies, root typecheck, lint, tests, asset verification, Worker type check, two local D1 migration passes, preview build, asset verification and dry-run bundling. No deploy step.
- A seed-only PR based on current main would bring no workflow. A 70-file-only PR on that result would also lack it. A verbatim develop workflow copy calls `db:migrate:local`, absent along with `worker/migrations` on main. It also lacks the nested four-site validation. Do not merge PR #1 as a workaround or use an unrelated passing status.

## Proposed publication sequence

**Requires an explicit exception to the develop-first [branch policy](../docs/project/GIT_WORKFLOW.md)** and separate confidentiality approval. Preserve the normal rulesets. GitHub can show removed content automatically in a diff. No public seed-removal push or PR while disclosure handling is unresolved. Review private visibility eligibility and preservation of rules, scanning, collaborators and CI before deciding on any conversion. No visibility change is authorized or assumed.

**A · `security/remove-shared-seed` → main** from the verified tip. The original one-file replacement remains a separately reviewable commit. Include a second, separately approved CI-only commit carrying [ci-15h.yml.proposal](ci-15h.yml.proposal) at `.github/workflows/ci.yml` before any authorized branch publication. Publish neither intermediate state separately. This proposed two-file PR changes 15G's scope. Reject any additional files. If the owner requires a one-file PR, keep it blocked until an independently reviewed genuine check runs on that base. Never disable or spoof the check.

**B · `feat/kwelq-public-source` → main** only after independent review and authorized integration of A, confirmation of the actual new main commit and matching tree. Add exactly the 70 `100644` files in the [15G manifest](publication-15g.json) with the pinned 15D bytes. No SQL, workflow, evidence, dist, dependencies or other files in B. The 15G full-tree predictions exclude the proposed workflow. Use the following conditional values for the 15H route only.

| Expected object | Identity |
| --- | --- |
| Corrected `database.sql` blob | `57661f7aa7757381f917386e2e7f677276775cee` |
| Unchanged migrations tree | `3ffe3ba59cec9963d65cc88264c1afd062cefd6d` |
| Workflow blob, LF, mode 100644 | `f3e0cd471a15583d40725e93e02a1ab72bc543c6` |
| Workflow SHA-256 | `752130da11e83e95f89445f01a34633fa579ec226a3472068ab9a6b151d3139d` |
| Proposed A tree including CI | `905c45ba406c43007a00b85f0be4e55ad0d6994f` |
| Unchanged site subtree | `db0f0ea9bb6f14c139c4e2747a30fc3f8f4c951f` |
| Proposed B tree | `d0aa1d64dced13cbe522272fbeeee0b5f10ff92c` |

These are calculated expectations only. On drift stop and review. Every PR needs a successful genuine check on the current revision, resolved conversations, independent owner review and separate merge approval. No direct main writes. Do not update develop or PR #1. Advancing main changes its base and could cause an add/add conflict at `.github/workflows/ci.yml` because develop already contains a different file. Recheck PR #1 after any authorized integration. If preserving its current mergeability is mandatory, defer A until a separate reconciliation plan is approved.

## Cloudflare evidence and proposed settings

The 20 December 07:46:22 UTC Cloudflare snapshot found one unrelated Worker with automatic and preview builds enabled for a different repository. No matching Kwelq Worker, Custom Domain, Pages project or route appeared in the inspected scope. No conflicting A, AAAA, CNAME or HTTPS records appeared for the apex, store, docs, support, www or wildcard. Recheck before any push or cutover. The broad GitHub grant is independent of build triggers.

The active zone had an apex and wildcard certificate, Full SSL, minimum TLS 1.0 and Always Use HTTPS off. Preserve the 12 existing records (three Cloudflare MX, five Brevo CNAMEs and four TXT), both Email Routing rules and the separate `fivemdepot-dev` D1 database. Routing reported ready with one enabled rule forwarding `support@kwelq.com`. Destination control and actual delivery remain unverified. No test message was sent.

**Proposed manual release only.** Four isolated jobs from the approved `kwelq-public/` export. The table maps future exact [Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) to the frozen packages. Attaching one creates DNS and certificate resources and routes all paths. Treat attachment as a separate live change. No wildcard, www, legacy origin, shared catch-all route, repository connection, build hook, automatic or preview build.

| Host | Worker | Build ID | Source entry | Configuration | Pages |
| --- | --- | --- | --- | --- | ---: |
| kwelq.com | kwelq-agency | agency | `apps/agency/index.ts` | `apps/agency/wrangler.jsonc` | 16 |
| store.kwelq.com | kwelq-store | store | `apps/store/public.ts` | `apps/store/wrangler.jsonc` | 34 |
| docs.kwelq.com | kwelq-docs | docs | `apps/docs/public.ts` | `apps/docs/wrangler.jsonc` | 7 |
| support.kwelq.com | kwelq-support | support | `apps/support/index.ts` | `apps/support/wrangler.jsonc` | 9 |

1. Under independent custody, authenticate the 70-file export, locked dependencies and Node 22.24.0 toolchain. From the export root run `node apps/build.mjs build <id>` and `node apps/build.mjs verify <id>`. Compare each `apps/<id>/dist/sha256.json` against its [15G job pin](publication-15g.json) and all 35 candidate hashes against the frozen manifest. The config build hook verifies existing output. It does not produce the bundle.
2. Package only that job's `dist/index.js` and `dist/assets/` relative to its own configuration. Keep compatibility date `2026-12-08`, [Worker-first routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/) with `ASSETS` only, HTML and not-found handling both `none`, `workers_dev: false` and [`preview_urls: false`](https://developers.cloudflare.com/workers/configuration/previews/). No variables, secrets, data bindings or outbound services. Preserve noindex. Exclude manifests from public assets. Never use the legacy root config. The export omits Wrangler, so independently approve and pin the packaging tool and verify the final upload contents before release.
3. With separate authority, prepare closed versions first. Establish protected verification with proven access controls before exposing candidate content. Review the zone impact of a proposed minimum TLS 1.2 and HTTPS redirects on the four hosts. Obtain explicit approval for the actual settings and DNS delta. Require valid certificates, correct HTTP redirects and no unexpected alternate endpoints. Stop on a conflict or an unverified boundary.

## Minimum informational release gates

All **12 findings remain OPEN**. Gate D remains failed. Use the [per-finding evidence requirements](PROMPT-15G.md#remaining-owner-actions-by-finding) and obtain a written independent decision covering the exact scope.

| Gate | Evidence still required |
| --- | --- |
| 01–04 · shared access | Resolve MariaDB exposure and remaining import and restore risks, correct the public seed safely, and document issuer dispositions or verified separation for former signing, mail and Google credentials. Preserve the dated owner non-import declaration. |
| 05–06 · publication | Decide app scope, private review, registrar and recovery control. Verify independent source, tool and package custody, the actual PR checks, corrected main and approved 70-file addition. Confirm support destination control before relying on it. |
| 08 · public boundaries | Verify all 66 pages, cross-host links, canonical URLs, headers, noindex, TLS and asset responses. Confirm alternate hosts and private paths cannot serve protected material and all unavailable actions stay closed. Repeat after cutover. |
| 10 · public content | Approve Agency copy and contact details, the N3X showcase, Docs examples and links, Support wording, business and privacy disclosures, the five included media and licence files and their permitted scopes. Retain media and dependency reviews 14–15. |
| 12 · recovery | Independent package and configuration copies, a tested closed fallback for every host, an authorized operator and a witnessed rehearsal. |

Keep 07 administration, 09 assistant and 11 commerce disabled. Exclude recruitment, CVs, reviews, meetings, enquiries, support submissions, both free downloads, all 29 paid mappings, payment, email sending and delivery. MP34B remains on HOLD. Private identity, storage, recovery and intake have separate gates, including 16 and 19 where applicable. No waiver follows from excluding them.

## Rollback and stop conditions

- **GitHub.** Before merge, stop the affected change and leave PR #1 intact. After A, fix forward through checked review. Never restore the shared administrator or remove required checks. After B, a removal of the 70 files would fail this proposal's branch guard. Prepare a separately reviewed CI adjustment that verifies the approved post-removal tree and preserves the corrected schema and full root checks before any revert PR. No force-push. A revert cannot withdraw already exposed content. Escalate unintended disclosure privately.
- **First launch.** There is no previous Kwelq production version in the snapshot. Before binding a hostname, independently approve and rehearse a closed maintenance response per Worker (proposed HTTP 503, no-store, noindex, no data access). Record its version, package digest and configuration alongside the prior DNS, TLS and mail state. If no tested fallback is available, keep that hostname unattached. Release the four sites in one coordinated window with each change recorded separately.
- **Failure or partial release.** On wrong content, unexpected access, TLS failure, broken navigation, mail drift or hash mismatch, stop promotion. The authorized operator returns affected sites and dependent sites to their approved closed versions, or to the last compatible verified set on later releases. Check [rollback eligibility and propagation](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/), including cached pages requesting newer assets. If unavailable, use the independently retained closed package under recovery authority.
- **Configuration recovery.** Reconcile DNS, domain assignments, TLS, app scope and triggers separately against the pre-change record. Reverse only authorized release deltas. Never restore ZAP, the retired zone or either old Worker. Verify all four hosts, disabled alternate URLs, mail records, routing rules, Brevo, unrelated integration and D1 preservation. Record UTC, versions, results and reviewer decision before reopening.

## Separate approvals and validation

Obtain distinct decisions for confidential review and branch exceptions, any app or visibility change, Git writes and protected publication of A, merge of A, publication and merge of B, protected hosting tests, production versions and rollback authority, DNS and TLS cutover, and eventual indexing. Production release stays with the owner. No step authorizes the next.

Resumed after the owner-requested UPS pause. Node 22.24.0 revalidated the 15G plan, five tests, 70 source blobs and eight 15H simulations. Both predicted trees and the workflow digests matched. All 35 frozen files, all four config pairs and manifest pins matched. YAML and three PowerShell blocks parsed. Both local TypeScript projects and scoped ESLint passed.

The inactive job checks schema and migration identities, exports pinned site blobs without checkout conversion, verifies four builds when present and retains root checks. The D1 step is conditional on the local migration script and fails if a migrations directory lacks it. The proposal is limited to this sequence. It does not enforce the complete changed-file list or authenticate itself. Independently compare the full trees and workflow bytes before running or accepting CI. Revisit fixed pins before later site updates. No hosted Actions run, full application suite, rebuild, native SQL test, private checkout, hosted smoke test or recovery drill was performed during this resumption. The provider snapshots remain dated. Stop at 15H.

# KWELQ — PROMPT 15C COMPLETION REPORT

20 December 2026 · Local publication preparation · **HOLD**

## Owner actions first

Start with the former database operator and a separate recovery administrator. Confirm a named MFA recovery path before withdrawing any access. Approve one provider, consumer inventory, operator, reviewer and maintenance window at a time. No provider work was performed. Never test old access, reveal a value, copy an alert payload or put credentials, personal records, raw exports or screenshots containing secrets in this repository.

Use the existing private clearance desk references below. For each affected system retain the date in UTC, masked issuer or deployment label, environment, responsible operator, coverage, change or non-use evidence, exceptions and independent reviewer decision. Keep originals in restricted custody and index only redacted references. Missing logs, a deleted subscription, a clean build or a dismissed alert alone cannot close an exposure.

The provider paths below come from the local 19 December clearance desk (`E:\Project\Kwelq-Security-20261219\data.json`, cards 01-A through 05-L), [owner register](../docs/project/KWELQ_OWNER.md), [manual worksheet](../docs/project/MANUAL_SETUP.md) and [retirement plan](RETIREMENT-15A.md). They are recorded directions, not a live check of menus or tenant access. Use only the appropriate established tenant. Where an installation cannot be identified, request a custodian inventory under separate authority. Do not start PHP, restore a live image, create an account or assume a provider was used.

### 01 · Critical — Historical database credential retirement

**Confirmed exposure.** The [security audit](../docs/project/SECURITY_AUDIT.md) recorded one matching MariaDB credential in four historical PHP revisions (`3936662` line 13, `aa9da0e` and `6a3face` line 17, `7ae985e` line 23), `26a2fce:PLESK-DEPLOY.md` line 62 and marketplace plan line 242. Active grants, remote reachability, reuse outside those records and misuse remain unknown. The 18 December Cloudflare snapshot showed no legacy web database dependency. The separate preview D1 is outside this retirement action.

- **01-A** — ZAP → Products → historical Webspace → Dashboard → Plesk → Websites & Domains → Databases → User Management. Have the DBA map grants, allowed hosts, active sessions, replicas, apps, schedulers and backup consumers by label. Switch each surviving consumer to unique least-privilege access in protected storage. Validate a benign read using replacement access, revoke old grants and terminate old connections.
- **01-B** — Same Plesk section → Scheduled Tasks and Backup Manager. Check panel, FTP, mail and restore jobs for confirmed reuse. Retire each affected authorization separately. Prevent restores from reintroducing old access. Do not cancel mail.
- **Accept** dated masked before/after grant and session inventory, successful cutover per consumer, reuse disposition, anomalous-use review and restore exclusions. For a retired installation require provider retirement dates, residual-job and replica coverage and a supported reuse decision.

### 02 · Critical — Legacy administrator seed and sessions

**Confirmed publication, import unknown.** The last reviewed public main snapshot `5427eab:database.sql` lines 290–295 retained the shared PHP administrator seed. Removal in `94a2868` on a different line of development does not establish production removal. No current replica inventory, account state or session cutoff was established.

- **02-A** — Historical Webspace → Plesk → Databases → import history if available, otherwise DBA import manifests, replica and restore inventory. Match the original record ID without reading password fields. Check every production, test and recovery image. The actual private account manager and session backend are installation-specific.
- First prove independent named MFA recovery. Disable imported defaults and unexpected promotions, remove privileged grants, invalidate PHP sessions, remember-me grants, reset links and API tokens on every affected replica. Review privileged activity, exports and recovery changes from first exposure. Quarantine seeded backups from automatic restore.
- **Accept** masked per-replica account status, token and session cutoff times, privilege audit, recovery check and second-operator confirmation, or positive non-import evidence per target. Separately authorize a narrow protected main source correction with independent PHP/SQL checks. Keep PR #1 open. Source removal cannot invalidate sessions or erase existing copies.

### 03 · High — NextAuth signing trust

**Historical signing material documented. Deployment unknown.** `26a2fce:PLESK-DEPLOY.md` line 63 is the location recorded by the audit. Neither the last inspected Workers nor the four proposed packages establish any active consumer. NextAuth is application-managed. No live identity tenant is established.

- **03-A** — Historical Plesk → Websites & Domains → Node.js if present. Ask each application custodian to check setting names `NEXTAUTH_SECRET` and `AUTH_SECRET` in protected deployment settings across production, staging, prior releases and restores. Never display values.
- If deployed, coordinate all issuers and verifiers in one window. Switch trust, withdraw all previous validation material, invalidate sessions and require fresh sign-in. Prevent rollback to old trust.
- **Accept** deployment matrix, masked version lifecycle, trust removal and session purge timestamps, controlled pre-change session rejection and fresh sign-in evidence under approval. Otherwise obtain documented non-deployment or completed retirement covering all environments.

### 04 · High — Resend and Google

Treat as three independent issuer records. The archived GitHub dispositions are historical observations. No active key, owner, usage, billing impact or unauthorized use is established by the local files.

| Record | Known status and provider location | Owner action | Acceptable evidence |
| --- | --- | --- | --- |
| 04-A · Resend alert 1 | Candidate at `26a2fce:PLESK-DEPLOY.md` line 64 and `6e390a2:DEPLOYMENT.md` line 43. Historically dismissed as false positive. Resend → correct team → API Keys, Domains and Logs. | Reconcile both references by masked issuer metadata. Review use, anomalies, domains and separate callback signing access. Revoke confirmed exposed access. Keep dormant sending disabled. Only provision a restricted sender under separate approval. | Issuer confirmation of non-issuance, invalidity or revocation, masked lifecycle, use review and domain restrictions. No test mail. |
| 04-B · Google alert 2 | Historically open. Two browser candidates collectively cover eight HTML files and a webcard bundle at `cdadfe1`. Google Cloud → correct project → APIs & Services → Credentials → matching key label, or Maps Platform → Credentials if applicable. | Review this label's website referrers, API restrictions, quotas, metrics, billing and possible server reuse. Retire unused access. Migrate authorized consumers to separately restricted replacements before withdrawing old access. | Distinct masked project/key record for alert 2, restrictions, usage and billing review, consumer switch and withdrawal or affirmative non-use. |
| 04-C · Google alert 3 | Historically open. Same project-selection procedure, separate label and issuer decision. No file-to-alert assignment inferred. | Repeat for alert 3, including other projects where indicated. Reconcile OAuth separately under 05-D. Public browser references alone do not prove abuse. | Separate alert 3 disposition and the same evidence fields. A result for alert 2 cannot cover both without explicit issuer coverage. |

### 05 · High — Historical hosting and GitHub exposure

The [18 December infrastructure record](../docs/project/INFRASTRUCTURE_STATUS.md) placed web service on Cloudflare Workers. ZAP/Plesk was historical web hosting but the last recorded MX still pointed to ZAP and SPF depended on it. Current subscription, mailbox ownership, forwarding and delivery remain unknown. The [19 December review](../docs/project/KWELQ_KM03_LOCAL.md) recorded public repository exposure and clones. No current account, integration or provider status was queried.

| Record and location | Required disposition and proof |
| --- | --- |
| 05-A · ZAP → Products → Webspace → historical subscription, account security | Establish contract, authorized operators, MFA, sessions and recovery owner separately from DNS and mail. Obtain masked subscription history, obsolete-access withdrawal or retirement and recovery coverage. |
| 05-B · Plesk → Websites & Domains → FTP Access | Map system user, secondary FTP/SFTP, SSH and automation. Retire obsolete grants and sessions. Record folder scope, last use, cutover and cutoff. |
| 05-C · Plesk → Mail → Mail Accounts and actual mail provider | Identify recovery recipients, forwarding, SMTP and app-password consumers. Retire confirmed affected access only. Preserve routing, mail and recovery. Provide masked custody, session cutoffs and continuity review without message contents. |
| 05-D/E · Google Auth Platform → Clients and Discord Developer Portal → Applications → team → application → OAuth2 | Legacy integrations require inventory. Check redirect allowlists, origins, users of each grant, bot integrations if present and obsolete consents. Obtain separate client and revocation records or scoped non-use. Exposure of these grants is unconfirmed. |
| 05-F/G/L · Lemon Squeezy → store → Settings → API and Webhooks. Paddle → Developer tools → Authentication and Notifications if used. Tebex Creator → existing store → integration and webhook settings | Historical code references Lemon Squeezy. Paddle use is unconfirmed. Offline Tebex mappings do not establish a live integration. Reconcile modes, signing references, endpoints and retirement with billing custodians. Obtain issuer lifecycle evidence or deployment-backed non-use. No charges, delivery tests or order data. |
| 05-H · GitHub personal Settings → Applications → Installed GitHub Apps, Authorized GitHub Apps and Authorized OAuth Apps. Also Developer settings → Personal access tokens, SSH and GPG keys, Sessions and Security log | Map scopes, owners, repositories and use. Record obsolete-access withdrawal, session review and recovery. Preserve required installation access. |
| 05-I · `Mr-Dx-DEV/Kwelq` → Security → Secret scanning. Settings → Rules → Rulesets, Branches, Deploy keys, Webhooks, Secrets and variables, Actions and Environments | Record masked alerts 1–3, visibility, permissions, rules, branch tips, PR #1, CI scopes, hooks, forks, clones, cached artifacts, backups and takedown options. Include the historical repository name, personal defaults and retained product/article media. Require dated plan and security entitlement evidence before any private conversion. |
| 05-J · Cloudflare → My Profile → API Tokens, account → account API tokens and Members | Review scoped principal metadata, legacy global access, OAuth, MFA, build service identities, audit log, recovery and affected integrations. Produce grant and session dispositions. No live token check. |
| 05-K · Cloudflare → Workers & Pages → each Worker → Settings → Builds, Domains & Routes, Variables and Secrets, Bindings. Also Deployments and Access policies | Reconcile repository selection and installation, automatic build switches, triggers, service identities, aliases, version and rollback IDs. Review any Turnstile, webhook or service signers by name only. Record current settings and dispositions. Do not reconfigure occupied targets. |

For every 05 row require evidence of obsolete grant or confirmed reuse withdrawal, or a deployment-backed non-use decision. A missing provider dashboard leaves the row open until the custodian supplies equivalent historical coverage. No blanket rotation is justified solely by the MX record.

## Build compatibility verified locally

Reviewed [Prompt 15B](PROMPT-15B.md), [the separate retirement record](RETIREMENT-15A.md), [task tracker](../docs/project/TASK_TRACKER.md), local release manifest, workflow and relevant repository instructions. Preserved the release workspace `E:\Project\Kwelq-15B-ngNy6q`. Manifest SHA-256 `5c814cd7bfafde8dd08ec2d28218102d0cfc4a5ac02d4033e178c24fd1c80174`. All 109 paths and file hashes matched before and after reproduction.

- The default Node was 26.13.0. Three existing Windows x64 binaries matched Node 22.24.0 and SHA-256 `f691be7921d1e32d13307f3ed4ef16958d2ea36b69586c5a51043cbd220ca825`. Used `.wrangler/32b/node22/node.exe`, meeting the 22.19.0 minimum and the [KM03 target](../docs/project/KWELQ_KM03.md). No installation or switch of the system default.
- [Reproduction script](replay-15c.mjs) verified the 15B source, tool pins and candidate before one joint build and verification in `.wrangler/prompt15c-z2ppUf/kwelq-public/`. The 70 inputs were copied from the reviewed release workspace. Only local Hono 5.0.2 and Zod 4.6.7 JS/JSON dependencies were mirrored into scratch. esbuild 0.28.2 and the Miniflare harness were resolved from existing local dependencies. Never publish scratch or its dependency copies.
- **35/35 candidate files identical byte for byte** including four closed configs, four Workers, four checksum files and 23 assets. The scratch `candidate/` passed 374 checks over 66 pages and 110 internal targets with zero outgoing Worker calls. The route results matched `routes.json` exactly. ESLint passed on the new script. PowerShell separately verified all source hashes, mapped jobs and candidate digests. The script recorded `.wrangler/prompt15c-z2ppUf/result.json`.
- This clears the local Node-line uncertainty. No independent build custody, external attestation, fresh lockfile installation, current advisory check, checkout round trip, hosted CI, branch rule or live platform proof. Prompt 15B regression evidence was reused. No redundant legacy rebuilds or full audits.

From the existing checkout root, these were the targeted reproduction and lint commands. Reproduction creates new scratch output.

```powershell
& .\.wrangler\32b\node22\node.exe kwelq-visual/replay-15c.mjs 'E:/Project/Kwelq-15B-ngNy6q'
& .\.wrangler\32b\node22\node.exe node_modules/eslint/bin/eslint.js kwelq-visual/replay-15c.mjs
```

## Proposed GitHub publication set

**Proposal only.** Use the existing renamed repository `Mr-Dx-DEV/Kwelq`, historical ID `1384783106`. The owner must confirm the destination, private protections and permissions. The proposal adds one nested build root `kwelq-public/` and preserves every existing tracked path. This directory is absent locally. Its name does not grant public access.

- [Exact file list](publication-15C.tsv) contains 70 files, 666,772 bytes, one per row with source-relative name, proposed destination, SHA-256 and line ending. List digest `34cc5788b661ef3ce3b55ace4e88c8a93a920cedf8417391ff7917058ca5dd8c`. Use only `E:\Project\Kwelq-15B-ngNy6q\source\` as input. Each proposed destination is `kwelq-public/` followed by the exact source-relative path. No other additions, replacements or deletions.
- Root overlay would collide with tracked `.gitignore`, `.node-version`, `package.json`, `package-lock.json`, `tsconfig.json`, `scripts/asset-policy.mjs` and `worker/src/domain/sanitize.ts`. The first four differ from current working bytes. The nested proposal had zero tracked or ignored destinations and no case-folding collisions. Read-only `git ls-files`, `git check-ignore --no-index` and `git check-attr` were used. Recheck against the authorized clean base.
- **Byte preservation matters.** This checkout has `core.autocrlf=true` and no explicit text, eol or filter attributes were reported for the 70 proposed paths. There are 66 LF files, one CRLF `tsconfig.json` and three binary files. Require a separately authorized clean publication environment with automatic conversion disabled for import and verification. Compare all prospective blob bytes and the fresh checkout to the TSV before publication and acceptance. Stop on drift. No Git setting or attribute change was made.
- [Machine-readable plan](build-plan-15C.json) records exclusions, findings, verification and the four disabled jobs. Default deny everything outside the TSV. Exclude workspace evidence, candidate and old dist trees, all 15C tools and records, existing workflows, Git metadata, environment files, secrets, dependencies, scratch, backups, PHP, SQL, legacy admin, preview, assistants, intake, CVs, personal records, inventories, held assets and all Worker files except the listed sanitizer. The three derived 15B files must come from `source/`. Never substitute root manifests or the full media inventory. Preserve fonts and notices together.
- **Branch path after separate approvals.** Verify canonical origin by repository ID, fresh tips, collaborator access, plan eligibility, rule enforcement, scanning, push protection and disabled automation before any private conversion or push. Preserve the historical snapshot of main rule `29883552` and develop rule `29883558` as comparison targets. Both blocked force push and deletion with no bypass. Main required PR, resolved discussions and strict Windows verification, zero mandatory approvals. Develop permitted direct updates. Recheck these claims. Require independent owner review even where the rules did not enforce it.
- Keep this dirty checkout and current `develop` untouched. For an approved source-only change use a separately authorized clean base and short-lived `feat/kwelq-public-source` branch from verified develop. Review a 70-addition-only diff, no unrelated dirty work. A merge to develop would also change the head of historical develop-to-main PR #1. Require a separate disposition for that risk before integrating. Leave PR #1 unmerged and auto-merge off. No direct main write, force push, history rewrite, branch deletion, automatic visibility change or automatic release. A narrow legacy seed fix needs its own reviewed path.
- Historical [CI controls](../docs/project/KWELQ_FOUNDATION.md) cover the earlier head. Locally, the committed Windows job has no nested release check. The dirty workflow assumes root `apps/` and preview files excluded from this list. Keep it out. Review a dedicated read-only CI change separately, with pinned actions, disabled persisted checkout credentials, separate dependency verification, the four explicit jobs and a combined link/manifest check. Protect the original Windows verification. A branch push may trigger Actions and must itself be authorized.

## Independent Cloudflare mappings and FiveMDepot protection

The proposed job root is `kwelq-public/`, corresponding to 15B `source/`. All paths in the table are relative to that root. Use a clean working directory per target. Build `node apps/build.mjs build <id>` then `node apps/build.mjs verify <id>` with the indicated ID. Never omit the target. The stored Wrangler build hook verifies prebuilt output. No deployment command is proposed.

| Host | ID and Worker | Entry | Configuration |
| --- | --- | --- | --- |
| kwelq.com | agency · kwelq-agency | `apps/agency/index.ts` | `apps/agency/wrangler.jsonc` |
| store.kwelq.com | store · kwelq-store | `apps/store/public.ts` | `apps/store/wrangler.jsonc` |
| docs.kwelq.com | docs · kwelq-docs | `apps/docs/public.ts` | `apps/docs/wrangler.jsonc` |
| support.kwelq.com | support · kwelq-support | `apps/support/index.ts` | `apps/support/wrangler.jsonc` |

Each target uses `apps/<id>/dist/index.js`, only its own `dist/assets/` and binding `ASSETS`. No application environment variables or secrets. Compare the separate `dist/sha256.json` digest with the plan. Store metadata still references historical `storefront-local`. Only the public entry above is built. Recheck all four jobs on shared changes. Review target availability, Access, alternate origins, TLS, cache controls and the www redirect before assigning any domains. The four packages require Worker routing even for informational content.

The December snapshot recorded Cloudflare Builds with old label FiveMDepot, matching repository ID, a recursive all-path main job, both automatic switches off and inconclusive installation access. Keep `auto_build_enabled` and `previews_enabled` off. Require dated installation and private checkout evidence before any changes. Do not execute the saved recursive job. Retire or replace it only under separate authorization.

Preserve `fivemdepot`, `fivemdepot-preview`, their Access policies, aliases, DNS, mail and deployment bindings. The last recorded production version was `06d22f52-572c-4eb1-bc11-a72b89a274d2` without DB. Named preview `02bbab84-93cb-41f1-845c-4ffb53f589f3` used `DB` → `fivemdepot-dev`. These are historical references only. Never target either with the new packages. No root Wrangler, migration or D1 change. Before any cutover obtain current immutable rollback packages, routes, versions, assets and binding snapshots per host, a timed recovery rehearsal and an approved closed fallback where no prior version exists. Preserve the previous deployment on any validation failure.

## Release restrictions and next authority

All twelve 15B findings remain **OPEN**. The historical security gate D remains failed. Its broader references include 01–09, 12, 14 and 15. The historical protected preview gate also includes portability review 19. No narrower applicability decision is assumed.

| Scope | Remaining conditions |
| --- | --- |
| Private GitHub source proposal | Resolve 01–05, independent custody 06 and CI provenance, included rights, private plan and protections, selected-repository access, automation freeze, clean-base and PR #1 disposition, exact byte review and explicit publication authority. No push to the last-known public repository. |
| Protected preview or public informational content | Security gate and independent sign-off, 08 origin controls, included rights and notices 10, rollback 12, privacy and dependency review. Preview needs its own Access/MFA and denial evidence. Public pages need a separate content, support mailbox, legal, link and domain review. Keep noindex. Payment activation and real hiring are unnecessary for informational pages. Obtain recorded scope decisions for disconnected controls. |
| Private workflows | 07 owner identity, MFA, session revocation, roles and workspace checks, 08 protected routes, 12 state recovery, storage quarantine, CV deletion, consent, abuse controls, approved mail and calendar processing. Live AI and voice separately require 09, isolation, deletion, provider and cost controls. |
| Free and commercial distribution | 10 item-level rights, exact revisions, notices, placement and policy decisions. Hold both free items including third-party Employment for LB Phone and the Devyn Backitems fork. Keep all 29 paid mappings unavailable. 11 requires Creator reconciliation, entitlement, delivery, revocation and refunds, plus 12 and MP34B clearance. Tebex for designated and Cfx-governed products. Stripe only for separately approved eligible offerings. |

**Next authority requested in sequence** — owner-led provider evidence review and separately approved retirement windows, independent clean-room verification, then a distinct GitHub plan and protection decision. Later Git writes, publication, CI changes, hosted preview and any release each need separate explicit approval. No operation in those phases has begun.

Saved `kwelq-visual/PROMPT-15C.md`, `kwelq-visual/replay-15c.mjs`, `kwelq-visual/publication-15C.tsv`, `kwelq-visual/build-plan-15C.json` and updated `docs/project/TASK_TRACKER.md`. No application, 15B workspace, historical export, credential, Git index, branch, cloud setting or provider account was changed.

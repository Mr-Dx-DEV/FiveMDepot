# Kwelq migration foundation

19 December 2026 · Local workspace and authenticated read-only inventory · [Single KWELQ master task board](TASK_TRACKER.md#main-master-task-board)

**Decision.** Keep the current repository and existing Workers intact. Build one agency with a separate N3X gaming store, public documentation and support. Release the four reviewed applications together under owner control. Keep the legacy implementation, authentication and custom commerce out of their outputs. The fastest proposed sales path uses the existing Tebex store for separately approved links. No sales channel has been activated by this work.

**Immediate risk.** Public main still contains the historical administrator seed. Cloudflare still has a saved main build that copies all images. Both automatic build switches are currently off. Keep them off, preserve Access and leave PR #1 open. Do not publish this workspace wholesale, including these internal review records.

## Preservation and current state

| Area | Evidence at intake |
| --- | --- |
| Git | Local develop, origin/develop and GitHub develop matched `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`. Main matched `5427eab334b8f41efd624ab593e4783bf031b1fd`. Develop is 26 commits ahead, zero behind. No local branch-only commits. The feature branch is still present at `387ad90`. The auth-21a worktree and historical 36-file stash were left alone |
| Unpublished changes | Empty staging area. 85 tracked modifications, one existing deletion of `js/pricing.js`, 130 untracked files before KM01. These include commerce and recovery, migrations, tests, authentication changes, reports, the storefront and inventory. Git status alone omits ignored evidence and local state |
| Frozen work | [MP34A](MP34A_ACCEPTANCE.md) tree `5f2b2331914f4c2f5cdc4449aaf7f216ac115594` is a tree object on the authentication base. [MP34B](MP34B_ACCEPTANCE.md) remains HOLD. Rechecked 98 sealed entries, 156 working files, the absent JS file, both 613-file exports and the 39-entry review manifest. Retained earlier freezes and interrupted review. No replay into the working index |
| Original storefront | The ignored closed archive SHA-256 remains `23799e8dc429f7d43554a3314613db0741938cd83cb3ff00ac61bcb388e5ae32`. Two clean starts matched, 24 pages, 12 assets, 44 blocked paths, POST refused, zero outbound calls. It names the occupied preview Worker and uses old branding. Keep it as evidence only |
| Local custody | Baseline SHA-256 inventory of 664 tracked and non-ignored untracked paths including the deletion, plus originals of the storefront and edited project documents under `.wrangler/kwelq-01/`. These are local recovery aids, excluded from Git. Protect the original freezes and review evidence independently before any cleanup. No additional backup custody is claimed |

The [authentication GO](HOSTED_AUTH_ACCEPTANCE.md) covered an earlier engineering scope. MP34B recorded six independent failures in 14 probes on each of two runs. A restored checkout can expose payment again, an earlier conflicting claim can miss the hold, and distinct claims can collapse during recovery. Payment, account, webhook, case, fulfilment, mail and admin activation remain blocked. Preserve the independent register design, retired automatic merge and [specialist requirement](MP34B_ACCEPTANCE.md#three-material-findings). Green default tests cannot close those findings.

## Repository identity and build risk

**Owner-confirmed rename, verified 19 December 2026.** The owner renamed Mr-Dx-DEV/FiveMDepot to [Mr-Dx-DEV/Kwelq](https://github.com/Mr-Dx-DEV/Kwelq). GitHub returned the same public repository ID **1384783106** and canonical Kwelq URL for both names. The local directory remains `E:\Project\FiveMDepot`. Both fetch and push already use `https://github.com/Mr-Dx-DEV/Kwelq.git`. Leave origin and the repository name unchanged. No replacement repository, Worker or GitHub integration is needed.

The read-only recheck matched all three GitHub branch tips to the corresponding local branches. The working tree after KM01 had 86 tracked modifications, one existing deletion, 137 untracked files and nothing staged. No local-only commits were found. The owner update changes documentation only. The existing Cloudflare connection still identifies this repository by ID and retains the previous display name. Its disabled build settings, active Worker versions, Access destinations and the two GitHub rulesets were unchanged.

| Control | Read-only finding |
| --- | --- |
| GitHub | Main is default. [PR #1](https://github.com/Mr-Dx-DEV/Kwelq/pull/1) is open from develop to main with auto-merge off. [Push](https://github.com/Mr-Dx-DEV/Kwelq/actions/runs/49936429017) and [PR](https://github.com/Mr-Dx-DEV/Kwelq/actions/runs/49936439359) passed for the published authentication head only |
| Effective rules | Main 29883552 and develop 29883558 active with no bypass actors. Both block force push and deletion. Main requires a PR, resolved discussions and strict current Windows verification from GitHub Actions, zero required approving reviews. Develop still accepts direct updates. The surviving feature branch is unprotected |
| Integration surface | No GitHub Pages site, repository hooks, deploy keys, repository Actions secrets or variables returned. Workflow defaults read-only. Develop CI verifies Windows, local D1 and dry packaging. It does not include the isolated storefront and host tests. No deployment workflow in the tracked CI file. No assertion about external consumers or inherited credentials |
| Workers Builds | Production settings and trigger agree on GitHub ID 1384783106, owner Mr-Dx-DEV, **old label FiveMDepot**, root /, branch main, all paths. `auto_build_enabled=false` and `previews_enabled=false` on the Builds worker record. Latest returned success targeted `5427eab`. Named preview has zero triggers and no Builds configuration returned (404). No deploy hooks returned for either |
| Unsafe saved commands | Production build creates dist, copies top-level HTML, favicon and robots, then recursively copies css, js and images. The deploy command selects ./dist, fivemdepot and compatibility date 2026-12-08. This bypasses the intended allowlisted build step and conflicts with the verified dist/public workflow. A new build may fail verification or include unreviewed files. Do not run it to see which |

### Rename reconciliation procedure

1. Keep this clone and folder unchanged. For any other clone, first compare owner, numeric ID, both URLs, worktrees, branch tips and PR. Only after specific approval on a stale clone use `git remote set-url origin https://github.com/Mr-Dx-DEV/Kwelq.git`. Check for a separate push URL and verify both destinations and remote heads. Stop on divergence. No reason to rename again or reuse the old name.
2. Historical links in tracked project documents still use the original name. Preserve dated evidence. Review active links, badges, external CI, action consumers, GitHub App repository selection, webhooks, deployment keys, Pages, callbacks and any organization policy with the owner. No old-name workflow reference found locally. [GitHub redirects and exceptions](https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository) include an exception for hosted action references.
3. Before any integration change, privately record settings and check GitHub App grant, build credential scope, repository ID and selected branch in both dashboards. A matching ID alone does not prove checkout works. Do not disconnect a working integration to refresh a label. If broken, obtain separate approval for a narrowly scoped repair keeping automatic builds off. Recheck rules, hooks, branch filters and active versions. On mismatch keep builds disabled and escalate to the owner. Never restore an unsafe copy job to service.
4. Require a clean, independently reviewed publication set and an owner-approved release path that cannot include the held working tree or merge PR #1. After separate publication approval check exact commit CI, builds and unchanged live versions. See [Git workflow](GIT_WORKFLOW.md) and [Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).

## Hostname and data map

Cloudflare Registrar reported **active** registration for kwelq.com. Its **active Free zone belongs to the same authenticated account** as the Workers. The zone returned zero DNS records and zero Worker routes. No Kwelq Worker custom domains or Access destinations were identified. This confirms control visible to the connection. Separate contact verification, legal ownership, subscription capacity and future costs were not established. No DNS, certificate, Access or provider setting was changed.

| Host | Target or observed application | Storage and guard |
| --- | --- | --- |
| kwelq.com | Proposed agency and services | Static assets only. No DB |
| www.kwelq.com | Agency 301 only | No storage. Tested pure redirect, no live rule |
| store.kwelq.com | Only canonical N3X gaming store | Independent Hono catalogue and ASSETS only. No DB, register, login, payment or download handler |
| docs.kwelq.com | Approved customer guides only | Static assets. Never mount the repository docs folder |
| support.kwelq.com | Support information and approved contacts | Static assets. No intake database or customer data in this scope |
| preview.kwelq.com | Reserved protected development preview | Require Access before content. Proposed single host with separate review paths for four outputs, explicit path and asset tests, no production data. No binding approved |
| admin.kwelq.com | Reserved until separately ready | No app or binding yet. Require Access, app authorization, staff MFA and audit gates |
| fivemdepot.com | Existing custom domain on fivemdepot, 100% version `06d22f52-572c-4eb1-bc11-a72b89a274d2` | ASSETS, version metadata, three plain variables, no DB. Production workers.dev and version URLs enabled |
| Existing named workers.dev preview | fivemdepot-preview, 100% version `02bbab84-93cb-41f1-845c-4ffb53f589f3` | Same basic bindings plus DB → fivemdepot-dev. Version URLs disabled. Preserve the occupied Worker and [rollback constraints](ROLLBACK_PLAN.md#isolated-storefront-preview) |

No other hosts are planned. [Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) can create DNS and certificate changes, so none are declared in live configuration. Follow the [301 map](MIGRATION_PLAN.md#5-url-and-seo-migration) only after the destinations are verified. Keep historical mail separate. The old zone still has one MX to the prior ZAP service, three TXT records and an apex AAAA. No Kwelq mail route was visible. No mail was sent.

**Protection.** Zero Pages projects, Worker secrets or cron schedules returned for this scope. Anonymous HEAD on the existing apex and both workers.dev roots returned 302 to Access. Production has Allow, named preview has Allow and Service Auth, and a third Allow app targets preview versions of the preview script. Production version URLs warrant separate verification. Builds previews and Worker version URLs are different controls. No authenticated browser or path coverage claim. Confirm the effective [Access policies](https://developers.cloudflare.com/workers/configuration/cloudflare-access/), service consumers, aliases, denied identities and rollback before changing anything.

**D1.** The only listed database was fivemdepot-dev. Live preview DB ID matched both the listed D1 and the named preview declaration. A read-only migration-name query returned 0001_platform, 0002_platform_integrity and 0003_catalogue (.sql). No customer rows inspected. No fivemdepot-db or hosted register appeared. The top-level and PR preview declarations are unbound. The named preview declaration overrides an outdated header comment in wrangler.jsonc. Development has local DB and separate REGISTER → fivemdepot-register-dev.

The source has 0001–0019 on develop plus unpublished 0020–0028, 0030 and 0031, with 0001_decision_register in worker/register. Existing local SQLite histories observed through 0020 and 0015 are separate from fresh test databases. Do not infer a deployment from local files. Stop on unrecognized history, unexpected 0029 or differing 0030. Require reviewed forward-only handling. No migration is needed for this launch path. R2 listing was denied through the connector and Wrangler reported R2 disabled. Billing read was denied. Keep the $0 ceiling and do not enable storage.

## Proposed monorepo

Keep the shared npm lockfile, pinned CI toolchain, vanilla frontend and existing TypeScript/Hono code in place. No workspace manager, second repository, additional API service or Pages project is needed. The four app.json files are local plans with publication false. They provide no deployment capability or security enforcement. The store consumes its origin and brand directly. The agency redirect is local logic. The other site content and all new Wrangler targets remain unbuilt.

~~~text
apps/
  agency/app.json       agency and www redirect plan
  store/app.json        points at the isolated store entry
  docs/app.json         public guides only
  support/app.json      public help only
  hosts.mjs             protected reservations and agency redirect
  hosts.test.mjs        host and boundary checks
storefront-local/       existing N3X source, review inventory and tests
worker/                 existing platform, domain helpers, tests, migrations and register
scripts/                existing build, allowlist and verification
docs/project/           internal engineering and decision records
wrangler.jsonc          existing platform targets, unchanged
~~~

Proposed deployment unit for each app is a dedicated Workers project with its own future apps/&lt;app&gt;/wrangler.jsonc and isolated apps/&lt;app&gt;/dist output. Keep the deployable asset directory limited to that output's reviewed assets subdirectory. Never point at source, a parent output, or the old root dist. Start from the root lockfile and use an explicit app-specific build and verification command. Require unique dashboard names matching reviewed config, no automatic provisioning, no wildcard hosts, no inherited credentials, and no public development or version aliases. Keep triggering disabled until separately approved.

| App | Build and verification boundary | Proposed watch scope from repository root |
| --- | --- | --- |
| Agency | Static output plus fixed-host www redirect, approved services and assets only | apps/agency and shared host logic |
| Store | Bundle storefront-local/worker.ts without review definitions. Only the 12 allowlisted assets. Run Worker first, reject unlisted paths. Never bundle inventory, root router or hosted identity | apps/store, storefront-local, four imported domain helpers, exact CSS, favicon, reviewed photos and asset policy |
| Docs | Static selected articles only. Generate links and sitemap from approved slugs | apps/docs and approved guide inputs |
| Support | Static approved help and contact content only. No submission endpoint | apps/support and approved support inputs |

Run verification for affected apps on shared lockfile, package, policy, test or build changes. Check paths on clean exports and validate which app rebuilds before enabling any [monorepo builds](https://developers.cloudflare.com/workers/ci-cd/builds/advanced-setups/) or [watch paths](https://developers.cloudflare.com/workers/ci-cd/builds/build-watch-paths/). Keep main protection and the existing root verification command. A common release record must tie each deployable hash and rollback version to one coordinated owner decision.

## Public repository exposure

- **Current main still contains C2.** The historical seed and password comment remain around `5427eab:database.sql:290–295`. Develop removed them. Both branch tips retain personal mailbox defaults at `config.php:35` and `core/catalog.php:179`. Handle possible surviving access first, then obtain explicit authority for narrowly scoped source and exposure remediation. Do not merge the open PR as a shortcut.
- **Historical credentials.** [Security audit and locations](SECURITY_AUDIT.md#credential-disposition-18-december-2026) cover the reused database password, deployment signing secret and mail candidate. GitHub scanning and push protection are enabled. Google alerts 2 and 3 remain open in the historic webcard bundle and eight HTML files at cdadfe1. Resend alert 1 was resolved as a false positive. Provider status remains unproved. Follow [GitHub remediation](https://docs.github.com/en/code-security/tutorials/remediate-leaked-secrets/remediating-a-leaked-secret) and the [private worksheet](MANUAL_SETUP.md#k-rotation-worksheet-for-the-owner). Record retirement or rotate affected reuses, revoke sessions, verify recovery access and investigate logs. Never replay historic credentials.
- **Media and IP.** 58 product and 35 article files remain tracked, 93 on each public branch. Access and local allowlists cannot contain Git distribution. Review ownership, copies, caches, old versions, media, logos, photo credits, licences, source rights and business confidentiality. Obtain authority before restricting or removing anything. A later visibility change needs review of free-plan protections and integrations. Verify authenticated 404s for both examples in [the launch record](STOREFRONT_LAUNCH.md) after authorized remediation.
- **Scope of review.** Local pattern screening across non-ignored intake files flagged configuration, example and test paths for review. Pattern matches alone do not establish live credentials. No comprehensive history clearance is claimed. Keep drafts, inventory, register and recovery code, unapproved commercial work, logs, screenshots, provider evidence, contact details, archives and internal records out of the public changeset. Audit exact outgoing blobs and generated assets separately. Never bulk-stage this tree.

## Catalogue preservation

[Inventory](../../storefront-local/inventory.json) is the 18 December public observation, not proof of private dashboard completeness. All 29 distinct Scripts packages remain pending owner verification. Props, Vehicles and Maps were empty in that snapshot. USD counts are 4.99 × 1, 5.99 × 2, 7.99 × 2, 9.99 × 13, 12.99 × 5, 14.99 × 5 and 19.99 × 1. Sorted ID, cents and currency SHA-256 remains `05e26efa741f7ee05e64eaeda7625a3d97d3a33a50141acfb30e75e72ef3cc78`. ShieldX and DumpShield remain USD 14.99 despite conflicting copy. Resolve both loading screens, resale limits, Roulette and all per-row issues privately.

The local default entry contains zero paid listings, package links or checkout flows. Review mode stays loopback-only and unavailable for purchase. Existing provider URLs may independently accept orders. The [approved references](../../storefront-local/free.ts) remain link-only. GitHub recheck confirmed Employment for LB Phone v1.2.0 at 6bad454 with MIT and matching published release digest, and Devyn Backitems at a48684e with GPL-3.0 and the same revision available upstream. Keep upstream credit, requirements and [six exclusions](STOREFRONT_LAUNCH.md#free-resource-decisions). No mirroring, FiveM runtime, private provider, grant or withdrawal verification. [Tebex testing limits](https://docs.tebex.io/creators/tebex-control-panel/how-to-create-packages/how-to-test-a-package) require separate withdrawal evidence.

## Verification

Local Windows checks used Node 22.24.0. The isolated offline installation and npm run check covered root typecheck, lint, JS syntax, verified 71-file build, 1,332 tests in 109 files and both synthetic browser labs. The seven local D1 diagnostics match the count in the [MP34B investigation](MP34B_ACCEPTANCE.md#evidence-and-limits). Separate host and storefront checks passed 15 groups including bundle exclusions, the original price digest, 22 sitemap URLs and denied private routes. Chrome 159 passed closed and review modes at 320, 390 and 1440 pixels. Local testing preserved the archive and the root deployment configuration. No hosted application QA or deployment occurred.

~~~text
python .wrangler/r34/attest.py
node .wrangler/storefront/verify-archive.mjs
node node_modules/typescript/bin/tsc -p storefront-local
node node_modules/eslint/bin/eslint.js apps storefront-local
node --experimental-strip-types --test apps/hosts.test.mjs storefront-local/scripts/test.mjs
node --experimental-strip-types storefront-local/scripts/browser.mjs
node --experimental-strip-types storefront-local/scripts/browser.mjs --review
npm run check
~~~

The first two commands depend on private local evidence. Run root regression in a disposable copy with no secrets. A clean public clone alone does not contain these local changes.

## Next implementation assignment

**KM02 · Package the coordinated four-app candidate locally.** Accountable lead is platform engineering with the owner supplying the approved public scope. Start K02–K05 now as private owner decisions. Before using real content, obtain the approved agency offer and assets, documentation selection, verified support and privacy channels, dated policy text, per-package disposition and the decision on a Tebex-linked launch. Include only the approved public subset. Do not infer legal identity from branding.

Implement K06–K10 under separate phase approval. Reuse the existing store entry. Build the three small public sites, per-app allowlists and isolated outputs. Prove navigation, alias and canonical behavior, unauthenticated denials on protected surfaces in local simulations, noindex previews, 404s for private paths and unapproved IDs, mobile and keyboard journeys, exact SHA-256 manifests and independent rebuilds. Run Windows regression and focused checks. Deliver one private review package listing four outputs, excluded paths, remaining external tests and per-app rollback candidates. Stop for independent review and owner acceptance before checkpointing or publication. No cloud changes, migration, real payments or custom-commerce corrections belong in KM02.

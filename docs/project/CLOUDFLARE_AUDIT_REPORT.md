# FiveMDepot independent Cloudflare audit

## Remediation update · 13 December 2026

**HOLD PRODUCTION RELEASES · 8 PASS · 5 FAIL · 5 PENDING**. Migration safety (14)
now passes locally. The deployment failures remain open because production has not changed.
See the [current 18-check matrix](SECURITY_REMEDIATION_REPORT.md) and
[verification record](REMEDIATION_TEST_REPORT.md). The original results below are a historical
baseline. They describe the files and remote observations before remediation.

The owner approved local removal of the legacy admin seed. Rotation and remediation of
previous imports remain unverified. The feature branch is now present on GitHub. The agreed
development branch is `develop`, pending creation. Local fixes include explicit public paths,
Wrangler artifact validation, safer API handling, forward migration 0002, Windows CI and a
tested synthetic restore. No hosted preview or production release has been authorized.

## Original audit snapshot

**Hold production releases and sales.** On 13 December 2026 (Asia/Dhaka), GitHub allowed an
unprotected path to `main`, and the live site served two images excluded by the reviewed build.
The Worker answered health checks, but the storefront API still returned 503. No safe recovery
version has been demonstrated.

**7 PASS · 6 FAIL · 5 PENDING** across 18 checks. PASS covers the stated scope. FAIL means a
requirement failed or an unsafe condition was observed. PENDING means a capability is deferred or
evidence is missing. No preview parity item is signed off.

Reviewed `AGENTS.md`, `CLAUDE.md` and all 14 existing project documents. The local subject was
`feat/phase3-cloudflare-infra` at `5427eab` **plus uncommitted changes**, including the migration
and its tests. GitHub `main` was at the same commit, without those local changes. The live Worker
version was identified independently. All remote checks were read-only. No deployment, remote
migration, secret change, purchase, commit or push was made.

## Release blockers in priority order

1. **Control releases now.** GitHub returned `protected=false`, checks off and an empty effective
   rules list for `main`. Treat every merge or push as a possible production deployment. The owner
   should suspend unintended triggers, require reviewed PRs, block force pushes and deletion, and
   require CI before the next merge. No tracked GitHub Actions workflow exists.
2. **Contain publication and verify the build.** Remove access to unapproved media through an
   owner-controlled correction. Check caches and alternate hosts. Both samples are also tracked
   in the public repository. Excluding them from the Worker alone cannot resolve distribution
   there. Review rights and repository exposure separately. Keep products unpublished until
   licence and promotional rights are recorded (C4). Use a maintenance page if necessary.
3. **Close legacy credential exposure.** The tracked admin seed and password comment remain in
   `database.sql:291–294`. History shows changes to the password setting in `config.php` including
   `7fed74b` and `5b04395`. [SECURITY_AUDIT C1–C2](SECURITY_AUDIT.md) records past disclosure.
   No rotation evidence was available. Rotate any still-valid or reused credentials, disable or
   resecure the seed identity wherever imported and exclude it from migration. No legacy login
   or credential recovery was attempted.
4. **Before data or commerce**, correct the D1 constraints below, rehearse isolated preview and
   recovery, and complete identity, rights, payment and delivery checks. A health response alone
   cannot demonstrate a working store.

## Results

| # | Check | Verdict | Evidence and boundary |
|---|---|---|---|
| 1 | Windows compatibility | PASS | Windows 11 x64 build 26300, PowerShell 5.1, Node 26.13.0, npm 11.20.0 and Git 2.56.0.windows.4. npm scripts, local workerd and Wrangler ran without WSL. |
| 2 | Wrangler authentication and configuration | PASS | Project Wrangler 4.173.1 authenticated via OAuth. Read-only inventory succeeded. Workers and D1 write scopes exist, so keep this login out of CI and use narrowly scoped automation credentials. |
| 3 | Worker configuration | PASS | Live `fivemdepot` version `06d22f52` at 100% matched the apex health version, compatibility date `2026-12-08`, assets, version metadata and three vars. Local entry `worker/src/index.ts`, `dist/public`, API-first `/api/*` and real 404 handling passed local tests. Dashboard routes remain unverified. |
| 4 | D1 bindings | PENDING | Local `development.DB` resolves to simulated `fivemdepot-dev`. Remote D1 list returned zero. No D1 binding on the active Worker, preview dry run or PR preview block. No invented IDs. |
| 5 | Development and production isolation | PASS | Current local config and tests use simulated storage. No remote data binding is shared. Named preview uses `fivemdepot-preview`, separate from the `previews` block. Remote preview was absent (10007). Recheck before adding data or secrets. |
| 6 | R2 and storage security | PENDING | Bucket listing returned 10042, R2 disabled. No configured bucket bindings. Bucket privacy, object access, CORS and download authorization cannot yet be demonstrated. |
| 7 | Environment variables | PASS | Live production values matched `production`, `info`, `https://fivemdepot.com`. Development uses localhost:8787 and debug. Named preview uses debug, PR previews use info. Both origins are blank, permitted by Zod today. Require fixed HTTPS origins before redirects or OAuth. |
| 8 | Secret management | FAIL | Legacy C1/C2 remain open. Production secret list was empty, consistent with current features. Only example env files tracked. Ignore checks passed for local vars, env overrides and Wrangler state. GitHub secret scanning and push protection are enabled. |
| 9 | Git protection | FAIL | Public repository, only remote branch `main`, no effective protection or required checks. Local feature branch conforms to naming policy. No local `legacy-php-v1` tag. |
| 10 | Static exposure | FAIL | Live excluded WebP samples returned 200. Five sampled repository paths returned 404. Local allowlist and leak tests passed. See comparison below. |
| 11 | Build configuration | FAIL | Served output differs from both verified local builds. Static security headers, cache policy, admin assets and dashboard handling diverge. Actual dashboard command and trigger configuration remain unverified. |
| 12 | Local development | PASS | Development workerd tests exercised routing, health, errors, caching and asset denial. Local preview smoke test ran on a fresh install with persistence disabled. Generated types are current. |
| 13 | Dependencies | PASS | Clean locked install, dependency tree, typecheck, lint and tests passed on x64. npm audit returned zero known vulnerabilities. The exact hosted Node 22 image has yet to run these checks. |
| 14 | Migration safety | FAIL | Fresh local apply and replay passed, but all three text primary keys accepted NULL and the event digest accepted non-hex text. No remote data was touched. |
| 15 | Cloudflare Access | PENDING | Anonymous requests reached the apex, health endpoint and bare admin path. No Access challenge was observed there. Effective policies, exceptions and alternate-host coverage require dashboard evidence. |
| 16 | Future Tebex readiness | PENDING | Planned secret names and an event table exist. No Worker checkout, signed webhook handler, order ledger, reconciliation, entitlement flow or validated store integration exists yet. |
| 17 | Deployment and rollback | FAIL | Four production deployments visible. Latest deployment at 2026-12-12 19:40:19 UTC. Preview packaging passed, but release controls and live parity failed. No approved preview, compatible rollback target or restore drill was demonstrated. |
| 18 | Infrastructure costs | PENDING | Public rates and likely cost drivers reviewed below. Actual plan, shared usage, billing alerts and traffic forecast were unavailable. A zero bill cannot be inferred from inventory. |

## Independent evidence

### Public responses compared with local output

HTTPS HEAD requests to [fivemdepot.com](https://fivemdepot.com/) without cookies or automatic
redirect following, plus a GET to [health](https://fivemdepot.com/api/health). Local results
come from workerd GETs and generated files. These samples establish specific differences only.

| Path | Expected locally | Live |
|---|---|---|
| `/`, `/pricing` | 200, static security headers | 200, no nosniff, framing, referrer or permissions headers observed |
| `/js/store.js` | 200, max-age 604800 | 200, max-age 0, must-revalidate |
| `/admin/`, `/admin/app.js` | 200, 200 | 307 to `/admin`, script 404. Bare `/admin` returned 200. This does not prove privileged access. |
| `/dashboard`, `/dashboard/buyer` | 302 to buyer, then 200 | 404, 404 |
| `/images/products/cayo-perico-bridge-1.webp` | 404 | 200 image/webp |
| `/images/articles/account-and-security.webp` | 404 | 200 image/webp |
| `/config.php`, `/database.sql`, `/docs/project/PROJECT_AUDIT.md`, `/wrangler.jsonc`, `/worker/src/index.ts` | 404 each | 404 each, status only |
| `/api/health`, `/api/store.php` | 200, legacy API 503 | 200 production health, 503 JSON, both no-store and nosniff |
| `/no-such-page` | 404 | 404 |

The old copy step reported in [INFRASTRUCTURE_STATUS](INFRASTRUCTURE_STATUS.md) is plausible.
HTTP behavior cannot identify the build command. Check the [Workers Builds settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/),
build log, commit, deployed asset manifest, cache and route overrides. Deployment timing alone
does not prove an automatic trigger. The earlier static-only project inventory predates the live API.

### Local execution log

| Command or test | Actual result |
|---|---|
| `npm ci --offline --no-audit --no-fund` in an isolated directory with both manifests | Exit 0, 208 packages. Deprecated node-domexception warning. npm flagged unapproved esbuild and workerd postinstall scripts. No approvals changed. Fresh Wrangler started successfully. |
| `npm ls --all`, `npm audit --json` | Both exit 0. No tree errors or reported advisories. Installed Hono 5.0.2, Zod 4.6.7, TypeScript 6.0.3, Vitest 5.1.2, Cloudflare plugin 1.11.3 and ESLint 10.17.0. |
| `npm run check` | Exit 0. Both strict TypeScript projects and ESLint passed. **Test Files 7 passed (7)** and **Tests 61 passed (61)** across workers and node. |
| `npm run build`, `npm run build:preview`, `npm run verify:assets` for each | Exit 0. Each produced 75 files, 2.02 MiB. Preview added global noindex. Restored normal local output and independently recomputed sizes and SHA-256, 0 mismatches out of 75. |
| `wrangler deploy --dry-run --env preview` after preview build | Exit 0. Wrangler counted 83 entries. Bundle 825.38 KiB, gzip 134.88 KiB. Only ASSETS, CF_VERSION_METADATA and the three preview vars. No upload. |
| `unstable_startWorker` with local preview config | Eight GETs matched expected statuses including both media denials. Health reported preview. Wrangler used placeholder Request.cf metadata because network access was restricted. No edge identity assumptions tested. |
| `npm run cf-typegen -- --check`, `npm run db:migrations:list:local`, `npm run db:migrate:local` | Exit 0. Types current and no pending migrations in existing local state. |
| Two local applies with a fresh isolated `--persist-to` directory | First applied `0001_platform.sql`, 8 commands. Second reported no migrations to apply. Negative checks below used only that disposable database. |

The sandbox initially blocked Wrangler's default log directory and network calls. Local runs used
an ignored project log path. Remote metadata and advisory checks were retried with network
permission. The installed R2 list command rejected `--json`, so the supported plain command was
used for the verdict. No production dry run was run. The project reserves the top-level
`deploy:dry-run` script for the owner. No live preview, remote SQL, Access login, payment,
restore or production deployment was attempted.

### D1 defect and required regression tests

With synthetic inserts omitting primary keys, the isolated database contained **two** null
`site_settings.key` values, **one** null `activity_log.id` and **one** null `webhook_events.id`.
The last row also accepted 64 non-hex characters. See `worker/migrations/0001_platform.sql`
lines 14, 22, 41 and 46. [SQLite permits NULL in these primary keys](https://www.sqlite.org/lang_createtable.html#the_primary_key).
The digest constraint checks length only. The duplicate provider/event constraint still worked.
Wrangler denied `PRAGMA integrity_check` with SQLITE_AUTH. A read-only SQLite check of the
disposable file returned OK and zero foreign-key violations. Physical integrity does not
enforce the missing business constraints.

Use a new numbered [D1 migration](https://developers.cloudflare.com/d1/reference/migrations/).
First detect invalid rows and stop for review. Preserve data and indexes, enforce explicit
`NOT NULL` on all three keys and require 64 hexadecimal characters. Test fresh apply, upgrade
with existing rows, invalid inputs, duplicate events and replay. Preserve applied 0001. Do not
run remote migrations against production. The remaining catalogue schema and legacy data
reconciliation are still outstanding.

## Security and configuration follow-up

- **Build safety.** `scripts/build-assets.mjs:24,96` recursively clears the resolved output
  path without limiting custom `--out` to generated directories. Use the fixed default in CI
  and constrain output before accepting overrides. Lines 40 and 103 also warrant tests for
  unreadable source directories and linked files. No Git symlinks were present. The pattern
  scanner covers selected text patterns only. Keep secrets out of untrusted builds.
- **Access and logging.** Verify [Access path coverage](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/)
  for both admin forms, future admin APIs and preview hosts. Check workers.dev and version URLs.
  Require application roles independently. Noindex is indexing guidance. CSP and HSTS were
  absent on the sampled homepage. Test CSP with the inline scripts and verify HTTPS scope
  before enabling HSTS. `worker/src/app.ts` logs request paths and the logger retains error
  messages. Use route templates and safe error codes before handling sensitive data. Inspect
  [invocation logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)
  separately from application redaction. Sampling is configured at 100%.
- **Isolation.** Keep development local. [Wrangler can provision missing resources](https://developers.cloudflare.com/workers/wrangler/configuration/#automatic-provisioning).
  Never deploy the ID-less development binding. After approval bind real, distinct IDs for
  `fivemdepot-dev` and `fivemdepot-db`. Use synthetic data and test credentials only in preview.
  Review the [PR preview block and base secrets](https://developers.cloudflare.com/workers/previews/configuration/)
  separately from the named preview. Before Phase 6, verify private buckets, disabled public
  endpoints, separate dev buckets, short-lived entitlement-checked delivery and denied access
  for anonymous, expired and wrong-owner requests. Keep backups and proofs private.
- **Tebex.** Confirm the approved store, Cfx identity, package mapping and delivery using the
  [Headless API](https://docs.tebex.io/developers/headless-api/endpoints). Add explicit routing
  for the planned webhook, currently outside `/api/*`. Test [signed validation](https://docs.tebex.io/developers/webhooks/overview),
  trusted source IP, raw-body digest and HMAC, environment separation and invalid signatures.
  Atomically match payment, buyer, lines and totals with the grant and processed event.
  Exercise retries, duplicates, refunds, disputes and outage reconciliation. Reject the
  zero-loss assumption in MIGRATION_PLAN §6. Keep legacy payment paths disabled for FiveM.

## Cost exposure in USD

These are planning figures for the audit date. Check the actual subscription and shared
allowances before enabling services. No plan or billing settings were changed.

| Driver | Exposure |
|---|---|
| [Workers](https://developers.cloudflare.com/workers/platform/pricing/) | Direct static requests are free. Free dynamic allowance is 100,000 requests/day with 10 ms CPU per invocation. Paid starts at $5/month including 10M requests and 30M CPU-ms. Beyond that, $0.30/M requests and $0.02/M CPU-ms. Measure SSR, password work and logging before deciding D2. |
| [Builds](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/) | 3,000 minutes/month Free, 6,000 Paid then $0.005/minute. Branch builds multiply usage. |
| [D1](https://developers.cloudflare.com/d1/platform/pricing/) | Free includes 5M rows read/day, 100,000 written/day and 5 GB total. Monitor scans, index writes, audit and session growth across environments. |
| [R2 Standard](https://developers.cloudflare.com/r2/pricing/) | Monthly allowance of 10 GB-month, 1M Class A and 10M Class B operations. At 100 GB-month with the allowance available, storage alone is $1.35 at $0.015/GB-month or about $1.67 at the announced $0.0185 rate. New subscriptions change 1 January 2027, existing ones 15 March 2027. Include backups, previews and operations. |

Also budget for logs, Access seats if applicable, email, scanning and merchant fees. Verify
usage alerts, CPU limits, retention and upload quotas. Written approval is required for paid use.

## Owner actions and next phase

1. Complete [MANUAL_SETUP](MANUAL_SETUP.md) A1–A7 and verify protected PRs and CI. Record the
   active build settings and routes with secrets redacted. Confirm legacy data status and rights.
2. Follow C15a–15d. Verify the root, Node 22.19+ patch, locked install and `npm ci && npm run build`
   in the hosted build log. Compare the manifest and the HTTP table on an approved isolated
   preview. Repeat after any owner-authorized release. Record PLT-1/4/5/6 evidence.
3. Rehearse a timed [Worker rollback](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
   to an identified compatible, rights-cleared version or maintenance build. Allow for propagation.
   Worker rollback leaves D1, R2 and external events unchanged. Test restore separately, preserve
   newer writes and reconcile them before reopening. Record recovery targets and alerts (SEC-1–4).
4. Confirm costs and approve resources separately (C13–15, H30). Complete Phase 5 store checks
   D16–19 and Phase 6 storage checks only at their respective gates.

**Recommendation** — finish Phase 1 containment and Phase 2 foundation verification first.
After owner approval, proceed to Phase 3 with the corrective migration, synthetic fixtures,
licence enforcement and read-only catalogue on isolated preview. Defer customer imports,
checkout and delivery until their security and recovery gates pass.

Local review edits were limited to this report, the tracker, owner checklist and setup/deployment
guidance. The runbooks now prevent sharing a build token, distinguish the Wrangler lock from the
manifest range and require a safe rollback target. Runtime configuration, applied SQL and legacy
files were left intact.

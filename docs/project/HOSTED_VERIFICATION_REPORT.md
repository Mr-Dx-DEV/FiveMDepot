# Hosted verification · 13 December 2026

**Historical checkpoint.** The [later production Access recheck](SECURITY_AUDIT.md#production-access-recheck) supersedes the anonymous results below. Both sample paths challenged again after the owner restored production Access. Underlying removal remains unverified. See also the [subsequent private preview setup](PREVIEW_SETUP_REPORT.md).

**HOLD PRODUCTION RELEASES.** Windows CI passed. Two held-back image paths were
publicly reachable on both production hostnames. See [urgent containment](MANUAL_SETUP.md#j-contain-current-exposure-first).
No production or preview deployment, remote data change, settings edit or credential rotation was performed.

## GitHub application checkpoint

| Evidence | Result |
|---|---|
| Base | `main` and `origin/main` unchanged at `5427eab334b8f41efd624ab593e4783bf031b1fd` |
| Restored remediation | `94a286886daf44c0dcf8de95db5ef46d8ca07a4f` includes the approved seed removal. The original local stash remains available. |
| CI and named preview configuration | `13d899ef2fe92076129eb15238f091641dfd8025` adds feature pushes to CI and disables public endpoints for the named preview |
| [Feature run 49023795092](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49023795092) | PASS on `13d899e` before fast-forward |
| [Develop run 49023981794](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49023981794) | PASS on the same tree after publication |
| Branch controls | Public repository. Secret scanning and push protection enabled. All three branches reported unprotected. [Owner steps](GIT_WORKFLOW.md#owner-dashboard-steps) pending. |

The table identifies the application revision. Check the [Actions history](https://github.com/Mr-Dx-DEV/FiveMDepot/actions)
by branch and exact commit for the subsequent documentation update. Outgoing paths and
added lines were reviewed for private configuration, credentials and media. No new asset
files or matching credential values were found. Historical exposure remains relevant.
Commits use a repository-specific automation identity to avoid personal email metadata.

## Windows verification

Local clean install from the npm cache succeeded. npm reported install-script warnings
for esbuild and workerd and a deprecated node-domexception dependency. Both native tools
worked. Local typecheck, ESLint, build, 82 tests and preview dry run passed.

Both hosted Windows jobs ran Node 22.23.5. The GitHub job logs confirm the following.

| Step | Result in each job |
|---|---|
| `npm ci`, TypeScript and ESLint | PASS |
| `npm run check` including build, Worker and Node tests | PASS, 9/9 files, 82/82 tests including routing, D1 integrity and asset security |
| Asset verification, generated binding check | PASS, 75 allowlisted files, source and manifest checked |
| Apply local D1 migrations twice | PASS, 8 then 17 commands on first run, nothing pending on replay |
| Preview build and asset verification | PASS |
| Wrangler preview dry run | PASS, exited without upload |

CI has read-only contents permission, pinned actions and no deployment step.
The local preview dry run reported 83 entries including directories and only ASSETS,
CF_VERSION_METADATA, ENVIRONMENT, LOG_LEVEL and SITE_ORIGIN. Remote Access behavior,
permissions and production artifact parity require separate verification.

## Cloudflare read-only observations

Wrangler listed four production deployments. The active version was
`06d22f52-572c-4eb1-bc11-a72b89a274d2` at 100% (12 December, 19:40:19 UTC),
compatibility date 2026-12-08. The five bindings were assets, version metadata and three
plain variables. The Worker secret inventory and D1 database list were empty. R2 reported
disabled (10042). The named preview Worker was absent (10007). No billing assumptions.

| Check | Evidence | Decision |
|---|---|---|
| Custom domain | API maps `fivemdepot.com` to `fivemdepot`. Anonymous home and pricing 200. Health 200 reports production. Expected static headers missing on home. | Public storefront, parity FAIL |
| Admin and dashboard | `/admin/` 307, `/dashboard` and `/dashboard/buyer` 404 | Verify redirect destination and access as allowed and denied identities. Dashboard parity FAIL. |
| Storefront | `/api/store.php` 503 | Expected migration guard. Catalogue unavailable. |
| Default workers.dev | Enabled. Anonymous health 200 and both WebP checks 200 | Separate public entry point, urgent containment |
| Production version URLs | Enabled. Active version URL health returned 302 to Cloudflare Access | Challenge observed on this sample only. Keep it enabled. |
| Policy inventory | Account Access application listing returned zero entries despite the challenge | PENDING. Reconcile effective applications, hostname coverage, precedence and bypasses with the owner. |
| Workers Builds | Trigger API 403. Owner confirmed production only on `main`, non-production builds off, no other deployment triggers on these branches, `npm ci && npm run build` then `npx wrangler deploy`. | Owner-confirmed settings. Last deployed SHA, root and build output still require dashboard evidence. |

### Urgent media finding

Anonymous HEAD returned 200 on both the apex and default Worker host for each exact path.
The apex identified WebP images. No image bodies were needed.

- `/images/products/cayo-perico-bridge-1.webp`
- `/images/articles/account-and-security.webp`

These are excluded pending rights review. Their presence does not establish that they
contain customer information or that every file in those directories is served.
The public Git repository already tracks 93 files in those directories. Restricting the
site alone leaves those copies available. Review provenance and distribution separately.

The deployed artifact differs from the verified build. Current dashboard commands alone
cannot explain when or why this occurred. Compare revision, build root, logs, overrides,
host mappings and cache behavior before approving any release. Preserve current Access rules.
See [manual actions J and K](MANUAL_SETUP.md#j-contain-current-exposure-first),
[preview gates](DEPLOYMENT_GUIDE.md#4-isolated-verification) and [recovery](ROLLBACK_PLAN.md).

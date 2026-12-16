# FiveMDepot security remediation

13 December 2026 · `feat/phase3-cloudflare-infra` · baseline `5427eab` plus 19 pre-existing
worktree entries. All original paths were retained. Only the approved admin seed block was
changed in the legacy implementation.

**HOLD PRODUCTION RELEASES.** The local package passed verification. Production still serves
excluded files and lacks the dashboard, GitHub permits direct updates to main, and old access
and recovery controls need owner verification. Keep sales closed.

| Assessment | PASS | FAIL | PENDING |
|---|---:|---:|---:|
| [Original audit](CLOUDFLARE_AUDIT_REPORT.md) | 7 | 6 | 5 |
| After remediation | 8 | 5 | 5 |

Check 14 now passes for this schema and local migration. Live failures remain failures even
where local corrections passed. The status column records the specific remaining work.
[Testing evidence](REMEDIATION_TEST_REPORT.md) is keyed by T1–T8.

## Disposition of every original check

| # | Verdict | Original problem and cause | Action and relevant files | Evidence and remaining risk | Status |
|---|---|---|---|---|---|
| 1 | PASS | Windows install and native runtime compatibility needed proof | Reinstalled locked packages and ran native Windows checks. `package.json`, `.github/workflows/ci.yml` | T1–T2. Hosted Node 22 run pending | FIXED AND VERIFIED |
| 2 | PASS | Wrangler identity and effective configuration could drift | Rechecked OAuth, local CLI and bindings. No credentials added. `wrangler.jsonc` | T3, T7. Login has write scopes, keep out of CI | FIXED AND VERIFIED |
| 3 | PASS | Asset-first routing left bare API requests on HTML handling | Included `/api` alongside `/api/*`, enforced 405 for health writes and regenerated types. `wrangler.jsonc`, `worker/src/app.ts`, `worker/worker-configuration.d.ts` | T3–T4. Existing live version predates the corrections | FIXED LOCALLY - PRODUCTION VERIFICATION PENDING |
| 4 | PENDING | No remote D1 or IDs, no remote data-backed service yet | Retained development-only DB. `docs/project/CLOUDFLARE_SETUP.md` separates creation gates | T5, T7. Bind real IDs only when required | REQUIRES USER APPROVAL |
| 5 | PASS | Risk of cross-environment bindings | Rechecked development, named preview and PR preview settings in `wrangler.jsonc`. No shared remote DB or bucket | T3, T7. Review again when adding resources or base secrets | FIXED AND VERIFIED |
| 6 | PENDING | R2 disabled and private delivery deferred | No bucket created. `MANUAL_SETUP.md` C14 and [deployment guide](DEPLOYMENT_GUIDE.md) retain privacy gates | T7. Prove private access, signed expiry and separate test buckets in Phase 6 | REQUIRES USER APPROVAL |
| 7 | PASS | Environment drift and unsafe logging possible | Retained strict config and HTTPS production origin. Used registered route templates, bounded ray format, generic framework errors and stable failure codes in `worker/src/app.ts` | T2–T4, T7. Configure fixed preview origin before OAuth. Inspect provider invocation logs separately | FIXED AND VERIFIED |
| 8 | FAIL | Historical DB configuration and reusable seed credential | Removed the approved comment and insert in `database.sql`. Extended `.gitignore`, `scripts/asset-policy.mjs` and [rotation checklist](MANUAL_SETUP.md#i-credential-containment-checklist-owner-only) | T4, T8. Previously imported identities, history and reuse remain | REQUIRES MANUAL ACTION |
| 9 | FAIL | Unprotected main and absent CI | Added `.github/workflows/ci.yml`, [Git workflow](GIT_WORKFLOW.md), `AGENTS.md`, `CLAUDE.md` | T1, T7. Owner must protect main, approve develop and run the workflow remotely | REQUIRES MANUAL ACTION |
| 10 | FAIL | Production publishes excluded media. Local extension rules allowed arbitrary additions under public folders | Exact file inventory, link rejection, fixed output and leak tests in `scripts/asset-policy.mjs`, `build-assets.mjs`, `verify-assets.mjs`, `worker/test/node/containment.test.ts` | T3–T4, T7. Both live samples still 200. Public Git copies require separate rights review | FIXED LOCALLY - PRODUCTION VERIFICATION PENDING |
| 11 | FAIL | Served artifact lacks expected redirects, files and headers. Exact hosted cause unconfirmed | Required all inputs and compared checkout, generated controls and SHA-256 manifest at packaging. `scripts/asset-controls.mjs`, `scripts/verify-assets.mjs`, `wrangler.jsonc` | T3–T4. Owner must verify actual commands, root, branch, caches and deployed manifest | FIXED LOCALLY - PRODUCTION VERIFICATION PENDING |
| 12 | PASS | Needed local verification without production dependencies | Local workerd tests and preview smoke. `worker/test/node/dev-server.test.ts`, `package.json` | T2–T4. Local edge metadata is simulated | FIXED AND VERIFIED |
| 13 | PASS | Dependency ranges, compatibility and advisories | Locked install and audit. Existing lockfile unchanged. CI repeats clean install | T1. No new runtime package. Recheck future lock changes | FIXED AND VERIFIED |
| 14 | PASS | SQLite allowed nullable text keys, nonhex hashes and fractional attempts | Added `worker/migrations/0002_platform_integrity.sql`, `worker/test/workers/d1-migrations.test.ts` and `d1-upgrade.test.ts` | T5–T6. Future identity relationships require real parent tables. No remote migration | FIXED AND VERIFIED |
| 15 | PENDING | Public responses cannot establish effective Access policy | Added host, path and exception checks to `MANUAL_SETUP.md` C15c and `DEPLOYMENT_GUIDE.md` | T7. Verify signed-out and allowed sessions on all aliases | REQUIRES MANUAL ACTION |
| 16 | PENDING | No migrated catalogue, identity, checkout or fulfillment service | Improved event integrity in 0002 and preserved honest failure paths in `worker/src/app.ts` | T4–T5. No valid payment, webhook or delivery proof. Commerce remains closed | BLOCKED |
| 17 | FAIL | Deployment history exists without a verified safe release or timed restore | [Recovery plan](ROLLBACK_PLAN.md), [deployment guide](DEPLOYMENT_GUIDE.md), upgrade rollback and backup rehearsal | T3, T5–T7. Approve a hosted candidate and recovery drill before release | REQUIRES USER APPROVAL |
| 18 | PENDING | Account usage and actual charges unavailable | Retained [cost analysis](CLOUDFLARE_AUDIT_REPORT.md#cost-exposure-in-usd) and billing checklist. No new subscription | T7. Verify allowances, alerts, traffic and CPU before deciding on Paid | PENDING |

## Containment and live remediation

- The active Worker contains no confirmed embedded credential. The secret list returned zero.
  This does not establish that old secrets were revoked. The [owner checklist](MANUAL_SETUP.md)
  covers MariaDB, previous administrators, hosting, possible historical Maps access and provider
  rotation. Keep dumps outside Git. Existing tracked SQL and both migration trees remain reviewable.
- The public build contains 73 reviewed sources and two generated controls. The store SVGs and
  credited stock images remain. Promotional photos may be public only after documented ownership,
  approved usage and an explicit file-level review. No product or article sample qualified during
  this work. Keep archives, proofs, uploads and private originals out of that process permanently.
- Owner should contain existing media exposure now. Follow [Deployment Guide §6](DEPLOYMENT_GUIDE.md#6-contain-media-and-verify-each-release).
  The local build cannot remove GitHub copies, cached responses or deployed objects. Review
  historic copies with the owner. A public repo or cache can retain copies after removing a path.
- Local redirects already handed both dashboard forms to the buyer shell. The live target itself
  also returns 404. Another redirect cannot supply the missing HTML. The new gate requires the
  buyer, admin files, generated routes and headers to match source before Wrangler packaging.
  It cannot control unrelated dashboard commands or direct uploads that bypass this config.
- The storefront still calls PHP. The Worker intentionally returns JSON 503 for legacy endpoints.
  Native Worker authentication is absent. Static admin and buyer shells provide no authority.
  No privileged operation, session cookie, false identity or synthetic success was added. Phase 3
  requires licensed catalogue data, v2 handlers, sanitization and a client adapter. Phase 4 must
  implement verified identities, sessions, CSRF, origin and role checks before private operations.
  Preserve the Tebex-only gate in Phase 5.

## Decisions and sequence

1. **Completed automatically** — containment, static build and API guards, upgrade and restore
   verification, Windows CI definition, instructions and runbooks.
2. **Owner actions** — complete credential revocation, verify imported administrators, protect
   main, contain public media, confirm dashboard settings, Access, rights and billing.
3. **Approval gates** — no commit, push, remote branch, merge, deployment, provider change,
   credential rotation or history rewrite was performed. Approve the transition to develop and
   hosted preview separately. No remote resource is needed today. If a data-backed preview is
   approved later, use `npx wrangler d1 create fivemdepot-dev`. At owner-controlled cutover
   separately consider `npx wrangler d1 create fivemdepot-db`. Record the real IDs and verify
   bindings before use. Keep R2 disabled until authorized delivery is in scope.
4. **Blockers** — no verified production-safe build, no confirmed compatible recovery version,
   legacy API dependency, no migrated identities, no demonstrated licence or payment flow.
5. **Next phase** — finish Phase 1 containment and Phase 2 hosted verification. After sign-off
   implement Phase 3 read-only catalogue on local D1 with unpublished synthetic fixtures and
   licence checks. No production imports or sales.

Technical references include [Wrangler custom builds](https://developers.cloudflare.com/workers/wrangler/custom-builds/),
[asset routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/),
[Hono route helpers](https://hono.dev/docs/helpers/route),
[D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) and
[D1 foreign keys](https://developers.cloudflare.com/d1/sql-api/foreign-keys/).

# Infrastructure Status

**HOLD PRODUCTION RELEASES.** [Hosted verification](HOSTED_VERIFICATION_REPORT.md)
records the verified application checkpoint and the remaining containment work.
For local remediation details see [SECURITY_REMEDIATION_REPORT](SECURITY_REMEDIATION_REPORT.md).

Updated 13 December 2026 (times UTC). Recheck before acting. The earlier audit was read-only. [Private provisioning](PREVIEW_SETUP_REPORT.md) followed under separate owner approval. Later checks covered Access, deployment isolation and preview data. No production writes.

Status words: COMPLETED · PENDING · BLOCKED · REQUIRES USER APPROVAL · NOT REQUIRED.

## Current protected preview

[Deployment evidence](PREVIEW_HOSTED_VERIFICATION.md#protected-deployment-of-286732e) supersedes older preview snapshots. Develop application `286732e` is active at 100%. Preview rollback target `9a9f1b2a-98bd-46bb-b30d-eac236dbd75e` remains recorded. The existing development D1 binding and named hostname were retained. No Access policy, service credential, database, Worker or paid feature was created. Production deployment ID and version were unchanged. The [owner browser check](PHASE3_SIGNOFF_REPORT.md#owner-chrome-checklist) remains open.

## 1. Local environment

| Item | Found | Status |
|---|---|---|
| Node.js | v26.13.0 (`.node-version` = 22 for Workers Builds; `engines` ≥ 22.19.0) | COMPLETED |
| npm | 11.20.0. `npm ci` works; npm 11 skips the esbuild/workerd install scripts until approved (`npm install-scripts approve`), the bundled binaries work regardless (all tests pass) | COMPLETED |
| Git | 2.56.0.windows | COMPLETED |
| Wrangler | 4.173.1 (local, pinned) | COMPLETED |
| Cloudflare agent tooling | Claude Code plugin `cloudflare@cloudflare` 1.0.4, enabled | COMPLETED |
| Cloudflare MCP sign-in (plugin) | not signed in; not needed for local work | PENDING (optional, owner) |
| Branches | `develop` active, `feat/phase3-cloudflare-infra` retained, `main` unchanged. GitHub reports all three unprotected | REQUIRES MANUAL ACTION |

## 2. Cloudflare account and approved preview

| Resource | Found | Status |
|---|---|---|
| Authentication | Wrangler OAuth works; one account; token scopes include workers/d1/kv write, zone read | COMPLETED |
| Worker `fivemdepot` | exists; 4 deployments, latest `06d22f52` at 2026-12-12 19:40 (compatibility date 2026-12-08, bindings ASSETS, CF_VERSION_METADATA, 3 vars) | COMPLETED |
| Worker `fivemdepot-preview` | Version `317459ca-3207-4e45-9d0b-c43e125b2875`, version URLs off, routes empty in configuration, no custom domain | ACTIVE, 8/8 signed-out challenges after upload |
| Custom domain | Apex remains on production `fivemdepot`. Apex and default Worker roots returned Access 302. | PROTECTED on sampled paths |
| D1 databases | [fivemdepot-dev](PREVIEW_DATABASE_REPORT.md) in APAC, migrations 0001–0003, 25 visible synthetic and 3 hidden | READY |
| R2 | not enabled on the account (API code 10042) | BLOCKED (owner: dashboard) |
| KV namespaces | none | NOT REQUIRED |
| Worker secrets (production) | none | NOT REQUIRED yet |
| Cloudflare Access | [Production challenges restored](SECURITY_AUDIT.md#production-access-recheck) on all 30 retest requests across six hosts. The [named preview](PREVIEW_SECURITY_REPORT.md) has owner-only All traffic and the shared 15-minute override. | Both All traffic scopes verified |

## 3. Live artifact mismatch

The table below records findings before full-site Access. Following a temporary regression, the latest anonymous retest returned only Access challenges. Recheck the underlying responses with authorized access and compare the deployed artifact before closing this issue.

`origin/main` is at `5427eab`. Health reports production and the legacy store endpoint
returns 503. Confirm the actual deployed source revision and artifact from the build log.

| Check on https://fivemdepot.com | Expected from `npm run build` | Live |
|---|---|---|
| `/dashboard` | 302 → `/dashboard/buyer` (`_redirects`) | 404 |
| `X-Content-Type-Options`, cache rules (`_headers`) | present | absent |
| Two sampled WebPs under `/images/products/` and `/images/articles/` | 404 pending rights review (C4) | **200** |
| `config.php`, `database.sql`, `*.md`, `worker/`, `core/`, `migrations/` and other repo files | 404 | 404 (no leak found in 28 probes) |

[Build isolation](PREVIEW_HOSTED_VERIFICATION.md#git-and-ci) passed for develop. The replacement token resolved the 403. Only main appears in the production trigger inventory and the preview has no triggers. GitHub has verification-only CI and no active repository hooks. Keep production builds disabled. The mismatch remains unexplained. Follow MANUAL_SETUP J
urgently. Preserve Access and verify output, cache and host mappings before any release.

## 4. Repository configuration

| Item | Status |
|---|---|
| `wrangler.jsonc` on develop, assets `dist/public`, Worker first for API, catalogue, guides, crawl files and selected legacy paths, isolated Access-protected named preview | COMPLETED locally |
| D1 binding `DB` in `env.development` (local only, no `database_id` on purpose) | COMPLETED |
| Named preview DB binding only, UUID `142c2bc5-b4ed-4b07-b231-cfccac50188b`. PR previews and production unbound | VERIFIED |
| R2 bindings | NOT REQUIRED yet (Phase 6) |
| Migrations 0001–0003 applied on development D1, no pending migrations or foreign-key violations | COMPLETED |
| `.dev.vars.example`, `.gitignore` (`.dev.vars*`, `.env*`, `.wrangler/`, `dist/`) | COMPLETED |
| Allowlisted asset build + verification (no PHP/SQL/config/docs/worker source in `dist/public`) | COMPLETED |
| `npm run deploy:dry-run` (production config, for the owner) and preview dry run | COMPLETED (preview dry run run by the agent; production dry run is the owner's) |

## 5. Earlier foundation verification (2026-12-13)

Earlier [verification](PREVIEW_HOSTED_VERIFICATION.md) passed 227 local tests, preview asset verification, preview dry run and exact fixture comparison. After an initial rollback the retry passed all 34 anonymous checks. Current revision checks require owner sign-in. Confirm CI for each pushed revision.

### Earlier foundation evidence

- Local and hosted Windows checks passed, 9 test files / 82 tests. See the hosted report.
- GitHub Actions applied 0001 and 0002 to local D1 (8 and 17 commands), then no migrations pending.
- Earlier foundation smoke check on localhost follows.
- `npm run dev` → <http://localhost:8787>: `/` 200, `/pricing` 200, `/api/health` 200
  (`environment: development`), `/dashboard` 302, `/no-such-page` 404, `/config.php` 404,
  `/database.sql` 404, `/api/store.php` 503 JSON, `/api/nope` 404 JSON.
- `npx wrangler deploy --dry-run --env preview`: 83 asset entries, bindings ASSETS,
  CF_VERSION_METADATA, 3 vars, **no D1** (nothing would be provisioned).

## 6. Costs today

Expected incremental cost $0 under the documented Free limits. No paid service activated. Account-wide consumption and Access seats were not verified. See [cost evidence](PREVIEW_SETUP_REPORT.md#cost-boundary).

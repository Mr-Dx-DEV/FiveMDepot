# Infrastructure Status

**HOLD PRODUCTION RELEASES.** [Hosted verification](HOSTED_VERIFICATION_REPORT.md)
records the verified application checkpoint and the remaining containment work.
For local remediation details see [SECURITY_REMEDIATION_REPORT](SECURITY_REMEDIATION_REPORT.md).

Updated 13 December 2026 (times UTC). Recheck before acting. Cloudflare inspection was read-only.

Status words: COMPLETED · PENDING · BLOCKED · REQUIRES USER APPROVAL · NOT REQUIRED.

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

## 2. Cloudflare account (read-only audit)

| Resource | Found | Status |
|---|---|---|
| Authentication | Wrangler OAuth works; one account; token scopes include workers/d1/kv write, zone read | COMPLETED |
| Worker `fivemdepot` | exists; 4 deployments, latest `06d22f52` at 2026-12-12 19:40 (compatibility date 2026-12-08, bindings ASSETS, CF_VERSION_METADATA, 3 vars) | COMPLETED |
| Worker `fivemdepot-preview` | does not exist | NOT REQUIRED until a preview is wanted |
| Custom domain | API mapping and public health response confirm `fivemdepot.com` on `fivemdepot`. Default workers.dev enabled and public | COMPLETED (apex mapping) |
| D1 databases | none | REQUIRES USER APPROVAL to create |
| R2 | not enabled on the account (API code 10042) | BLOCKED (owner: dashboard) |
| KV namespaces | none | NOT REQUIRED |
| Worker secrets (production) | none | NOT REQUIRED yet |
| Cloudflare Access | Anonymous requests reached held-back images on both public hosts. Active version URL challenged. Policy scope unverified | REQUIRES MANUAL ACTION |

## 3. Live artifact mismatch

`origin/main` is at `5427eab`. Health reports production and the legacy store endpoint
returns 503. Confirm the actual deployed source revision and artifact from the build log.

| Check on https://fivemdepot.com | Expected from `npm run build` | Live |
|---|---|---|
| `/dashboard` | 302 → `/dashboard/buyer` (`_redirects`) | 404 |
| `X-Content-Type-Options`, cache rules (`_headers`) | present | absent |
| Two sampled WebPs under `/images/products/` and `/images/articles/` | 404 pending rights review (C4) | **200** |
| `config.php`, `database.sql`, `*.md`, `worker/`, `core/`, `migrations/` and other repo files | 404 | 404 (no leak found in 28 probes) |

The owner confirmed `npm ci && npm run build` then `npx wrangler deploy` on main only.
Builds API access returned 403. The mismatch remains unexplained. Follow MANUAL_SETUP J
urgently. Preserve Access and verify output, cache and host mappings before any release.

## 4. Repository configuration

| Item | Status |
|---|---|
| `wrangler.jsonc` on develop, assets `dist/public`, Worker first for `/api` and `/api/*`, isolated unrouted named preview | COMPLETED locally |
| D1 binding `DB` in `env.development` (local only, no `database_id` on purpose) | COMPLETED |
| D1 bindings for preview/previews/production | REQUIRES USER APPROVAL (needs real IDs) |
| R2 bindings | NOT REQUIRED yet (Phase 6) |
| Migrations 0001 and 0002, tested locally and in GitHub Actions | COMPLETED |
| `.dev.vars.example`, `.gitignore` (`.dev.vars*`, `.env*`, `.wrangler/`, `dist/`) | COMPLETED |
| Allowlisted asset build + verification (no PHP/SQL/config/docs/worker source in `dist/public`) | COMPLETED |
| `npm run deploy:dry-run` (production config, for the owner) and preview dry run | COMPLETED (preview dry run run by the agent; production dry run is the owner's) |

## 5. Verification (2026-12-13)

- Local and hosted Windows checks passed, 9 test files / 82 tests. See the hosted report.
- GitHub Actions applied 0001 and 0002 to local D1 (8 and 17 commands), then no migrations pending.
- Earlier foundation smoke check on localhost follows.
- `npm run dev` → <http://localhost:8787>: `/` 200, `/pricing` 200, `/api/health` 200
  (`environment: development`), `/dashboard` 302, `/no-such-page` 404, `/config.php` 404,
  `/database.sql` 404, `/api/store.php` 503 JSON, `/api/nope` 404 JSON.
- `npx wrangler deploy --dry-run --env preview`: 83 asset entries, bindings ASSETS,
  CF_VERSION_METADATA, 3 vars, **no D1** (nothing would be provisioned).

## 6. Costs today

No paid services were enabled. Billing and remaining quotas were not verified. Check Workers
requests, CPU, logs, build minutes and Access seats before approving a preview. Local D1 needs
no paid resource. Defer remote D1, R2 and the D2 plan decision. See [CLOUDFLARE_SETUP §6](CLOUDFLARE_SETUP.md#6-official-references).

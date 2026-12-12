# Infrastructure Status

**Historical setup snapshot.** For the latest branch inventory, migration 0002, local CI
and tests, see [SECURITY_REMEDIATION_REPORT](SECURITY_REMEDIATION_REPORT.md). Hosted build
commands, Access scope, billing and automatic triggers remain unverified.

Snapshot from the read-only audit on 2026-12-13 (times UTC). Re-check before acting on it. No
OAuth tokens, secrets or credential files were read or printed during the audit.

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
| Branches | `main` only (local and remote). The `develop` branch named in the brief does not exist | PENDING (owner decision) |

## 2. Cloudflare account (read-only audit)

| Resource | Found | Status |
|---|---|---|
| Authentication | Wrangler OAuth works; one account; token scopes include workers/d1/kv write, zone read | COMPLETED |
| Worker `fivemdepot` | exists; 4 deployments, latest `06d22f52` at 2026-12-12 19:40 (compatibility date 2026-12-08, bindings ASSETS, CF_VERSION_METADATA, 3 vars) | COMPLETED |
| Worker `fivemdepot-preview` | does not exist | NOT REQUIRED until a preview is wanted |
| Custom domain | `fivemdepot.com` serves the Worker (200, `/api/health` ok). `www.fivemdepot.com` does not resolve. Route/domain list is not readable with Wrangler; check the dashboard | COMPLETED (apex) |
| D1 databases | none | REQUIRES USER APPROVAL to create |
| R2 | not enabled on the account (API code 10042) | BLOCKED (owner: dashboard) |
| KV namespaces | none | NOT REQUIRED |
| Worker secrets (production) | none | NOT REQUIRED yet |
| Cloudflare Access | not visible on public paths of `fivemdepot.com` (pages and `/api/health` answer without a login). Not changed | NOT REQUIRED (no change) |

## 3. Finding: production runs the new Worker with the old asset build

The Phase 2 commit `5427eab` is on `origin/main`, and Workers Builds deployed it to production at
19:40 UTC (2 minutes after the commit). The Worker code and `wrangler.jsonc` are live
(`/api/health` reports `environment: production`; `/api/*.php` answers JSON 503). But the static
assets were **not** built by `npm run build`:

| Check on https://fivemdepot.com | Expected from `npm run build` | Live |
|---|---|---|
| `/dashboard` | 302 → `/dashboard/buyer` (`_redirects`) | 404 |
| `X-Content-Type-Options`, cache rules (`_headers`) | present | absent |
| `/images/products/*.webp`, `/images/articles/*.webp` | 404 (held back until rights are recorded, SECURITY_AUDIT C4) | **200** |
| `config.php`, `database.sql`, `*.md`, `worker/`, `core/`, `migrations/` and other repo files | 404 | 404 (no leak found in 28 probes) |

So the build command in the dashboard still copies the files the old way, and the allowlist build
with its leak checks is not the gate for production yet. The fix is MANUAL_SETUP **15a**: set the
build command to `npm ci && npm run build` (DEPLOYMENT_MIGRATION §3–4). Agents do not change
remote build settings. **Status: REQUIRES USER APPROVAL (owner, dashboard). Priority: high.**

## 4. Repository configuration

| Item | Status |
|---|---|
| `wrangler.jsonc`: name, compatibility date 2026-12-08, assets `dist/public`, `run_worker_first: ["/api/*"]`, envs, observability | COMPLETED (Phase 2) |
| D1 binding `DB` in `env.development` (local only, no `database_id` on purpose) | COMPLETED |
| D1 bindings for preview/previews/production | REQUIRES USER APPROVAL (needs real IDs) |
| R2 bindings | NOT REQUIRED yet (Phase 6) |
| Migration `worker/migrations/0001_platform.sql`, applied locally, tested | COMPLETED |
| `.dev.vars.example`, `.gitignore` (`.dev.vars*`, `.env*`, `.wrangler/`, `dist/`) | COMPLETED |
| Allowlisted asset build + verification (no PHP/SQL/config/docs/worker source in `dist/public`) | COMPLETED |
| `npm run deploy:dry-run` (production config, for the owner) and preview dry run | COMPLETED (preview dry run run by the agent; production dry run is the owner's) |

## 5. Verification (2026-12-13, agent session)

- `npm ci`: OK. `npm run check`: typecheck OK, lint OK, 7 test files / 61 tests passed.
- `npm run db:migrate:local`: `0001_platform.sql` applied, 8 commands.
- `npm run dev` → <http://localhost:8787>: `/` 200, `/pricing` 200, `/api/health` 200
  (`environment: development`), `/dashboard` 302, `/no-such-page` 404, `/config.php` 404,
  `/database.sql` 404, `/api/store.php` 503 JSON, `/api/nope` 404 JSON.
- `npx wrangler deploy --dry-run --env preview`: 83 asset entries, bindings ASSETS,
  CF_VERSION_METADATA, 3 vars, **no D1** (nothing would be provisioned).

## 6. Costs today

All within the Workers Free plan: one Worker, static asset requests, Workers Logs, Workers Builds
minutes. No D1, R2, KV or paid features exist. Creating the two D1 databases stays within the D1
free allowance at this stage. Enabling R2 may require a payment method in the dashboard even
within the free allowance; that is an owner decision. Workers Paid (decision D2) is needed before
Phase 4. Check current numbers on the pricing pages listed in [CLOUDFLARE_SETUP §6](CLOUDFLARE_SETUP.md#6-official-references).

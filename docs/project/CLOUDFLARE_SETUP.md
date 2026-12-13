# Cloudflare Setup

How FiveMDepot uses Cloudflare, what exists, and how resources are added. Current state of each
item: [INFRASTRUCTURE_STATUS](INFRASTRUCTURE_STATUS.md). Variables and secrets:
[ENVIRONMENT_VARIABLES](ENVIRONMENT_VARIABLES.md). Deploying: [DEPLOYMENT_GUIDE](DEPLOYMENT_GUIDE.md).

Last updated: 2026-12-13

## 1. Account and tooling

| Item | Value |
|---|---|
| Worker | `fivemdepot` (production, custom domain `fivemdepot.com`) |
| Zone | `fivemdepot.com`, nameservers on Cloudflare |
| Wrangler | 4.173.1 locked in `package-lock.json` (`^4.173.1` in `package.json`). Run through `npx wrangler` |
| Login | OAuth on the owner's machine (`! npx wrangler login`). Tokens stay in Wrangler's own config folder, never in the repo |
| Agent tooling | Cloudflare Claude Code plugin `cloudflare@cloudflare` (skills + MCP). Its MCP sign-in is separate and not done |
| OS | Windows 11, PowerShell / CMD. No WSL needed |

The OAuth token can write Workers, D1, KV, Pages and more, so **every remote change needs the
owner's approval in the session** (AGENTS.md §2, CLAUDE.md). Read-only commands an agent may run when
a task asks for an audit: `wrangler whoami`, `d1 list`, `r2 bucket list`, `kv namespace list`,
`deployments list`, `versions list|view`, `secret list` (names only).

## 2. Environments

| Environment | What | Worker | D1 `DB` | R2 |
|---|---|---|---|---|
| `development` | local only, `npm run dev` | (none, local workerd) | local `fivemdepot-dev` (Miniflare, `.wrangler/state`) | not bound |
| `preview` | [approved manual checks only](DEPLOYMENT_GUIDE.md#4-isolated-verification) | `fivemdepot-preview` absent, initially unrouted pending Access | not bound (planned: remote `fivemdepot-dev`) | not bound |
| `previews` block | Workers Builds PR previews of `fivemdepot` (off) | Previews of `fivemdepot` | not bound (planned: remote `fivemdepot-dev`) | not bound |
| production (top level) | `fivemdepot.com` | `fivemdepot` | not bound (planned: `fivemdepot-db`) | not bound |

Rules:
- `d1_databases` and `r2_buckets` are **not inherited** by named environments. Each environment
  lists its own bindings.
- **Never add a D1 binding without `database_id` to an environment that can be deployed** (top level,
  `preview`, `previews`). Wrangler 4 auto-provisions missing resources on deploy, and `main`
  auto-deploys. Bindings get the real ID from `wrangler d1 create`. Never write an invented ID.
- Preview and previews never point at production data, buckets or secrets.

## 3. D1

- Binding `DB`. Migrations in `worker/migrations/NNNN_name.sql` (`migrations_dir` in
  `wrangler.jsonc`), tracked in the `d1_migrations` table.
- Current local schema: `0001_platform.sql` plus `0002_platform_integrity.sql` for `site_settings`,
  `activity_log` and `webhook_events`. See [ROLLBACK_PLAN](ROLLBACK_PLAN.md) before upgrading.
- The MariaDB schema (`database.sql`, `migrations/`) is the reference only. It is never imported into
  D1 directly. Data moves through the offline transform (MIGRATION_PLAN §4.3).

Local commands (safe, no account access):

```
npm run db:migrate:local            # apply pending migrations to local fivemdepot-dev
npm run db:migrations:list:local    # show applied / pending
npm run db:seed:local               # synthetic catalogue fixtures (local only; never remote or production)
npx wrangler d1 execute fivemdepot-dev --local --env development --command "SELECT name FROM sqlite_master WHERE type='table'"
```

Tests apply the same migrations to an isolated database per test file
(`worker/test/workers/d1-migrations.test.ts`, `readD1Migrations` in `vitest.config.ts`).

### Creating the remote databases (needs owner approval)

1. Local D1 is sufficient now. After separate approvals, create only the database required
   at that phase (dev for data-backed preview, production at cutover). Each prints its UUID.
   ```
   npx wrangler d1 create fivemdepot-dev --location apac
   npx wrangler d1 create fivemdepot-db  --location apac
   ```
   `--location` is only a placement hint. `apac` assumes most traffic is from Asia; drop it to let
   Cloudflare choose.
2. For the first named preview, follow [MANUAL_SETUP L](MANUAL_SETUP.md#l-isolated-catalogue-preview) and bind only `env.preview`. The eventual mapping after separate approvals is `env.preview` and `previews` → `fivemdepot-dev`, top level →
   `fivemdepot-db`, each with `"migrations_dir": "worker/migrations"`. Run `npm run cf-typegen`.
3. Apply migrations to the **dev** database only:
   `npx wrangler d1 migrations apply fivemdepot-dev --remote --env preview`.
4. Production migrations are applied by the owner at cutover (Phase 10), never by an agent.

## 4. R2

**Not needed yet.** No code reads or writes files until Phase 6 (delivery). Static images are still
served from Workers static assets. R2 is **not enabled** on the account (`r2 bucket list` returns
code 10042: "Please enable R2 through the Cloudflare Dashboard").

Planned layout (names proposed by the owner, 2026-12-13):

| Bucket | Binding | Access | Notes |
|---|---|---|---|
| `fivemdepot-private` | `PRIVATE_BUCKET` | private, no public URL, no r2.dev | product files; downloads only through entitlement-checked short-lived signed URLs |
| `fivemdepot-public` | `PUBLIC_BUCKET` | served through the Worker (or a custom domain later), r2.dev off | product/article images once their rights are recorded |
| `fivemdepot-backups` | `BACKUP_BUCKET` | private | optional, D1 exports (Phase 10) |

For isolation, preview should use separate buckets (recommended: `fivemdepot-private-dev`,
`fivemdepot-public-dev`) rather than the production ones. Local development uses Miniflare's R2
simulation automatically once a binding exists in `env.development`. Only files with a recorded
licence/provenance are ever uploaded (AGENTS.md §2.8).

Enabling R2 is a dashboard step for the owner: [MANUAL_SETUP](MANUAL_SETUP.md) C14b.

## 5. Things that stay in the dashboard

Custom domains/routes, DNS, Cloudflare Access, Workers Builds settings, and billing are managed in
the dashboard, not in `wrangler.jsonc`. The config declares no routes, so a deploy keeps the
dashboard-managed custom domain. Agents do not change these.

## 6. Official references

- Wrangler configuration: <https://developers.cloudflare.com/workers/wrangler/configuration/>
- Environments: <https://developers.cloudflare.com/workers/wrangler/environments/>
- D1 migrations: <https://developers.cloudflare.com/d1/reference/migrations/>
- D1 local development: <https://developers.cloudflare.com/d1/best-practices/local-development/>
- Automatic provisioning of bindings without IDs: Wrangler configuration page above; behaviour
  confirmed in the workers-sdk source (`provision-bindings.ts`, D1 is provisioned when
  `database_id` is missing)
- R2 get started: <https://developers.cloudflare.com/r2/get-started/>
- Pricing: <https://developers.cloudflare.com/workers/platform/pricing/>, <https://developers.cloudflare.com/d1/platform/pricing/>, <https://developers.cloudflare.com/r2/pricing/>
- Vitest integration: <https://developers.cloudflare.com/workers/testing/vitest-integration/>

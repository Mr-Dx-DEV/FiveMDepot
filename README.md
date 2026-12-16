# FiveMDepot

FiveMDepot (<https://fivemdepot.com>) is a FiveM digital-products and services platform. It is moving
from a legacy PHP/MariaDB site to **Cloudflare Workers** (TypeScript, Hono, D1, R2). FiveM product
payments will go through **Tebex**.

- Plan, decisions and phases: [`docs/project/MASTER_PLAN.md`](docs/project/MASTER_PLAN.md)
- Progress: [`docs/project/TASK_TRACKER.md`](docs/project/TASK_TRACKER.md)
- Rules for coding agents and contributors: [`AGENTS.md`](AGENTS.md)
- Switching Cloudflare's build to this setup: [`docs/project/DEPLOYMENT_MIGRATION.md`](docs/project/DEPLOYMENT_MIGRATION.md)
- Cloudflare resources, deploys and variables: [`CLOUDFLARE_SETUP`](docs/project/CLOUDFLARE_SETUP.md),
  [`DEPLOYMENT_GUIDE`](docs/project/DEPLOYMENT_GUIDE.md), [`ENVIRONMENT_VARIABLES`](docs/project/ENVIRONMENT_VARIABLES.md),
  [`INFRASTRUCTURE_STATUS`](docs/project/INFRASTRUCTURE_STATUS.md)

## Current state (Phase 2 foundation)

- The existing pages (`*.html`, `css/`, `js/`, `admin/`, `dashboard/`, `images/`) are served
  unchanged as Workers **static assets**. They are copied into `dist/public` by an allowlisted build.
- A small Worker (`worker/src`) answers `/api/*`:
  - `GET /api/health`: liveness, safe fields only, never cached.
  - `/api/*.php`: JSON 503 "being upgraded". The legacy PHP API does not run on Workers. The new
    API is built in later phases.
- The legacy PHP code (`api/`, `core/`, `migrations/`, `database.sql`, …) stays in the repository as
  the behavioural reference and is **never** published.

## Requirements

- Node.js **22.19 or newer** (`.node-version`), npm 10+.
- Windows: PowerShell or CMD work as is (no WSL). Linux/macOS work too.
- No Cloudflare account is needed for local development or tests.

## Getting started

```sh
npm ci            # install the exact locked dependencies
npm run db:migrate:local   # create the local D1 tables (once, and after new migrations)
npm run db:seed:local      # optional: load the synthetic development catalogue
npm run dev       # build the static site, start wrangler dev → http://localhost:8787
```

`npm run dev` uses the local-only `development` environment from `wrangler.jsonc`. Nothing
connects to Cloudflare. To override local variables, copy `.dev.vars.example` to `.dev.vars`
(git-ignored). Never put real production values there.

## Scripts

| Command | What it does |
|---|---|
| `npm run build` | Builds `dist/public` from the allowlist in `scripts/asset-policy.mjs`, writes `_headers`, `_redirects` and `dist/asset-manifest.json`, and fails on any forbidden or secret-looking file |
| `npm run build:preview` | Same, plus `X-Robots-Tag: noindex` on every static file |
| `npm run verify:assets` | Re-checks an existing `dist/public` |
| `npm run dev` | Build, then `wrangler dev --env development` |
| `npm run typecheck` | TypeScript for the Worker (`tsconfig.json`) and Node-side code (`tsconfig.node.json`) |
| `npm run lint` | ESLint (new platform code only) |
| `npm test` | Build, then Vitest: `workers` project (workerd) and `node` project (artifact + end-to-end) |
| `npm run check` | typecheck + lint + test |
| `npm run db:migrate:local` | Applies `worker/migrations/*.sql` to the local D1 database `fivemdepot-dev` |
| `npm run db:migrations:list:local` | Lists applied and pending local migrations |
| `npm run db:seed:local` | Loads `worker/fixtures/catalogue.synthetic.sql` (invented, development-only catalogue) into the local D1 |
| `npm run deploy:dry-run` | Build, then `wrangler deploy --dry-run` with the production config: bundles and lists bindings, uploads nothing |
| `npm run cf-typegen` | Regenerates `worker/worker-configuration.d.ts` after `wrangler.jsonc` changes |
| `npm run deploy:preview` | Deploys the separate **preview** Worker (`fivemdepot-preview`). Owner login required; only when asked |

There is no production deploy script. Production is deployed by Cloudflare Workers Builds after an
owner-approved merge to `main`.

## Environments

| Name | Where | Config | Notes |
|---|---|---|---|
| `development` | your machine | `env.development` | `wrangler dev` / tests only; never deployed; local D1 `DB` |
| `preview` | `fivemdepot-preview` initially unrouted | `env.preview` | [Approval and Access required before exposure](docs/project/DEPLOYMENT_GUIDE.md#4-isolated-verification) |
| Previews | Worker Previews of `fivemdepot` | `previews` block | PR previews from Workers Builds, if enabled |
| `production` | `fivemdepot` Worker, `fivemdepot.com` | top level | owner-approved merges only |

`ENVIRONMENT`, `LOG_LEVEL` and `SITE_ORIGIN` are validated with Zod on first request. A bad
configuration answers a generic 503 and logs only the key names.

## Project layout

```
worker/src/
  index.ts          Worker entry
  app.ts            Hono app: request id, config, logging, headers, body limit, errors
  routes/health.ts  GET /api/health
  lib/              config (Zod), errors, http envelopes, validation helpers, structured logger
worker/migrations/  D1 migrations (0001_platform.sql …)
worker/test/
  workers/          unit + integration tests in workerd (@cloudflare/vitest-plugin)
  node/             build-artifact tests and end-to-end tests (wrangler unstable_startWorker)
scripts/            asset-policy.mjs, build-assets.mjs, verify-assets.mjs
wrangler.jsonc      Worker configuration (no secrets, no routes)
docs/project/       audit, plans, tracker, manual setup, deployment migration
```

## API conventions

Success: `{ "data": …, "meta"?: … }`. Failure:
`{ "error": { "code": <status>, "type": "<id>", "message": "<safe text>", "fields"?: {…}, "requestId": "…" } }`.
`code`, `message` and `fields` match the legacy PHP API, so the existing frontend keeps working.
Request bodies, queries and params are validated with Zod (`worker/src/lib/validation.ts`).

## Security

Never commit secrets. Local secrets go in `.dev.vars` and deployed ones in `wrangler secret put`. Report
suspected vulnerabilities privately to the owner. See [`docs/project/SECURITY_AUDIT.md`](docs/project/SECURITY_AUDIT.md).

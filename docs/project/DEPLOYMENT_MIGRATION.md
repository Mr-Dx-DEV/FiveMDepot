# Deployment Migration: static-only build → Worker application build

**Production hold (2026-12-13).** The live Worker responds to API requests but serves different
assets from the verified build. The old copy command is one possible explanation. The owner must
confirm the actual triggers, commands and deployed artifact. Follow the [deployment guide](DEPLOYMENT_GUIDE.md)
and [recovery plan](ROLLBACK_PLAN.md) before any change.

Last updated: 2026-12-13 · Applies from: Phase 2 foundation (`feat/phase2-foundation`)

## 1. Why this change is needed

The Worker `fivemdepot` serves the apex. The dashboard build must produce the public artifact
before Wrangler runs the repository's custom verification command. The repository contains:

- `wrangler.jsonc`: the Worker configuration (entry `worker/src/index.ts`, assets from `dist/public`).
- `npm run build`: builds `dist/public` **from an allowlist** and fails if any PHP, SQL, env,
  config, Markdown, tooling, upload or unlicensed media file would be published.
- A TypeScript/Hono Worker that answers `/api/*` (health endpoint and a friendly 503 for the old PHP
  API paths). Everything else is served from static assets exactly as before.

Never set the asset root to the repository or bypass the verification command. Confirm
the settings in section 3 before an approved release from `develop`.

## 2. Before you change anything (owner checklist)

1. In the Cloudflare dashboard → **Workers & Pages → fivemdepot → Settings → Build**, record the
   Git repository, production branch, build and deploy commands, preview triggers and root directory
   privately for rollback. Record variable names and token permissions only. Never copy token or
   secret values. Share only redacted settings for MANUAL_SETUP A3.
2. In **Settings → Domains & Routes**, record the custom domains and routes (expected:
   `fivemdepot.com`, maybe `www.fivemdepot.com`). The new `wrangler.jsonc` declares **no** routes
   or custom domains, so Wrangler leaves dashboard-managed ones in place. Section 5 verifies this.
3. In **Settings → Variables and Secrets**, note any existing runtime variables. The new config sets
   `ENVIRONMENT`, `LOG_LEVEL` and `SITE_ORIGIN` from `wrangler.jsonc`. A deploy with Wrangler
   replaces dashboard-only **variables** (not secrets) with the file's values.
4. Confirm the GitHub branch protection on `main` (MANUAL_SETUP A4), so that only reviewed merges
   trigger production builds.

## 3. New Workers Builds settings

Workers Builds docs: <https://developers.cloudflare.com/workers/ci-cd/builds/configuration/>,
branch builds: <https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/>,
Previews: <https://developers.cloudflare.com/workers/previews/>.

| Setting | Old (static-only, to be confirmed in step 2.1) | New |
|---|---|---|
| Production branch | `main` (probably) | `main` (unchanged) |
| Root directory | repository root (probably) | repository root (empty / `/`) |
| Build command | none, or a copy step | `npm ci && npm run build` |
| Deploy command | `npx wrangler deploy` with an assets-only config (dashboard) | `npx wrangler deploy` |
| Preview builds (non-production branches) | unknown | **Off** until the owner wants PR previews. If on: build `npm ci && npm run build:preview`, preview command `npx wrangler preview` |
| Node.js version | build image default | `.node-version` in the repo (`22`, which resolves to the preinstalled 22.x; Wrangler needs ≥ 22.19.0). Optionally set build variable `NODE_VERSION=22` |
| Build variables | none known | none needed. `WRANGLER_HIDE_BANNER=true` is optional, to quieten logs |
| Build watch paths | all | all (default) |
| API token | auto-generated | unchanged |

Notes:

- `npm ci` installs the versions in `package-lock.json`, including Wrangler 4.173.1.
  `package.json` allows compatible updates. Review lockfile changes before merging.
- `npm run build` exits non-zero if the asset verification finds anything not allowed. A failing
  build never deploys, which is intended.
- `npm test` is **not** part of the Cloudflare build: tests start local workerd and are better run
  in GitHub Actions on pull requests (TASK_TRACKER Phase 2, CI item). If you want a gate inside
  Cloudflare as well, use `npm ci && npm run check && npm run build` (slower).
- **Previews and isolation.** `npx wrangler preview` creates Previews of the *same* Worker
  (`fivemdepot`). Their settings come from the `previews` block in `wrangler.jsonc`, which sets
  `ENVIRONMENT=preview` and no production bindings. `build:preview` adds `X-Robots-Tag: noindex` to
  every static file. When D1/R2 arrive (Phase 3+), the `previews` block must point at the
  `-preview` databases and buckets before preview builds are enabled.
- The separate preview **Worker** (`fivemdepot-preview`, `wrangler deploy --env preview`, on
  workers.dev) is for agent/owner manual checks. It is a different Worker with its own vars, and
  never shares production bindings or secrets.
- **Do not** use `npx wrangler versions upload` as the preview command: Version URLs run with the
  production configuration and bindings.

## 4. Applying the change (owner, in this order)

1. Verify the approved candidate on `develop`. Prepare a separate release PR targeting `main`.
2. Optional dry run, on your machine, at the PR's commit: `npm ci && npm run build && npx wrangler deploy --dry-run`.
   This bundles and lists assets and bindings without uploading. Expected: about 75 asset files
   (Wrangler also counts 8 folders and reports 83 entries) and bindings `ASSETS`,
   `CF_VERSION_METADATA`, `ENVIRONMENT ("production")`, `LOG_LEVEL ("info")`,
   `SITE_ORIGIN ("https://fivemdepot.com")`.
3. After explicit approval, run `npm run deploy:preview` and check
   `https://fivemdepot-preview.<your-subdomain>.workers.dev` page by page (PLT-1). This creates a
   second free Worker on workers.dev. It touches neither DNS nor the production Worker.
4. Change the build settings in section 3 in the dashboard and save.
5. Only the owner merges after the release hold is lifted, CI passes and recovery is verified.
6. Watch the build log: `build-assets: … verification passed`, then the deploy summary.

## 5. Verify after the first deploy

Run from any machine (no login needed):

```
curl -sI https://fivemdepot.com/                 # 200, x-content-type-options: nosniff
curl -s  https://fivemdepot.com/api/health        # {"data":{"status":"ok","service":"fivemdepot","environment":"production",…}}
curl -sI https://fivemdepot.com/pricing           # 200 (clean URL)
curl -sI https://fivemdepot.com/admin/            # 200, x-robots-tag: noindex
curl -sI https://fivemdepot.com/dashboard         # 302 → /dashboard/buyer
curl -sI https://fivemdepot.com/no-such-page      # 404 (the site's 404 page)
curl -sI https://fivemdepot.com/config.php        # 404
curl -sI https://fivemdepot.com/database.sql      # 404
curl -sI https://fivemdepot.com/images/products/  # 404 (product media not published, see below)
```

Also check in the dashboard that **Domains & Routes** still lists the custom domains recorded in
step 2.2, and that **Workers Logs** shows JSON `request` lines for `/api/health` (no IPs, emails or
tokens in them).

## 6. Rollback

- In the dashboard, open fivemdepot → **Deployments** and select **Rollback** only for a version
  verified to exclude held-back media and work with current bindings and data. Use an approved
  maintenance build if no such version exists. Allow for propagation and recheck pages and assets.
  [Worker rollback](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
  leaves build settings, D1 data and R2 objects unchanged.
- Keep the verified allowlist build in place. Review any settings change before re-enabling
  builds. Revert a faulty merge through a reviewed PR where needed.
- CLI equivalent (owner only): `npx wrangler rollback`.

## 7. Behaviour changes users may notice

| Area | Before | After | Why |
|---|---|---|---|
| Product and article images (`images/products/*`, `images/articles/*`) | Served if referenced | **Not published** | Redistribution rights are unverified (SECURITY_AUDIT C4). These images are only referenced from database content, which is not live today, so no page shows them. They return per product once rights are recorded (Phase 3/6) |
| `/api/*.php` | 404 (no PHP on Workers) | JSON 503 "being upgraded" | The storefront JS shows `error.message`, so visitors see an honest notice instead of a broken page |
| Static responses | Cloudflare defaults | `_headers`: nosniff, Referrer-Policy, X-Frame-Options SAMEORIGIN, Permissions-Policy, cache rules (PLT-5/6), noindex on admin/dashboard/auth/cart/checkout | Security baseline |
| `/dashboard`, `/dashboard/` | 404 | 302 → `/dashboard/buyer` | `.htaccess` parity |
| Repository-only files | Possibly served if the old build published the repo root | Never published (allowlist + CI check) | PLT-4 |

Not changed: page HTML, CSS, JS, URLs, `robots.txt`, the custom domain and DNS. HSTS and CSP are
**not** added yet (MASTER_PLAN: HSTS only on verified hosts; CSP after a careful review).

## 8. Costs

Everything above stays within the Workers Free plan: one Worker (two if you create the preview
Worker), static asset requests (free and unlimited), Workers Logs within the free allowance, and
Workers Builds within the free build minutes. No D1, R2, KV or paid features are used yet. Check
current limits on <https://developers.cloudflare.com/workers/platform/pricing/>.

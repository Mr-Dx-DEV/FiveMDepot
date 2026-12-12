# Deployment Migration: static-only build → Worker application build

Status: **prepared, not applied.** Nothing in this document has been done on Cloudflare. Every step
is for the owner (agents have no Cloudflare access and must not deploy production).

Last updated: 2026-12-13 · Applies from: Phase 2 foundation (`feat/phase2-foundation`)

## 1. Why this change is needed

Today `fivemdepot.com` is served by a Cloudflare Worker named `fivemdepot` that serves **static
assets only**, from the repository as it is (PROJECT_AUDIT, SECURITY_AUDIT C5). Its build settings
live in the Cloudflare dashboard, not in the repository. The repository now contains:

- `wrangler.jsonc`: the Worker configuration (entry `worker/src/index.ts`, assets from `dist/public`).
- `npm run build`: builds `dist/public` **from an allowlist** and fails if any PHP, SQL, env,
  config, Markdown, tooling, upload or unlicensed media file would be published.
- A TypeScript/Hono Worker that answers `/api/*` (health endpoint and a friendly 503 for the old PHP
  API paths). Everything else is served from static assets exactly as before.

**Important:** once `wrangler.jsonc` is on the production branch, a Workers Builds run with the
*old* settings reads it. It could fail (no `dist/public` until `npm run build` runs) or, worse, if
the old settings point assets at the repository root, publish files that must stay private. **Update
the build settings (section 3) before, or in the same step as, merging this branch.**

## 2. Before you change anything (owner checklist)

1. In the Cloudflare dashboard → **Workers & Pages → fivemdepot → Settings → Build**, record (or
   screenshot) the current values: Git repository and production branch, build command, deploy
   command, preview/non-production branch settings, root directory, build variables, API token.
   Send them to the agent (MANUAL_SETUP A3). This is also the rollback record.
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

- `npm ci` installs exactly what `package-lock.json` records, so builds are reproducible. Workers
  Builds also uses the Wrangler version pinned in `package.json` (4.173.1).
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

1. Review and approve the Phase 2 pull request (do not merge yet).
2. Optional dry run, on your machine, at the PR's commit: `npm ci && npm run build && npx wrangler deploy --dry-run`.
   This bundles and lists assets and bindings without uploading. Expected: about 75 asset files
   (Wrangler also counts 8 folders and reports 83 entries) and bindings `ASSETS`,
   `CF_VERSION_METADATA`, `ENVIRONMENT ("production")`, `LOG_LEVEL ("info")`,
   `SITE_ORIGIN ("https://fivemdepot.com")`.
3. Optional preview: `! npx wrangler login`, then `npm run deploy:preview`, and check
   `https://fivemdepot-preview.<your-subdomain>.workers.dev` page by page (PLT-1). This creates a
   second free Worker on workers.dev. It touches neither DNS nor the production Worker.
4. Change the build settings in section 3 in the dashboard and save.
5. Merge the PR into `main`. Workers Builds runs the new build and deploy commands.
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

- Fastest: dashboard → fivemdepot → **Deployments** → pick the last static-only deployment →
  **Rollback**. This restores the previous Worker version and assets instantly. Build settings
  are not changed by a rollback.
- Then restore the build settings recorded in step 2.1, or revert the merge on `main` through a PR.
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

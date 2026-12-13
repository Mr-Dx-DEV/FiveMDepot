# Private catalogue preview setup

**Historical provisioning record.** The [protected endpoint report](PREVIEW_SECURITY_REPORT.md#protected-deployment) supersedes the initial disabled state below.

13 December 2026 · Windows · `develop` at `e2c4e1c404bd70d8ef82aea3517496122042c94a` plus the local preview binding and regenerated types. No commit or push of the new changes. Production remains on hold.

| Gate | Evidence |
|---|---|
| Development database | **READY** · [Database evidence](PREVIEW_DATABASE_REPORT.md) |
| Preview Worker | **PROVISIONED** · `fivemdepot-preview`, version `346bf2c0-9904-400c-a1fc-fe12df42cb8f` at 100% |
| Public endpoint | **DISABLED** · both workers.dev and version URLs off, no custom domains or routes |
| Cloudflare Access | **Owner reports setup, [evidence pending](PREVIEW_SECURITY_REPORT.md)** · [manual gate](MANUAL_SETUP.md#l-isolated-catalogue-preview) |
| Hosted application verification | **PENDING** · [test plan](PREVIEW_TEST_PLAN.md) |
| Phase 4 / production | **BLOCKED / HOLD** |

## Scope and evidence

Wrangler OAuth reported a single account. Its domain inventory maps `fivemdepot.com` to the existing `fivemdepot` Worker. The production binding inventory contained assets, version metadata and three text variables. Initially two Workers, no named preview, no D1 databases and no matching custom domain or project-zone route. The only new resources were the approved development D1 and named preview. No production Worker, DNS, Access policy, main branch, payment, R2 or subscription changes.

Only `env.preview` changed in Wrangler configuration. The resolved name and flags were checked against the project-local Wrangler config. The top level, development and PR previews stayed unchanged. The live preview settings matched the following six bindings and reported zero secrets.

| Binding | Verified value or resource |
|---|---|
| ASSETS | Allowlisted static assets from `dist/public` |
| CF_VERSION_METADATA | Worker version metadata |
| DB | `fivemdepot-dev` · `142c2bc5-b4ed-4b07-b231-cfccac50188b` |
| ENVIRONMENT | `preview` |
| LOG_LEVEL | `info` |
| SITE_ORIGIN | Empty until an origin is approved |

## Validation

- Node 26.13.0, npm 11.20.0, Wrangler 4.173.1. Stopped the previous local dev server before a clean `npm ci --offline --no-audit --no-fund`. Installed 208 packages from cache. npm warned about node-domexception and workerd/esbuild install scripts. Both binaries worked.
- `npm run cf-typegen`, `npm run check` and `npm run cf-typegen -- --check` passed. TypeScript, ESLint, build, 16 test files and 223 tests passed. The [earlier Windows CI run](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49056560469) covered the base commit only.
- `npm run build:preview`, `npm run verify:assets` and `npx --no-install wrangler deploy --dry-run --env preview` passed. Static global `X-Robots-Tag: noindex, nofollow` present. Allowlist, forbidden paths, secret patterns, source and manifest checks passed for 74 files. No production DB or secrets. Worker bundle 881.74 KiB, 151.08 KiB gzip.
- `npm run deploy:preview` rebuilt and published only the named Worker. Wrangler uploaded 72 assets. The build also contains the two routing/header control files.
- Post-deploy API checks returned `enabled=false`, `previews_enabled=false`, zero custom domains and zero matching Worker routes across three zones. Anonymous HEAD requests without redirects to both the default and version hosts returned 404 for `/` and `/api/health`, without the application's request ID. These results confirm isolation. They do not establish authenticated application behavior or Access enforcement.

## Cost boundary

**Expected incremental cost $0.** Account subscription inventory returned two zero-price Free zone entries and no Workers Paid subscription. Workers Free is the documented default. The usage model alone does not identify the billing tier. No paid service or billing change was requested or made. This is a resource estimate, not an invoice or measured account-wide daily balance.

After provisioning, three Workers and one D1 fit the published Free limits of 100 Workers and 10 databases. Workers Free includes 100,000 requests per day and a 10 ms CPU limit per invocation. D1 Free includes 5 million rows read and 100,000 rows written daily, 500 MB per DB and 5 GB total. The Worker is unrouted. The seat and organization requests returned 403, so remaining Zero Trust capacity requires owner verification before Access setup. Stop on any payment or upgrade prompt.

References include [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) and [Access plans](https://www.cloudflare.com/plans/zero-trust-services/).

## Subsequent verification

The owner approved the shared 15-minute policy override on the six-hour preview application. The [protected deployment](PREVIEW_SECURITY_REPORT.md#protected-deployment) passed anonymous verification. Develop build isolation was verified. Outstanding production issues include historical credential and admin/session remediation, held-back media removal, effective Access coverage, deployment artifact mismatch, main protection, recovery, rights and release sign-off.

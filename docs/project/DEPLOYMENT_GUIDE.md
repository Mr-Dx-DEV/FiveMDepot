# Deployment Guide

Day-to-day deployment for FiveMDepot. The one-time switch from the old static build is in
[DEPLOYMENT_MIGRATION](DEPLOYMENT_MIGRATION.md). Current state: [INFRASTRUCTURE_STATUS](INFRASTRUCTURE_STATUS.md).

Last updated: 2026-12-13

**HOLD PRODUCTION RELEASES.** Read the [current remediation matrix](SECURITY_REMEDIATION_REPORT.md),
[Git workflow](GIT_WORKFLOW.md) and [recovery plan](ROLLBACK_PLAN.md) before a release.

## 1. Who deploys what

| Target | How | Who |
|---|---|---|
| Local | `npm run dev` → <http://localhost:8787> | anyone |
| Preview Worker `fivemdepot-preview` (workers.dev) | `npm run deploy:preview` | agent, only when the task asks and the owner approved; owner |
| Production `fivemdepot` (fivemdepot.com) | Workers Builds on merge to `main` | owner-approved merges only. **No agent deploys production** |

There is deliberately no production deploy script. Assume any update to `main` can deploy.
Only the owner may merge an approved release PR from `develop`. Confirm actual dashboard triggers.

## 2. Workers Builds settings (target)

| Setting | Value |
|---|---|
| Production branch | `main` |
| Build command | `npm ci && npm run build` |
| Deploy command | `npx wrangler deploy` |
| Root directory | repository root |
| Preview (non-production) builds | off for now; later `npm ci && npm run build:preview` + `npx wrangler preview` |
| Node version | from `.node-version` (22) |

Live assets differ from the allowlist. Confirm the actual command and inspect the build log
(MANUAL_SETUP 15a). The [Wrangler custom build](https://developers.cloudflare.com/workers/wrangler/custom-builds/)
verifies the complete artifact against the checkout and SHA-256 manifest. It stops packaging
on failure. The dashboard must still run the build. Never override the asset directory or
disable verification. Build again when changing environments.

## 3. Owner checks before every merge to `main`

The last command below is reserved for the owner. Agents use section 4.

```
npm ci
npm run check
npm run deploy:dry-run
```

Check the dry run lists only the expected bindings. Any D1/R2 binding in the production list must
have a real ID (see CLOUDFLARE_SETUP §2), otherwise Wrangler would create a resource on deploy.

## 4. Isolated verification

An approved hosted preview is required before release. Without upload, run the following
as separate lines in CMD or PowerShell. Stop on any error.

```
npm run build:preview
npm run verify:assets
npx --no-install wrangler deploy --dry-run --env preview
```

The following command makes a remote change and requires explicit approval.

```
npm run deploy:preview           # build:preview (adds noindex) + wrangler deploy --env preview
```

Creates/updates the separate free `fivemdepot-preview` Worker on workers.dev. It never touches the
production Worker, DNS or custom domain. Do not use `wrangler versions upload` for previews: version
URLs run with production bindings.

## 5. Database migrations

- Local: `npm run db:migrate:local`. Check for unexpected dependencies and invalid rows before
  0002 per [ROLLBACK_PLAN](ROLLBACK_PLAN.md). Follow with `npm run db:migrations:list:local`.
  No remote D1 or R2 resource is required now.
- Preview/dev database (after it exists): `npx wrangler d1 migrations apply fivemdepot-dev --remote --env preview` (owner-approved).
- Production database: applied by the owner during the release that needs it, after the same
  migration has run on the dev database. Never reset or delete a production database. D1 Time
  Travel allows point-in-time restore: `npx wrangler d1 time-travel info fivemdepot-db`.
- A migration is never edited after it ran anywhere.

## 6. Contain media and verify each release

1. Owner records the current deployment ID, domains, enabled aliases, settings and cache rules.
   Keep sensitive configuration private. With approval, contain affected paths at the edge or
   use an approved maintenance response while preparing the corrected release. Check public
   GitHub copies separately. Never republish an old bundle with uncleared files.
2. Verify the exact commit and reviewed file list. Require both build verification messages
   in hosted logs. Test a restricted preview with synthetic data and no production secrets.
   Verify denial before and after Access using the intended user roles. Never disable Access.
3. After explicit owner release, check version and hostname mappings. Purge affected cached
   URLs if necessary and recheck every enabled host. Repeat the following checks on preview
   and live, comparing authorized responses behind Access.

| Request | Required result |
|---|---|
| `/`, `/pricing`, `/admin/`, `/admin/app.js` | 200, nosniff, expected framing and referrer headers. Admin shell noindex. Verify assets load. |
| `/dashboard?tab=orders`, `/dashboard/` | 302 to `/dashboard/buyer` preserving query, then 200 with noindex |
| `/api/health`, unknown API, POST health | Environment and version match, JSON 404, 405 with Allow respectively. Check POST locally or on approved preview only. |
| Legacy `/api/store.php`, `/api/v1.php` | During migration only, generic JSON 503, no-store and no session issued. A working catalogue and login remain release requirements for sales. |
| Held-back images, SQL, PHP source, environment files, uploads, Worker code and unknown pages | 404 or denied by Access. Check the two exact WebP paths from the audit, not only directories. |

Review logs for errors and sensitive data. If any critical check fails, stop the release and
follow the recovery plan. Test CSP compatibility and confirm HTTPS host scope before HSTS.

## 7. Rollback

The owner selects a verified recovery version as described in
[ROLLBACK_PLAN](ROLLBACK_PLAN.md). The previous deployment may
serve excluded media. Rollback leaves D1 migrations in place. Add columns or tables first and
defer removals until the recovery version is compatible.

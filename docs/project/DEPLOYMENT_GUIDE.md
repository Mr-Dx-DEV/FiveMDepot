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
| Preview Worker `fivemdepot-preview` (unrouted initially) | `npm run deploy:preview` | agent, only when the task asks and the owner approved; owner |
| Production `fivemdepot` (fivemdepot.com) | Automatic builds manually disabled per owner | owner-approved merges only. **No agent deploys production** |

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

Automatic production builds are disabled per owner. Do not enable them. Confirm non-production branch filters and any additional triggers before Git publication. Live assets still differ from the allowlist. Inspect the last deployed commit and build log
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

### Protected named preview

The [named preview](https://fivemdepot-preview.taneon88.workers.dev/) is active behind owner-only Access. The [first activation](PREVIEW_SECURITY_REPORT.md#activation-and-containment) was rolled back. The next deployment passed all anonymous checks. Only workers.dev is enabled. Keep version URLs off, routes empty and DB bound to fivemdepot-dev. Do not repeat provisioning. For authorized updates start at step 4.

**Historical steps 1–3.** These describe initial provisioning with both flags off. The current configuration enables the protected standard hostname.

1. Confirm the intended Worker name is still unused. Use a clean verified checkout.
   Check that no existing secrets, remote bindings, connected service or custom routes are
   attached. Use only the reviewed static manifest. Exclude private data, live checkout
   and payment webhooks. Confirm Zero Trust, Access seats and Worker usage fit free limits.
   If a payment method or upgrade is required, stop.
2. **Only after explicit preview creation approval**, run the following from the repo root.
   It rebuilds with global noindex and deploys the separate Worker without a public endpoint.

   ```
   npm run deploy:preview
   ```

3. Verify in Workers & Pages → `fivemdepot-preview` → Settings → Domains & Routes that no
   route or version URL is enabled. Inspect bindings and secret names only. If a public
   endpoint appears, stop and request owner containment before further work.
4. Verify the [effective Access policy](PREVIEW_SECURITY_REPORT.md) on this exact Worker. The owner-only policy is shared with production. The preview application shows six hours and the saved policy overrides it to 15 minutes with owner approval. Confirm hostname precedence, production Access continuity and build isolation before activation. The [latest production evidence](SECURITY_AUDIT.md#production-access-recheck) includes the saved rule and anonymous challenges. Preserve it. Stop if evidence is missing or conflicting.
5. After verification, reconfirm the exact HTTPS workers.dev origin. Verify `env.preview.vars.SITE_ORIGIN` and `env.preview.workers_dev` (true). Keep `preview_urls` false and `routes` empty. Leave production untouched. Regenerate bindings, run the following checks and review the dry run
   before the final command. Stop on any unexpected name, resource, secret or route.

   ```
   npm run cf-typegen
   npm run check
   npm run build:preview
   npm run verify:assets
   npx --no-install wrangler deploy --dry-run --env preview
   npm run deploy:preview
   ```

6. Immediately run the full [anonymous matrix](PREVIEW_SECURITY_REPORT.md), including `/`,
   `/api/health`, `/admin/`, `/dashboard` and a static script. All must challenge or deny
   before any content. A non-allowed identity must be denied. Only the authorized session
   should see the section 6 results, with preview health, noindex and held-back media 404.
   Do not treat a login page returning 200 after redirects as a passed health check.
   If any unauthorized request serves content, keep the release hold and immediately disable only the preview workers.dev endpoint while preserving Access. Record results before signing off PLT-1/4/5/6.

References include [Access for one Worker](https://developers.cloudflare.com/workers/configuration/cloudflare-access/),
[workers.dev settings](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) and
[version URL isolation limits](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/).

## 5. Database migrations

- Local: `npm run db:migrate:local`. Check for unexpected dependencies and invalid rows before
  0002 per [ROLLBACK_PLAN](ROLLBACK_PLAN.md). Follow with `npm run db:migrations:list:local`.
  Local checks do not use remote resources.
- [Preview D1](PREVIEW_DATABASE_REPORT.md) has migrations 0001–0003. No further writes approved.
  For a future approved migration, verify the account, name, UUID and preview binding first.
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

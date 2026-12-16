# AGENTS.md: Shared Instructions for All Coding Agents

These rules apply to every coding agent working in this repository (Claude Code, Codex, Cursor,
Copilot, and others). Tool-specific notes live in their own files (e.g. `CLAUDE.md`). Where they
conflict, **this file wins** unless the owner says otherwise.

## 1. Project

FiveMDepot (https://fivemdepot.com) is a FiveM digital-products and services platform, later moving
under the parent company Kwelq. It is being migrated from a **legacy PHP/MariaDB/Apache** site to
**Cloudflare Workers (TypeScript, Hono, D1, R2)**, with **Tebex Headless** for FiveM product
payments.

Read these before starting any task:
- `docs/project/MASTER_PLAN.md`: architecture, decisions, phases
- `docs/project/MIGRATION_PLAN.md`: how to migrate, parity checklist
- `docs/project/TASK_TRACKER.md`: what is next; update it as you work
- `docs/project/SECURITY_AUDIT.md`: known risks you must not reintroduce

## 2. Hard rules

1. **Never deploy to production** and never run `wrangler deploy` against the production
   environment. Preview deployments only, and only when the task asks for one.
2. **Never push to `main`** or force-push any shared branch. Work on `develop` by default after
   it is created with owner approval. Use temporary `feat/*` branches only when needed.
   Treat every merge to `main` as a production release.
3. **Never commit, print or transmit secrets** (API keys, tokens, passwords, webhook secrets, DB
   dumps). Secrets live in Worker secrets or a git-ignored `.dev.vars`. If you find a secret, report
   its location, never its value.
4. **Do not delete or modify the legacy PHP implementation** (`api/`, `core/`, `*.php`, `migrations/`,
   `database.sql`, `.htaccess`) unless the task explicitly says so and the owner approved it. It is
   the behavioural reference.
5. **Do not add paid services or paid plan features** without written owner approval.
6. **Do not claim work is done unless it is verified.** Run the tests and typecheck, and check on
   preview where relevant. If something was skipped, say so.
7. **Do not assume access to third-party accounts** (Cloudflare, Tebex, Google, Discord, email,
   GitHub settings). Ask the owner, and add the step to `docs/project/MANUAL_SETUP.md`.
8. **Compliance:** never build anything that bypasses Cfx.re, Rockstar/Take-Two or Tebex
   monetization rules. FiveM products are sold through Tebex. Never add a feature that sells,
   unlocks or delivers FiveM content through another payment provider. Never publish or ship a
   product without a recorded licence/provenance.
9. **Privacy:** do not read or send unrelated personal files. Do not put the owner's personal data
   into code, logs, commits or requests to external services.
10. Use official documentation (Cloudflare developers docs, Tebex docs, Hono docs) for platform
    behaviour and limits, and cite the page in PRs when a design depends on it.

## 3. Workflow

1. Pick the next unchecked item in `TASK_TRACKER.md` that belongs to the current approved phase.
2. Follow [GIT_WORKFLOW](docs/project/GIT_WORKFLOW.md). Preserve existing edits and stay on
   the current branch during initial remediation. Never create a branch automatically.
3. Commit only on owner request. Keep changes reviewable and tested. Get approval before
   publishing a branch, opening a PR, merging, deleting branches or changing remote settings.
4. Update `TASK_TRACKER.md` and relevant parity IDs with the work.
5. Optional feature PRs target `develop`. Release PRs go from `develop` to `main` with verification,
   parity IDs, manual steps, known risks and a verified rollback target. Only the owner releases.
6. Stop at phase boundaries and wait for owner approval.

## 4. Code standards (new Worker code)

- TypeScript `strict`. No `any` unless justified in a comment.
- Hono for routing. One router module per domain under `worker/src/routes/`. Domain logic in
  `worker/src/domain/` (pure, unit-tested). Platform helpers in `worker/src/lib/`.
- Validate every request body and query with a schema (Zod). Return the standard envelope:
  `{ data, meta? }` on success, `{ error: { code, message, fields? } }` on failure. Never leak stack
  traces or SQL errors.
- D1: always use prepared statements with `.bind()`. Never build SQL from user input. Chunk `IN`
  lists (100-parameter limit). Use `db.batch()` for atomic multi-statement writes. Store money as
  integer cents and times as ISO-8601 UTC.
- Schema changes only through `wrangler d1 migrations` files (`worker/migrations/NNNN_name.sql`).
  Never edit an applied migration.
- D1/R2/KV bindings in `wrangler.jsonc`: never add one without its real resource ID/name to a
  deployable environment (top level, `preview`, `previews`). Wrangler 4 auto-creates missing
  resources on deploy, and `main` auto-deploys. Local-only bindings go in `env.development`.
  Never invent IDs. See `docs/project/CLOUDFLARE_SETUP.md`.
- Auth: hashed session tokens, `__Host-` cookies, CSRF header + Origin check on every non-GET, role
  checks in middleware, an audit log entry for every admin write.
- Webhooks: verify the signature on the raw body, check the source IP where the provider documents
  one, make them idempotent, and commit the event only after processing succeeds.
- Files: private R2 objects. Downloads only via entitlement-checked, short-lived signed URLs.
- HTML: escape all interpolated output in SSR. Rich text goes through the allowlist sanitiser.
- Frontend: keep the existing vanilla JS style (IIFE modules, `esc()`/`h()` escaping). Do not add a
  framework or a build step to the storefront without owner approval (see the MASTER_PLAN Vite
  decision).
- Keep URLs stable. Any URL change needs a 301 in the redirect map (MIGRATION_PLAN §5).

## 5. Testing

- Vitest with `@cloudflare/vitest-plugin` (the successor of `@cloudflare/vitest-pool-workers`) for
  Worker code, configured in `vitest.config.ts` with two projects:
  - `workers` (`worker/test/workers/`): unit and Worker integration tests inside workerd, using the
    local-only `development` environment from `wrangler.jsonc`. Later: local D1/R2 via Miniflare.
  - `node` (`worker/test/node/`): build-artifact checks (allowlist, secret scan, manifest) and
    end-to-end tests of the Worker plus static assets through wrangler's `unstable_startWorker`.
- Required before every PR: `npm run typecheck`, `npm run lint`, `npm test` (or `npm run check`).
- Security-relevant changes need tests for the failure paths (unauthenticated, wrong role, bad
  CSRF, bad signature, replayed webhook).
- Each new public file needs review in `scripts/asset-policy.mjs` **and** its tests.
  Keep the Wrangler verification command enabled. Build before verifying or bundling.
  Never widen the allowlist to the repository root.

## 6. Commands

Node >= 22.19.0 (Wrangler 4 requirement; `.node-version` = 22).

```
npm ci                 # install exactly what package-lock.json records
npm run build          # dist/public from the allowlist + verification (fails on any leak)
npm run dev            # build, then wrangler dev --env development (local only, http://localhost:8787)
npm run typecheck      # tsc for the Worker and for Node-side scripts/tests
npm run lint
npm test               # build, then all Vitest projects
npm run check          # typecheck + lint + test
npm run cf-typegen     # regenerate worker/worker-configuration.d.ts after editing wrangler.jsonc
npm run db:migrate:local          # apply worker/migrations to the local D1 (fivemdepot-dev)
npm run db:migrations:list:local  # applied / pending local migrations
npm run db:seed:local             # synthetic development catalogue into the local D1 (never remote)
npm run deploy:dry-run # production config dry run (no upload); agents use --env preview instead
npm run deploy:preview # preview Worker only, and only when the task asks for a preview
```

Development platform: Windows 11 with PowerShell or CMD (no WSL required). Scripts must work in
both; use Node scripts rather than shell-specific syntax in `package.json`.

Cloudflare access: the owner's Wrangler OAuth login works on this machine. Read-only commands
(`whoami`, `d1 list`, `r2 bucket list`, `deployments list`, `versions list|view`, `secret list`)
are allowed when a task asks for an audit. Creating, changing or deleting any remote resource,
secret, route, domain, build setting or deployment needs the owner's approval in the session.
Resource names: D1 `fivemdepot-dev` (dev/preview) and `fivemdepot-db` (production); R2
`fivemdepot-private`, `fivemdepot-public`, `fivemdepot-backups` (Phase 6). Never run remote D1
migrations against `fivemdepot-db`.

There is deliberately **no** production deploy script. Production deploys are done by the owner, or
by Cloudflare Workers Builds after an owner-approved merge (see `docs/project/DEPLOYMENT_MIGRATION.md`).

## 7. Repository map

- Legacy (reference, do not modify): `*.html` pages, `js/`, `css/`, `images/`, `admin/`,
  `dashboard/`, `api/`, `core/`, `migrations/`, `database.sql`, `.htaccess`, `legal.php`,
  `sitemap.php`, `404.php`, `config*.php`.
  The HTML/JS/CSS/images are **also the live static assets** and may be edited for the migration
  when a task requires it.
- New platform (Phase 2): `worker/src/` (Hono app: `app.ts`, `routes/`, `lib/`), `worker/migrations/`
  (D1), `worker/test/`,
  `scripts/` (static build + verification), `wrangler.jsonc`, `package.json`, `tsconfig*.json`,
  `vitest.config.ts`, `eslint.config.mjs`. Build output `dist/` is generated and git-ignored.
- Project docs: `docs/project/`.

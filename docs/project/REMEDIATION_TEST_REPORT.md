# Remediation test report

13 December 2026 · Windows 11 x64 · native PowerShell 5.1 and npm scripts · local feature
worktree based on `5427eab`. No WSL, hosted CI, live preview or deployment.

**Test Files 9 passed (9)** · **Tests 82 passed (82)**

The 61-test baseline spanned both Vitest projects. All 61 cases were retained and 21 added.
One existing logging assertion now requires a stable error code instead of the raw exception.

## T1 · Install, dependencies and CI

- `npm ci --offline --no-audit --no-fund` clean-installed 208 packages from the lock and cached
  tarballs. `npm ls --all` exited 0. Node 26.13.0, npm 11.20.0, Wrangler 4.173.1.
- npm warned about deprecated node-domexception and unapproved esbuild and workerd install
  scripts. No approvals changed. Both runtimes worked. Separate online `npm audit --json`
  returned zero reported vulnerabilities in every severity category.
- Verified the checkout v7.0.1 and setup-node v7.2.0 release commits through GitHub. The
  11-step workflow parsed with read-only contents and both target branches. The default
  YAML parsers were unavailable. A cached YAML 2.9.0 parser ran in ignored scratch space
  after permission to use npm's cache. No project dependency was added.
- The exact Node 22 hosted image, Actions permissions and status enforcement need a real PR.

## T2 · Build and test commands

| Command | Result |
|---|---|
| `npm run check` | Both strict TypeScript projects, ESLint, normal build and Vitest exited 0 |
| `npm run test:unit` | 6 Worker files, 57 passed |
| `npm run test:integration` | 3 Node files, 25 passed |
| `npm run cf-typegen` and `npm run cf-typegen -- --check` | Regenerated after Wrangler edits, then verified current |
| `npm run build`, `npm run build:preview` | 75 files, 2.02 MiB each. Restored normal output after preview checks |
| `npm run verify:assets` | Both packages matched inventory, source bytes, generated controls, manifest sizes and hashes |

**Failures encountered.** The initial expanded suite produced 15 failures in 81 tests. Six
covered containment, five covered D1, two covered API behavior and two covered routing.
After the first fixes 79 passed. Two logging tests found the generic middleware wildcard
instead of the matched route. Selecting the registered specific template fixed them. One
further regression test demonstrated that a manifest-free artifact passed the original CLI
verification. It now rejects missing, altered and stale artifacts. No failing cases were skipped.

## T3 · Packaging and denial checks

- Created an unapproved HTML fixture only in generated preview output. The preview dry run
  failed in the new Wrangler build command and named the fixture. Rebuilt using the normal
  preview script and verified that `npx --no-install wrangler deploy --dry-run --env preview`
  packaged successfully without upload. Wrangler counted 83 directory entries and reported
  825.82 KiB, 135.08 KiB gzip. The preview package had ASSETS, CF_VERSION_METADATA and
  three preview variables. No D1, R2 or production secret binding was present.
- Tests rejected arbitrary pages, extra scripts and media, linked directories, unsafe output
  overrides and synthetic secret assignments. Missing and stale manifests and modified
  redirect files failed. All 93 tracked paths under product/article media were absent from
  the local manifest. Only two were sampled remotely.
- The production dry run is reserved for the owner. No production command was run.

## T4 · Routing and logging

| Request | Local result |
|---|---|
| `/`, `/pricing`, `/admin/`, `/admin/app.js` | 200. Static headers and cache tests passed |
| `/dashboard` and `/dashboard/` with buyer tab query | 302 preserving query, buyer shell 200 and noindex |
| `/api/health` | GET and HEAD 200, POST 405 with Allow. Environment matched local development or preview |
| `/api` and unknown v2 path, including navigation | JSON 404 and no-store |
| Legacy catalogue, auth and webhook requests | Generic 503. No success payload or authenticated session |
| Private paths, held-back WebP files, SQL, config, source, uploads, CI files and unknown pages | 404 |

The Worker tests exercised redaction, route templates, malicious request IDs, generic errors,
body limits and validation. Local preview workerd smoke checked eight GETs with no persistence.
Wrangler fell back to placeholder Request.cf metadata because networking was sandboxed. No
Access, trusted client IP, session, CSRF, merchant, role or real payment flow was proven.

## T5 · D1 constraints and migrations

- Before applying locally, verified all three application tables were empty and no unexpected
  indexes, triggers or views appeared. `npm run db:migrate:local` applied 0002 in 17 commands.
  `npm run db:migrations:list:local` then reported no pending migrations. Both ledger entries
  and all four secondary indexes were present. Foreign-key check returned zero violations.
- On a fresh isolated `--persist-to` state, 0001 ran 8 commands and 0002 ran 17. A second
  apply did nothing. No remote SQL was issued.
- The workerd tests reject NULL and duplicate keys on each table, invalid JSON, actor types,
  provider, event status, duplicate provider/event, short and nonhex hashes and fractional
  attempts. The 0001 upgrade fixture used one row per table and compared all columns and
  index definitions across migration and replay. Invalid source data aborted the batch,
  preserving originals and leaving the migration unrecorded. Corrected synthetic data passed.
- There is no users table or other declared parent relationship among these independent tables.
  A test-only child referencing the actual settings key demonstrated orphan rejection and
  restricted parent deletion. The future users schema must define and test real references
  before importing identities. No artificial production relationship was added.

## T6 · Local recovery rehearsal

Backed up the isolated synthetic local SQLite file with the Node SQLite backup API, restored
to a different file and opened it read-only. Integrity was OK, foreign-key violations zero,
both migration records present and the synthetic setting matched. The failed-upgrade test
also proved transaction rollback. No production restore, Worker rollback, R2 recovery,
Time Travel or hosted recovery timing is implied. See [ROLLBACK_PLAN](ROLLBACK_PLAN.md).

## T7 · Read-only remote evidence

Wrangler OAuth succeeded. Deployment and version lists each returned four entries.
Active `06d22f52` at 100% matched the apex health ID, compatibility date 2026-12-08, assets,
version metadata and three plain variables. Production secret count zero. Remote D1 count zero.
Preview Worker lookup returned 10007. R2 returned 10042, disabled. The installed CLI exposed
no dashboard inventory for custom domains, Access applications or actual Builds commands.
Verify these separately with the owner.

HTTPS checks again showed 200 at the apex, pricing and health, 503 on the storefront API,
404 on dashboard and buyer, and 307 from the admin directory to bare admin (200).
The two exact [audit samples](CLOUDFLARE_AUDIT_REPORT.md) still returned 200 image/webp.
Public pages lacked the expected static security headers. No Access login appeared on sampled
paths. These observations cannot prove a specific dashboard command or full policy coverage.

GitHub reported a public repository, enabled scanning and push protection, `main` unprotected,
checks off, no effective rules and two branches including the current feature. No remote write.

## T8 · Credential review

Scanned project text and reachable Git patch history (72 commits at review) for configuration
assignments, provider patterns, credential-bearing URLs, private keys, password hashes and
seed markers. Diagnostics were limited to locations, classes and counts. This is heuristic
coverage of local history. No credentials were exercised, printed or sent for verification.

- Confirmed a nonempty DB password literal in historical `config.php` including `3936662:13`
  and `7ae985e:23`. Current fallback is empty. The earlier security audit reports two values.
  The targeted recheck independently confirmed one distinct nonempty literal in those revisions.
  Treat all old values and reuse as compromised.
- Historical `cdadfe1` includes a Google Maps browser-key pattern in `index.html:1` and a
  webcard bundle. Its ownership and restrictions are unknown. Historical deployment notes
  including `26a2fce:PLESK-DEPLOY.md:62–64` need owner review for obsolete connection and
  authentication settings. Historical payment examples showed placeholder markers.
- Removed the approved seed block around original `database.sql:290–295`. Confirmed surrounding
  SQL unchanged and no shared insert, default password marker or password hash remains.
  Git ignore tests covered local overrides, dumps, keys, backups and private uploads.
- [Manual rotation and revocation](MANUAL_SETUP.md#i-credential-containment-checklist-owner-only)
  remain necessary. Git history, previously cloned files and existing databases are unchanged.

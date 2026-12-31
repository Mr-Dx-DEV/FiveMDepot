# KM04.1 • Independent K10 re-verification assignment

Begin only when separately appointed by the owner. Use a fresh reviewer session, independently administered Windows environment and read-only original material. Disclose any common personnel, host, tool cache or provenance. Mark the result preliminary if independence is absent. Never use historical secrets, operator profiles or customer information. No live lookups, account actions, payments, deployment, Git writes, edits to the candidate or KM05 activity. Maintain MP34B HOLD.

## First establish custody

1. Obtain the approved source inventory, review ZIP SHA-256 and cache origin through a separate authenticated channel. Require a trusted endorsement covering the uncommitted candidate tree as well as the baseline revision. The supplied checksum and SHA256.json alone prove no authorship. If absent, record finding 06 as blocked. Inspect the ZIP directory for unsafe paths, duplicate or case-colliding names, links and unexpected types before extraction. Verify every member except SHA256.json against that map, including extra-file detection. Check all input hashes against tools/approved.json. Compare the independently obtained hash of each tool with evidence/identity.json.
2. Use a fresh restricted directory, isolated user profile, Windows x64, Node 22.24.0, offline npm and an independently supplied integrity-checked npm cache. No developer tokens, shared network drives or inherited CLI profiles. Disable outbound network at the runner boundary. Keep loopback available. Ensure Chrome and Edge can write a disposable native profile. Keep USERPROFILE valid. Do not replace the browser profile with an empty Unix HOME. Keep local temp, AppData, Wrangler state and logs disposable.
3. For the sanitized repeat, extract to an empty folder. From its root use the following PowerShell commands, stopping on any nonzero exit. The packet uses a script-free dependency manifest and the original lock. LOCAL_CACHE must point to an approved Windows cache root, containing _cacache. No downloads or package lifecycle scripts.

```powershell
$env:CI = "true"
$env:WRANGLER_SEND_METRICS = "false"
$env:CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = "false"
$env:npm_config_offline = "true"
npm.cmd ci --offline --ignore-scripts --no-audit --no-fund --cache "$env:LOCAL_CACHE"
node tools/double.mjs input input rebuild
node tools/check.mjs . rebuild
node tools/verify-routes.mjs rebuild/a input routes.json
node tools/dry-run.mjs rebuild/a dry
node tools/wrangler-local.mjs rebuild/a input static
```

Compare both 402-file trees with evidence/packages.json using an independent SHA-256 implementation. Verify all six manifests, unchanged projected assets, LF and CRLF parity, tamper rejection and rollback. Check 127 public routes, all aliases, protected denials, middleware and actual bound asset paths. Compare the six dry runs and the local Wrangler results. The offline Request.cf warning is expected. Retain every warning. The short synthetic issuer and identity services in the tests confer no live access.

## Source-level repeat in separate copies

The sanitized packet contains the approved rendered export. It cannot reconstruct privileged source, browser fixtures or operator state. Request read-only supervised access to the matching source and restricted development fixtures. Verify KM02H acceptance.json, KM03 preserved material, all supplemental hashes and tool dependencies. Require a copy of the earlier KM04 deliverables and lab helpers in the expected sibling K10-lab-20261219. Use a distinct empty private sibling of FiveMDepot. From the source root run `python -B ops/km041/intake.py <sibling>/baseline.json`, then `python -B ops/km041/lab.py <sibling>` after reviewing the inputs. Verify every staged file. The locally staged dependency set supports source tests. Repeat the clean install separately with the cache verification script and compare versions. Keep the synthetic Git HEAD, refs, objects and ignore files for ignore-rule tests. There must be no real Git history in the lab. Confirm offline GitHub catalogue/cache fixtures, owner decisions, no test owner keys carried over, KM02H runtime and browser helpers, pinned Node, Miniflare, LinkeDOM, Playwright, axe and approved local FFmpeg and ffprobe. Set KQ_TRANSCODE and KQ_PROBE to absolute decoder paths. Set NODE_OPTIONS to require the inspected sibling offline.cjs guard in addition to OS isolation.

In the sibling source directory run the following commands using the staged Node on PATH. For the application tests use the explicit test list below. Keep QA ports 18832–18834 and 18840–18841 free. Never point a test at operator ports.

```powershell
npm.cmd run check
npm.cmd run check-js-syntax
node scripts/verify-assets.mjs dist/public
node scripts/test-identity.mjs
node scripts/test-commerce.mjs
node --test apps/feedback.test.mjs apps/hosts.test.mjs apps/providers.test.mjs apps/test.mjs ops/kwelq/prepare.test.mjs storefront-local/scripts/test.mjs kwelq-admin/admin.test.mjs kwelq-assist/test.mjs kwelq-classic/classic.test.mjs kwelq-community/community.test.mjs kwelq-compose/test.mjs kwelq-dance/motion.test.mjs kwelq-final/final.test.mjs kwelq-integrate/test.mjs kwelq-selection/selection.test.mjs
node ops/refresh/capture.mjs baseline
node ops/refresh/capture.mjs repeat
node ops/km041/double.mjs .wrangler/km03-refresh/baseline/input .wrangler/km03-refresh/repeat/input builds
node ops/km041/verify-routes.mjs builds/a .wrangler/km03-refresh/baseline/input results.json
Copy-Item -Recurse builds/a .wrangler/km03-refresh/eval/a
node .wrangler/km03-refresh/browser.cjs eval/a
node ops/km041/compose.mjs
node ops/km041/qa.mjs workflow verify control-center roles security boundaries hide special kinds ux accessibility lockdown
node ops/km041/rehearsal.mjs
node ops/km041/profile.mjs
```

Run `python -B source/ops/km041/reconcile.py` from the sibling. Recheck inventory screens independently. Verify workflow immediately before verify with a restart and shared fixture. All other suites require fresh profiles. The runner passes --qa and --simulate-failure on QA processes only. Inspect each status and log even when a wrapper returns zero. Use separate Vitest runs of worker/test/workers/identity-review.test.ts, account-lifecycle-seals.test.ts and account-seals-upgrade-lifecycle.test.ts. Require the 1/5/1 deferred rejection pattern and unchanged rows. Check commerce-operations.test.ts for byte comparison. Fail on extra diagnostics or unexpected successful writes. Inspect the clean restore before testing corruption. To check full rendered layout, start only the fresh lab runtime with `node .wrangler/km041/runtime/server.mjs` in a separate console and create the sibling delivery directory for `node ops/km041/managed.mjs`. No previous operator data is necessary.

Return a separate signed or clearly preliminary register for IDs 01–20. Reassess all original acceptance criteria and the A–L release matrix. Separate repeatable engineering from issuer, rights, environment and owner authorization. Report failed first attempts, shared trust roots and missing fixtures. Stop after the independent report.

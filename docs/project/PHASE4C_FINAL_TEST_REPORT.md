# Phase 4C independent local test report

14 December 2026 | Windows, Node 26.13.0, local workerd and Miniflare, synthetic data only

| Verification | Observed result |
|---|---|
| Before corrections | npm test passed 283 tests in 23 files. The 238 checkpoint is historical. No benchmark repeated. |
| Final npm run check | Worker and Node TypeScript, ESLint, build and Vitest passed |
| Added coverage | 16 identity-review cases, one identity-upgrade case and nine repeated catalogue constraints on the latest schema |
| Assets | Production configuration build and preview build each verified 74 files, allowlist, forbidden types, scan, source and manifest. Generated binding check passed. |
| Preview bundle | Wrangler deploy --dry-run --env preview exited locally at 889.11 KiB, 153.21 KiB gzip. No upload. |
| CLI local scratch | Fresh 0001–0005, then no migrations to apply. 43 triggers, foreign_key_check empty, quick_check ok. No developer database used. |
| Upgrade | Populated 0003 fixtures, eight platform/catalogue tables unchanged, 0004 conflict rollback, invalid 0004 data rejected by 0005 preflight, clean replay |
| Races | One signup winner among eight, one rotation among two, five of twenty fixed reservations, two of twelve cross-action global attempts, one of eight paired attempts after capacity returned |
| Failures | Missed dependent write, duplicate grants, late audit failure, wrong bearer, stale proof, expired deadline, conflicting identity, unavailable counters and cleanup replay denied |
| Isolation | Development-only opt-in with all switches false. No identity routes or cookies. Worker sources checked for logging and ownership replacement. No real credentials used in tests. |

```text
Test Files  25 passed (25)
     Tests  309 passed (309)
verify-assets: OK (74 files, allowlist + secret scan + source + manifest passed)
--dry-run: exiting now.
```

The direct unsealed claim test independently reproduces a workerd internal error diagnostic (broken.inputGateBroken) at deferred constraint failure. The request rejects, a fresh read confirms the proof stayed unused and subsequent tests pass. The diagnostic contains an opaque runtime reference. Do not depend on its text or infer hosted recovery. Recheck rejection, rollback, next request health and logging on separately authorized preview D1 before exposure.

The original 0003 and 0004 boundary assertions remain. The combined upgrade and repeated catalogue checks protect the final schema. Local interleavings do not measure distributed latency or true hosted contention. No browser, hosted D1, provider, live signup, email, role, recovery, restore, production or CPU capacity result is claimed.

# Phase 4C test report | 14 December 2026

**`npm run check` passed: 23 test files, 283 tests (238 baseline + 45 new), both TypeScript projects, ESLint, 74-file allowlist build and verification.** Local only, on `develop` with uncommitted working edits. Windows 11, Node 26.13.0, Wrangler 4.173.1, Vitest 5.1.2 with `@cloudflare/vitest-plugin` 1.11.3 (local workerd and Miniflare D1). No CI run, no hosted test, no remote D1.

```
build-assets: 74 files (2.01 MiB) → dist/public [env=production]
build-assets: verification passed (allowlist, forbidden types, secret scan, size limits)
 Test Files  23 passed (23)
      Tests  283 passed (283)
```

## New tests (45)

| File | Tests | Covers |
|---|---|---|
| `identity-schema.test.ts` | 10 | Atomic failure of 0004 on a conflicting object with 0001–0003 data intact; upgrade of a populated 0003 database with catalogue preserved; replay no-op; 7 tables, 19 triggers; `foreign_key_check` empty; `quick_check` ok; query plans use guard and purge indexes; users, identities, sessions and tokens constraints and triggers; ledgers append-only |
| `identity-atomic.test.ts` | 10 | Zero-row guard abort (incl. unconditional audit row rolled back); late-effect failure rolls back a won claim; eight-way consumption race gives one account, one operation and one audit row; operation replay rejected and R10 reconciliation bound to actor and kind; expired (equality), superseded, wrong-browser, wrong-purpose and malformed proofs denied; no raw tokens in D1; R1 proof binding by operation, instant, address and user (including replay of a spent operation id); attacker pre-signup of an existing address leaves it untouched; concurrent onboarding→active rotation gives one successor; status change and security-version bump revoke sessions and supersede proofs |
| `identity-session.test.ts` | 11 | Token entropy, canonical encoding, digest; cookie attributes; strict cookie parsing; OD-6 idle/absolute limits with equality denial; five-minute touch, sliding idle, absolute cap, stale compare-and-set; no revival, immutable absolute expiry and state; revocation scoped by user, final, logout everywhere; logout race against a late touch; stale/expired/foreign rotation issues nothing; onboarding limits and actions; deny-by-default action matrix |
| `identity-security.test.ts` | 14 | HKDF key separation and refusal of short roots; exact Origin and host checks; context-bound CSRF tokens; 419 middleware on POST/PUT/PATCH/DELETE incl. anonymous and bodyless; rate-limit concurrent burst (exactly 5 of 20), all-or-nothing global budget, window reset, cap 0, invalid input, storage outage fails closed, IPv6 /64; email and display-name normalisation; security-event allowlist; identity modules contain no logging or REPLACE/upsert of identities; bounded retention purge; no identity endpoint reachable and identity config still off; app and routes import no identity module |

## Changed existing test

`catalogue-schema.test.ts` pinned its "upgrade to 0003" scenario to the first three migrations (`migrations.slice(0, 3)`), because it asserted the full migration list and a count of exactly three. Its assertions are unchanged; 0004's own upgrade path is covered in `identity-schema.test.ts`. No test was removed, skipped or weakened.

## Mutation check

Removing the time binding (`t.consumed_at = NEW.email_verified_at`) from the R1 triggers made the R1 replay test fail; restoring it passed. During development, three test expectations were corrected after D1 showed that a different trigger fires first (the lifetime cap) or a value was unchanged; the schema was not loosened to fit them.

## Not tested

Hosted D1, read replicas, real cookies in browsers, `__Host-` behaviour over local HTTP, provider and mail flows, CPU and latency budgets, timing uniformity, restore drill, and true parallelism beyond Miniflare's serialised D1. Concurrency tests prove one winner among interleaved batches, which matches D1's single-writer model.

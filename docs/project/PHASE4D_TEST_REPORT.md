# Phase 4D test report | 14 December 2026

**Local results. Nothing was removed, skipped or weakened.** Windows 11, Node 22, Vitest with `@cloudflare/vitest-plugin`. All data is synthetic (`example.invalid` recipients and `2001:db8::/32` or `192.0.2.0/24` addresses).

## Summary

| Check | Result |
|---|---|
| `npm run check` (typecheck worker and node, ESLint, build, all Vitest projects) | exit 0 |
| Build and asset verification | `build-assets: 74 files (2.01 MiB)`; `verification passed (allowlist, forbidden types, secret scan, size limits)` |
| Tests | `Test Files 28 passed (28)`; `Tests 365 passed (365)`. The baseline was 309 in 25 files; this adds 56 tests in 3 files |
| Migration replay (scratch local persistence, Wrangler) | 0001–0006 applied, FK check clean, 6 consent triggers present |
| Upgrade test | 0001–0005 run twice with snapshot, then 0001–0006 run twice with snapshot and FK check |
| Preview dry run `wrangler deploy --dry-run --env preview` | `Total Upload: 889.57 KiB / gzip: 153.33 KiB`, no upload; vars unchanged; the bundle has no identity router, mailer, Turnstile mock or consent code |
| `git diff --check` | clean |
| Protected files | No diff in migrations 0001–0005, `wrangler.jsonc`, `package*.json` or the legacy PHP paths |
| Secret scan of the 22 changed or new files | No secret patterns. The single external-domain test recipient was replaced with the reserved `example.com` |

A known diagnostic still appears once per run: the workerd `broken.inputGateBroken` message from the 4C direct-unsealed-claim test, documented in [PHASE4C_FINAL_TEST_REPORT](PHASE4C_FINAL_TEST_REPORT.md). It reproduces when only the 4C files run and is not caused by 4D.

## New files

| File | Tests | Coverage |
|---|---|---|
| `auth-routes.test.ts` | 38 | Session view and headers. Binding cookie. End-to-end registration. Activation without proof. Ownership and scanner binding. Enumeration parity for registration and login. Pre-hijacking. Concurrent verify, consume and complete. Replayed, expired and malformed proofs. Abandoned onboarding. Login expiry and supersession. Stranger cancel. Fixation. Safe redirects. Suspended users. Rotation. Idle and absolute expiry. Logout and logout-all isolation. Restricted permissions. CSRF and Origin matrix. Content type, size, JSON and strict schema. Turnstile failures, timeout and replay. Per-network, IPv6 /64 and mapped-IPv4 limits. Global action ceiling and boundary. Silent per-address and global mail caps. Per-account limits. Disabled features and provider routes. Environment isolation. Deployed entry point. Leakage scan. Duplicate delivery |
| `auth-consent.test.ts` | 9 | No current version gives 409. Document immutability: update, delete, replace, backdate, reorder, unknown document, bad label. Forged records refused. Rollback with stale or forged versions. Append-only records. Strict acceptance input. 0006 login predicate: no proof, another user, two sessions from one proof, sealed reuse, stale security version, onboarding from a login proof. Version change during onboarding |
| `auth-foundations.test.ts` | 9 | RFC 7636 PKCE vector. Transaction parameters and digests. Callback failures: binding, provider, state, replay, expiry, duplicates, cancellation, issuer, link session. Google claims. Discord IDs. Mock exchange failure. Never-link-by-email policy. Identity config off outside mock. Turnstile evaluation. Safe redirects |

`identity-upgrade.test.ts` changed only to add 0006; its 0001–0005 assertions are kept.

## Limits of this evidence

- The tests run under local workerd and Miniflare D1. Hosted D1, Free-plan CPU, real Turnstile, real mail, Access, a browser landing page, history and referrer behaviour are untested.
- Rate-limit thresholds in tests are test values, not OD-15 decisions.
- The OAuth code is tested only with synthetic claims; no signature verification exists.

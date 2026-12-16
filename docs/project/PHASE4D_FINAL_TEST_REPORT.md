# Phase 4D final test report | 14 December 2026

Windows, Node 26.13.0, Wrangler 4.173.1. Base develop `bf37176` signed off with 309 tests. Synthetic fixtures, injected time, mock providers and local workerd D1 only.

| Check | Independent result |
|---|---|
| Before corrections | npm run check passed 365/365 across 28 files, reproducing the [implementation baseline](PHASE4D_TEST_REPORT.md) |
| Negative regressions | Initial 16 new cases failed on the original worktree. A further delay test reproduced acceptance after expiry. Corrected all cases. Restored scanner 404 after an intermediate query-validation regression |
| Final npm run check | Worker and Node TypeScript, ESLint, build and **388/388 across 30 files** passed. Added 22 tests in auth-independent and one in auth-upgrade. Retained previous cases, adapted fixtures for required consent and tightened cross-browser expectations |
| Assets and types | Production-config local build and preview build, both explicit asset checks, allowlist, manifest and secret controls passed for 74 files. Generated bindings check passed |
| Migrations | Existing 0001–0005 unchanged against base. Fresh Wrangler development database under unique ignored local storage applied 7, replay had none pending. quick_check ok. FK checks clean |
| Upgrade and rollback | Populated catalogue preserved through 0003–0007 and replay. Populated 0004 identity refused before 0005 as designed. Valid populated 0005 session survived. Injected late schema failures in 0006 and 0007 left schema and migration ledger unchanged. No synthetic historical consents created |
| Transaction regressions | Single grant under concurrent signup and login. One completion, two distinct consent records. Missing or partial decisions, forged or stale versions, late audit failures, stale proofs, zero affected rows, wrong actor and duplicate writes deny or roll back |
| Browser and privacy contracts | Local Request and Response assertions for cookie attributes, binding and session CSRF, deadlines, no renewal on denial, scanner safety, redirects, request bytes and sensitive marker exclusion. No authenticated browser or hosted claim |
| Bundle | Local Wrangler preview dry run, 889.70 KiB raw and 153.38 KiB gzip, no upload. Metafile included 16 Worker source inputs. No identity modules, provider fixtures or capture transport. JS and source map lacked tested endpoint, cookie, synthetic recipient and consent markers. Default app rejected all eight paths in development, preview and production configurations |
| Runtime diagnostic | One inputGateBroken line before and after corrections. Running only identity-review's direct incomplete token claim test reproduced one occurrence and passed. The intentional deferred-FK rejection tests rollback. Treat only this matched negative case as expected. Investigate any other occurrence and verify hosted D1 separately |

## GitHub evidence

[Phase 4D implementation and independent corrections](https://github.com/Mr-Dx-DEV/FiveMDepot/commit/868ab903f06a1544fd16769dd69a6f26f5122847) reached develop. [Windows verification](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49190514631) passed 15/15 steps, including 388/388 tests across 30 files, 74 assets, binding checks, double local migration replay and preview bundling without upload. The checkout log matched the full commit and the same single expected negative-test diagnostic appeared. The [review](PHASE4D_INDEPENDENT_REVIEW.md#publication-isolation) records isolation.

Git diff checks passed. Scanned 47 complete files in the working tree and staged index with the asset policy plus credential, identity, URL and path checks. Reviewed public project contact addresses, public links, the main commit ID and RFC 7636 Appendix B vector. No private credentials, personal records, local storage, profiles, private benchmarks or media identified in the publication set. The scan covered this change set.

No remote migration, provider call for authentication, real email, public signup, dependency change, new benchmark, browser retry or deployment. Hosted throughput, timing parity, actual cookie enforcement, provider compatibility, unknown commit outcomes and lifecycle evidence remain outstanding.

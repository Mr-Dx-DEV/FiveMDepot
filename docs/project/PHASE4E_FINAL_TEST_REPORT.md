# Phase 4E final local test report

14 December 2026 · develop at `9334ec2` plus the local implementation and correctness changes. Windows, Node 26.13.0, npm 11.20.0. Tests ran in an isolated copy with installed dependencies, offline npm, synthetic fixtures, mock providers, capture mail and disposable local D1. No real credentials or hosted data.

| Check | Observed result |
|---|---|
| Starting point | Previous local read-only review reproduced 462/462 in 33 files. |
| Regression development | Nine new cases failed before the changes. The OAuth linking case initially stopped at stale CSRF. After refreshing the session it demonstrated a 200 instead of the expected 403. Added a tenth case for storage read failure. |
| `npm run check` | **33 passed (33) files, 472 passed (472) tests.** Worker and Node TypeScript, ESLint and build passed. One previously documented workerd `inputGateBroken` diagnostic appeared. No failures or skips. |
| 4E suites | `oauth-flow` 65, `oauth-schema` 9, `auth-recovery` 10. All 84 passed. Existing coverage retained. The policy assertion now includes the new minute window and both previous routine limits. |
| Static assets | Default and preview builds each produced 74 files. `npm run verify:assets` passed allowlist, secret scan, source and manifest checks for both. |
| Legacy migration comparison | 0001–0007 unchanged from 9334ec2. 0008 unchanged during remediation. The earlier review compared the copied 0006 session clauses. The separate 0007 activation triggers remain in place. |
| Fresh local migration and replay | Ran `npm run db:migrate:local` twice with a dedicated scratch persistence path. Eight migrations applied, then “No migrations to apply”. Eight ledger entries and zero foreign-key violations. |
| Populated upgrades | Existing `auth-upgrade`, `identity-upgrade` and `d1-upgrade` passed, including late-failure schema rollback, preserved sessions and catalogue snapshots, replay and foreign keys. No new migration. |
| Named preview packaging | After preview build, local Wrangler `--dry-run --env preview` with metadata produced 890.02 KiB, 153.46 KiB gzip. No upload. |
| Shipping entry isolation | Named preview metadata and a separate in-memory esbuild of the shared shipping entry each listed 141 inputs. No excluded identity, provider, test, migration or fixture inputs. Both JavaScript outputs lacked the checked mock, synthetic, OAuth, session and provider markers. Production configuration was not deployed or invoked through Wrangler. |

New cases cover mailbox proof timing across tabs, ambiguity surviving partial expiry, email-first signup, provider failure versus cancellation, conflicting or incomplete error responses, context and expiry checks, storage errors, OAuth session freshness, link action visibility and the shared mail ceiling.

This is local software verification only. The [remaining reviews](PHASE4E_REMEDIATION_REPORT.md#review-still-required) and [4F gates](PHASE4F_READINESS_REPORT.md) remain open.

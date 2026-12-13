# Phase 3 handoff · 13 December 2026

Local development **GO**. Assigned Phase 3 verification **PASS** locally. Phase 4 **BLOCKED**. Production **HOLD**.

Read the [independent review](PHASE3_INDEPENDENT_REVIEW.md), [test results](PHASE3_TEST_REPORT.md) and [browser evidence](PHASE3_BROWSER_TEST_REPORT.md). The [initial report](PHASE3_CATALOGUE_REPORT.md) records the earlier 209-test baseline. Local verification now covers 223 tests and real Chrome. Hosted CI requires the matching develop SHA. Hosted preview remains unverified.

## Next steps within Phase 3

1. Keep the [urgent owner containment work](MANUAL_SETUP.md#j-contain-current-exposure-first) active. No changes to production or main.
2. Follow the [isolated preview checklist](MANUAL_SETUP.md#l-isolated-catalogue-preview) after separate approvals. Verify restricted access, migration replay, catalogue routes, excluded assets, metadata, browser parity and Lighthouse on that host.
3. Complete outstanding parity and rights decisions. Track CAT-3/4/5/7/9 and PLT-1/6/7/8. Keep real imports, sales, legal identity and pricing gated. Review remaining static shells for legacy copy and contact defaults.
4. Stop before authentication. Confirm owner approval, the plan/cost decision, transactional email, Turnstile and OAuth callback choices. Review CSP before identity rollout.

## Decisions and boundaries

| Scope | Requirement |
|---|---|
| Local synthetic catalogue | Owner start instruction. No hosted D1, R2, credentials, live customer data, paid plan or production fix needed to write local tests. |
| Real data and public SEO | Resolve D7 before any real import. Confirm D9 public business identity before publishing metadata. Require per-product and media rights (C4/D5). Keep dumps outside Git and public output. |
| Hosted preview | Separate approvals for staging and Access per [deployment guide](DEPLOYMENT_GUIDE.md#4-isolated-verification). Only a data-backed preview needs an approved remote `fivemdepot-dev`, its real ID and synthetic fixtures. Never bind production. |
| Production | Urgently contain media, reconcile Access and the build log, finish credential and session remediation, protect main, verify a restricted preview, dashboard and headers, prove recovery, and obtain explicit release approval. Defer `fivemdepot-db` until a separate cutover decision. |
| Sales | Identity, legal and licence checks, Tebex integration and fulfillment verification remain separate gates. Static pages and a 503 guard cannot support orders. |

See the [tracker](TASK_TRACKER.md), [Git workflow](GIT_WORKFLOW.md) and
[owner checklist](MANUAL_SETUP.md). Stop at the phase boundary for review.

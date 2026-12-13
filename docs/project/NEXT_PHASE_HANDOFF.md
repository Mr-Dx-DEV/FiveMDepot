# Phase 3 handoff · 13 December 2026

**[Protected preview active](https://fivemdepot-preview.taneon88.workers.dev/).** Local development GO. Development D1 READY. Preview Access PASS. Owner confirmed Chrome sign-in. Hosted catalogue and browser checks await machine provisioning. Phase 3 sign-off and Phase 4 BLOCKED. Production HOLD.

- [Production containment](SECURITY_AUDIT.md#production-access-recheck) restored on 30/30 targeted anonymous requests across six hosts. The updated API evidence verified All traffic on both Workers. Preserve the shared owner rule.
- [Access inventory](PREVIEW_SECURITY_REPORT.md#verified-account-inventory) verifies the named preview owner rule and 15-minute override. The third app covers preview deployments of that Worker only. Keep version URLs off. The retry passed all 34 checks following an initial edge 404.
- [Verification checkpoint](PREVIEW_HOSTED_VERIFICATION.md) confirms the development DB and 227 local tests. Never recreate or reseed it. Use the [develop CI runs](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/workflows/ci.yml?query=branch%3Adevelop) to check the exact commit.
- Use the [Dashboard fallback](MANUAL_SETUP.md#dashboard-fallback-for-preview-qa) for the one-hour run. The replacement management token verified as active, but the Access APIs returned 403. Verify the deployed version before attributing results to the [local storefront fixes](PREVIEW_BROWSER_TEST_REPORT.md#local-storefront-regression). Human session expiry and alternate-identity denial require separate owner observations.
- [Develop isolation](PREVIEW_HOSTED_VERIFICATION.md#git-and-ci) verified. No develop build trigger or deployment workflow found. Publish only after verification. No main update.
- Resolve [scope and deferrals](PHASE3_SIGNOFF_REPORT.md) before authorizing [identity work](PHASE4_PREREQUISITES.md). Historical credential rotation, legacy admin and session remediation remain urgent.

## Decisions and boundaries

**Phase 4 handoff — blocked.** Finish the [Phase 3 exit review](PHASE3_SIGNOFF_REPORT.md), confirm cleared content and the scope of deferred catalogue work, and obtain explicit authorization to start. The [identity prerequisites](PHASE4_PREREQUISITES.md) cover D2 compute limits, D6 sender, OAuth callbacks, Turnstile, session secrets, D7 legacy identities and administrator MFA. The first proposed engineering task after approval is a local password-cost benchmark using synthetic accounts.

| Scope | Requirement |
|---|---|
| Local synthetic catalogue | Owner start instruction. No hosted D1, R2, credentials, live customer data, paid plan or production fix needed to write local tests. |
| Real data and public SEO | Resolve D7 before any real import. Confirm D9 public business identity before publishing metadata. Require per-product and media rights (C4/D5). Keep dumps outside Git and public output. |
| Hosted preview | Worker and synthetic DB provisioned. Anonymous enforcement verified. Complete the owner session tests. |
| Production | Keep Access enabled. Verify policy scope, authenticated media removal and build evidence, finish credential and session remediation, protect main, verify a restricted preview, dashboard and headers, prove recovery, and obtain explicit release approval. Defer `fivemdepot-db` until a separate cutover decision. |
| Sales | Identity, legal and licence checks, Tebex integration and fulfillment verification remain separate gates. Static pages and a 503 guard cannot support orders. |

See the [tracker](TASK_TRACKER.md), [Git workflow](GIT_WORKFLOW.md) and
[owner checklist](MANUAL_SETUP.md). Stop at the phase boundary for review.

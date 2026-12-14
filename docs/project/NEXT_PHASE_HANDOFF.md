# Phase 4C local handoff | 14 December 2026

**Independent 4C local review complete. 4D HOLD. Production HOLD.** Read the [review](PHASE4C_INDEPENDENT_REVIEW.md), [finding matrix](PHASE4C_SECURITY_AUDIT.md), [final tests](PHASE4C_FINAL_TEST_REPORT.md) and [next gates](PHASE4D_READINESS_REPORT.md). The forward repair is 0005. Original reports describe 0004. No remote migration, exposure or deployment. Owner confirmed session and onboarding times, OD-13 technical design and OD-15 in principle. Keep signup off and stop for explicit 4D authorization.

## Earlier Phase 4B and preview state

**[Protected preview](https://fivemdepot-preview.taneon88.workers.dev/) deployed at 100%** on version `317459ca-3207-4e45-9d0b-c43e125b2875`. Application commit `286732e` passed [232 CI tests](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49143192696). The owner accepted the synthetic milestone. Production HOLD. Architecture approved.

**Mandatory before Phase 4 hosted deployment and final security verification** Complete the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record). API health already verified by owner. No new service token. [Current evidence and rollback target](PREVIEW_HOSTED_VERIFICATION.md#protected-deployment-of-286732e) include 8/8 anonymous checks before and after deployment. The authenticated 25 products, 25 details, 28 browser checks and Lighthouse scores belong to the earlier version `9a9f1b2a`.

- [Production containment](SECURITY_AUDIT.md#production-access-recheck) restored on 30/30 targeted anonymous requests across six hosts. The updated API evidence verified All traffic on both Workers. Preserve the shared owner rule.
- [Access inventory](PREVIEW_SECURITY_REPORT.md#verified-account-inventory) verifies the named preview owner rule and 15-minute override. The third app covers preview deployments of that Worker only. Keep version URLs off. The retry passed all 34 checks following an initial edge 404.
- [Verification checkpoint](PREVIEW_HOSTED_VERIFICATION.md) confirms the development DB and 227 local tests. Never recreate or reseed it. Use the [develop CI runs](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/workflows/ci.yml?query=branch%3Adevelop) to check the exact commit.
- [Cleanup](PREVIEW_HOSTED_VERIFICATION.md#post-qa-cleanup) complete by owner confirmation for Cloudflare and verified locally in Windows. Owner-only preview restored per owner. Post-cleanup anonymous checks passed on preview (3/3) and production (2/2). No fresh policy inventory.
- [Phase 4C develop isolation](PHASE4C_INDEPENDENT_REVIEW.md#develop-publication-gate) verified through Cloudflare and GitHub. Check the published commit's Windows verification job separately.
- [Approved deferrals](PHASE3_SIGNOFF_REPORT.md#owner-approved-deferrals) cover identity, commerce, delivery, administration, CMS and premium redesign. Historical credential rotation, legacy admin and session remediation remain urgent.

## Decisions and boundaries

Review the [owner decisions](PHASE4_APPROVED_DECISIONS.md) and [security corrections](PHASE4_SECURITY_CORRECTION_PLAN.md). Under revised OD-0, [local 4B preparation](PHASE4B_LOCAL_SETUP_REPORT.md) passed 238 local tests including the 232 baseline. Browser evidence is deferred, still open. Do not retry MCP. OD-6 and OD-11 were then approved, OD-14 provisionally approved, and local 4C was authorized and completed (see top). Stop before 4D, installation or live setup. See the [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md).

| Scope | Requirement |
|---|---|
| Local synthetic catalogue | Accepted as an interim engineering milestone. Keep synthetic data isolated. |
| Real data and public SEO | FiveMDepot is the marketplace brand. Kwelq is a future brand without confirmed incorporation. Resolve D7 before any real import. Confirm D9 public business identity before publishing metadata. Require per-product and media rights (C4/D5). Keep dumps outside Git and public output. |
| Hosted preview | Worker and synthetic DB provisioned. Anonymous enforcement verified. Complete owner session expiry and denied-identity tests. |
| Production | Keep Access enabled. Verify policy scope, authenticated media removal and build evidence, finish credential and session remediation, protect main, verify a restricted preview, dashboard and headers, prove recovery, and obtain explicit release approval. Defer `fivemdepot-db` until a separate cutover decision. |
| Sales | Identity, legal and licence checks, Tebex integration and fulfillment verification remain separate gates. Static pages and a 503 guard cannot support orders. |

See the [tracker](TASK_TRACKER.md), [Git workflow](GIT_WORKFLOW.md) and
[owner checklist](MANUAL_SETUP.md). Stop at the phase boundary for review.

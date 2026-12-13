# Phase 3 handoff · 13 December 2026

**[Protected preview](https://fivemdepot-preview.taneon88.workers.dev/) deployed at 100%** on version `317459ca-3207-4e45-9d0b-c43e125b2875`. Application commit `286732e` passed [232 CI tests](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49143192696). The owner accepted the synthetic milestone. Production HOLD. Phase 4 planning only.

**Next action** — [Owner Chrome verification](PHASE3_SIGNOFF_REPORT.md#owner-chrome-checklist) of the new version. Use existing Owner Access. Do not recreate a service token or repeat the baseline. [Current evidence and rollback target](PREVIEW_HOSTED_VERIFICATION.md#protected-deployment-of-286732e) include 8/8 anonymous checks before and after deployment. The authenticated 25 products, 25 details, 28 browser checks and Lighthouse scores belong to the earlier version `9a9f1b2a`.

- [Production containment](SECURITY_AUDIT.md#production-access-recheck) restored on 30/30 targeted anonymous requests across six hosts. The updated API evidence verified All traffic on both Workers. Preserve the shared owner rule.
- [Access inventory](PREVIEW_SECURITY_REPORT.md#verified-account-inventory) verifies the named preview owner rule and 15-minute override. The third app covers preview deployments of that Worker only. Keep version URLs off. The retry passed all 34 checks following an initial edge 404.
- [Verification checkpoint](PREVIEW_HOSTED_VERIFICATION.md) confirms the development DB and 227 local tests. Never recreate or reseed it. Use the [develop CI runs](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/workflows/ci.yml?query=branch%3Adevelop) to check the exact commit.
- [Cleanup](PREVIEW_HOSTED_VERIFICATION.md#post-qa-cleanup) complete by owner confirmation for Cloudflare and verified locally in Windows. Owner-only preview restored per owner. Post-cleanup anonymous checks passed on preview (3/3) and production (2/2). No fresh policy inventory.
- [Develop isolation](PREVIEW_HOSTED_VERIFICATION.md#git-and-ci) verified. No develop build trigger or deployment workflow found. Documentation pushes do not update the hosted application. No main update.
- [Approved deferrals](PHASE3_SIGNOFF_REPORT.md#owner-approved-deferrals) cover identity, commerce, delivery, administration, CMS and premium redesign. Historical credential rotation, legacy admin and session remediation remain urgent.

## Decisions and boundaries

**Phase 4 implementation blocked.** Review the [identity architecture and prerequisites](PHASE4_PREREQUISITES.md). Resolve D2 compute and password feasibility or authorize an isolated benchmark. Record owner follow-up and obtain explicit approval to start. No paid plan, provider setup or real customer data approved.

| Scope | Requirement |
|---|---|
| Local synthetic catalogue | Accepted as an interim engineering milestone. Keep synthetic data isolated. |
| Real data and public SEO | FiveMDepot is the marketplace brand. Kwelq is a future brand without confirmed incorporation. Resolve D7 before any real import. Confirm D9 public business identity before publishing metadata. Require per-product and media rights (C4/D5). Keep dumps outside Git and public output. |
| Hosted preview | Worker and synthetic DB provisioned. Anonymous enforcement verified. Complete owner session expiry and denied-identity tests. |
| Production | Keep Access enabled. Verify policy scope, authenticated media removal and build evidence, finish credential and session remediation, protect main, verify a restricted preview, dashboard and headers, prove recovery, and obtain explicit release approval. Defer `fivemdepot-db` until a separate cutover decision. |
| Sales | Identity, legal and licence checks, Tebex integration and fulfillment verification remain separate gates. Static pages and a 503 guard cannot support orders. |

See the [tracker](TASK_TRACKER.md), [Git workflow](GIT_WORKFLOW.md) and
[owner checklist](MANUAL_SETUP.md). Stop at the phase boundary for review.

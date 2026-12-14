# Phase 4H entry | 15 December 2026

**HOLD until the 4G develop checkpoint passes push CI and dependency checks pass.** [Independent local GO](PHASE4G_IMPLEMENTATION_REPORT.md) covers only isolated 4G. [Owner decisions](PHASE4_APPROVED_DECISIONS.md#phase-4h-owner-decisions) settle OQ13 to OQ17 and conditionally approve the two exact OQ12 pins. No installation during review. No hosted action, provider activation or spend.

Use the [4H implementation brief](PHASE4G_IMPLEMENTATION_REPORT.md#phase-4h-consolidated-handoff-planning-only-nothing-installed), R3/R4 and the local 4H checklist. Next free migration is 0016. Resolve E3 before expanding identity writes. Keep 4I gated on independent 4H acceptance, develop publication and green CI. Preserve the [hosted checklist](MANUAL_SETUP.md#authentication-and-test-store-owner-checklist).

# Phase 4G assignment for Claude (historical) | 14 December 2026

**4F accepted locally.** [Independent disposition](PHASE4F_IMPLEMENTATION_REPORT.md).
[4F checkpoint](https://github.com/Mr-Dx-DEV/FiveMDepot/commit/4cf14ab1110ece69c0af493835865b7cc7752488) published only to develop. [Windows push CI](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49250591538) passed 15/15 steps on `4cf14ab1110ece69c0af493835865b7cc7752488`. Main and both Worker deployments stayed unchanged.

**Claude may start isolated local 4G now under the owner’s authorization.** No 4H implementation or hosted activity. Budget $0.

## Implement in order

Use the local PHASE4G_SPEC and owner decisions OQ1–OQ20 with the restrictions here taking
precedence. Stay on develop. Preserve unrelated edits. Test harness only, synthetic data, capture
mail, defaults off. Keep exact Origin, session CSRF on writes, no-store responses, schema validation,
active customer checks, SQL ownership filters and 404 for another user's resource.

1. Back up local D1. Use the next free additive migration (currently 0012) for reauth grants,
   notification preferences, deletion requests and guarded lifecycle transitions. Keep applied SQL
   immutable. Test fresh and populated upgrades, replay, failure rollback, integrity and isolated restore.
2. Build account reauth and confirmation first. Bind emailed proofs and grants to user, security
   version, session, browser and action. Confirm without session rotation. Consume a confirmed
   grant once within ten minutes in the protected batch. Recent login alone never qualifies.
3. Add profile GET and rate-limited display-name PATCH with an event. Use client initials.
   Return read-only provider and link date with disabled unlink reason, last 50 sanitized own events,
   and own session metadata including current flag and both expiries. Revoke individual or other
   sessions, clear the current cookie when revoked and verify logout-all and immediate invalidation.
4. GET/PATCH customer login alerts, default on. Lock mandatory alerts. Apply the
   [mail policy](PHASE4_APPROVED_DECISIONS.md#phase-4f-local-mail-limits). Test held notices
   across cancellation, purge and changed eligibility. Preserve accurate dates and suppress stale mail.
5. Stream an allowlisted own JSON attachment once per 24 hours with atomic reservation and export
   grant. Include profile, linked provider dates, session metadata, consent, events, preferences and
   deletion history. Assert exact keys. Exclude internal identifiers, secrets, subjects and rate data.
6. Require separate delete and deletion_cancel grants. Record restricted grace while active,
   invalidate sessions on request and permit only status, authenticated cancellation, export,
   necessary reauthentication and logout after sign-in. Enforce on reads and inside writes.
   After 14 days with no hold, an unscheduled local function may tombstone, remove personal data,
   identities, sessions, proofs and preferences, and retain consent and audit evidence. No scheduler
   pending legal review.
7. Test unauthenticated and wrong-state requests, CSRF, Origin, cross-user access, wrong action,
   replay, expiry, concurrent grant consumption, revocation versus touch, duplicate requests,
   cancellation versus purge, day 14 boundaries, holds and restoration without proof/session revival.
   Run npm run check, verify shipping isolation and record local AUTH-5/8 evidence without closure.
   Return a frozen manifest and report for independent review. Stop before commit or publication.

Defer passwords, customer passkeys, uploads, device/country collection, linking and unlinking,
email-change activation, storefront integration and real providers. C4 remains mandatory in 4I.
Keep commerce separate. No remote changes, installs, paid features or release authority.

## Phase 4H prerequisites only

- Accept 4G first. Obtain separate approvals for the exact SimpleWebAuthn version after maintenance,
  provenance and advisory checks, then installation, permission map, enrollment, bootstrap and offline
  recovery runbook. Apply R3/R4 and the local PHASE4H_CHECKLIST.
- Plan a forward migration for roles, credentials, challenges, recovery codes and irreversible bootstrap.
  Require staff proof and operation/rotation guards together with any staff enablement. Resolve E3
  separately before widening identity writes. Test direct writes, upgrade, rollback and replay.
- Launch owner only. Deny by default, recheck roles per request and within writes, revoke on changes,
  prevent self-promotion and customer fallback. Preserve a distinct eligible owner atomically across
  bans, demotions, removal and factor loss. Freeze changes on sole-owner loss.
- Bootstrap once offline for an enrolled verified internal ID in the correct environment with no existing
  grants. Mark, grant, revoke and audit atomically. Require owner step-up and enrollment for invitations.
  Offboard atomically. Require append-only audit for privileged batches, separate denial events,
  mandatory alerts and reviewed retention.
- Independent primary then user-verifying passkey. Pending MFA idle/absolute 15 min/1 h, rotated
  active 30 min/8 h, action step-up within 5 min. Pin exact origin and RP, verify one-use challenge,
  type, signature, ownership, presence and verification. Test counters and replay with virtual devices.
  Require two independent authenticators, at most one synced. Restrict enrollment and recovery.
- Ten random offline codes shown once, keyed hashes, atomic use, throttling, owner alerts and
  invalidation on regeneration. Rehearse factor replacement, restricted recovery and audited offline
  transfer without reopening bootstrap. Codes alone grant no privilege.
- Cutover only after separate approval and zero-cost entitlement check. Require owner-only Access on
  every administrative path and alias, JWT validation and full application MFA and authorization.
  Protected preview and independent 4J review remain separate gates.

---

# Phase 4E consolidated handoff (historical) | 14 December 2026

**4F HOLD. Production HOLD.** Uncommitted on develop at `9334ec2`. The [owner record](PHASE4_APPROVED_DECISIONS.md#consolidated-checkpoint-decisions) settles controlled-development decisions. The [4E checkpoint](PHASE4E_CHECKPOINT.md) is the single outstanding checklist and Git plan.

- [Engineering acceptance and 4F brief](PHASE4E_CHECKPOINT.md#engineering-acceptance-and-4f-brief) supersedes the 472-test baseline. Incoming `d543ecc9…` matched. C1–C3 and 0009 passed local verification, 477/477. The owner approved the recovery boundary. E3 remains open, E4 linking stays disabled and C4 belongs to 4I.
- Next obtain authorized independent F1 re-verification. The prior review covered `8540e0fd…` only. Use `.wrangler/review-4e-9334ec2/MANIFEST.json` → `digests.candidate.sha256` (53 paths) and reconcile the proposed `STAGING.json` content. The four refreshed documents change the digest. No staging or publication authorized.
- [AGY’s ten prototypes](../design/auth-prototypes/README.md) are isolated design references. [4F covers email and recovery](PHASE4F_READINESS_REPORT.md). Profile, sessions and lifecycle belong to 4G, staff security and MFA to 4H, functional UI including landing pages to 4I and final independent audit and owner approval to 4J.
- Before local 4F require reviewer disposition, verified corrections, an agreed recovery boundary and owner acceptance. Obtain separate approval for a local checkpoint and isolated develop publication, green CI on the candidate and explicit local 4F authorization.
- Keep defaults off. Require [current authenticated browser evidence](PHASE4_READINESS_CHECKLIST.md#owner-browser-record) before any Phase 4 hosted deployment. Prior handoffs below are historical.

---

# Phase 4D independent handoff (preserved) | 14 December 2026

**Isolated local 4D signed off. Phase 4E HOLD. Production HOLD.** [Review](PHASE4D_INDEPENDENT_REVIEW.md), [security matrix](PHASE4D_SECURITY_AUDIT.md), [final checks](PHASE4D_FINAL_TEST_REPORT.md) and [OD-15 proposals](PHASE4D_OD15_RECOMMENDATIONS.md) supersede the [implementation baseline](PHASE4D_IMPLEMENTATION_REPORT.md).

- [Phase 4D implementation and independent corrections](https://github.com/Mr-Dx-DEV/FiveMDepot/commit/868ab903f06a1544fd16769dd69a6f26f5122847) reached develop. [Windows verification](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49190514631) passed 15/15 steps, including 388/388 tests across 30 files, 74 assets, binding checks, double local migration replay and preview bundling without upload.
- Independently reproduced 365/365 and passed 388/388 after corrections. Preserve 0001-0006. Require 0007 and review existing identity data before any later migration approval. Next free number 0008. Keep test routes, mail, legal fixtures and providers out of shipping entry points.
- Develop-only isolation confirmed. No hosted identity testing, deployment, remote D1, spend or provider activation. R1-R11 and AUTH-1 through AUTH-11 remain open for final disposition.
- Stop here. Review [exact 4E prerequisites](PHASE4E_READINESS_REPORT.md) before separate owner scope and dependency approval. Keep signup and magic links disabled pending bounded claimant recovery, real mail reconciliation, approved OD-15, final consent and verified hosted controls.
- The [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record) for the latest protected preview remains mandatory before Phase 4 hosted deployment and final sign-off. No browser automation retry. Preserve earlier release blockers below.

---

# Phase 4C handoff (preserved) | 14 December 2026

## Phase 4C sign-off

**Local foundation signed off and synchronized to develop. Phase 4D and production remain on hold.** [6e59875](https://github.com/Mr-Dx-DEV/FiveMDepot/commit/6e59875c7ffae9f4f224b67d6cf0c58cea065b6e) includes the 4A decisions, 4B preparation, 4C foundation and independent corrections. [Windows verification](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49184256417) passed 15/15 steps, including 309 tests in 25 files, verification of 74 assets, type generation checks, local migration replay and a preview dry run without upload.

The owner's redacted dashboard report matches the [recorded isolation checks](PHASE4C_INDEPENDENT_REVIEW.md#develop-publication-gate). The production Worker watches only `main`, with automatic builds and preview branch builds disabled. The separate preview Worker has no Git integration or automatic triggers. GitHub listed one verification workflow, no active repository hooks and Pages off. No develop build appeared in the post-push Cloudflare checks. No remote migrations or deployments were performed.

Migration 0005 preserves 0004 and adds forward guards. Hosted verification, R1–R11 and AUTH-1–AUTH-11 remain open. The owner confirmed session and onboarding times, OD-13 technical design and OD-15 in principle.

## Before starting Phase 4D

1. The owner reviews the [corrections](PHASE4C_INDEPENDENT_REVIEW.md), [remaining risks](PHASE4C_SECURITY_AUDIT.md) and [test limitations](PHASE4C_FINAL_TEST_REPORT.md).
2. Obtain explicit authorization for local registration, login, logout and abuse controls with synthetic capture, signup disabled and no real providers.

Keep signup off until the [separate enablement gates](PHASE4D_READINESS_REPORT.md#before-enabling-any-dependent-flow) pass. These include mailbox proof and recovery, versioned consent, reviewed thresholds and spending limits, and verified Managed Turnstile. The owner browser record is due before hosting and final verification.

## Earlier Phase 4B and preview state

**[Protected preview](https://fivemdepot-preview.taneon88.workers.dev/) deployed at 100%** on version `317459ca-3207-4e45-9d0b-c43e125b2875`. Application commit `286732e` passed [232 CI tests](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49143192696). The owner accepted the synthetic milestone. Production HOLD. Architecture approved.

**Mandatory before Phase 4 hosted deployment and final security verification** Complete the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record). API health already verified by owner. No new service token. [Current evidence and rollback target](PREVIEW_HOSTED_VERIFICATION.md#protected-deployment-of-286732e) include 8/8 anonymous checks before and after deployment. The authenticated 25 products, 25 details, 28 browser checks and Lighthouse scores belong to the earlier version `9a9f1b2a`.

- [Production containment](SECURITY_AUDIT.md#production-access-recheck) restored on 30/30 targeted anonymous requests across six hosts. The updated API evidence verified All traffic on both Workers. Preserve the shared owner rule.
- [Access inventory](PREVIEW_SECURITY_REPORT.md#verified-account-inventory) verifies the named preview owner rule and 15-minute override. The third app covers preview deployments of that Worker only. Keep version URLs off. The retry passed all 34 checks following an initial edge 404.
- [Verification checkpoint](PREVIEW_HOSTED_VERIFICATION.md) confirms the development DB and 227 local tests. Never recreate or reseed it. Use the [develop CI runs](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/workflows/ci.yml?query=branch%3Adevelop) to check the exact commit.
- [Cleanup](PREVIEW_HOSTED_VERIFICATION.md#post-qa-cleanup) complete by owner confirmation for Cloudflare and verified locally in Windows. Owner-only preview restored per owner. Post-cleanup anonymous checks passed on preview (3/3) and production (2/2). No fresh policy inventory.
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

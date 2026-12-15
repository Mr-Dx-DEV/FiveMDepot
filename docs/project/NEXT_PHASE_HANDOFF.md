# Phase 4I local engineering review | HOLD

**15 December 2026.** Owner authorized local 4I entry after [4H closure](PHASE4H_IMPLEMENTATION_REPORT.md#final-closure). Base `a11c3d180a98b75268e9b2c80046e5d9e1b0c3dd` passed [push](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49517390884) and [PR #1](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49517404931). Main and both deployments unchanged. See [4I engineering evidence](PHASE4I_IMPLEMENTATION_REPORT.md).

**15 December 2026.** The owner confirmed independent reviewer eligibility separately for the original engineering freeze and for the Windows follow-up. The original review resolved all three high and both medium findings. The owner accepted the local risks and separately authorized the original checkpoint and publication of 58 paths at `84c2c4a` on base `ed279a3`. Preserve the [approved scope](PHASE4_APPROVED_DECISIONS.md#phase-4h-owner-decisions) and [4G closure](PHASE4G_WINDOWS_CI_FIX.md#closure-review--15-december-2026).

## Independent review of 11A

16 December 2026. Review the uncommitted develop workspace against `a11c3d1`. The owner must confirm a reviewer independent of implementation. Verify `python .wrangler/11a/inventory.py` before and after review. Use the private handoff and [contract matrix](PHASE4I_IMPLEMENTATION_REPORT.md). The 9B hold, 10A progress note, old root reports and earlier assignments describe different candidates. No 4I acceptance, checkpoint, publication or 4J authorization follows from these records.

Review the two loopback trust adapters, credential metadata, reauth inspection, page hardening, error recovery and the rejected native attestation. Exercise the actual local Worker. Preserve the customer-only session lookup, the self-attestation rule, offline operators, E3 and disabled E4. No live provider or hosted checks are authorized by this handoff.

## Historical 4H independent acceptance

Completed against the 63-path SHA-256 `3e88c202eaf5e6bee0e6a94fe8d8bb825c12c41458f6c6f151c8503ff16d5ede` and 55-path Worker SHA-256 `fa760b8ec42928b2f95bd0d72143b7c4717331ea00d6b526bd95b5f5c3ee2e42`. The reviewer confirmed both before and after. The 644 prior cases and eight new cases passed under Windows Node 22.24.0. Seven recurring workerd inputGateBroken diagnostics remain unexplained. Fresh, populated, failed and restored migrations through 0018, dependency integrity, replay and disabled shipping were checked. Windows Node 22.23.5 on [push](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49470346455) and [PR #1](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49470353031) produced different results on the same revision. Push failed 651/652 when `staff-recovery-quorum.test.ts` took 5,103 ms against the 5,000 ms limit. PR passed 652/652 in 74 files and 15/15 steps, with that case at 4,294 ms. No retry. Main and both Cloudflare deployments stayed unchanged.

Keep the sole-owner transfer restriction. Before hosting, approve and rehearse recovery when multiple owners still appear eligible but everyone has lost every factor and code. Track a database guard for direct deletion of an uncredentialed invitation as defense in depth. No alternate application writer was found. Physical authenticator independence, operator identity, real Access and aliases, retention, delivery, hosted parity, browser evidence and 4J remain open. No production approval.

## Phase 4H Windows closure

The [one-file correction](PHASE4H_IMPLEMENTATION_REPORT.md#windows-closure-verification) fixed quorum. The [five-file follow-up](PHASE4H_IMPLEMENTATION_REPORT.md#four-timeout-candidate) closed the four subsequent failures.

## Staff backend contract for 4I planning

The [test-only Hono router](../../worker/src/identity/staff.ts) exposes GET and POST `/api/v2/admin/session` at the synthetic HTTPS origin. Require a valid Access application assertion before any session operation. GET returns state, idleExpiresAt, absoluteExpiresAt and csrf. POST requires JSON, exact Origin and X-CSRF-Token. Refresh GET after each Set-Cookie rotation. The response envelope uses data or error. Generic denial is 403, audit failure can return 503. Never display or log raw credential data.

- `start` exchanges the fresh bound primary session for enrollment or mfa_pending. `options` takes an intent with action and, when required, target. `finish` repeats the identical intent and supplies registration and/or assertion JSON. An outstanding challenge is replaced by a newer options request. Only authenticate rotates MFA pending to active. Enroll two independent credentials in the same restricted session. First completion returns remaining, second returns codes and signedOut. Existing owners must also assert an existing key when adding another.
- Active intents include invite, grant, remove, ban, suspend and restore with internal user UUID, hold and release with request UUID, drop-key with the credential ID, codes and register. Use a separate fresh assertion for invite and for grant after independent enrollment. Offline first preparation and approval-bound loss transfer are outside the web contract. Reconfirm before every write. Recovery uses `recover` with code, followed by restricted registration. cancel and logout end the staff session. See [intent definitions](../../worker/src/domain/staff-policy.ts).
- No browser transport between localhost primary login and the synthetic RP is implemented. The harness injects cookies. Resolve a same-origin primary ceremony, real authenticator formats, credential selection metadata and approved Access key distribution before wiring a browser. The staff contract is not a hosted API.

## Conditional 4I handoff

**Entry approved for local implementation only.** Keep real integrations disabled and obtain independent acceptance on the final freeze.

Deliver the ten customer views and additional staff states below as a functional local integration. Use the existing tokens, responsive layouts, focus management and interaction patterns. Replace mock state with responses from the isolated routers through a local-only mount. Keep the deployed entry point, real providers, remote resources and legacy PHP untouched. Use capture mail and synthetic identities only. Budget $0. Treat the older sequence as design guidance. Email change, passwords, E4 linking, provider activation and commerce remain excluded.

Resolve the reauth target presentation and same-origin staff primary-login gaps before enabling those controls. Keep unavailable actions hidden and document blockers. Never copy host-only cookies across origins or treat injected harness cookies as browser evidence.

The [ten design views](../design/auth-prototypes/README.md) are references. Preserve index.html, tokens.css, auth-prototypes.css, auth-prototypes.js and README.md. Never publish the workbench, mock users or state controls. Follow the [I1–I10 sequence](../design/implementation-readiness/PHASE4I_FRONTEND_SEQUENCE.md) subject to the amendments below. These are [test mounts](../../worker/test/workers/support/auth-harness.ts). API paths below use the `/api/v2` prefix. Browser paths and provider callbacks start at the site root.

1. **I1–I2** Keep vanilla IIFEs and escaped output. Review every new public asset, including any browser library, in the allowlist and its tests. Require Worker-first routing for auth, account, staff and aliases before assets and redirects. Keep unknown paths 404. Test enforced CSP, no-store, no-referrer and noindex on final responses including errors. Bootstrap from `GET /auth/session` using `state`, `session.kind`, `allowedActions`, `methods`, deadlines, `pendingDeletion` and `csrf`. Use exact Origin and current `X-CSRF-Token` on unsafe requests. Refresh on rotation, redirect, tab resume or once on 419. Reconcile lost responses before another deliberate action. Never replay writes automatically or fall back to PHP.
2. **I3–I5, views 1–5** Follow [auth](../../worker/src/identity/routes.ts) and [callback](../../worker/src/identity/oauth-callback.ts) contracts. Show available methods only. POST `/auth/register` or `/auth/magic-link` with email and turnstileToken. Give neutral 202 feedback. POST `/auth/oauth/:provider/start` with optional safe returnTo, then navigate to authorizationUrl. Keep GET **/auth/google/callback** and **/auth/discord/callback** outside the API prefix. Handle 303 destinations, bounded CallbackError slugs and `step=verify_email` without rendering provider text.
3. **Mandatory C4** At **/auth/verify**, **/auth/sign-in** and **/auth/reauth**, remove the fragment immediately with replaceState. Keep proofs in memory only, with no tracking or third-party resources. Never consume on GET, HEAD or page load. POST `/auth/proof/inspect` with token and purpose signup or login. If usableHere, show maskedEmail and providerOffered **before** confirmation. Leave attachment unchecked. Send adoptProvider to `/auth/verify-email` only on explicit choice. Report actual adoptedProvider. Use `/auth/magic-link/consume` for login. If unusable, offer restart or eligible `/auth/proof/rebind` with token, purpose, email and turnstileToken. Never inherit a provider on rebind. Resume surviving onboarding with current documents. POST `/auth/onboarding/complete` with displayName, separate acceptTerms and acknowledgePrivacy and both document versions. Refresh on 409 consent_outdated. Reauth inspection is absent from this contract. Resolve masked target and action presentation for reauth before exposing that confirmation, including deletion grace.
4. **I6–I9, views 6–9** Follow [account](../../worker/src/identity/account.ts). GET/PATCH `/account/profile` for displayName and derive initials from initialsSource. Omit account ID, remote avatars and email change. GET `/account/identities` is read-only. Keep E4 link and unlink absent. Add own `/account/security-events`. GET `/account/sessions` uses UUIDs, current and both expiries. Omit device and country. Distinguish DELETE `/account/sessions/:id`, POST `/account/sessions/revoke-others`, `/auth/logout` and `/auth/logout-all`. Refresh after revocation. Only loginAlerts is editable via GET/PATCH `/account/notifications`. Mandatory notices remain locked.
5. **Lifecycle gaps** POST `/account/reauth` with action export, delete or deletion_cancel. Confirm deliberately via POST `/account/reauth/confirm` with token. Check action and usableUntil, then require separate confirmation for one bodyless POST within ten minutes. Add `/account/export` as a JSON attachment once per 24 hours. For `/account/deletion`, typed DELETE stays client-side. Show purgeAfter and explain immediate sign-out. During 14-day grace, enforce allowed actions only, including GET status, export, reauth, POST `/account/deletion/cancel` and sign-out. No purge scheduler.
6. **View 10 and I10** Cover busy, empty, disabled, neutral, expired and error states including 401, 403, 409, 413, 415, 419, 422, 429 and 503. Handle account_pending_deletion, reauthentication_required, reauth_pending, reauth_action_unavailable and export_limited explicitly. Map legacy dashboard and approved tabs to ready account destinations with tested 301s. Remove PHP auth calls only in authorized 4I work.
7. **Additional staff views** No staff prototype exists. Require independent primary sign-in, restricted enrollment, pending MFA and recovery screens, two independent user-verifying credentials with at most one synced, one-time display of ten offline codes, safe restart, accessible cancellation and logout. Show session deadlines, factor replacement, code rotation and action-specific step-up. A recovery code alone never grants privilege. Keep operator bootstrap and complete-loss transfer offline. Require the reviewed 4H contracts before wiring controls.

Preserve all 652 cases and existing timeouts. Add permanent regressions for the new screens and failure paths. Run Windows Node 22 npm run check, asset verification, migration replay and preview-only dry run. Return a contract-to-view matrix, browser evidence, unresolved gates, isolation results and a frozen candidate for independent review. Stop before 4J.

Before requesting acceptance, run local Worker end-to-end tests, multi-tab rotation and lost-response tests, scanner and fragment leakage checks, disabled providers and Access interruption. Record widths 320/390/768/1280, both themes, 200% zoom, keyboard focus and dialog return, live errors, contrast, reduced motion, forced colors, paste, real touch, Firefox and screen reader results. Separate observed outcomes from open checks.

## Conditional 4J handoff

Independent **pre-host** review and the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record) precede any separately approved protected preview. Keep Access enabled. Verify zero-cost entitlement, exact host and RP, provider and mail readiness, legacy containment, credential rotation, seeded administrator removal, session invalidation, legal review and rollback target. Require owner-only ingress across every admin path and alias, including static assets, dashboard stubs and legacy query dispatch. Review [Access application claims](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/application-token/) and [trusted key refresh](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) before replacing synthetic keys. Check denied, allowed and expired Access sessions without callback exceptions.

Reserve a separate independent 4J audit against the frozen candidate. Reproduce [R1–R11](PHASE4_SECURITY_CORRECTION_PLAN.md) and AUTH-1 through AUTH-11 evidence, including authorization and lifecycle races, last-owner protection, factor and full-loss recovery, denial records, audit immutability, mandatory alerts, restore without reviving proofs, dependencies, headers, redaction, capacity and cost limits. Require protected browser evidence and rollback rehearsal. Record deferred parity explicitly. Require zero open critical or high findings, written medium dispositions and owner sign-off. Production release remains a separate owner decision.

## Historical 4H entry after 4G | 15 December 2026

**Independent 4G engineering GO.** [Closure evidence](PHASE4G_WINDOWS_CI_FIX.md#closure-review--15-december-2026) covers develop ed279a3. Both Windows runs passed 15/15 steps on Node 22.23.5 with 610/610 tests, migrations through 0015, empty replay and preview dry run.

**Historical approval for isolated 4H implementation.** Keep 4I and 4J conditional, hosted identity disabled and production on hold.

Start from develop `ed279a3a165d2e4379211c11b29c2d92a5f73313`. Read the [approved decisions and package evidence](PHASE4_APPROVED_DECISIONS.md#phase-4h-owner-decisions), R3/R4, the [implementation brief](PHASE4G_IMPLEMENTATION_REPORT.md#phase-4h-consolidated-handoff-planning-only-nothing-installed) and the [owner checklist](MANUAL_SETUP.md#authentication-and-test-store-owner-checklist). Preserve existing edits and prototypes. Use synthetic fixtures and capture-only mail. Keep privileged routes test-mounted only. Budget $0.

## Isolated 4H assignment

1. Confirm the published base and back up local D1. In the implementation session only, pin the two approved 14.2.0 releases exactly, compare lock changes and integrity with the reviewed set, and repeat the advisory check. Stop for review on unexplained differences. Begin the separate [E3 review](PHASE4E_REMEDIATION_REPORT.md). Inventory both OAuth identity writers and historical records. Require a winning, unconsumed authorizing operation bound to the same user, provider and subject. Reject missing, mismatched, stale or replayed evidence, test direct inserts, concurrent claims and full rollback, and refuse unexplained historical data. Review retention before requiring historical proof. Resolve E3 before widening writes. Keep E4 disabled and C4 mandatory for 4I.
2. Reserve the next free migration, currently **0016**. If E3 consumes it, renumber the staff migration forward. Follow [R3/R4](PHASE4_SECURITY_CORRECTION_PLAN.md). Add roles, credentials, one-use challenges, recovery codes and an irreversible bootstrap marker. Replace the staff-session block only together with proof, operation and rotation guards. Reject direct unproved grants and sessions. Test fresh, populated, refused, replayed and restored databases.
3. Launch with only the owner role. Deny by default. Check current roles, session, status and security version on every request and inside each write. No self-promotion or customer fallback. Bump versions, revoke and notify on privilege or factor changes. Offboard atomically. Use an offline operator command for a verified, independently enrolled internal ID in the exact environment. In one batch require zero grants and an unused marker, mark, grant, revoke and audit. No HTTP bootstrap. Race and rerun tests must leave one grant. Count distinct eligible owners atomically across demotion, suspension, ban, deletion and factor loss. Refuse zero and freeze role changes on sole-owner loss.
4. Require independent primary authentication then user-verifying WebAuthn. Restrict enrollment, MFA pending and recovery to the relevant ceremony, refresh, cancellation and logout (15 minutes idle, one hour absolute). Rotate into an active staff session (30 minutes idle, eight hours absolute). Pin exact origin and RP ID per environment, excluding shared domains and workers.dev. Verify challenge age and single use, type, ownership, signature, presence, UV and counter behavior. Test replay, wrong origin/RP and parallel use with virtual authenticators. Require two independent authenticators, at most one synced. Removal normally preserves two. Require single-use reauthentication within five minutes for the specific role, status, factor, recovery or hold action, bound to session, browser and version.
5. Issue ten random codes once, store keyed hashes, throttle, consume atomically, alert all owners and invalidate old sets on regeneration. A code grants restricted recovery only. Rehearse replacement using one remaining factor, two-factor loss with fresh enrollment, new codes and revocation, and complete loss by separately authorized offline audited transfer without reopening bootstrap. Require a reviewed recovery runbook.
6. Make activity_log append-only. In every privileged batch, including holds, record actor, action, target, operation, result and salted IP hash without raw secrets or request bodies. Record denials separately. Test rollback, mutation refusal and mandatory alerts. Review the two-year minimum retention policy before real data.
7. Define the owner-only Access contract for /admin*, /api/v2/admin* and every alias. Validate issuer, audience, signature and expiry in the Worker. Fail closed and retain full application MFA and RBAC. Verify coverage and zero-cost entitlement before separately approved cutover. Keep hosted identity disabled. Preserve [legacy containment](SECURITY_AUDIT.md), credential rotation, seeded administrator removal, session invalidation, verified email, safe linking, abuse controls and [hosted prerequisites](MANUAL_SETUP.md#authentication-and-test-store-owner-checklist). No legacy changes, live credentials, remote migrations or deployments.
8. Run failure and concurrency tests, Windows Node 22 full checks, migration replay, integrity, isolated restore and preview bundle isolation. Return one freeze with base, path hashes, lock evidence, implementation and verification reports, recovery runbook, residual risks and independent reviewer eligibility. No commit, push, deployment or provider activation in the assignment. Keep parity IDs open.
9. Supply contracts only for 4I. After independent 4H acceptance, develop publication and green CI, require a separate entry decision. Preserve vanilla JS, reviewed assets, session and CSRF handling, accessible enrollment and recovery, C4 masked target and provider confirmation before POST with attachment never preselected. Keep E4 disabled. Reserve independent pre-host review and 4J for authorization, recovery, audit, headers, capacity, protected browser and rollback evidence. Require zero open critical/high findings, written medium dispositions and separate owner release approval.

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

## Local review inventory

Historical snapshot before corrections. On develop at `9334ec2`, 30 modified and 27 untracked files, none staged. The 52 Phase 4E paths comprise the package pair, 17 Worker sources, migration 0008, eight test/support files, 19 project documents and five AGY auth design files. Five separate commerce paths comprise the proposal and four prototype files. See [offline verification](../design/commerce/prototypes/README.md#verification-14-december-2026). Coupon sequencing remains a Phase 5 decision and has no bearing on 4F.

Local ignored folder `.wrangler/commerce-check-9334ec2/` holds ZIPs and matching JSON inventories with base SHA, status, path and SHA-256. `4E` freezes all 52 paths before this pass, including the existing commerce paragraph in the shared tracker. The [33-file digest](PHASE4E_CHECKPOINT.md#safe-git-checkpoint-plan) matches. There was no earlier checksum for the 19 project docs. `commerce-original` preserves the five incoming design files. `commerce-reviewed` contains those five after review plus the updated tracker and handoff.

Keep a protected second copy before cleaning local caches. Verify archive and file hashes, extract into a separate clean copy of the recorded base and apply the reviewed overlay only for the combined workspace. Compare both shared documents before selecting 4E changes. Keep commerce files and commerce-only hunks out of the future 4E commit. Record a new manifest for any changed review candidate. Follow the [Git approval plan](PHASE4E_CHECKPOINT.md#safe-git-checkpoint-plan).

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

# Phase 4F implementation brief and readiness

14 December 2026 · **HOLD** · Planning only. No implementation authorized.

## Scope and entry

The [master plan](MASTER_PLAN.md) defines Phase 4 Identity. The [approved milestone IDs](PHASE4_APPROVED_DECISIONS.md#milestone-interpretation) assign OAuth to 4E and **email, verification, magic links and account recovery to 4F**. Profiles, session management, email changes, export and deletion belong to 4G. Staff security belongs to 4H, frontend integration to 4I and final independent review to 4J. Earlier descriptions calling profiles or frontend 4F are superseded.

Complete every [local entry item](PHASE4E_CHECKPOINT.md#before-local-4f) before implementation. Require authorized review of the exact candidate, disposition of blocking findings, an approved recovery boundary, owner acceptance, an isolated develop checkpoint with passing CI and explicit local 4F authorization. Hosted and production gates remain separate.

## Proposed work after authorization

Continue a surviving restricted session only for its own onboarding. After loss, require a new request from the claimant’s browser and fresh proof of the same mailbox. Resume stranded onboarding without attaching an identity. After response loss refresh state first, then request a fresh proof if needed. Test concurrent claims, lost responses, expiry, pending delivery and exhausted budgets. Preserve provisional local limits and consent. Keep E3 open and E4 disabled. C4 requires masked address and any proposed provider before confirmation with no preselection in 4I.

Reuse the 4D proof, restricted session, consent and rate-limit infrastructure and the 4E rebind, capture transport and delivery outcomes. Start with the [existing contract](AUTH_API_DESIGN.md) and [477-test corrected baseline and approved recovery boundary](PHASE4E_CHECKPOINT.md#independent-review-and-corrections). Avoid rebuilding completed flows.

| Work | Required behavior and acceptance evidence |
|---|---|
| Interrupted onboarding | Refresh session state after response loss. Continue only a surviving restricted session. Recovery after loss requires fresh verified mailbox ownership. Require an explicit provider choice and approved ownership evidence before any association. Preserve consent and prevent duplicate grants. |
| Verification and magic links | Specify deliberate POST confirmation, resend, expiry and completion states. Preserve neutral admitted responses, the 60-second resend minimum and separate recovery capacity. Verify duplicate submissions, cross-browser recovery and routine quota exhaustion with synthetic fixtures. |
| Delivery reconciliation | Define a minimal delivery record and capture-only simulation of accepted, rejected, suppressed, delayed and unknown delivery. Reconcile before any new operation. Never automatically retry an uncertain send or consumed proof. Document any provider dependency and keep its path disabled. |
| Notification policy | Prepare synthetic templates and routing rules. Customer login notices default on and permit opt-out. Mandatory critical and staff notices remain independent. Define how notices share the approved budget without spending recovery reservations before adding delivery. Preference UI belongs to 4I. |
| Verification and handoff | Add focused regression cases for changed behavior. At exit run the full checks, confirm isolation, and verify fresh and populated upgrades if schema changes. Record test totals, outstanding dependencies and rollback. Keep AUTH and security findings open pending required evidence. |

Use isolated D1, synthetic fixtures, mock challenges and capture mail only. No hosted adapters, password reset, account management, linking activation, staff implementation, live traffic or paid fallback. Any schema correction must be separately scoped and additive. Stop for owner review before 4G.

## Contract notes

- After successful mailbox verification, inspect `data.adoptedProvider`. A null result means no provider was attached. Attachment requires explicit matching `adoptProvider` and a single eligible candidate on a fresh direct proof. Rebound proofs never attach.
- Require the stated matching address and live browser request for rebind. Rebind returns neutral 202 after admission. It never promises delivery. A lost response calls for a session refresh without resubmitting a proof.
- Keep unavailable actions hidden. A recent session alone cannot authorize linking. Follow the [consolidated decisions](PHASE4_APPROVED_DECISIONS.md#consolidated-checkpoint-decisions) and [parallel design boundary](PHASE4E_CHECKPOINT.md#parallel-agy-design-assignment).

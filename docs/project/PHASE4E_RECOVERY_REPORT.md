# Phase 4E email recovery report | 14 December 2026

**Local capture only.** No real mail, legal text or hosted limiter. This addresses the [OD-15 mandatory recovery blocker](PHASE4D_OD15_RECOMMENDATIONS.md) in part. It does not close it.

## Implemented and locally verified (`auth-recovery.test.ts`)

| Blocker | Local control |
|---|---|
| First-claim denial | `POST /api/v2/auth/proof/rebind`. The mailbox holder presents a live signup or login proof that another browser requested. One guarded batch consumes it and issues a new proof for the same mailbox or account, bound to the presenting browser. The new secret is only mailed. It never grants a session, never releases or cancels another binding, and never links an identity |
| Repeated denial | Once the holder has a live proof, another browser cannot supersede it before expiry (unchanged 4D rule, now tested with the 60 s minimum) |
| Targeted quota exhaustion | Rebind charges `email_target` under the separate recovery rules (default 3/address/day), combined `all` mail and the `recovery` global reserve. Routine sends charge `routine` as well. Routine exhaustion never blocks recovery, and recovery never borrows routine capacity |
| Same-browser resend | Replacement only after `resendMinMs` (OD-15: 60 s). Earlier requests do nothing and charge nothing |
| Undelivered or unknown | Transport throw or 10 s timeout returns `unknown`. No automatic retry. The proof stays valid; a resend after 60 s supersedes it |
| Replay | Proofs stay digest-only and single use. A rebound proof cannot be rebound again by its old secret |
| Scanner safety, enumeration | POST only with binding CSRF, exact Origin and Turnstile action `recovery`. Invalid, expired, spent, same-browser and unknown proofs return the same 202 and send nothing |

## Remaining blockers

1. Recovery needs a proof the holder received. If no mail arrives, the holder waits up to 30 minutes and can register again; an attacker who re-registers first at each expiry is limited by per-address caps but not prevented.
2. Distributed attackers can still exhaust shared combined and recovery budgets. Hosted edge admission, alerts and owner response are outstanding.
3. A response lost after proof consumption still requires a new proof. The session from the lost response stays bounded by restricted lifetimes. No automatic reconciliation endpoint exists.
4. `unknown` outcomes have no provider reconciliation (no real provider). Real delivery webhooks and suppression handling belong to a later milestone.
5. Recovery per-address caps are an engineering proposal and need owner review.

Signup and magic links remain disabled outside tests.

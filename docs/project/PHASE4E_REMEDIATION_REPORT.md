# Phase 4E local remediation

14 December 2026 · develop · uncommitted · **Production and Phase 4F HOLD**

[Findings and proposed changes](PHASE4E_CORRECTNESS_REVIEW.md) · [Test evidence](PHASE4E_FINAL_TEST_REPORT.md) · [Owner decisions](PHASE4F_READINESS_REPORT.md)

## Application changes

| ID | Outcome |
|---|---|
| E1 | **Partial.** A browser retaining the restricted cookie can refresh `GET /api/v2/auth/session`, recover CSRF and complete onboarding with current consent. A regression covers that existing behavior. A missing, revoked or expired session still blocks an adopted identity. No new recovery grant, deletion or proof replay. |
| E2 | **Corrected for the reviewed cases.** The lookup joins the exact signup proof digest and browser to pending transactions as of proof creation. It reads at most two candidates. A later tab cannot replace an earlier selection. Multiple candidates, a timestamp tie, an expired or adopted candidate, or a disabled provider give email-only onboarding. A later expiry cannot resolve earlier ambiguity. `verify-email` reports `data.adoptedProvider` on success. Existing guarded consumption and consent checks remain. |
| E3 | **Open.** Identity insert provenance requires a separate database security review. No changes to migrations 0001–0008 or the ownership model. Review all writers, historical records, operation binding and rollback before deciding on a forward migration. |
| E4 | **Local restriction.** The session view, link start and link callback now use the original mailbox proof time, with age from zero through ten minutes. Provider session creation alone never qualifies. Disabled, missing or stale eligibility removes the link action. Genuine action-specific reauthentication and linking approval remain open. |
| E5 | **Corrected locally.** Cancellation follows transaction checks. Mixed success/error, malformed errors and incomplete cancellation responses leave the transaction unclaimed. A validated denial closes as rejected. Provider failures close as failed. Unexpected storage errors return a fixed 303 retry redirect. No automatic resubmission. |
| E6 | **Corrected locally.** A trial routine ceiling of four per fixed minute leaves one slot under the shared five. Recovery can still exhaust the combined cap. A refused reservation rolls back proof replacement. The 60/20 daily and 1,500/500 per 30 days routine/recovery ceilings remain within 80 and 2,000 combined. No hosted policy is active. |
| E7 | **Updated.** The API, checklist, handoff and readiness report now distinguish local evidence from approval. The original 4E reports remain historical evidence. Their blanket recovery availability and freshness claims are superseded here. |

## Review still required

The pending lookup uses recorded times and browser context. It does not persist an explicit proof-to-transaction selection. Before exposure, independently review simultaneous requests, clock ordering, resend and rebind intent, and whether to require explicit selection. Keep adoption and linking disabled outside tests. Require a separately reviewed recovery policy for lost cookies, undelivered mail, repeated first claims and unknown delivery or write outcomes. Never retry an uncertain send or replay a consumed proof.

No R1–R11 or AUTH parity closure. R3 remains assigned to 4H. No live provider, external advisory, hosted capacity, browser or CI verification. No dependency, Wrangler configuration, legacy or deployment change. Incremental infrastructure cost is $0.

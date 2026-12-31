# Owner decisions record

14 December 2026 · Source: the owner's "Consolidated Owner Decisions and Conditional Implementation Authorization"
message. Kept outside the frozen 4E candidate. **4E independent acceptance outstanding. No implementation started.
Production HOLD.** None of these authorizes production changes or external provisioning.

Where a decision below differs from a specification or a recommendation in this folder, **this record governs**.

## Decisions

| ID | Approved direction | Effect on the specifications |
|---|---|---|
| OQ1 | Recover or restart expired, never-activated onboarding only after fresh mailbox verification and verified safe handling of associated records. Never delete active accounts or transfer identities | 4F §4: before any removal, show by test which identity, session, proof, consent and OAuth records exist and how each is handled |
| OQ2 | Additive local delivery-record migration at the next available number | 4F §6 |
| OQ3 | Explicit user-requested resend after cooldowns and limits. Replaced proofs invalidated atomically. Uncertain delivery never retried automatically | 4F §6 |
| OQ4 | Customer new-sign-in notices on with opt-out. Staff and critical security notices mandatory | 4F §9, 4G §8 |
| OQ5 | Same-browser masked-email confirmation | 4F §8 |
| OQ6 | Critical notices use combined and routine budgets, with priority capacity for them. Never the recovery reserve | 4F §9: see below |
| OQ7 | Grouped 4F and 4G after their entry gates, with an intermediate verification checkpoint | Supersedes "stop before 4G" in the 4F brief, once gates pass |
| OQ8 | Restricted 14-day deletion grace, authenticated cancellation, legal-hold safeguards | 4G §9 recommended design (restricted record) |
| OQ9 | Device and country collection deferred | 4G §5 |
| OQ10 | Provider unlinking deferred | 4G §4 |
| OQ11 | Email-change **activation** stays disabled until account-ownership, reauthentication and recovery safeguards are reviewed | 4G §6 may not be enabled; review precedes activation |
| OQ12 | SimpleWebAuthn preferred. Version and installation need separate approval after maintenance and advisory review | 4H entry gate |
| OQ13 | Proposed administrator enrollment and first-owner setup direction | 4H |
| OQ14 | Separately reviewed, audited recovery runbook, no undocumented authentication bypass | 4H owner recovery |
| OQ15 | One `owner` role at launch | 4H |
| OQ16 | Two independent passkeys, at most one synced | 4H |
| OQ17 | Owner-only Cloudflare Access on all administrative paths, plus application MFA and authorization | 4H, cutover |
| OQ18 | Separate authorized reviewer and protected preview | 4J |
| OQ19 | Tebex test-store direction, after legal review and separate provisioning authorization | Phase 5 S0 |
| OQ20 | Offline commerce preparation only if it does not delay authentication | Phase 5 S1–S2 |

### OQ6 implementation constraint

In the local limits, combined minus routine equals the recovery reserve exactly: 5−4 per minute, 80−60 per day,
2,000−1,500 per 30 days. A critical notice charged to the combined pool outside the routine pool would therefore use
recovery capacity. Priority capacity must be carved **inside** the routine caps. Its size is not yet set; propose it with
the 4F implementation.

**Resolved 14 December 2026:** the owner approved, for local use only, per minute / day / 30 days: ordinary 3/50/1,250,
critical 1/10/250, routine aggregate 4/60/1,500, recovery reserve 1/20/500, combined 5/80/2,000. Critical and ordinary are
counted apart. Reliable scheduling is still required before real critical-notification delivery.

## Gate status

| Gate, in order | Status |
|---|---|
| Independent 4E re-verification of F1 and C1–C3 (G0) | **Not supplied** |
| Owner acceptance of 4E | Pending the verdict |
| Git checkpoint authorization | Not given |
| `develop` publication approval | Not given |
| Green CI on the published revision | Not available |

The reviewer brief is `.wrangler/review-4e-9334ec2/REVIEWER_HANDOFF.md`: candidate (53 paths)
`6e07493a…3b83ceb`, proposed commit content `989d4373…b363d4e4`.

Checked 14 December 2026: `develop` at `9334ec2`, index empty, all 58 `SHA256SUMS.txt` entries match.

## Later

`TASK_TRACKER.md`, `PHASE4_APPROVED_DECISIONS.md` and the handoff are frozen candidate files. Carry these decisions into
them in the first change after the 4E checkpoint commit.

# Phase 4F implementation specification

14 December 2026 · **Planning only. 4F is on HOLD.** Entry gates: [4E checklist](../../project/PHASE4E_CHECKPOINT.md#before-local-4f).
Extends the [4F brief](../../project/PHASE4F_READINESS_REPORT.md) and the
[execution order](../../project/PHASE4E_CHECKPOINT.md#independent-review-and-corrections); where they differ, the
[approved decisions](../../project/PHASE4_APPROVED_DECISIONS.md) govern. Open choices are in
[OWNER_DECISIONS](OWNER_DECISIONS.md) (`OQ#`).

Boundary: isolated local D1, `@example.invalid` fixtures, mock challenge, capture mail. No route mounted in
`worker/src/index.ts`, no real delivery, no linking, no password, no staff work.

## 1. What already exists (reuse, do not rebuild)

| Capability | Where |
|---|---|
| Register, verify, magic link, consume, rebind, onboarding, session, logout | `worker/src/identity/routes.ts` |
| Single-use proofs, request records, rebind with provenance | `worker/src/lib/auth-token-store.ts`, migration 0009 |
| Capture mailer (`signup-verify`, `magic-link`), 10 s timeout, `unknown` without retry | `worker/src/lib/mailer.ts` |
| Atomic mail, recovery and source limits | `worker/src/lib/rate-limit.ts`, `identity/od15-policy.ts` |
| Proof lifetimes 30 min signup, 15 min login, 60 s same-browser resend | `od15-policy.ts` |

## 2. Gaps to implement

| ID | Gap |
|---|---|
| G1 | Stranded onboarding account with an adopted identity and no live session (E1) |
| G2 | No persistent delivery record; capture outbox is in memory, outcomes are only logged |
| G3 | No notice (link-free) messages, routing or budget class |
| G4 | No way for a confirmation page to learn the masked address or proposed provider before the POST (needed by C4 in 4I) |
| G5 | No landing-page contract for expired, used or other-browser links beyond the generic 400 |

There is deliberately **no** `/verify-email/resend` route. "Send again" repeats `/register` or `/magic-link`
with a new challenge, so the 60 s minimum, neutral 202 and budgets apply unchanged.

## 3. Email verification and magic links

Both flows: fragment token → page removes the fragment → user presses a button → `POST`. GET and HEAD never consume.

| Test (add only what is missing) | Expected |
|---|---|
| Expiry at TTL −1 ms, TTL, TTL +1 ms (30 min / 15 min) | success, 400, 400 |
| Double submit, concurrent submit | one grant, one `400 invalid_or_expired_token` |
| Superseded, replayed, wrong purpose, wrong browser | same 400, no cookie |
| Resend at 59 s / 60 s, same browser | no new proof, no charge / new proof, old one dead |
| Other browser requests while a proof is live | nothing issued until expiry, neutral 202 |
| Lost response after consume | `GET /session` shows the outcome; client never replays |

## 4. Interrupted onboarding recovery

| Account and browser state | Today | Required |
|---|---|---|
| No account, live proof, same browser | verify | unchanged |
| Live proof opened in another browser that requested it | rebind, direct adoption excluded | unchanged |
| Onboarding, live restricted session | `/onboarding/complete` | unchanged |
| Onboarding, no live session, **no** identity | `/register` issues a proof; consuming it replaces the row (0007) | unchanged, keep a regression test |
| Onboarding, no live session, **identity attached**, inside 24 h deadline | **no mail, no sign-in: stranded** | G1: resume |
| Same, deadline passed | stranded | **OQ1** |
| Live session held only by another, lost browser | `/register` silent until that session ends (15 min idle, 1 h) | accept; neutral copy |

**G1 design (inferred from trigger text, prove with a failing test first).**
1. `signupIntent`: issue a signup proof when the row is `onboarding`, has no live session and its deadline is ahead,
   even if an identity is attached.
2. `/verify-email`: if an onboarding user already owns `target_email`, take a *resume* branch instead of creating a
   user: in the claim batch set `users.last_op`/`updated_at` (guarded by status and deadline) and insert the onboarding
   session for the existing id. Ignore `adoptProvider`; return `adoptedProvider: null`.
3. Preserve identity, deadline and consent state. Never extend `onboarding_expires_at` (trigger forbids it).

Expected schema change: none. Tests: one account, one identity, no duplicate grant, race of two resumes, deadline
boundary, rebound proof, forced late failure leaves the row unchanged.

## 5. Local email capture

- Extend `MailTemplate` and `MailMessage` so notices carry no link. Keep the `@example.invalid` rule, exact-origin and
  fragment-only checks for links, the capacity bound and idempotency refusal.
- Tests read `drain()`. No HTTP outbox route exists in any environment.
- A mock transport script selects each outcome: accept, reject, suppress, delay, throw, hang.

## 6. Delivery reconciliation

Needs one additive migration (**OQ2**; next free number at authorization, currently 0010).

`mail_deliveries`: `id` (the idempotency key: proof id or notice id), `template`, `class` (`routine`, `recovery`,
`critical`), `state`, `created_at`, `updated_at`. **No address, link, token or body.**

| State | Set by | Next |
|---|---|---|
| `pending` | inserted in the same batch as proof issue and budget reservation | any below |
| `accepted` | transport `sent` or `duplicate` | `delayed`, `suppressed`, `rejected` |
| `rejected` | transport refusal | final |
| `suppressed` | recipient on suppression (simulated) | final |
| `delayed` | transport reports deferral | `accepted`, `rejected` |
| `unknown` | throw, timeout, or `pending` older than 60 s | `accepted`, `rejected`, `suppressed` |

Rules: one row per logical operation; reconcile before the server creates a new operation; the server never resends;
late acknowledgements may only move forward; a repeated reconciliation is a no-op; budget is debited once and never
refunded. A user's own resend after 60 s is a new operation that supersedes the old proof (**OQ3**). HTTP responses
never reveal any state. Purge with proof metadata (7 days). Provider webhooks and real suppression stay deferred.

## 7. Email templates

Synthetic development wording, plain text first, no images, tracking, remote assets or personal greeting.
Subject prefix `[Dev]`.

| Template | Class | Subject | Body essentials | Phase |
|---|---|---|---|---|
| `signup-verify` | routine / recovery | Confirm your email | Link, 30 minutes, same browser, "ignore if not you" | 4F |
| `magic-link` | routine / recovery | Your sign-in link | Link, 15 minutes, same browser, single use | 4F |
| `new-sign-in` | routine | New sign-in to your account | Time, method; no IP. Opt-out | 4F routing, **OQ4** trigger |
| `email-change-confirm` | routine | Confirm your new email | Link, same browser session | 4G |
| `email-changed` | critical | Your email address was changed | Masked new address, to the **old** address | 4G |
| `deletion-scheduled` / `deletion-cancelled` | critical | Account deletion scheduled / cancelled | Purge date, how to cancel; no capability link | 4G |
| `sign-in-method-changed` | critical | A sign-in method changed | Provider name | disabled until linking |
| `staff-security` | critical | Administrator security change | Action, actor, time | 4H |

## 8. Expired-link handling

The server keeps one answer, `400 invalid_or_expired_token`. It never says why.

| Situation | Page behaviour |
|---|---|
| No fragment | "Open the newest link from your email" + request form |
| 400 on confirm | "This link is invalid or has expired" + request a new link; refresh `/session` first and, if signed in, continue |
| Proof from another browser (before POST, from G4) | Offer rebind: enter the address, pass the challenge, neutral 202 |
| 429 / 503 | Keep the token in memory, offer manual retry. No automatic retry |
| Page reloaded after fragment removal | Treat as "no fragment" |

**G4 (OQ5):** `POST /api/v2/auth/proof/inspect { token, purpose }`, binding CSRF, rate limited, never consumes. Returns
`{ usableHere, maskedEmail?, providerOffered? }` **only** when the proof's binding matches this browser; any other
case returns `{ usableHere: false }`. It discloses data to a token holder, so it needs reviewer approval.

## 9. Notification budgets

| Pool | Minute / day / 30 days | Used by |
|---|---|---|
| Combined (hard cap) | 5 / 80 / 2,000 | everything |
| Routine | 4 / 60 / 1,500 | signup, magic link, login notices |
| Recovery reserve | — / 20 / 500, 3 per address per day | rebind only |
| Per address | 1 / 3 per hour / 10 per day | signup and login mail |

Approved: login notices use routine capacity, never the recovery reserve. **Proposed (OQ6):** critical notices also
charge combined + routine and never the reserve; a notice refused by budget is recorded `pending` and sent once when
capacity returns (never attempted, so this is not a resend). Customer login notices default on with opt-out; critical
and staff notices ignore preferences. Preference storage is in the [4G spec](PHASE4G_SPEC.md#8-notification-preferences).

## 10. Exit criteria

- Matrix rows and tables above covered by positive, failure and race tests; one full `npm run check` at the end.
- Fresh and populated upgrade, replay, foreign-key check and pre-upgrade copy if a migration is added.
- Asset and Worker bundle isolation unchanged; defaults off; no network traffic.
- E3 and E4 status recorded. Stop for owner review (or continue into 4G only if **OQ7** was approved).

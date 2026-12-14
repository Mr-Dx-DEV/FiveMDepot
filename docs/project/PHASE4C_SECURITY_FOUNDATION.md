# Phase 4C security foundation | 14 December 2026

**Local library foundation, not exposed.** No route, middleware registration, cookie, endpoint, secret binding, provider call, mail or Cron Trigger was added. The modules below are imported only by tests (asserted in `identity-security.test.ts`). Native Web Crypto and existing Zod/Hono only; no new dependency.

## Modules

| Module | Purpose |
|---|---|
| `domain/identity-policy.ts` | OD-6 lifetimes, proof lifetimes, provisional OD-14 retention, session window and touch maths |
| `domain/auth-state.ts` | R4 restricted states. Deny-by-default action map |
| `domain/email-address.ts`, `domain/display-name.ts` | One canonical email policy (no alias rules, IDNA domain); OD-11 display names |
| `lib/identity-crypto.ts` | 256-bit tokens, strict base64url, SHA-256 digests, HKDF-SHA-256 domain-separated HMAC keys, constant-time verify |
| `lib/session-cookie.ts` | `__Host-fd_session` / `__Host-fd_bind`: Secure, HttpOnly, SameSite=Lax, Path=/, no Domain, no Max-Age |
| `lib/session-store.ts` | Issue, rotate, look up, touch, revoke one, revoke all |
| `lib/auth-token-store.ts` | Issue (supersede previous) and consume single-use email capabilities |
| `lib/user-store.ts` | Statement builders for signup, onboarding, identity link, email verification, activation, security-version bump |
| `lib/atomic-guard.ts` | Guarded batches, error classification without SQL text, R10 reconciliation |
| `lib/csrf.ts` | Exact Origin and host check, context-bound CSRF token, 419 middleware factory |
| `lib/rate-limit.ts` | All-or-nothing D1 reservations, IPv6 /64 minimisation |
| `lib/security-events.ts` | Allowlisted telemetry, optional commit-gated insert |
| `lib/identity-retention.ts` | Bounded purge by provisional OD-14 periods. Not scheduled |

## Sessions

- Cookie value: 32 random bytes, base64url (43 characters). D1 key: SHA-256 of the decoded bytes. A database copy yields no usable cookie. Non-canonical encodings and repeated cookie names are rejected.
- Lifetimes (OD-6): customer 24 h idle / 7 d absolute; staff 30 min / 8 h; restricted states 15 min / 1 h (proposed). No persistent login. Enforced in code and again by D1 triggers.
- Every lookup rechecks revocation, idle and absolute expiry (equality denies), account status and security version against the primary. Touch writes at most every five minutes, compare-and-set on the previous `last_seen_at`, capped at the absolute limit, and cannot revive an expired or revoked row.
- Rotation (sign-in, elevation, recovery, reauth): revoke the presented live session and insert its successor in one batch; a stale, expired, revoked or foreign session issues nothing. The token is returned only after commit.
- Revocation is immediate: one session (scoped by user), all sessions, any status change, any security-version bump.
- Staff sessions cannot be inserted until 4H replaces `sessions_staff_disabled`.

## Atomic guards (R2)

D1 runs a batch as one transaction and rolls back on any failing statement, but a conditional update matching zero rows is still success (verified locally). Each guarded transition therefore marks the row it claims with a fresh operation id and inserts an `auth_operations` row whose NOT NULL `target_id` is read back through that mark. A lost claim makes the insert fail and rolls back every dependent effect placed after it, including success audit and session issuance. Verified by: zero-row abort including an unconditional audit row, late-effect failure injection, an eight-way race (one account, one operation, one audit row), concurrent rotation (one successor) and operation replay. `findOperation` reconciles a lost response by id, actor, kind and target type without re-running anything (R10).

## CSRF and Origin (R7)

`requireOriginAndCsrf` rejects with **419 `csrf_failed`** any non-GET/HEAD/OPTIONS request whose URL origin is not the configured origin (aliases, IPs), whose `Origin` is missing, `null`, foreign or repeated, whose `Sec-Fetch-Site` is present and not `same-origin`, or whose `X-CSRF-Token` is not the HMAC of the current context (session public id or pre-auth binding digest). Covers anonymous and bodyless writes. The configured origin must be an exact serialized origin (HTTPS, or `http://localhost` for local) and is never derived from `Host`. Not mounted.

## Rate limiting (R8)

Dimensions `source`, `account`, `email_target`, `action`, `global_cost`. Buckets are HMAC-SHA-256 of environment, action, dimension, window and subject under a dedicated key; IPv6 sources are reduced to /64 before hashing. All dimensions of one attempt are reserved in one batch; a counter past its cap fails the `rate_limit_cap` CHECK and nothing is charged, so a denied request never drains the global budget. A cap of 0 disables an action. Any storage error denies. A 20-request concurrent burst against a cap of 5 admitted exactly 5. **No limits are configured or active**; values belong to OD-15. Fixed windows can admit up to twice the cap across a boundary.

## Privacy and logging

Never stored: raw session or email tokens, provider tokens, codes, IP addresses, countries, device labels. Security events accept allowlisted names, keys and slug values only (emails, bearer strings and unknown keys are rejected). Identity modules contain no logging calls (asserted). Key material is derived per environment from one root of at least 32 bytes; no root secret is read or bound in 4C.

## Security findings R1–R11

| ID | Status after 4C | Evidence / remaining |
|---|---|---|
| R1 critical | **Partially implemented** | DB: verified mailbox only with a proof consumed by the same operation and instant for the same address and user; activation needs verified email and display name; signup intent has no user row; taken address fails atomically, no merge. Pending 4D: consent (OD-13), signup/claim flows and contract tests, attacker pre-signup end to end |
| R2 critical | **Partially implemented** | Guard primitive and its race, zero-row and late-failure tests pass on local D1. Each 4D–4H transition must use it and add its own tests. Not closable before flows exist |
| R3 high | **Pending (4H)** | Only fail-closed staff block and no seeded account. Roles, last-owner count, bootstrap marker deferred (OD-8) |
| R4 high | **Partially implemented** | Restricted states in schema and action map; rotation primitive; staff blocked. Pending: per-route enforcement, staff MFA, step-up |
| R5 high | **Pending (4E)** | Identity uniqueness and immutability only |
| R6 high | **Partially implemented** | Hashed purpose-bound single-use proofs, browser binding, supersession, expiry equality denies. Pending: fragment landing, POST confirmation, mail, scanner tests |
| R7 high | **Partially implemented** | Origin/host/CSRF primitives and 419 middleware tested. Pending: mounting, session GET contract, CSP/no-store/no-referrer on identity responses |
| R8 high | **Partially implemented** | Atomic all-or-nothing reservations tested. Pending: OD-15 values, wiring, Turnstile, mail budgets |
| R9 medium | **Partially implemented** | Provisional retention and bounded purge, deletion blocked pending OD-12. Pending: consent versioning, holds, schedule, restore drill, legal review |
| R10 medium | **Partially implemented** | Unique operation ids, replay rejected, reconciliation lookup. Pending: UI reconfirmation and route idempotency |
| R11 low | **Partially implemented** | `csrf_failed` / 419 added to the envelope types. Pending: full status contract with routes |

**No finding is resolved.** Closure requires the complete acceptance tests in the correction plan, the flows that use these primitives, and independent review.

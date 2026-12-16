# Phase 4D authentication security report | 14 December 2026

**Local evidence only. None of R1–R11 is resolved. Independent review and hosted verification are still required.** Scope: [implementation report](PHASE4D_IMPLEMENTATION_REPORT.md). Requirements: [correction plan](PHASE4_SECURITY_CORRECTION_PLAN.md).

## Session security (verified locally)

- Tokens are 256-bit random values. Sessions are stored only as SHA-256 digests; email proofs as HMAC digests under a purpose key.
- Cookies are `__Host-fd_session` and the pre-auth `__Host-fd_bind`, with `Path=/; Secure; HttpOnly; SameSite=Lax`, no Domain and no Max-Age.
- Session tokens never appear in a response body, log, security event or limit row. A synthetic-marker test checks responses, console output and every identity table.
- Expiry:
  - Customer sessions: 24 h idle and 7 d absolute. Six days of activity still end at 7 d.
  - Onboarding sessions: 15 min idle and 1 h absolute, with a 24 h deadline.
- The session rotates on activation. The old cookie gets 401 and the old CSRF token 419.
- Fixation: a planted cookie is never adopted; a new token is issued.
- Logout revokes immediately and clears the cookie; a second use gets 401. Logout-all revokes every session and pending proof of the bearer only, and ignores any `userId` in the body.
- Restricted sessions can call only their listed actions: logout-all from onboarding gets 403, and completing onboarding again on a full session gets 403.

## CSRF, Origin and authorization

- Every POST requires:
  - an exact Origin equal to `SITE_ORIGIN`;
  - a `Sec-Fetch-Site` that is not cross-site;
  - an HMAC CSRF token bound to the session, or before sign-in to the binding cookie.
- Tested 419 cases: missing token, wrong token, another browser's token, null or missing Origin, foreign Origin, port alias, the `127.0.0.1` host alias, `Sec-Fetch-Site: cross-site`, and a form-encoded body.
- A session-bound token is refused on anonymous routes, and a binding token on session routes.
- Other request failures: non-JSON content types get 415, bodies over 4 KiB get 413, malformed JSON gets 400, and unknown fields such as `role` get 422 under strict Zod schemas.
- Authorization is resolved only on the server, from the D1 session state, the user status and `allowedActions`. The request body never supplies a user, role or permission.
- All `/api/v2/auth` responses send `Cache-Control: no-store`, `Pragma: no-cache`, `Referrer-Policy: no-referrer`, CSP `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'` and same-origin CORP. CORS is not enabled.

## Consent (OD-13, technical only)

- Versions are immutable and synthetic: `synthetic-terms.1` and `synthetic-privacy.1` exist only in tests.
- Terms need explicit `acceptTerms: true` and Privacy a separate `acknowledgePrivacy: true`, both with the exact current versions.
- The database refuses any consent record not written by the owner's own activation operation in the same batch, including records for other users, from sealed operations, with stale versions or with the wrong action.
- If a version changes before completion, the server returns 409 and the user must accept again.
- No final legal wording exists, and none was invented.

## Abuse prevention (OD-15, test thresholds only)

- **Order of checks.** Atomic D1 reservations always run before any costly work: loud per-source limits (an IPv6 /64 and an IPv4 address with its mapped alias share a bucket), then the per-action global ceiling with paired windows against boundary bursts, then Turnstile, then a single-use token replay reservation, then silent per-address and global mail budgets (still a neutral 202), then per-account limits on authenticated writes.
- **Turnstile mock.** It fails closed on a missing token, wrong hostname, wrong action, a stale or future timestamp, error codes, a malformed answer, a throw, or a 5 s timeout.
- **Proposed thresholds for owner review.** These come from the [threat model](AUTH_SECURITY_THREAT_MODEL.md) section 6 and are not configured anywhere:

| Limit | Proposal |
|---|---|
| Register | 5 / 60 s per network, 3 / address / hour |
| Magic link | 5 / 60 s per network, 3 / address / hour, 10 / address / day silent |
| Proof submission | 10 / 60 s per network, 5 failures / network / 15 min |
| Login (general) | 10 / 60 s per network |
| OAuth start (4E) | 20 / 60 s per network |
| Global mail | Below the chosen provider's free daily quota, with a reserve kept for recovery mail; confirm against current provider docs before activation |
| Per-action global ceiling | Still to be set; size it from the hosted CPU and D1 measurements |
| Proof lifetime and reclaim hold | Signup 30 min with a 10 min hold; login 15 min with a 5 min hold |

## R1–R11 status (4D-applicable parts)

| ID | 4D contribution | Status |
|---|---|---|
| R1 | The intent carries only an address. Mailbox proof comes before any account exists. Profile and consent are collected fresh from the proven claimant. Re-registration of an existing account is a silent no-op. Pre-hijack, parallel-claim and changed-terms tests pass | Partially implemented, locally verified. **OPEN.** Provider binding comes in 4E |
| R2 | Every transition is one guarded batch. Concurrent verify, consume and complete each give exactly one winner. A forced consent failure rolls back activation and rotation. Cookies are set only after commit | Locally verified. **OPEN.** Hosted D1 deferred-constraint behaviour is unverified (known workerd diagnostic) |
| R3 | None (4H) | Deferred |
| R4 | The onboarding allow-list is enforced. Rotation happens on activation, and full staff sessions are reserved | Partially implemented. **OPEN** (4H) |
| R5 | The pure state, PKCE, claim and linking functions are mock-tested. No route exists | Partially implemented, Deferred to 4E. **OPEN** |
| R6 | Proofs are digest-only, browser-bound, single-use and superseded. Links carry the token in the fragment. GET and HEAD never consume (404). Scanners without the binding get 419 and the token stays valid. One message per proof | Partially implemented. **OPEN.** Landing page and history and referrer checks belong to 4I |
| R7 | The full matrix above | Locally verified. **OPEN** pending a hosted header check |
| R8 | Atomic, all-or-nothing reservations, fail-closed Turnstile, silent mail budgets | Locally verified with test thresholds. **OPEN** (OD-15 thresholds, managed widget, spend caps) |
| R9 | Versioned and immutable consent; tokens kept out of storage | Partially implemented. **OPEN** (deletion and retention in 4G) |
| R10 | Operation IDs are bound to actor and target. Duplicate delivery is refused by idempotency key. Double submits give one effect | Partially implemented. **OPEN.** After a lost response the user requests a new link; there is no replay |
| R11 | Contract codes: 419, 403, 401, 409, 413, 415, 422, 429, 503, neutral 202 and empty 204 | Locally verified. **OPEN** (UI alignment in 4I) |

## Remaining risks

1. **Reclaim hold.** Anyone who can pass Turnstile can supersede an owner's proof once it is older than the hold, which forces a fresh request. The impact is delay only: the proof never reaches the attacker. The hold length needs review.
2. **Per-address silent cap.** An attacker who exhausts it also delays the owner's mail. This is a deliberate trade-off against mailbox flooding, kept with no lockout and no disclosure. It needs review under OD-15.
3. **Timing.** Deferred work equalizes response bodies, headers and timing on the request path. In production `ctx.waitUntil` would carry the work. Side channels through mail arrival timing remain, as with any email flow.
4. **Lost response (R10).** A proof consumed whose response is lost cannot be replayed; the user requests a new link.
5. **Hosted behaviour is unverified:** D1 deferred constraints, CPU per route on the Free plan, real Turnstile, mail delivery, and the header path through Access.
6. The `wrangler.jsonc` development environment still has no identity keys. The router has only a test factory, so wiring a real factory needs separate authorization.
7. The known workerd `broken.inputGateBroken` diagnostic from the 4C direct-unsealed-claim test still appears once per full run, as documented in [PHASE4C_FINAL_TEST_REPORT](PHASE4C_FINAL_TEST_REPORT.md).

**Requires independent review** before any exposure: the 0006 trigger predicate, the claim and reclaim logic, the enumeration equivalence and the limit ordering.

# Phase 4D implementation report | 14 December 2026

**Status: implemented and locally verified. Signup and magic links are off by default. The deployed Worker does not mount the identity routes. Not committed. Production remains on HOLD.** The authorization covered local Phase 4D only. Phase 4E has not started. Security review: [PHASE4D_AUTH_SECURITY_REPORT](PHASE4D_AUTH_SECURITY_REPORT.md). Test results: [PHASE4D_TEST_REPORT](PHASE4D_TEST_REPORT.md). Next milestone: [PHASE4E_READINESS_REPORT](PHASE4E_READINESS_REPORT.md).

Baseline: `develop` at `bf37176` (docs), with implementation checkpoint `6e59875` and 309/309 tests. All Phase 4C guards, triggers and tests are kept. Migrations 0001–0005 are unchanged, including the signed-off 0004.

## Status legend

| Label | Meaning |
|---|---|
| Implemented | The code exists in the working tree |
| Locally verified | Covered by passing local Vitest/workerd tests on synthetic data |
| Partially implemented | Only the parts that belong to 4D exist |
| Disabled | Present but switched off by default, or unreachable in the deployed Worker |
| Deferred | Belongs to a later milestone |
| Blocked | Waits on an owner decision or a separate authorization |
| Requires independent review | Needs an independent reviewer before any exposure |
| Requires hosted verification | Needs an authorized check on preview D1 or a browser |

## Isolation model

- The router is `worker/src/identity/routes.ts`. It is created only through `identityRoutes(factory)` and mounted only by tests via `createApp({ register })`. `worker/src/index.ts`, `app.ts` and `routes/*` do not import it, so every `/api/v2/auth/*` path returns 404 in the deployed and preview Worker. A test and a bundle check confirm this: the preview dry-run bundle contains no `identityRoutes`, mailer, Turnstile mock or `consent_records` reference.
- The factory has to return a runtime with `environment: 'development'` and an origin that exactly equals `SITE_ORIGIN`. If either check fails, all routes answer 404 (tested with a production environment, a mismatched origin and a null runtime).
- Transports are typed as test-only: `MailSender.transport: 'capture'`, `TurnstileVerifier.transport: 'mock'`, `ProviderAdapter.live: false`. No real transport exists.
- `wrangler.jsonc` vars stay exactly ENVIRONMENT, LOG_LEVEL and SITE_ORIGIN. No bindings, secrets or dependencies were added.

## Endpoints (`/api/v2/auth`, test runtime only)

| Method and path | Purpose | Guard | Success | Status |
|---|---|---|---|---|
| GET `/session` | State, allowed actions, method discovery, deadlines, CSRF; mints the `__Host-fd_bind` pre-auth binding cookie | none (read) | 200 | Implemented, locally verified |
| POST `/register` | Registration intent `{email, turnstileToken}` only | binding CSRF, `features.signup`, Turnstile, limits | neutral 202 `check_email` | Implemented, **Disabled** by default |
| POST `/verify-email` | Consume the mailbox proof (fragment token, initiating browser) → onboarding user and restricted session | binding CSRF, `features.signup`, limits | 200 session view | Implemented, Disabled by default |
| POST `/onboarding/complete` | Fresh display name, Terms acceptance and Privacy acknowledgement (exact current versions), activation, rotation | session CSRF, `onboarding.complete_profile`, account limit | 200 active view | Implemented, locally verified |
| POST `/magic-link` | Login initiation (passwordless email link) | binding CSRF, `features.magicLink`, Turnstile, limits | neutral 202 | Implemented, Disabled by default |
| POST `/magic-link/consume` | Consume the login proof → new full session, safe `next` | binding CSRF, `features.magicLink`, limits | 200 view + `next` | Implemented, Disabled by default |
| POST `/logout` | Revoke the bearer session | session CSRF, `session.logout` | 204 + cleared cookie | Implemented, locally verified |
| POST `/logout-all` | Revoke every session and outstanding proof of the bearer | session CSRF, `customer.sessions`, account limit | 204 + cleared cookie | Implemented, locally verified |

The design changed in two places, and [AUTH_API_DESIGN](AUTH_API_DESIGN.md) now records both. First, `/register` no longer takes a profile or consent; R1 says these are collected only after mailbox proof. Second, a new `/onboarding/complete` route holds that step. There are no Google, Discord, password, resend or recovery routes; tests confirm that `/google/start` and `/discord/callback` return 404.

## Files

**Created:** `worker/migrations/0006_identity_consent_login.sql`; `worker/src/identity/{routes,runtime}.ts`; `worker/src/lib/{consent-store,turnstile,mailer,oauth-provider}.ts`; `worker/src/domain/{oauth,safe-redirect}.ts`; `worker/test/workers/{auth-routes,auth-consent,auth-foundations}.test.ts`; `worker/test/workers/support/auth-harness.ts`; the four 4D reports.

**Modified:**

- `worker/src/app.ts`: `/api/v2/auth` responses, including 404s, get `no-store`, `no-referrer`, a strict `default-src 'none'` CSP and same-origin CORP.
- `lib/auth-token-store.ts`: optional proof `ttlMs` (60 s up to the policy maximum) and a bounded `reclaimBefore` hold.
- `lib/session-store.ts`: `revokeCurrentSession`, and `revokeAllSessionsForBearer`, which does a guarded claim and bumps `security_version`.
- `lib/user-store.ts`: creates a user from the claimed signup proof; releases abandoned onboarding.
- `lib/atomic-guard.ts`, `lib/security-events.ts`, `lib/errors.ts`, `lib/csrf.ts`: new trigger codes, events, error types and an exported message.
- `test/workers/identity-upgrade.test.ts`: still asserts 0001–0005 exactly; adds 0006 upgrade coverage.

## Database (migration 0006, additive)

- `consent_documents`: (document, version) is immutable. The trigger enforces UTC times, `effective_at >= created_at`, monotonic effective dates, no update, delete or replace, and a restricted version label.
- `consent_records`: append-only. Terms must be `accepted` and Privacy `acknowledged`. The insert trigger requires the same unsealed `user.transition` operation that activates this verified user at that instant, with the version currently in effect. One signup record per document per user.
- `sessions_require_claim` is replaced. The 0005 branches are copied verbatim. A full customer session now also needs a login proof that was consumed in the same batch, at the same instant, for the same user and security version, and that is still unsealed. A test proves that one proof cannot mint two sessions or a session for another user, and that a stale proof fails.
- Validation:
  - Fresh replay of 0001–0006 into a scratch persistence directory through `wrangler d1 migrations apply --local`: six applied, `PRAGMA foreign_key_check` clean, six consent triggers present.
  - The upgrade test applies 0001–0005 twice, then all six twice, and runs an FK check.
  - The developer's local `fivemdepot-dev` was not changed. It still lists 0004–0006 as pending.
  - No remote migration was run.

## Registration and login architecture

1. **Intent.** POST `/register` with binding CSRF. Then:
   1. Loud source and action limits (429).
   2. Turnstile check (403), then a single-use replay reservation.
   3. A neutral 202.
   4. After the response, `rt.defer` runs the work: silent per-address and global mail budgets, release of abandoned onboarding, then a guarded signup proof issue bound to the browser's binding digest. The proof is HMAC-digested; the raw token exists only in the mail. Then capture delivery with an idempotency key.

   The response is byte-identical for new, onboarding and existing addresses, and no mail is sent before it (tested).
2. **Mailbox proof.** The link is `/auth/verify#token=…` (fragment, never a query). POST `/verify-email` must come from the initiating browser (binding cookie and CSRF). One guarded batch consumes the proof, creates the onboarding user (verified now, deadline +24 h), issues a restricted session (15 min idle / 1 h absolute) and writes events. The cookie is set only after commit.
3. **Completion.** POST `/onboarding/complete` checks that the submitted versions equal the current ones (409 `consent_outdated` otherwise). One batch then activates the user, writes two consent records, seals the operation and rotates to a full customer session (24 h idle / 7 d absolute). Any failure rolls back all of it (tested).
4. **Login.** POST `/magic-link` issues a login proof only for an active, verified user, using the same neutral, deferred and budgeted path. POST `/magic-link/consume` mints a new full session in the consuming batch. A planted session cookie is never adopted.
5. **Claimant recovery.** A live proof can be superseded by another browser only once it is older than a hold (proposed: signup 10 min, login 5 min). A stranger therefore cannot keep cancelling the owner's fresh link, and a squatter can delay the owner by at most the hold. Abandoned onboarding releases the address once its deadline passes or it has no live restricted session.
6. **Logout-all.** A guarded revoke of the bearer, plus `security_version + 1`. The 4C triggers then revoke every other session and void outstanding proofs.

Test runtime proof lifetimes: signup 30 min, login 15 min. Remember-me stays disabled.

## Mock-only foundations for Phase 4E (not wired to any route)

- `oauth-provider.ts`: S256 PKCE (checked against the RFC 7636 Appendix B vector), random state, verifier and nonce (Google), and authorization URLs. The transaction stores only SHA-256 digests.
- `oauth.ts`: callback checks (binding, provider, state, replay, expiry, ambiguity, cancellation, issuer, session for linking), Google claim validation (iss, aud, azp, exp, iat skew, nonce, sub; email verified only on a strict `true`), Discord decimal-string IDs, and a linking policy that never links by email.
- `createMockProvider`: runs synthetic claims through the same validators and fails closed.

There is no signature verification, no token exchange and no network; Phase 4E must use a reviewed library for those. Status: **Partially implemented, Deferred to 4E**.

## Not done in 4D (by scope)

Password authentication, legacy import, administrator bootstrap, live MFA, the frontend (landing pages for `/auth/verify` and `/auth/sign-in` do not exist), real mail, real Turnstile, real OAuth, resend and recovery routes (4F), profile and session management (4G), deployment, remote D1, commits and pushes.

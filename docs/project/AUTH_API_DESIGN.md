# Authentication API design

> **14 December 2026 update.** The [owner decisions](PHASE4_APPROVED_DECISIONS.md) and [security corrections](PHASE4_SECURITY_CORRECTION_PLAN.md) govern this original proposal wherever they differ. Preserve original milestone IDs. Passwords and import are out of scope, staff MFA is mandatory. The [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record) is required before hosted deployment. No live setup. Use the [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md) for future instructions.

> **Phase 4D local implementation (14 December 2026).** The 4D subset below exists only behind a test-only runtime factory. The deployed and preview Worker answers 404 for every `/api/v2/auth` path. Signup and magic links are disabled by default. Contracts as implemented: [PHASE4D_IMPLEMENTATION_REPORT](PHASE4D_IMPLEMENTATION_REPORT.md#endpoints-apiv2auth-test-runtime-only). Changes from this proposal:
> - `register` takes only `{ email, turnstileToken }`. The display name and consent are collected after mailbox proof by the new `POST /api/v2/auth/onboarding/complete` with `{ displayName, acceptTerms: true, termsVersion, acknowledgePrivacy: true, privacyVersion }` (R1).
> - Before sign-in, a `__Host-fd_bind` binding cookie and binding-bound CSRF protect anonymous POSTs. Proof links carry the token in the URL fragment and must be consumed by the initiating browser.
> - `magic-link` has no `remember` field, because remember-me is disabled.
> - `magic-link/consume` takes `{ token, returnTo? }` and returns a safe internal `next`.
> - `/session` returns `state`, `allowedActions`, `onboarding` and `methods` with `password`, `google`, `discord` and `passkey` set to false.
> - [Independent 4D corrections](PHASE4D_INDEPENDENT_REVIEW.md) keep live proofs bound through expiry. Logout takes no body or an empty object. Logout-all also tolerates an ignored UUID userId. Only the authenticated bearer determines revocation. Storage failure returns 503.
> - New error type `409 consent_outdated`, plus `413` for oversized bodies.

> **Phase 4G accepted locally (15 December 2026).** Section 6 as built lives under `/api/v2/account` behind the test runtime only (shipping Worker: 404). Reauthentication is `POST /api/v2/account/reauth { action: export | delete | deletion_cancel }` plus `POST /api/v2/account/reauth/confirm { token }` with single-use, 10-minute, action-, session- and browser-bound grants. The `reauthenticate` endpoint and `reauthenticated_at` below are superseded. Email change, linking and unlinking stay disabled. `/session` adds `pendingDeletion`. New errors: `403 account_pending_deletion`, `409 reauth_pending`, `409 reauth_action_unavailable`, `429 export_limited`. Contracts: [PHASE4G_IMPLEMENTATION_REPORT](PHASE4G_IMPLEMENTATION_REPORT.md#endpoints-apiv2account-test-harness-only).

> **Phase 4E local implementation (14 December 2026).** Still test-injection only, with providers disabled by default. Contracts: [PHASE4E_IMPLEMENTATION_REPORT](PHASE4E_IMPLEMENTATION_REPORT.md#routes-test-injection-only).
> - OAuth starts with `POST /api/v2/auth/oauth/{google|discord}/start` (`{ returnTo? }`, binding CSRF). It returns `{ data: { authorizationUrl } }`; the page navigates there. Linking uses `POST /api/v2/auth/oauth/{provider}/link` (session CSRF, `customer.link_identity`, proof at most 10 min old, `oauthLink` flag), not `intent=link` on a GET.
> - `GET /auth/{provider}/callback` answers 303 to the stored safe path, `/auth?step=verify_email` (new subject: prove a mailbox in this browser) or `/auth?error=<slug>`. The slugs are `cancelled`, `invalid_request`, `expired`, `try_again`, `account_exists`, `identity_in_use`, `already_linked`, `account_unavailable`, `signup_disabled`, `reauthenticate` and `rate_limited`. They replace `oauth_cancelled`/`oauth_failed`.
> - `POST /api/v2/auth/proof/rebind` (`{ token, purpose: "signup" | "login", email, turnstileToken }`) returns neutral 202 for private proof outcomes after admission. Review C2: a fresh proof is issued only when `email` is the proof's own address and this browser made a live `/register` (signup) or `/magic-link` (login) request for that address. Otherwise nothing is sent. The fresh proof is marked rebound and can never adopt a provider (C1). A malformed `email` returns 422. Disabled routes, CSRF, malformed input, challenge failure, throttling and unavailable admission storage retain their usual errors.
> - `POST /api/v2/auth/verify-email` (`{ token, adoptProvider?: "google" | "discord" }`) returns the restricted session and `data.adoptedProvider` (`google`, `discord` or `null`). Review C3: adoption happens only when the claimant explicitly selects the provider in this request, and only through a proof this browser requested itself (never a rebound proof). Without a selection, or if the selection does not match the single eligible pending provider, verification continues email-only. Only one eligible provider pending before proof creation can be adopted. Ambiguous requests continue email-only. Recheck `/session` after a lost response without repeating the write.
> - `/session` provider methods require a flag, mock client, transport and limits. Link discovery also requires the link flag and an eligible active customer with mailbox proof at most ten minutes old. OAuth issuance alone is insufficient. A missing fresh proof at link start gives `403 reauthentication_required`.
> - Cancellation requires a validated denial. A provider failure or callback storage outage redirects to `/auth?error=try_again`. See [local corrections](PHASE4E_REMEDIATION_REPORT.md).
> - Password login, dedicated verification resend, MFA and unlinking remain unavailable.

> **Phase 4F local implementation (14 December 2026, accepted for isolated local use).** [Report](PHASE4F_IMPLEMENTATION_REPORT.md). Test-injection only.
> - There is no `/verify-email/resend`. "Send again" repeats `/register` or `/magic-link`; answers stay a neutral 202 and never reveal delivery state.
> - `POST /api/v2/auth/proof/inspect` `{ token, purpose: "signup" | "login" }`, binding CSRF and exact Origin, rate limited, never consumes. It returns `{ data: { usableHere: true, maskedEmail: "a***@example.invalid", providerOffered: "google" | "discord" | null } }` only to the browser the proof is bound to; every other case returns `{ data: { usableHere: false } }`.
> - Landing pages (`/auth/verify`, `/auth/sign-in`, built in 4I): read the token from the fragment, clear the fragment, call `proof/inspect`, show the masked address and any offered provider without preselecting it (C4), and POST only on a deliberate action. A lost response is resolved with `GET /session`, never by repeating the write.
> - `/verify-email` resumes an unexpired, stranded onboarding account for the same address (`adoptedProvider: null`). An expired one is replaced in the same batch as that verification; `/proof/rebind` never removes an account.

**Design for owner review · 14 December 2026.** The local 4D and 4E contracts above supersede the corresponding proposals below. The planned routes replace
the legacy `api/v1/auth.php` routes and `api/*-login.php` scripts listed in
[API_INVENTORY](API_INVENTORY.md#2-auth-apiv1authphp).

## 1. Conventions

- JSON routes live under `/api/v2/`. Browser redirect routes for OAuth live under `/auth/`.
- Success: `{ data, meta? }`. Failure: `{ error: { code, type, message, fields?, requestId } }`
  (existing `worker/src/lib/http.ts`). No stack traces, SQL or provider error text.
- Every body is validated with a strict Zod schema (unknown keys rejected). Bodies are
  `application/json` only; anything else returns `415`.
- **CSRF:** every non-GET request needs `Origin` equal to `SITE_ORIGIN`. Requests with a session also
  need `X-CSRF-Token`. Failure returns `419 csrf_failed` (keeps the status the current frontend
  already handles in `js/store.js`).
- Identity responses carry `Cache-Control: no-store`.
- Column legend: **Auth** = Public, Session (any signed-in user), Verified (signed in with a
  verified email), Recent (reauthenticated within 10 minutes), Staff (staff session with MFA),
  Staff+StepUp (staff, reauthenticated within 5 minutes). **TS** = Turnstile token required.
  **RL** = see [threat model §6](AUTH_SECURITY_THREAT_MODEL.md#6-rate-limiting-and-turnstile).

## 2. Session and status

| Method | Path | Auth | Purpose | Response |
|---|---|---|---|---|
| GET | `/api/v2/auth/session` | Public | Current user summary, CSRF token, enabled sign-in methods. Replaces `auth/me` (AUTH-4) | `{ user: { id, displayName, username, emailVerified, roles[], hasPassword } \| null, csrf, methods: { password, google, discord, magicLink, passkey } }` |
| POST | `/api/v2/auth/logout` | Session | Revoke the current session, clear cookie (AUTH-3) | `204` |
| POST | `/api/v2/auth/logout-all` | Session | Revoke every session of the user (action `session.logout_all`; also allowed during the deletion grace period, 4G review decision) | `204` |

## 3. Registration and verification

| Method | Path | Auth | TS | Body | Response |
|---|---|---|---|---|---|
| POST | `/api/v2/auth/register` | Public | Yes | `{ email, displayName, username?, password?, acceptTerms: true, acceptPrivacy: true, termsVersion, privacyVersion, turnstileToken }` | Always `202 { status: "check_email" }` |
| POST | `/api/v2/auth/verify-email` | Public | No | `{ token, adoptProvider? }` | `200` and a new session cookie, or `400 invalid_or_expired_token` |
| POST | `/api/v2/auth/verify-email/resend` | Public | Yes | `{ email, turnstileToken }` | Always `202` |

`password` is accepted only when the password feature flag is enabled (after D2). Field errors are
returned only for format problems (`fields.email: "Enter a valid email"`), never for existence.

## 4. Sign-in

| Method | Path | Auth | TS | Body | Response |
|---|---|---|---|---|---|
| POST | `/api/v2/auth/login` | Public | Yes | `{ email, password, remember, turnstileToken }` | `200 { user, csrf, next: "done" \| "mfa" }` or `401 invalid_credentials`. Same message for unknown email, wrong password, unverified email and suspended account |
| POST | `/api/v2/auth/magic-link` | Public | Yes | `{ email, remember, turnstileToken }` | Always `202` |
| POST | `/api/v2/auth/magic-link/consume` | Public | No | `{ token }` | `200 { user, csrf, next }` or `400 invalid_or_expired_token` |
| POST | `/api/v2/auth/mfa/verify` | Partial session | No | `{ method: "passkey" \| "totp" \| "recovery", response }` | `200 { user, csrf }`; rotates the session |
| GET | `/auth/google/start` | Public | No | Query `intent=login\|link\|reauth`, `return_to` | `302` to Google |
| GET | `/auth/google/callback` | Public | No | Provider query | `302` to `return_to`, or to `/auth?error=<code>` with a generic code |
| GET | `/auth/discord/start` | Public | No | As Google | `302` to Discord |
| GET | `/auth/discord/callback` | Public | No | Provider query | As Google |

"Partial session" is a session row with `mfa_verified_at` NULL for a user who has MFA. It can only
call the MFA endpoints and logout.

OAuth error codes shown to users are generic: `oauth_cancelled`, `oauth_failed`,
`account_exists_sign_in_first`, `identity_in_use`, `account_unavailable`.

## 5. Recovery

| Method | Path | Auth | TS | Body | Response |
|---|---|---|---|---|---|
| POST | `/api/v2/auth/password/forgot` | Public | Yes | `{ email, turnstileToken }` | Always `202` |
| POST | `/api/v2/auth/password/reset` | Public | No | `{ token, newPassword }` | `204` (all sessions revoked, no new session) or `400 invalid_or_expired_token` / `422` policy fields |
| POST | `/api/v2/auth/reauthenticate` | Session | No | `{ method: "password" \| "passkey" \| "totp", ... }` or start OAuth with `intent=reauth` | `204`; sets `reauthenticated_at` |

## 6. Account (customer dashboard)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v2/account/profile` | Session | Profile, verified email, connected providers, security summary |
| PATCH | `/api/v2/account/profile` | Session | `{ displayName?, username? }` (AUTH-5 name change) |
| POST | `/api/v2/account/email` | Recent | `{ newEmail }` → `202`; verification to new address, notice to old |
| POST | `/api/v2/account/email/confirm` | Public | `{ token }` → revokes sessions, `204` |
| POST | `/api/v2/account/password` | Recent | `{ newPassword }` set or change; revokes other sessions (AUTH-5) |
| GET | `/api/v2/account/identities` | Session | Linked providers and whether unlink is allowed |
| DELETE | `/api/v2/account/identities/:provider` | Recent | Unlink; `409 last_sign_in_method` if it would leave no method (AUTH-7) |
| GET | `/api/v2/account/sessions` | Session | Active sessions, current flagged |
| DELETE | `/api/v2/account/sessions/:id` | Session | Revoke one session (opaque public id, not the hash) |
| GET | `/api/v2/account/security-events` | Session | Last 50 events, redacted |
| GET | `/api/v2/account/passkeys` | Session | List passkeys |
| POST | `/api/v2/account/passkeys/options` | Recent | WebAuthn registration options |
| POST | `/api/v2/account/passkeys` | Recent | Verify and store a passkey |
| DELETE | `/api/v2/account/passkeys/:id` | Recent | Remove (blocked if it is a staff member's last factor) |
| POST | `/api/v2/account/export` | Recent | Request export (1 per 24 hours) |
| POST | `/api/v2/account/deletion` | Recent | Request deletion; sets `pending_deletion` and revokes sessions |
| POST | `/api/v2/account/deletion/cancel` | Magic link token | Cancel during the grace period |

Session ids exposed to the browser are a separate random public id or the row's `created_at` plus a
short HMAC, never the stored hash itself (the hash is the lookup key for the cookie).

## 7. Staff identity (Phase 4H)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/v2/admin/auth/step-up` | Staff | Passkey or TOTP; sets `reauthenticated_at` |
| POST | `/api/v2/admin/auth/totp/setup` | Staff+StepUp | Create unconfirmed TOTP secret, returns provisioning URI once |
| POST | `/api/v2/admin/auth/totp/confirm` | Staff+StepUp | Confirm with first code; issues 10 recovery codes once |
| POST | `/api/v2/admin/auth/recovery-codes` | Staff+StepUp | Regenerate codes; invalidates the previous batch |
| GET | `/api/v2/admin/users` | Staff `users.read` | Search users (prepared `LIKE` with escaped wildcards, under 50 bytes) |
| POST | `/api/v2/admin/users/:id/status` | Staff+StepUp `users.ban` | Suspend, ban, reactivate; revokes sessions |
| POST | `/api/v2/admin/users/:id/roles` | Staff+StepUp `roles.grant` | Grant or remove a role; last-owner protection; emails all owners |
| POST | `/api/v2/admin/users/:id/sessions/revoke` | Staff+StepUp `users.ban` | Revoke all sessions |
| POST | `/api/v2/admin/users/:id/mfa/reset` | Owner+StepUp | Admin factor reset with audit and email |
| GET | `/api/v2/admin/audit` | Staff `audit.read` | Read `activity_log` |

Every staff write adds an `activity_log` row in the same `db.batch()`.

## 8. Error types

| Status | Type | When |
|---|---|---|
| 400 | `invalid_or_expired_token` | Any one-time token failure (no detail about which) |
| 401 | `invalid_credentials` | Login failure |
| 401 | `unauthenticated` | Session missing, expired or revoked |
| 403 | `forbidden` | Missing permission or wrong session kind |
| 403 | `reauthentication_required` | Recent or step-up window expired |
| 403 | `email_verification_required` | Verified-only action |
| 403 | `turnstile_failed` | Siteverify failed |
| 409 | `last_sign_in_method`, `identity_in_use` | Unlink or link conflicts |
| 409 | `consent_outdated` | Submitted Terms or Privacy version is not the current one (4D) |
| 413 | `payload_too_large` | Identity body over 4 KiB (4D) |
| 415 | `unsupported_media_type` | Non-JSON body |
| 419 | `csrf_failed` | Origin or CSRF header check failed |
| 422 | `validation_failed` | Zod or password policy, with `fields` |
| 429 | `rate_limited` | Only where the response does not reveal account existence; silent limits answer `202` |

## 9. Tests required per endpoint (Phase 4J gate)

Unauthenticated, wrong role, missing or wrong CSRF header, foreign Origin, form-encoded body, bad
Turnstile, replayed Turnstile, expired and replayed tokens, enumeration parity (body and status), rate
limit thresholds, oversized input, and audit row presence for every staff write. These extend the
AGENTS.md §5 security-test rule.

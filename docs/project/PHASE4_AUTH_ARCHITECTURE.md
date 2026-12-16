# Phase 4 authentication architecture

> **14 December 2026 update.** The [owner decisions](PHASE4_APPROVED_DECISIONS.md) and [security corrections](PHASE4_SECURITY_CORRECTION_PLAN.md) govern this original proposal wherever they differ. Preserve original milestone IDs. Passwords and import are out of scope, staff MFA is mandatory. Local 4B awaits the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record). No live setup. Use the [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md) for future instructions.

**Proposal for owner review · 14 December 2026.** Architecture and research only. No code,
dependency, Cloudflare resource, provider account or migration was created. Phase 4 implementation
stays **blocked** until the owner approves it ([TASK_TRACKER](TASK_TRACKER.md#phase-4-identity)).
Evidence labels (Confirmed, Recommendation, Unverified) are defined in
[AUTH_PROVIDER_COMPARISON](AUTH_PROVIDER_COMPARISON.md#authentication-provider-comparison-phase-4a).

Companion documents: [provider comparison](AUTH_PROVIDER_COMPARISON.md) ·
[database design](AUTH_DATABASE_DESIGN.md) · [threat model](AUTH_SECURITY_THREAT_MODEL.md) ·
[API design](AUTH_API_DESIGN.md) · [cost analysis](AUTH_COST_ANALYSIS.md) ·
[email providers](EMAIL_PROVIDER_COMPARISON.md) · [OAuth setup](OAUTH_MANUAL_SETUP.md) ·
[implementation plan](PHASE4_IMPLEMENTATION_PLAN.md) · [owner decisions](PHASE4_OWNER_DECISIONS.md).

## 1. Decision summary

| Topic | Recommendation |
|---|---|
| Architecture | First-party identity module inside the existing Hono Worker, data in D1 (`fivemdepot-dev` for development and preview) |
| Libraries | oauth4webapi (OAuth/OIDC), `@simplewebauthn/server` (passkeys), `@oslojs/otp` (TOTP, after review), Zod. Primitives from Workers Web Crypto and `node:crypto` |
| Sign-in methods at launch | Continue with Google, Continue with Discord, email magic link. Email and password once D2 (Workers Paid) and the hashing benchmark are approved |
| Password hash | scrypt through `node:crypto`, OWASP-equivalent parameters chosen by benchmark. PBKDF2 through Web Crypto is **not** viable at the OWASP work factor (see §8) |
| Sessions | Opaque 256-bit tokens, SHA-256 hash stored in D1, `__Host-fd_session` cookie, idle and absolute expiry, revocation |
| Abuse controls | Turnstile on public forms, D1 counters for account and email limits, Workers Rate Limiting binding for per-IP bursts |
| Email | Resend as primary, Cloudflare Email Service as fallback after Workers Paid ([comparison](EMAIL_PROVIDER_COMPARISON.md)) |
| Administrators | Separate role grants, mandatory passkey MFA with TOTP backup, step-up reauthentication, shorter sessions, audit log, Cloudflare Access on admin paths as an extra layer |
| Plan | **Workers Paid (USD 5/month) before any password feature or customer email via Cloudflare** ([cost analysis](AUTH_COST_ANALYSIS.md)). No paid activation is authorised by this document |

## 2. Components

```
Browser (existing vanilla pages: auth.html, dashboard/*, admin/*)
   │  fetch /api/v2/*  (X-CSRF-Token header, same-origin cookies)
   │  GET  /auth/{google|discord}/{start|callback}   (top-level redirects)
   ▼
Worker "fivemdepot" (Hono)
 ├─ middleware: requestContext → securityHeaders → session (load, idle/absolute check,
 │              role and status recheck) → csrf (non-GET: Origin + header) → rateLimit
 ├─ routes/auth.ts        register, verify, login, magic link, logout, recovery, OAuth
 ├─ routes/account.ts     profile, identities, sessions, security settings, export, deletion
 ├─ routes/admin-auth.ts  step-up, MFA enrolment, admin session view (Phase 4H)
 ├─ domain/identity/*     pure rules: normalisation, password policy, linking decisions,
 │                        token purposes, role-permission map (unit-tested, no I/O)
 └─ lib/
     ├─ session.ts   token generation, hashing, cookie, rotation, revocation
     ├─ csrf.ts      HMAC-derived per-session token, Origin check
     ├─ password.ts  scrypt hash/verify, PHC-style encoding, rehash policy
     ├─ oauth.ts     oauth4webapi wrappers per provider
     ├─ webauthn.ts  SimpleWebAuthn wrappers
     ├─ turnstile.ts Siteverify client
     ├─ mail.ts      provider adapter interface + capturing adapter for tests
     └─ ratelimit.ts D1 counters + binding adapter
   │
   ├──► D1 DB: users, credentials, identities, sessions, tokens, roles, MFA, events, consents
   ├──► Google OIDC, Discord OAuth 2.0
   ├──► Turnstile Siteverify
   └──► Email provider HTTPS API
```

Routing follows AGENTS.md §4: one router module per domain under `worker/src/routes/`, pure logic in
`worker/src/domain/`, platform helpers in `worker/src/lib/`. All JSON answers use the existing
`{ data, meta? }` and `{ error: { code, type, message, fields? } }` envelope. The `/auth/*` and
`/account*` paths must be added to `assets.run_worker_first` in Phase 4I.

## 3. Account model

- A **user** is the internal account (`users.id`, a UUID). Every other record references it.
- A user signs in through one or more **methods**: a password credential, an OAuth identity
  (provider + immutable subject), a passkey, or an email magic link sent to the verified address.
- **Email** is a contact and recovery address, never an identity key for OAuth. One verified email
  per user, unique across users. Normalised by Unicode NFC, trimmed, lower-cased. No provider-specific
  rewriting (for example Gmail dots), because that could merge distinct people.
- **Username** (optional, OD-11): unique, case-insensitive, `[a-z0-9_]{3,24}`, reserved words
  blocked (admin, support, fivemdepot, kwelq, tebex, system and similar). **Display name**: 2–50
  characters after NFKC normalisation, control and bidirectional override characters rejected.
- **Status**: `active`, `suspended` (temporary, set by staff), `banned`, `pending_deletion`,
  `deleted`. Checked on every request, so bans take effect immediately (AUTH-8).

## 4. Customer flows

### 4.1 Registration with email

1. `POST /api/v2/auth/register` with email, display name, optional username, password (if passwords
   are enabled), consent flags and a Turnstile token.
2. Validate with Zod. Verify Turnstile server-side (hostname and action). Apply email and IP limits.
3. **Enumeration-safe response:** the API always answers `202 { data: { status: "check_email" } }`.
   - New email: create the user with `email_verified_at = NULL`, store consent records, send a
     verification link.
   - Email already registered: create nothing and send a "you already have an account" email with
     sign-in and recovery links.
4. Unverified accounts cannot sign in with a password, link a provider, hold entitlements, review
   or buy. They are deleted automatically after 7 days if never verified.
5. Verification link opens `/account/verify?t=…`, a page that **posts** the token on a button
   press. A GET never changes state, so mail-scanner prefetch cannot consume the token.
6. On success: set `email_verified_at`, consume the token, create a session (rotation), audit event.

### 4.2 Password login (after D2 approval)

1. `POST /api/v2/auth/login` with email, password, `remember` flag and a Turnstile token.
2. Check limits by IP and by normalised email **before** hashing (protects CPU).
3. Look up the credential. If none exists, verify against a fixed dummy hash so timing does not
   reveal whether the account exists.
4. Failure: generic `401 invalid_credentials`. Success: reject unverified email with the same
   generic message plus a resend link sent by email, recheck status, rehash if parameters are out of
   date, create a new session, record a security event, and send a new-device alert if enabled.

### 4.3 Magic link (passwordless, available on Workers Free)

`POST /api/v2/auth/magic-link` with email and Turnstile. Always answers `202`. If the email belongs to
an active verified user, send a single-use link valid for 15 minutes. The landing page posts the
token. This is the recovery path for OAuth-only users and the launch fallback if passwords wait for
D2.

### 4.4 Continue with Google or Discord

1. `GET /auth/{provider}/start?intent=login&return_to=/account` creates an `oauth_transactions` row
   (hashed state, PKCE verifier, OIDC nonce for Google, intent, sanitised return path, 10-minute
   expiry) bound to a `__Host-fd_oauth` cookie, then redirects to the provider.
2. `GET /auth/{provider}/callback` checks the cookie binding, consumes the transaction once,
   exchanges the code with PKCE, validates the ID token (Google: issuer, audience, expiry, nonce) or
   calls `/users/@me` (Discord), and checks the `iss` response parameter where present.
3. Decision table (pure function in `domain/identity/linking.ts`):

| Situation | Result |
|---|---|
| `(provider, subject)` already linked | Sign in that user (status checks apply) |
| Not linked, provider email verified, no user has that email | Create a user with the email marked verified, link the identity, sign in |
| Not linked, provider email verified, a **verified** user has that email | **Do not link.** Show "An account already uses this email. Sign in with your existing method, then connect {provider} in Account settings." No session is created |
| Not linked, provider email verified, an **unverified** user has that email | Retire the unverified account (delete its password credential, revoke its sessions, record a security event), then create a new user for the OAuth identity. Closes H1 |
| Not linked, provider email missing or unverified | Create a user without a verified email. Entitlements, reviews and purchases stay blocked until the user verifies an email |
| Intent `link` | Requires an authenticated session with reauthentication in the last 10 minutes. Fails if the identity belongs to another user |

Google `email_verified` and Discord `verified` are the provider's claims
(**Confirmed**: [Google claims](https://developers.google.com/identity/openid-connect/openid-connect),
[Discord user object](https://docs.discord.com/developers/resources/user)). They prove control of
the mailbox at that provider only; they never cause a merge with an existing account.

### 4.5 Account linking and unlinking

- Link only from Account settings, after step-up reauthentication, with intent `link` bound to the
  session.
- Unlink only if at least one other sign-in method remains (password, another provider or a passkey)
  **and** the account keeps a verified email for recovery (AUTH-7).
- Every link and unlink sends a security email and writes a security event.

### 4.6 Recovery

- `POST /api/v2/auth/password/forgot` always answers `202`. For an active verified account, send a
  single-use reset link valid for 30 minutes. Requesting a new link invalidates older ones.
- `POST /api/v2/auth/password/reset` consumes the token atomically, enforces the password policy,
  replaces the hash, **revokes every session**, signs the user out, and sends a confirmation email.
  The user then signs in normally (no automatic login after reset).
- A user whose account has MFA must still pass MFA at the next sign-in. Losing every factor is
  handled by the [administrative recovery](AUTH_SECURITY_THREAT_MODEL.md#7-administrator-security)
  path, never by support chat alone (closes H5).

### 4.7 Sessions and remember me

| Session kind | Cookie | Idle timeout | Absolute lifetime |
|---|---|---|---|
| Customer, standard | Session cookie (no `Max-Age`) | 24 hours | 7 days |
| Customer, remember me | Persistent, `Max-Age` = absolute lifetime | 30 days | 60 days |
| Administrator | Session cookie | 30 minutes | 8 hours, no remember me |

Values are recommendations (OD-6). Sessions rotate on sign-in, on MFA completion and on any privilege
change. `last_seen_at` is written at most once every 5 minutes to limit D1 writes. Details: [database design](AUTH_DATABASE_DESIGN.md).

## 5. Customer profile

| Item | Phase 4 scope |
|---|---|
| Display name, username | Edit with validation; username change limited to once per 30 days |
| Avatar | Generated initials at launch. Provider avatar URLs are not hot-linked (they leak visitor IPs to Google or Discord and widen CSP). Uploads wait for R2 in Phase 6 |
| Verified email | Shown; change requires reauthentication, verification of the new address and a notice to the old address (`email_change` token). Sessions are revoked after the change |
| Connected accounts | List providers with link and unlink actions (§4.5) |
| Security | Password set or change, passkeys (optional for customers), MFA status, recent security events |
| Active sessions | List with created time, last seen, coarse device label and approximate location from `request.cf` country only. Revoke one or all others. "Sign out everywhere" |
| Data export | Architecture only in Phase 4 (§7) |
| Account deletion | Architecture and request endpoint in Phase 4G; execution job after legal retention is decided (§7) |

## 6. Future commerce boundaries (design only, not built in Phase 4)

| Feature | Boundary defined in Phase 4 | Built in |
|---|---|---|
| Tebex customer mapping | Baskets carry `custom = { site_user_id, site_order_ref }`. A future `tebex_customer_links` table maps `users.id` to Tebex or Cfx.re identifiers. Never match by email | Phase 5 |
| Purchase history | `orders` reference `users.id` with `ON DELETE RESTRICT`; users are soft-deleted | Phase 5 |
| Entitlements | `entitlements.user_id` → `users.id`. Granted only by verified webhook events. Requires a verified email on the account (closes H2) | Phase 5 |
| Secure downloads | Session plus entitlement check, then a short-lived signed R2 URL; optionally require authentication in the last 24 hours | Phase 6 |
| Licence ownership | Entitlement row is the ownership record; licence keys, if any, hang off it | Phase 6 |
| Verified reviews | One review per `(user_id, product_id)`, only with an active entitlement | Phase 6 |
| Wishlist | `(user_id, product_id)` primary key | Phase 6 |

Phase 4 delivers the hooks these need: `requireUser`, `requireVerifiedEmail`, `requireRecentAuth`
and `requirePermission` middleware, and stable `users.id` values.

## 7. Data export and deletion architecture

- **Export:** authenticated, reauthenticated request creates a job; the Worker assembles a JSON
  document of profile, identities (provider and linked date only, no tokens), sessions metadata,
  consents and security events, and later orders and entitlements. Delivered as an authenticated
  download, rate-limited to once per 24 hours. Before R2 exists, the JSON can be streamed directly.
- **Deletion:** request after reauthentication sets `pending_deletion` and revokes all sessions. After
  a grace period (recommended 14 days, OD-12) a scheduled job removes credentials, identities, MFA,
  tokens and sessions, replaces email and names with irreversible placeholders, and keeps
  pseudonymous records the law requires (orders, entitlements, audit entries). The retention period
  for those records needs legal advice tied to D9.
- Both actions write audit events and send confirmation emails.

## 8. Conflicts and outdated assumptions found

| # | Existing statement | Finding | Proposed resolution |
|---|---|---|---|
| 1 | [MASTER_PLAN §5](MASTER_PLAN.md): PBKDF2-SHA256 through Web Crypto "at the highest iteration count Workers supports"; [PHASE4_PREREQUISITES](PHASE4_PREREQUISITES.md) targets 600,000 iterations | workerd issue [#1346](https://github.com/cloudflare/workerd/issues/1346) is still open: production Workers cap PBKDF2 at 100,000 iterations. The cap is not mentioned on the current Web Crypto page. Highest-supported is therefore below OWASP's 600,000 | Use scrypt via `node:crypto`. Keep PBKDF2 only as a benchmark control. Update MASTER_PLAN §5 after approval |
| 2 | MASTER_PLAN D2: Paid needed "for bcrypt" | bcrypt is only needed if legacy accounts are migrated (D7). Fresh start or reset-on-first-login avoids a bcrypt dependency | Recommend fresh start; if D7 requires migration, force a reset email instead of verifying bcrypt |
| 3 | MASTER_PLAN §5: "optional TOTP 2FA" for admin | Task requires mandatory administrator MFA | Mandatory passkey with TOTP backup for every staff role |
| 4 | MIGRATION_PLAN §4.2 names `email_tokens`, `oauth_accounts`, `rate_limits`, `users.cfx_id` | Names differ from this design; Cfx.re ID belongs with Tebex mapping | `one_time_tokens`, `oauth_identities`, `rate_limit_counters`; Cfx.re ID in a Phase 5 link table |
| 5 | MIGRATION_PLAN AUTH-1: password ≥ 8 | Too short as a single factor under current guidance (NIST SP 800-63B-4, **Unverified** citation) | Minimum 15 characters without MFA (OD-7) |
| 6 | ENVIRONMENT_VARIABLES: one `SESSION_SECRET` for CSRF and IP hashing | Workable with HKDF key separation; TOTP secret encryption needs an independent key | Derive purpose keys with HKDF; add `MFA_ENCRYPTION_KEY` |
| 7 | MASTER_PLAN: optional Workers Rate Limiting binding | **Confirmed** per-location, approximate, eventually consistent ([docs](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)). Not enough for per-account limits | D1 counters for account and email limits; binding for IP bursts only |
| 8 | MASTER_PLAN: email "provider TBD" | Cloudflare Email Service exists (beta). Arbitrary recipients need Workers Paid ([docs](https://developers.cloudflare.com/email-service/)) | Evaluated in [EMAIL_PROVIDER_COMPARISON](EMAIL_PROVIDER_COMPARISON.md) |
| 9 | MANUAL_SETUP E21: add preview **and** production redirect URIs to one client | Mixing environments in one client widens blast radius | Separate development and production clients ([OAUTH_MANUAL_SETUP](OAUTH_MANUAL_SETUP.md)) |
| 10 | Compatibility date 2026-12-08 | **Confirmed:** Node.js compatibility is on by default from 2026-08-04 ([node:crypto](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/)), so `node:crypto` is available without a flag | Confirm with a local import test in Phase 4C |
| 11 | Legacy frontend expects status 419 for CSRF refresh (`js/store.js`) | New API uses 403 `csrf_failed` | Keep 419 for CSRF failures on `/api/v2/*` to avoid frontend churn, or update `store.js` in Phase 4I |
| 12 | Legacy `auth.html` links to `api/google-login.php` | Those paths return 503 now | Point buttons at `/auth/{provider}/start` in Phase 4I |

## 9. Recommended deferrals

| Feature | Recommendation | Reason |
|---|---|---|
| Email and password sign-in | Build in 4D; enable on hosted preview only after D2 and the benchmark | CPU budget |
| Customer passkeys | Optional, after administrator passkeys are proven (4H) | Reuses the same code; lowers launch scope |
| Avatar upload | Phase 6 (R2) | No storage yet |
| Full data export with orders | Phase 5/6 | No commerce data yet |
| Account deletion execution job | After legal retention advice (D9) | Legal dependency |
| Tebex link, entitlements, downloads, reviews, wishlist | Phases 5 and 6 | Owner-approved deferrals |
| SMS codes | Never | Cost and SIM-swap risk |
| Legacy customer import (D7) | Only after a separate owner decision; fresh start recommended | Unknown data authority |

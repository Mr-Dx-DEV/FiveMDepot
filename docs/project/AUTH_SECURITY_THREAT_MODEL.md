# Authentication security architecture and threat model

> **14 December 2026 update.** The [owner decisions](PHASE4_APPROVED_DECISIONS.md) and [security corrections](PHASE4_SECURITY_CORRECTION_PLAN.md) govern this original proposal wherever they differ. Preserve original milestone IDs. Passwords and import are out of scope, staff MFA is mandatory. Local 4B awaits the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record). No live setup. Use the [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md) for future instructions.

**Design for owner review · 14 December 2026.** Applies to the architecture in
[PHASE4_AUTH_ARCHITECTURE](PHASE4_AUTH_ARCHITECTURE.md). It extends, and does not replace, the
findings in [SECURITY_AUDIT](SECURITY_AUDIT.md) (H1, H4, H5, M1, M2, M6 are closed by this design).

Primary guidance: OWASP Cheat Sheets for
[Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html),
[Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html),
[Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html),
[Forgot Password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html),
[Multifactor Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html),
[CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
and [Content Security Policy](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html).
Specific parameter values quoted from OWASP were read through secondary summaries on 14 December
2026 and are marked **Unverified** until checked against the live cheat sheet in Phase 4C.

## 1. Assets, actors and trust boundaries

| Asset | Why it matters |
|---|---|
| Session cookies | Bearer access to accounts and, later, purchased files |
| Staff sessions and roles | Full catalogue, user and order control |
| Password hashes, email addresses, consent and security events | Personal data and offline-cracking target |
| One-time tokens and recovery codes | Account takeover if leaked |
| Provider client secrets, Turnstile and email keys, `SESSION_SECRET`, `MFA_ENCRYPTION_KEY` | Platform-wide compromise if leaked |
| Future entitlements | Monetary value |

Actors: anonymous visitors, bots and credential-stuffing operators, registered customers, staff,
a compromised third-party (email provider or OAuth provider account), and a malicious or careless
insider with dashboard access.

Boundaries: browser ↔ Worker (TLS, cookies, CSRF), Worker ↔ D1 (binding, prepared statements),
Worker ↔ providers (HTTPS, client authentication), owner ↔ Cloudflare dashboard (Access, secrets).

## 2. Threats and controls

| Threat | Control | Test (Phase 4J) |
|---|---|---|
| **Credential stuffing** | Turnstile on password login; per-IP burst limit (binding); per-account and per-email failure counters in D1 across all IPs; when an account exceeds its threshold, password sign-in for that account requires a fresh Turnstile and a delay, and the owner is emailed; magic link, OAuth and passkeys keep working (no attacker-triggered lockout, H4); optional breached-password screening at set time (OD-7) | Replay a list of 100 bad pairs from rotating synthetic IPs; account owner can still sign in by magic link |
| **Brute force** | Same counters; progressive delay; generic errors; 15+ character password policy without MFA (OD-7); slow hash parameters fixed by benchmark | Counter thresholds, delay, no lockout of a different IP with the right password beyond the throttle |
| **Account enumeration** | Register, forgot password, magic link and resend always answer `202` with identical bodies; login answers one generic `401`; dummy hash on unknown accounts; existence-revealing information goes only to the mailbox | Byte-identical responses and timing spread within tolerance for known vs unknown emails |
| **Session fixation** | Server issues a new token on every sign-in, MFA completion and privilege change; tokens from the client are never adopted; pre-login state lives in a separate `__Host-fd_oauth` cookie | Pre-set cookie is ignored and replaced after login |
| **Session theft** | HttpOnly, Secure, `__Host-` cookie; no tokens in URLs, logs or storage; hashed at rest; idle and absolute expiry; "sign out everywhere"; staff sessions short; revocation on password, email, role, status and MFA changes; status and role re-read from D1 on every request | Revoked token rejected on the next request; banned user rejected immediately (AUTH-8) |
| **CSRF** | `SameSite=Lax`; Origin header must equal `SITE_ORIGIN` on every non-GET; `X-CSRF-Token` header equal to `HMAC(csrfKey, session id)`; JSON-only bodies (`Content-Type: application/json`) so cross-site simple form posts are rejected; logout is POST | Missing header, wrong header, foreign Origin, `null` Origin, form-encoded body all fail |
| **Login CSRF** | Pre-session requests require the exact Origin and JSON content type; Turnstile action bound to the form | Cross-origin login attempt rejected |
| **XSS** | SSR escaping (existing), `esc()`/`h()` in vanilla JS, nonce-based CSP on identity and admin pages, no `innerHTML` with user data, display names and usernames validated and escaped, HttpOnly cookies limit token theft | Stored display name with markup renders inert; CSP violations reported in Report-Only |
| **SQL injection** | Prepared statements with `.bind()` only (AGENTS.md §4); dynamic sort lists allowlisted; Zod validation | Injection strings in every input field |
| **OAuth linking attacks** | No merge by email (§4.4 of the architecture); link only from an authenticated, recently reauthenticated session; transaction bound to that session; `UNIQUE(provider, subject)`; unverified pre-registered accounts are retired, not merged (H1) | Attacker pre-registers victim email, victim uses Google: no shared account; link-intent callback with a different session fails |
| **OAuth protocol attacks** | Authorization code + PKCE S256; `state` single-use and bound to a cookie; OIDC `nonce`, `iss`, `aud`, `exp` checks via oauth4webapi; RFC 9207 `iss` response parameter checked where returned (Discord sends it, **Confirmed** [Discord OAuth2](https://docs.discord.com/developers/topics/oauth2)); exact registered redirect URIs from configuration, never from `Host` (M1) | Replayed state, missing cookie, swapped provider, tampered nonce, expired transaction |
| **Open redirect** | `return_to` must be a same-origin relative path starting with one `/`, no `//`, no backslash, no scheme, validated against a route allowlist; absolute URLs built only from `SITE_ORIGIN` | `//evil.example`, `/\evil`, `https://…`, encoded variants |
| **Privilege escalation** | Roles only in `user_roles`, changed only by an owner or admin with step-up; role→permission map in code; mass-assignment blocked by Zod strict schemas (no `role` or `status` fields on customer endpoints); last-admin protection; no first-user promotion; bootstrap only by owner command (§7) | Customer posts `role: "admin"`; admin cannot demote last owner; support role cannot grant roles |
| **Replay** | Every token single-use with atomic conditional `UPDATE … WHERE consumed_at IS NULL` and `changes` check; Turnstile tokens single-use and checked for `timeout-or-duplicate`; TOTP `last_used_step`; WebAuthn sign counter and challenge single-use | Second use of each token type fails |
| **Email verification abuse** | Limits per email and per IP; links expire (24 hours); verification required before linking, entitlements and reviews; resend invalidates the previous link; GET shows a confirmation page, POST consumes | Prefetch of the link does not verify; 6th resend within an hour is throttled silently |
| **Password reset abuse** | 30-minute single-use links; previous links superseded; generic responses; all sessions revoked after reset; notification to the address; no login on reset; reset URLs never logged and the page sends `Referrer-Policy: no-referrer` | Old link after a new request fails; reset revokes a parallel session |
| **Information disclosure** | Error envelope without stack traces or SQL; structured logs without emails, tokens, IPs or user agents in clear; IP stored as keyed HMAC; `Cache-Control: no-store` on identity responses; no user data in URLs | Log inspection test for redaction; response headers on every identity route |
| **Denial of service on hashing** | Limits checked before hashing; password byte length capped at 256 bytes UTF-8; scrypt memory chosen below the 128 MB isolate limit with headroom for concurrent requests | Oversized password rejected before hashing |
| **Compromised email provider** | Tokens in emails are single-use and short-lived; security changes notify the old address too; MFA on staff | — |

## 3. Cookie specification

| Cookie | Attributes | Content |
|---|---|---|
| `__Host-fd_session` | `Secure; HttpOnly; SameSite=Lax; Path=/`; no `Domain`; `Max-Age` only for remember me | Base64url of 32 random bytes |
| `__Host-fd_oauth` | `Secure; HttpOnly; SameSite=Lax; Path=/`; `Max-Age=600` | Base64url of 32 random bytes binding the OAuth transaction |

`SameSite=Lax` (not `Strict`) is required so the session cookie survives the top-level redirect back
from Google or Discord. The `__Host-` prefix forbids a `Domain` attribute and requires `Secure` and
`Path=/`, so a sibling subdomain cannot plant the cookie.

**Local development:** browsers accept `Secure` cookies on `http://localhost`, but behaviour differs
between browsers. Phase 4D must test the cookie on `http://localhost:8787`; if a browser rejects it,
use an unprefixed development-only name selected by `ENVIRONMENT === 'development'`, never in preview
or production.

## 4. Tokens and expiry

| Token | Entropy | Stored as | Lifetime | Revocation |
|---|---|---|---|---|
| Session | 256 bits | SHA-256 | see [architecture §4.7](PHASE4_AUTH_ARCHITECTURE.md) | Row `revoked_at`, checked on each request |
| CSRF token | derived | not stored (HMAC of session id) | Session lifetime | Changes with session rotation |
| Email verification | 256 bits | HMAC-SHA-256 | 24 hours | Superseded by a new request |
| Magic link | 256 bits | HMAC-SHA-256 | 15 minutes | Superseded; consumed once |
| Password reset | 256 bits | HMAC-SHA-256 | 30 minutes | Superseded; consumed once |
| Email change | 256 bits | HMAC-SHA-256 | 24 hours | Superseded; cancelled from the old address |
| OAuth state, PKCE, nonce | 256 bits each | state as SHA-256, verifier as plain text for 10 minutes | 10 minutes | Deleted on use |
| Recovery codes | ≥ 80 bits each, 10 per batch | HMAC-SHA-256 | Until used or regenerated | Regeneration invalidates the batch |
| Step-up window | — | `sessions.reauthenticated_at` | 10 minutes for sensitive account actions, 5 minutes for staff privileged actions | Time-based |

All random values come from `crypto.getRandomValues` (Workers Web Crypto). Constant-time comparison
uses `crypto.subtle.timingSafeEqual` or `node:crypto` `timingSafeEqual`.

## 5. Headers and Content Security Policy

Identity and account pages are server-rendered or served with Worker-set headers.

```
Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'nonce-{per-request}' https://challenges.cloudflare.com;
  frame-src https://challenges.cloudflare.com;
  style-src 'self' 'nonce-{per-request}' https://fonts.googleapis.com;
  font-src 'self' https://fonts.gstatic.com;
  img-src 'self' data:;
  connect-src 'self';
  form-action 'self';
  frame-ancestors 'none';
  base-uri 'none';
  object-src 'none';
  report-to csp
Cache-Control: no-store
Referrer-Policy: no-referrer            (token landing pages; strict-origin-when-cross-origin elsewhere)
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Permissions-Policy: camera=(), microphone=(), geolocation=(), publickey-credentials-get=(self), publickey-credentials-create=(self)
Cross-Origin-Opener-Policy: same-origin
```

Rollout: Report-Only on the protected preview first, with a redacted report endpoint, then enforce on
identity and admin pages. The current `auth.html` uses inline styles and scripts and an embedded
video iframe; Phase 4I must move scripts to external files or nonces and decide whether the iframe
stays (it would need its own `frame-src`). Turnstile needs `challenges.cloudflare.com` in
`script-src` and `frame-src` (**Unverified:** confirm against the Turnstile CSP page during 4I).
HSTS stays held for the cutover HTTPS checks (PLT-6).

## 6. Rate limiting and Turnstile

| Action | Per IP (binding, approximate) | Per account or email (D1, strict) | Turnstile |
|---|---|---|---|
| Login (password) | 10 per 60 s | 5 failures per 15 min → delay; 20 per hour → challenge-only mode and owner notice | Always |
| Register | 5 per 60 s | 3 per email per hour | Always |
| Forgot password, magic link, resend verification | 5 per 60 s | 3 per email per hour, 10 per day (silent) | Always |
| Reset and verify submissions | 10 per 60 s | 5 failed token attempts per IP per 15 min | No |
| OAuth start | 20 per 60 s | — | No |
| MFA verification | 10 per 60 s | 5 failures per 15 min per user → wait; staff alert | No |
| Data export | — | 1 per 24 hours | No |

The Workers Rate Limiting binding accepts only 10- or 60-second periods and counts per Cloudflare
location (**Confirmed**, [docs](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)).
Its availability on the Free plan was **not** confirmed; the D1 counters work on both plans. Numbers
are starting points for OD-15.

**Turnstile Siteverify** (**Confirmed**,
[server-side validation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)):
`POST https://challenges.cloudflare.com/turnstile/v0/siteverify` with `secret`, `response`,
`remoteip` (from `CF-Connecting-IP`) and an `idempotency_key`. Tokens are valid for 300 seconds and
single use. The Worker requires `success === true`, `hostname` equal to the configured host,
`action` equal to the expected form action, and treats `timeout-or-duplicate`, network errors and
timeouts as failures (fail closed). Free plan: up to 20 widgets, 10 hostnames per widget, unlimited
challenges ([plans](https://developers.cloudflare.com/turnstile/plans/)).

## 7. Administrator security

| Control | Design |
|---|---|
| Role separation | Customers have no `user_roles` row. Staff roles: `owner`, `admin`, `catalogue_editor`, `support`. Staff use the same user record but receive `kind = 'staff'` sessions after MFA |
| RBAC | Permission constants in `domain/identity/permissions.ts`, for example `catalogue.publish`, `users.read`, `users.ban`, `roles.grant`, `orders.refund`. Route guard `requirePermission(...)` after `requireStaffSession`. Only `owner` holds `roles.grant` for `owner` and `admin` |
| Mandatory MFA | A role takes effect only when the user has a verified email and at least one passkey (user verification required) or a confirmed TOTP factor plus recovery codes. Without it the staff session is not issued; the customer session stays unprivileged |
| Step-up | Role changes, bans, MFA changes, refunds, publishing, exports and secret-adjacent settings require reauthentication within 5 minutes (passkey preferred) |
| Sessions | 30-minute idle, 8-hour absolute, no remember me, list and revoke in the admin UI; all staff sessions revoked when a role is removed |
| Audit | Every admin write inserts an `activity_log` row in the same `db.batch()` as the change, with actor, action, entity and a redacted diff |
| Bootstrap | No seed account, no public route, no first-user promotion. Owner registers normally, verifies the email and enrols a passkey on the preview. Owner then runs an approved local command that executes one conditional SQL statement against the chosen database: insert `owner` for that exact user id only if no `owner` or `admin` row exists, the user's email is verified and a passkey exists. The statement inserts the audit row in the same batch. A second run changes nothing. The user id is read from the account page, never guessed |
| Recovery | Each staff member keeps two factors (two passkeys, or passkey plus TOTP) and recovery codes. If an admin loses all factors, another `owner` resets factors after step-up and an out-of-band identity check; the event is audited and emailed. If the only owner loses everything, recovery is the bootstrap procedure again after the owner revokes the old role through a reviewed SQL statement on an approved database. No support-chat recovery |
| Escalation prevention | No role or status field accepted on self-service endpoints; staff cannot grant a role above their own; last owner cannot be removed; role grants send email to all owners |
| Cloudflare Access | Optional additional layer on `/admin*` and `/api/v2/admin/*` of the production hostname: an Access application with an owner-only policy. The Worker then also validates the `Cf-Access-Jwt-Assertion` JWT (team domain issuer, application `aud`) before honouring a staff session. Access protects ingress only; the application still enforces its own staff session, MFA and RBAC. Access is never used for customers |

The current preview already sits behind owner-only Access for the whole Worker, so both layers apply
there automatically.

## 8. Safe security logging

- Log event names, outcomes, request id, user id, HMAC of IP, country and coarse user-agent family.
- Never log passwords, tokens, codes, cookies, Authorization headers, full emails, raw IPs, OAuth
  `code` or `state`, or provider responses. URLs with tokens are reduced to their route template
  (the existing logger already logs route templates only).
- `security_events.details` passes a key allowlist; unknown keys are dropped.

## 9. Secret storage

| Name | Kind | Purpose |
|---|---|---|
| `SESSION_SECRET` | secret | Root key; HKDF-derived subkeys for CSRF, token HMACs, IP hashing and rate-limit buckets |
| `MFA_ENCRYPTION_KEY` | secret | AES-GCM key for TOTP secrets, versioned |
| `GOOGLE_CLIENT_SECRET`, `DISCORD_CLIENT_SECRET` | secret | OAuth client authentication |
| `TURNSTILE_SECRET_KEY` | secret | Siteverify |
| `EMAIL_API_KEY` | secret | Provider sending key, scoped to the sending domain |
| `GOOGLE_CLIENT_ID`, `DISCORD_CLIENT_ID`, `TURNSTILE_SITE_KEY`, `EMAIL_FROM` | var | Public values |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | var | Admin Access JWT validation (production, optional) |

Local values live in git-ignored `.dev.vars` with test keys; preview and production values are set by
the owner as Worker secrets. Each environment uses its own values. Exact steps:
[OAUTH_MANUAL_SETUP](OAUTH_MANUAL_SETUP.md).

## 10. Residual risks

| Risk | Status |
|---|---|
| First-party flow code may contain logic bugs | Mitigated by tests and the Phase 4J independent audit; still the largest residual risk |
| Production PBKDF2 cap and scrypt CPU cost are unmeasured | Benchmark required (D2) |
| Rate Limiting binding is approximate and its Free availability is unverified | D1 counters are the authoritative control |
| Email provider outage blocks verification and recovery | Fallback provider adapter (Phase 4F) |
| Account recovery for a user who lost both email and all factors | Manual owner process with identity evidence; cannot be fully automated safely |
| Historical credential exposure (C1, C2) remains outside Phase 4 | Owner containment actions in MANUAL_SETUP I |
| Legal retention periods and consent text depend on D9 | Owner and legal advice |

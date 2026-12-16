# Phase 4 implementation plan

> **14 December 2026 update.** The [owner decisions](PHASE4_APPROVED_DECISIONS.md) and [security corrections](PHASE4_SECURITY_CORRECTION_PLAN.md) govern this original proposal wherever they differ. Preserve original milestone IDs. Passwords and import are out of scope, staff MFA is mandatory. Any Phase 4 hosted deployment requires the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record). No live setup. Use the [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md) for future instructions.

> **Current checkpoint.** Use the [4E checklist](PHASE4E_CHECKPOINT.md) and [4F email and recovery brief](PHASE4F_READINESS_REPORT.md) for remaining work. The original sequencing and task lists below are historical. Retain the milestone IDs. 4D mailbox primitives and 4E rebind already exist locally. Profile, session and lifecycle management belong to 4G. Frontend integration belongs to 4I. Password reset, paid fallback and live mail are excluded.

**Original plan · 14 December 2026.** Each subphase needs
its own start approval, ends with `npm run check` passing and the tracker updated, and stops at its
boundary. No subphase deploys to production. Hosted steps use the protected preview only, with
approval in the session.

Common rules for every subphase:

- Branch: work on `develop` (or an optional `feat/phase4-*` branch). Commit only on owner request.
- Tests: Vitest `workers` project for unit and Worker integration tests with local D1 and mocked
  providers; `node` project for end-to-end through `unstable_startWorker`. Every security control
  gets failure-path tests (AGENTS.md §5).
- Rollback: schema changes are additive, so the previous Worker version stays compatible. Hosted
  rollback means restoring the recorded preview version
  ([ROLLBACK_PLAN](ROLLBACK_PLAN.md)). Identity features sit behind configuration flags
  (`AUTH_PASSWORD_ENABLED`, `AUTH_MAGIC_LINK_ENABLED`, `AUTH_GOOGLE_ENABLED`, `AUTH_DISCORD_ENABLED`)
  so a method can be switched off without a code rollback.

## Overview

| Subphase | Goal | Depends on | Size | Cost implication |
|---|---|---|---|---|
| 4A | Architecture and provider selection | Phase 3 sign-off | Done as documents (this set) | None |
| 4B | Infrastructure and OAuth configuration | 4A decisions | Owner steps + S | Turnstile free; email free tier; D2 decides USD 5/month |
| 4C | Identity database foundation | 4A | M | None (local D1) |
| 4D | Registration and login | 4C | L | Password hashing needs D2 on hosted |
| 4E | Google and Discord OAuth | 4C, 4B clients for hosted | M | None |
| 4F | Email and account recovery | 4C, 4B email | M | Email provider tier |
| 4G | Sessions and profile management | 4D/4E | M | None |
| 4H | Administrator security and MFA | 4G | L | None |
| 4I | Authentication frontend integration | 4D–4H | M | None |
| 4J | Security testing and independent audit | All | M | Possibly an external reviewer (owner decision) |

Recommended order: **4A → 4B (decisions and local-only parts) → 4C → 4E → 4F → 4D → 4G → 4H → 4I →
4J.** OAuth and magic link come before passwords because they work on Workers Free and do not depend on
the hashing benchmark; password code is then built while D2 is decided.

## 4A — Architecture and provider selection

- **Deliverables:** the ten Phase 4 documents.
- **Owner decisions:** OD-1 to OD-17 in [PHASE4_OWNER_DECISIONS](PHASE4_OWNER_DECISIONS.md).
- **Acceptance:** owner records decisions; MASTER_PLAN §5, MIGRATION_PLAN §4.2 and AUTH-1, and
  ENVIRONMENT_VARIABLES are updated to match in the first implementation change.
- **Rollback:** documents only.

## 4B — Infrastructure and OAuth configuration

- **Owner tasks:** [OAUTH_MANUAL_SETUP](OAUTH_MANUAL_SETUP.md) §1–4 and §7; §8 only when a preview
  deployment is approved. D2 decision; if Paid is approved, the owner changes the plan.
- **Agent tasks (after approval):** isolated hash benchmark ([cost analysis §3](AUTH_COST_ANALYSIS.md#3-isolated-benchmark-procedure)),
  dependency review of oauth4webapi, `@simplewebauthn/server`, `@oslojs/otp` and (if needed) `jose`:
  licence, dependency tree, release history, pinned exact versions. Add variable names to
  `.dev.vars.example` and ENVIRONMENT_VARIABLES. Rate Limiting binding configuration only after its
  plan availability is confirmed.
- **Acceptance:** benchmark report recorded; dependency review recorded; public IDs supplied; secret
  names listed (`wrangler secret list --env preview`) when applicable.
- **Rollback:** delete the benchmark Worker; remove secrets by name if a mistake was made.

## 4C — Identity database foundation

- **Work:** `0004_identity_core.sql` per [AUTH_DATABASE_DESIGN](AUTH_DATABASE_DESIGN.md); config schema
  for new variables (keys reported, never values); `lib/session.ts`, `lib/csrf.ts`, HKDF key
  derivation, IP and bucket HMACs; session and CSRF middleware; `requireUser`,
  `requireVerifiedEmail`, `requireRecentAuth` guards; security-event and audit helpers; cleanup
  `scheduled` handler (local only).
- **Tests:** migration fresh and upgrade from `0003`; constraint rejections; token generation entropy
  and format; cookie attributes; CSRF failure paths (missing header, wrong token, foreign and `null`
  Origin, form-encoded body); revoked and expired sessions; status recheck (banned user rejected on
  the next request).
- **Acceptance:** `npm run check` green; migration applied locally only.
- **Rollback:** additive migration; code not routed until 4D/4E.

## 4D — Registration and login

- **Work:** register, verify-email consumption, login, logout, logout-all, `session` endpoint;
  password policy; scrypt hashing with `params_version`; dummy-hash timing equalisation; Turnstile
  client; D1 rate-limit counters; consent records.
- **Owner decisions needed:** OD-2 (D2), OD-4 (hash parameters), OD-7 (password policy and breach
  screening), OD-13 (Terms and Privacy versions).
- **Tests:** enumeration parity for register and login; Turnstile failure, replay and wrong hostname
  or action; limit thresholds without lockout of the real owner; oversized passwords; rehash on login
  after a parameter change; unverified user cannot log in with password.
- **Acceptance:** AUTH-1, AUTH-2, AUTH-3, AUTH-4, AUTH-11 pass locally. Hosted password use waits for
  D2 and the benchmark.
- **Rollback:** `AUTH_PASSWORD_ENABLED=false`.

## 4E — Google and Discord OAuth

- **Work:** `/auth/{provider}/start|callback`, `oauth_transactions`, oauth4webapi wrappers, linking
  decision function, retire-unverified-account path, link and unlink endpoints with reauthentication.
- **Tests:** mocked provider servers; state replay; missing binding cookie; nonce and issuer mismatch;
  unverified provider email; H1 pre-registration scenario; identity already linked to another user;
  last-method unlink refusal; open-redirect attempts on `return_to`.
- **Hosted (approved):** owner completes Google and Discord sign-in on the protected preview with test
  accounts.
- **Acceptance:** AUTH-6, AUTH-7 pass locally and on preview; H1 closed.
- **Rollback:** `AUTH_GOOGLE_ENABLED` / `AUTH_DISCORD_ENABLED` false.

## 4F — Email and account recovery

- **Work:** `MailSender` interface, Resend adapter, Cloudflare adapter (if Paid), capturing adapter;
  templates for the account and security emails in
  [EMAIL_PROVIDER_COMPARISON §4](EMAIL_PROVIDER_COMPARISON.md#4-email-catalogue); magic link;
  forgot and reset password; resend verification; POST-on-click landing pages.
- **Tests:** token single use, expiry and supersession; all sessions revoked after reset; prefetch
  safety (GET does not consume); generic responses; idempotent send per token; provider failure and
  fallback.
- **Hosted (approved):** send only to the agreed test inboxes; check SPF, DKIM and DMARC pass in the
  received headers.
- **Acceptance:** AUTH-10 and H5 closed on preview.
- **Rollback:** `AUTH_MAGIC_LINK_ENABLED=false`; switch `EMAIL_PROVIDER`.

## 4G — Sessions and profile management

- **Work:** remember-me lifetimes; session list and revoke; profile and username rules; email change;
  password set and change with session revocation; security-event view; export assembly; deletion
  request and grace-period state (execution job after OD-12).
- **Tests:** idle and absolute expiry boundaries; rotation on privilege change; email-change notice to
  old address and cancellation; reserved usernames; export contents contain no secrets.
- **Acceptance:** AUTH-5, AUTH-8 pass; M6 closed.

## 4H — Administrator security and MFA

- **Work:** `0005_identity_staff.sql`; role→permission map; `requireStaffSession`,
  `requirePermission`, step-up; passkeys via SimpleWebAuthn; TOTP via `@oslojs/otp` with encrypted
  secrets; recovery codes; staff session lifetimes; last-owner protection; audit on every write;
  bootstrap command (local script that prints one reviewed conditional SQL statement); optional
  Cloudflare Access JWT validation for admin paths.
- **Owner decisions needed:** OD-8 (factors and recovery), OD-9 (Access on admin paths).
- **Tests:** customer cannot reach staff routes; staff without MFA gets no staff session; step-up
  expiry; TOTP replay in the same step; recovery code single use; passkey counter regression;
  last-owner removal refused; second bootstrap is a no-op; role change revokes sessions and emails
  owners.
- **Hosted (approved):** owner follows [OAUTH_MANUAL_SETUP §10](OAUTH_MANUAL_SETUP.md#10-administrator-mfa-setup-after-phase-4h-is-on-the-protected-preview).
- **Acceptance:** mandatory MFA enforced; C2-style seeded admin impossible by construction.

## 4I — Authentication frontend integration

- **Work:** update `auth.html` and `js/account.js`/`js/store.js` to the v2 endpoints, keeping the
  vanilla IIFE style and `esc()`/`h()` escaping; Turnstile widget; verify, reset and magic-link
  landing pages; account security page; add `/auth/*` and `/account*` to `assets.run_worker_first`;
  301s for legacy account URLs (`/dashboard/buyer.html?tab=x` → `/account/x`); CSP Report-Only on
  identity pages; asset-policy review for each new public file (AGENTS.md §5).
- **Tests:** end-to-end through `unstable_startWorker`; keyboard and screen-reader labels; CSP report
  collection; local browser checks at the four existing sizes.
- **Acceptance:** owner completes the flows in Chrome on the protected preview.

## 4J — Security testing and independent audit

- **Work:** full negative-path suite from [AUTH_API_DESIGN §9](AUTH_API_DESIGN.md#9-tests-required-per-endpoint-phase-4j-gate)
  and [threat model §2](AUTH_SECURITY_THREAT_MODEL.md#2-threats-and-controls); dependency audit; log
  redaction review; D1 export and restore drill on a throwaway local database; CSP enforcement
  decision; independent review by a separate agent session or an external reviewer (owner choice).
- **Acceptance:** zero open high findings; medium findings accepted in writing; parity AUTH-1…11
  ticked only after preview verification; H1, H4, H5, M1, M6 closed in SECURITY_AUDIT.
- **Exit:** owner sign-off of Phase 4. Production release remains a separate Phase 10 decision.

## Features recommended for deferral

See [architecture §9](PHASE4_AUTH_ARCHITECTURE.md#9-recommended-deferrals). In short: customer
passkeys after administrator passkeys; avatar uploads to Phase 6; full export with orders to Phases
5/6; deletion execution after legal advice; Tebex linking, entitlements, downloads, verified reviews
and wishlist stay in Phases 5 and 6; legacy customer import only after D7.

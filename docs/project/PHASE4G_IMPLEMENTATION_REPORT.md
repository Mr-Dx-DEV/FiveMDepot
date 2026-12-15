# Phase 4G implementation report | 15 December 2026

[4H implementation and recovery evidence](PHASE4H_IMPLEMENTATION_REPORT.md) supersedes the planning-only handoff below. The 4G disposition applies only to 4G.

## Independent disposition

**Windows CI follow-up, 15 December 2026.** [Independent 4G engineering GO](PHASE4G_WINDOWS_CI_FIX.md#closure-review--15-december-2026) and develop publication at ed279a3. Both Windows runs passed 15/15 steps on Node 22.23.5 with 610/610 tests, migrations through 0015, empty replay and preview dry run. No AUTH parity closure.

**GO for isolated local development only.** Codex independently reassessed the round-two freeze on develop base `4cf14ab1110ece69c0af493835865b7cc7752488`. SHA-256 over sorted paths, NUL and binary file hashes follows.

| Scope | SHA-256 |
|---|---|
| 46 reviewed paths before disposition | `c57cfe5185e55c5e4ab71079d6a31bcb715a3ea70f33a64fb0527592405cb7f5` |
| 37 Worker paths as reviewed | `c9f63844cf1ba2eb9f0af70afadd3058acfd028e768af5c1a4dc1edfeee36723` |
| Same Worker paths with Git LF normalization | `01adefbd0dd0b7635b7a2d6c8623399a5820f3931691505c3c0ee0ebb9c04348` |

All per-file hashes matched. Relative to the original round-one manifest, 0012 through 0014 and 12 of 13 source files matched. That freeze predates 0015 and the notice correction. The subsequent unfrozen observation has only an aggregate for a different inventory. Independent review covered both changes directly.

- One full `npm run check` passed typecheck, lint, 74 verified assets and 601 tests across 49 files. The known workerd diagnostic recurred. Grace restrictions, lifecycle seals, hold ordering, event filtering, logout and notice eligibility passed.
- Fresh local D1 and an isolated copy at 13 reached 15, replayed empty and passed SQLite integrity and foreign-key checks. The copy had no lifecycle rows. Synthetic populated workerd upgrades covered open, held, cancelled and purged records. Migration 0014 checks historical ledger and tombstone consistency. 0015 adds owner cleanup and operation checks and prevents new deliveries to deleted owners.
- Test maintenance follow-up. Selecting the residual export test alone omits its preceding setup. Give it independent migration and consent setup. A separate fresh reviewer fixture demonstrated refusal, unchanged rows, schema and ledger, rollback on late failure, clean upgrade, replay, quick and foreign-key checks. The full suite exercises the intended assertions.
- The production entry bundle (local esbuild) and Wrangler preview dry run excluded identity and account implementation. Default routes stay disabled. No deployment or live provider verification.

AUTH-3/5/8 stay open. Require independently preserved revocations and purge history, restore non-revival tests, reviewed retention, audited holds, credential containment, protected browser and provider evidence, legal approval, independent 4J review and owner release approval. E3 stays open, E4 disabled and C4 mandatory for 4I.

## Scope delivered

| Area | Result |
|---|---|
| Action-specific reauthentication | `reauth` proof plus a `reauth_grants` row for `export`, `delete` or `deletion_cancel`. They are bound to user, session, browser binding and security version. Confirmation happens in the same session and browser, consumes the proof once, marks the grant and creates no new session. A grant is used once within 10 minutes as the first statement of the protected batch. A fresh sign-in never qualifies. |
| Profile | `GET`, plus a rate-limited `PATCH {displayName}` with `normalizeDisplayName` and a `profile.updated` event (AUTH-5, local). Initials come from `initialsSource` on the client (OD-16). |
| Connected identities | Read-only provider and `linkedAt`, `canUnlink: false` with `unlinking_disabled`, `linking.available: false` (OQ10, E4). |
| Security events | Own last 50 events: event, outcome, method, allowlisted details and time. No ids. |
| Sessions | Own live sessions: opaque id, method, created, last seen, both expiries, `current`. Single revoke (`user_revoked`; clears the cookie when it is the current session; another account's id gives 404). Revoke-others keeps the current session. Existing `logout-all` unchanged. No device or country data (OQ9). |
| Notifications | Login alerts on by default with opt-out. Security notices are returned locked and never stored (OQ4, OD-17). |
| Export | Once per 24 h, atomic with the grant. A streamed JSON attachment with an exact allowlisted key set. |
| Deletion | Restricted 14-day grace while `status = 'active'` (OQ8, OD-12). The request revokes every session and proof. The grace session may only read status, cancel, export, reauthenticate and log out. Cancellation is authenticated. Holds are local. Final deletion is a local, unscheduled function. |
| 0009 correction | Migration 0013 adds a NULL-safe canonical-time insert trigger on `proof_requests` after a preflight that refuses to apply over any non-canonical row. 0009 is unchanged. |
| Still disabled | Email change (OQ11), linking and unlinking (E4, OQ10), passwords, customer passkeys, uploads, device and country data, real providers, hosted scheduling. |

## Endpoints (`/api/v2/account`, test harness only)

The shipping Worker answers 404 for every path. The path still receives the auth hardening headers
(`no-store` and others), the same as `/api/v2/auth`. All routes reject query strings and require a live customer session. Writes need
exact `Origin` and session CSRF. Reads need a same-origin `Origin` and `Sec-Fetch-Site` when present. JSON bodies are
strict Zod objects bounded to 4 KiB.

| Method and path | Action | Success | Notable errors |
|---|---|---|---|
| `GET /profile` | `customer.profile` | `200 {displayName, initialsSource, email, emailVerified, memberSince, providers[], security{activeSessions, loginAlerts, currentMethod}}` | `403 account_pending_deletion` |
| `PATCH /profile {displayName}` | `customer.profile` | `200 {displayName, initialsSource}` | `422`, `429` |
| `GET /identities` | `customer.profile` | `200 {identities[{provider, linkedAt, canUnlink:false, reason}], linking{available:false}}` | |
| `GET /security-events` | `customer.profile` | `200 {events[≤50]}` | |
| `GET /sessions` | `customer.sessions` | `200 {sessions[]}` | |
| `DELETE /sessions/:id` | `customer.sessions` | `204`; clears the cookie for the current session | `404` for a foreign, revoked, expired or non-UUID id |
| `POST /sessions/revoke-others` | `customer.sessions` | `200 {revoked}` | |
| `GET`/`PATCH /notifications {loginAlerts}` | `customer.notifications` | `200 {loginAlerts{enabled, locked:false}, securityNotices{enabled:true, locked:true}}` | `422` for any other field |
| `POST /reauth {action}` | `account.reauth` | `202 {status:'check_email', action, expiresAt}` | `409 reauth_pending`, `409 reauth_action_unavailable`, `429`, `503` |
| `POST /reauth/confirm {token}` | `account.reauth` | `200 {action, usableUntil}` | `400 invalid_or_expired_token` |
| `POST /export` | `account.export` | `200` attachment `fivemdepot-account-export.json` | `403 reauthentication_required`, `429 export_limited` |
| `GET /deletion` | `account.deletion_status` | `200 {status:'none'}` or `{status:'scheduled', requestedAt, purgeAfter, canCancel}` | |
| `POST /deletion` | `account.deletion_request` | `202 {status, requestedAt, purgeAfter}` and the session cookie is cleared | `403 reauthentication_required` |
| `POST /deletion/cancel` | `account.deletion_cancel` | `200 {status:'none'}` | `403 reauthentication_required` |

`GET /api/v2/auth/session` now adds `pendingDeletion: {requestedAt, purgeAfter} | null`, and the new actions appear in
`allowedActions` (customers: `customer.notifications`, `account.reauth`, `account.export`, `account.deletion_status`,
`account.deletion_request`; grace: `session.read`, `session.logout`, `account.reauth`, `account.export`,
`account.deletion_status`, `account.deletion_cancel`). The reauth mail links to `/auth/reauth#token=…` (4I slice I4).

## Schema (forward only; 0001–0011 unchanged)

**0012_account_lifecycle.sql** adds `reauth_grants`, `notification_preferences`, `account_exports`,
`deletion_requests` and `deletion_notices`. D1 repeats every application rule:

- Grant rows must copy a fresh reauth proof. `delete` is allowed only without an open request and
  `deletion_cancel` only with one. Confirmation happens once, by the same unsealed consumption. Use happens once,
  after confirmation and within 10 minutes, while the session, version and account are live.
- An export needs a grant used by that same row at the same instant, and at most one export per 24 hours per user.
- A deletion request needs a used `delete` grant and an active, verified account. `purge_after` is exactly
  14 days after the request. There is at most one open request. A request is final after cancel or purge and cannot be deleted. Holds change alone.
- During the grace period, display-name changes, preference writes and OAuth link intents are refused in D1 as well.
- `active>deleted` is allowed only for the request this same operation purged, with hold 0 and no remaining
  session, proof, identity, grant, preference or OAuth transaction. The seal must describe the tombstone.
- `deletion_notices` links a critical delivery of the matching template and owner to its request.

**0013_proof_request_times.sql**: see the scope table. The trigger-only form avoids rebuilding a table that
0009's `auth_tokens_rebound_guard` references.

## Engineering decisions for reviewer acceptance

1. Pending deletion is reported by `/session` and `GET /account/deletion`, not by the blocked `GET /profile`.
2. `logout-all`, single revoke and revoke-others stay on `customer.sessions` and are blocked during the grace
   period. Every pre-request session is already revoked, so only sessions created after the request can exist.
   Reviewer question: allow `logout-all` in the grace period?
3. Neither reauth confirmation nor cancellation rotates the session. A grant is a separate single-use record and
   does not raise session privilege.
4. Only one reauth proof can be outstanding per account. The same session may replace it after the resend interval.
   Another session gets `409 reauth_pending`. Reauth mail is ordinary routine mail plus the address limit, and it
   never uses the recovery reserve.
5. Export covers the profile, provider and dates, up to 200 most recent session records (including revoked), consent,
   up to 1000 events, preferences and deletion history. It contains no ids, digests, subjects, OAuth data, rate data
   or hold state. Export reservations are kept for 7 days.
6. Purge removes identities, OAuth transactions, grants, proofs (including signup proofs to the address), sessions,
   preferences, export reservations and delivery records, then tombstones the user. Purge keeps consent, signup
   activations, security events, the operation ledger and the request. The address becomes reusable by a new,
   unrelated account.
7. A hold is a local function with no customer event. The audited staff workflow belongs to 4H.
8. Deletion notices are linked to their request. They are re-checked before every attempt, so a scheduled notice
   goes out only while the request is open, and a cancellation notice only while no newer request exists. They use
   the request's own dates. Cancellation withdraws held scheduled notices in the same batch. Unlinked notices keep the
   4F behaviour. The login-alert opt-out affects only `new-sign-in`.

## Original verification (historical local baseline)

| Check | Result |
|---|---|
| `npm run check` (one full run) | typecheck and lint clean. `build-assets: 74 files (2.01 MiB)`, `verification passed (allowlist, forbidden types, secret scan, size limits)`. `Test Files  41 passed (41)`, `Tests  580 passed (580)` (532 baseline plus 48 new). The known workerd `inputGateBroken` diagnostic appeared once, as in 4F. |
| New tests | `account-routes.test.ts` 27, `account-lifecycle.test.ts` 19, `auth-account-upgrade.test.ts` 2 |
| Existing tests | Not weakened. Three upgrade tests were extended for 0012 and 0013: the 0011-scoped steps keep their exact assertions, `identity-upgrade` also replays to 12 and 13, and `auth-upgrade` adds late-failure rollback for 0012 and 0013. |
| Local D1 (`fivemdepot-dev`, `--local`) | Backed up first (`.wrangler/backup-4g-pre-0012`). Applied 0012 and 0013. A second apply reported `No migrations to apply!`. `quick_check` ok, `foreign_key_check` empty, 13 migrations. |
| Isolated restore | The backup copy, restored into a scratch persist directory, upgraded to 13 with `quick_check` ok and 0 FK violations. The backup's hash was unchanged. |
| Shipping isolation | The preview dry-run bundle (local, no upload, 890.08 KiB) has no `accountRoutes`, `identityRoutes`, `reauth_grants` or `deletion_requests`. `createApp()` returns a hardened 404 for every account path (tested). |
| Providers | Capture mail only (`example.invalid`). No network, provider, remote D1 or deployment call. |

Coverage includes, for every route: unauthenticated access, onboarding (wrong state), the grace state, bad and missing CSRF, foreign and missing Origin,
cross-site reads and query strings. It also covers cross-user session ids; wrong action, other session, other browser,
replay, expiry boundaries and concurrent grant use; security-version kill; revoke versus touch; idle and absolute expiry;
AUTH-8 (suspended and banned accounts refused on the next request); exact export keys and secret exclusion; the 24 h
limit and concurrency; duplicate and concurrent deletion requests; D1 bypass attempts; cancellation without
revival; cancellation versus purge; day 14 −1 ms and +0; holds; purge rollback on a failing step; retention; and
held notices across cancellation, re-request, purge and suspension. Budgets: reauth mail is refused at the ordinary cap.

AUTH-5 (name) and AUTH-8 (status changes apply immediately) have local evidence only and stay open until hosted.

## Remaining issues

- Hosted verification, browser UI (4I), legal review of retention and holds, and the audited staff hold workflow
  (4H) are outstanding. No scheduler exists.
- Reviewer question 2 above. *(Decided by the reviewer: allow `logout-all` during the grace period; implemented in round 1.)*
- Further security observations are recorded privately in the reviewer bundle and are not published here.

## Phase 4H consolidated handoff (planning only; nothing installed)

Entry gates: 4G accepted; OQ12–OQ17 approved; R3 and R4 and the local 4H checklist binding.

| Requirement | Consolidated requirement |
|---|---|
| RBAC | Pure role→permission map in `domain/`, deny by default. Roles are re-read per request and inside every privileged batch. Any grant or removal bumps `security_version`. No self-promotion and no customer fallback. |
| Single owner | Launch with one owner role. Count distinct eligible owners atomically after every demotion, ban, deletion or factor loss, and refuse to reach zero. Sole-owner loss freezes role changes. |
| Mandatory MFA | Independent primary sign-in → `mfa_pending` (15 min idle / 1 h) → user-verifying passkey → rotated `active` staff session (30 min / 8 h). No email-only, code-only or Access-only path. |
| Two independent passkeys | Separate authenticators, at most one synced. `enrollment` sessions permit only the ceremony. Removal needs step-up and keeps two, except during recovery. Exact RP ID and origin are pinned per environment (never `workers.dev`). Single-use challenges. Verify type, signature, ownership, presence, UV and counters (virtual authenticator in tests). |
| Ten recovery codes | Random, shown once, stored as keyed hashes. Single use by compare-and-set, throttled, all owners alerted. Regeneration invalidates the old set. A code grants only the restricted `recovery` state. |
| First-owner bootstrap | Offline operator command only (no HTTP route). Exact environment and verified internal user id. One atomic batch checks no grants exist and the marker is unused, then marks it, grants, revokes sessions and audits. A rerun is a no-op. |
| Last-owner protection | The atomic distinct-owner count above, inside the same batch as the change. |
| Restricted staff sessions | `enrollment`, `mfa_pending` and `recovery` states with allowlisted actions. Replace `sessions_staff_disabled` together with staff proof predicates in one migration. Extend `auth_operations.kind`. |
| Admin recovery | One factor lost: enroll a replacement. Both lost: code → `recovery` → two new passkeys, new codes, all sessions revoked. Everything lost: offline, audited, one-off transfer through the Cloudflare account that never reopens bootstrap, with its own runbook (OQ14). Rehearse all three locally. |
| Audit-log integrity | `activity_log` becomes append-only (update and delete guards). One row per admin write in the same batch: actor, action, target, operation id, result, salted `ip_hash`. Denied attempts are security events. Retention of at least two years pending legal review. 4G holds become audited staff actions. |
| Privileged reauth | Action-bound step-up within 5 minutes for role, status, factor, recovery and hold changes, reusing the 4G grant pattern (action, session, binding, version, single use). |
| Cloudflare Access | Cutover only: exact admin paths and aliases, Worker-side JWT validation (issuer, audience, signature, expiry). Application MFA and RBAC stay complete without Access. Zero-cost entitlement to be confirmed (OQ17). |
| E3 provenance | Resolve separately before widening identity writes for staff. |

**SimpleWebAuthn recommendation (OQ12, conditional approval):** pin exactly `@simplewebauthn/server@14.2.0` and
`@simplewebauthn/browser@14.2.0` (no range), published 8 December 2026 as the current `latest`. Both are MIT, from repository
`github.com/MasterKale/SimpleWebAuthn`, with npm integrity `sha512-PxdSgEtV…F03AjQ==` (server) and
`sha512-NQlI3PqG…Jhu7w==` (browser). The server requires Node ≥22 (project uses 22). The one published advisory
(GHSA-6hxq-p678-4hr2, low) affects ≤13.3.1 only. The browser package has no runtime dependencies. The server pulls
`@peculiar/*` ASN.1/X.509, `@hexagon/base64`, `@levischuck/tiny-cbor` and `reflect-metadata`. Before installation, verify compatibility and bundle it in
workerd with `compatibility_date 2026-12-08` (no `nodejs_compat` today), run registration and authentication against
a virtual authenticator, and review the browser bundle under `scripts/asset-policy.mjs`. Evidence came from read-only
registry and advisory queries on 14 December 2026. Nothing was installed.

## Phase 4I prototype → contract mapping (no shipping file changed)

The [prototypes](../design/auth-prototypes/README.md) remain reference-only. Integration requirements:

| Prototype view | Backend contract | Integration requirement or gap |
|---|---|---|
| 1 Sign in and register | `GET /auth/session` methods; `POST /auth/register`, `/magic-link`, `/oauth/:provider/start` | Hide disabled providers entirely. Neutral `202` copy. |
| 2 Verify and onboard | `POST /auth/verify-email`, `/onboarding/complete` | `409 consent_outdated` reloads documents. |
| 3 Magic link and expired | `POST /auth/magic-link/consume` | Strip the fragment at once and confirm with a button (I4). |
| 4 Interrupted onboarding | `POST /auth/proof/rebind`, `/proof/inspect` | C4 masked address and provider, never preselected (mandatory). |
| 5 OAuth callbacks | `/auth/oauth/:provider/callback` slugs | Map each slug to a card; `identity_in_use` is explained. |
| 6 Profile and avatars | `GET`/`PATCH /account/profile` | Initials from `initialsSource` on the client. **Gaps:** the prototype shows a copyable account id (not exposed by design) and email-change outcomes (disabled, OQ11). Remove both. |
| 7 Connected accounts | `GET /account/identities` | Link and unlink controls absent while `linking.available` is false and `canUnlink` is false. Reauth uses `POST /account/reauth` and `/reauth/confirm`, not the prototype's `reauthenticate`. |
| 8 Active sessions | `GET /account/sessions`, `DELETE /account/sessions/:id`, `POST /account/sessions/revoke-others`, `POST /auth/logout-all` | **Gaps:** remove device labels and ISO country (OQ9). Ids are UUIDs, not `sess_…`. Mark `current`. After revoking the current session, return to sign-in. |
| 9 Notifications and deletion | `GET`/`PATCH /account/notifications`; `POST /account/reauth {action:'delete' or 'deletion_cancel'}` → `/reauth/confirm` → `POST /account/deletion` or `/deletion/cancel`; `GET /account/deletion` | The typed `DELETE` phrase is UI-only; the server requires the grant. Show `purgeAfter`. Cancellation is at `/account/deletion/cancel` (the prototype path `/account/deletion-cancel` changes). The grace UI offers only status, cancel, export and sign out. |
| 10 States and errors | Error envelope | Add `account_pending_deletion` (403), `reauth_pending` and `reauth_action_unavailable` (409), and `export_limited` (429). `reauthentication_required` (403) opens the reauth dialog. Never auto-replay writes. |
| Export (no prototype view) | `POST /account/export` | New UI: reauth, then download the attachment. Explain the 24 h limit. |

New public routes (`/auth/reauth`, `/account/*`) need `run_worker_first`, CSP, the redirect map (I1, I10) and
`asset-policy` review. Ship behind server capability flags.

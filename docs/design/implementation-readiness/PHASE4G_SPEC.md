# Phase 4G implementation specification

14 December 2026 · **Planning only.** Needs 4F exit and separate authorization. Open choices: [OWNER_DECISIONS](OWNER_DECISIONS.md) (`OQ#`).
Base contract: [API design §6](../../project/AUTH_API_DESIGN.md#6-account-customer-dashboard), as corrected here.

Same boundary as 4F: routes mounted only by the test harness, synthetic data. All routes: exact Origin, session CSRF on
writes, `Cache-Control: no-store`, `customer` + `active` only, own rows filtered in SQL, another user's id returns 404.
OD-11 gives no username; passwords, passkeys and avatar upload are out.

## 1. Schema constraints found in the current migrations

The older API design does not match what 0004–0009 allow. These shape the work:

| Constraint | Effect |
|---|---|
| `users_status_transition` has no `pending_deletion` or `deleted` transition | Deletion needs a forward migration |
| `sessions_user_eligible`, `auth_tokens_user_eligible` require an active (or onboarding) account | A `pending_deletion` account could never sign in to cancel (**OQ8**) |
| `email_change` proofs require a live session id, and consume checks it | Confirmation must happen in the requesting session, not "Public" |
| `reauth` proofs carry no action | Action-specific reauthentication needs its own record |
| `sessions_update_guard` freezes `proof_at`; active-session inserts need a listed proof path | Do not rotate or edit sessions for reauth |
| `sessions` has no device label or country | Device and location display needs a migration (**OQ9**) |
| No preference or deletion-request tables | Additive migration |
| Consent and activation rows are immutable, `ON DELETE RESTRICT` | Purge tombstones the user row; it cannot delete it |

One migration for 4G (next free number): `reauth_grants`, `notification_preferences`, `deletion_requests`, plus
whatever OQ8 and OQ9 require.

## 2. Action-specific reauthentication (build first)

Needed by email change, export, deletion, cancellation and, later, linking (E4).

1. `POST /account/reauth { action }` → issues a `reauth` proof bound to session and browser, plus
   `reauth_grants(token_id, session_id, user_id, action, confirmed_at, used_at, expires_at)`.
2. `POST /account/reauth/confirm { token }` → consumes the proof and marks the grant confirmed. No new session.
3. The protected write consumes the grant **in the same batch**: same session, same action, unused, ≤10 minutes.

Email is the only reauth method while providers are off. A recent sign-in alone never counts.
Tests: wrong action, other session, replay, expiry, concurrent use, security-version change.

## 3. Dashboard and profile

| Route | Behaviour | Migration |
|---|---|---|
| `GET /account/profile` | Display name, verified email, initials source, providers, pending deletion, security summary | no |
| `PATCH /account/profile { displayName }` | `normalizeDisplayName`, account rate limit, security event (closes the name part of AUTH-5) | no |
| `GET /account/security-events` | Own last 50, allowlisted fields, no operation ids | no |

Initials are generated on the client (OD-16). Orders and library cards stay hidden until Phase 5/6.

## 4. Connected accounts

- `GET /account/identities`: provider and `linkedAt` only, plus server-computed `canUnlink` and reason.
- Linking: disabled until section 2 is approved for it **and** provider compatibility is established.
- Unlink (deferred by the recovery boundary, **OQ10**): needs a `unlink:<provider>` grant; refuse with
  `409 last_sign_in_method` unless another **enabled** method remains; concurrent unlinks of two providers must leave one.

## 5. Active sessions and revocation

- `GET /account/sessions`: public `id`, method, created, last seen, both expiries, `current`. Never `token_hash`.
- `DELETE /account/sessions/:id`: `revokeSession` with `user_revoked`; revoking the current one clears the cookie.
- `POST /account/sessions/revoke-others`; `POST /auth/logout-all` exists.
- Tests: revoked cookie fails on the next request, other user's id → 404, revoke racing a touch.

## 6. Email change

1. `POST /account/email { newEmail }` with `email_change` grant → always `202`, even if the address is taken.
2. Proof to the new address, bound to session. One outstanding per user.
3. `POST /account/email/confirm { token }` in that session → one batch: consume, set `email`, `email_verified_at`,
   `security_version + 1`, seal with `user.transition` (`users_mailbox_guard` already requires exactly this).
4. All sessions and proofs revoke; user signs in again; `email-changed` notice to the old address.

A collision at confirm returns the generic 400 with no partial change. An old-address cancel link is **not** in the
approved scope (**OQ11**). Old magic links must stop working (test).

## 7. Account export

- `POST /account/export` with `export` grant, once per 24 h (atomic reservation), streamed JSON attachment. No job, no R2.
- Contents: profile, identities (provider, linked date), session metadata, consent records, own security events,
  preferences, deletion requests. Orders and entitlements are added by Phase 5.
- Excluded: token and proof digests, sealed OAuth data, rate buckets, provider subjects, other people's data.
- Test asserts the exact key set, so a new column cannot leak by default.

## 8. Notification preferences

`notification_preferences(user_id PK, login_alerts 0|1, updated_at)`; no row means on.
`GET` / `PATCH /account/notifications { loginAlerts }`. Mandatory notices are returned as locked and are not stored.

## 9. Account deletion and cancellation

Approved: 14-day grace; cancellation requires authentication and reauthentication; holds need legal review; purge only
after the grace period with no active hold.

**Recommended design (OQ8):** keep `status = 'active'` during grace and record the request in `deletion_requests`
(`requested_at`, `purge_after`, `cancelled_at`, `hold`). Request bumps `security_version` (signs out everywhere). A user
who signs in again may only see status, cancel (with a `deletion_cancel` grant), export and log out, enforced in
`domain/auth-state.ts` and checked by every write, including future checkout. The alternative (`pending_deletion`
status) needs new session and proof states and a rebuild of CHECK-constrained tables.

- Request: `POST /account/deletion` with `delete` grant. Cancel: `POST /account/deletion/cancel`.
- Final purge: a local, unscheduled function only. It removes identities, sessions, proofs and preferences, then
  tombstones the user (`status = 'deleted'`, email and names null). Consent, audit and later order records remain.
  The migration must add the `active>deleted` transition. No scheduling before legal review.
- Tests: cancel vs purge race, purge at day 14 −1 ms / +0, hold blocks purge, duplicate request, restored backup
  cannot revive sessions or proofs.

## 10. Exit criteria

Every route has unauthenticated, wrong-state, bad CSRF, bad Origin and cross-user tests; AUTH-5 and AUTH-8 evidence
recorded locally (stay open until hosted); migration upgrade evidence; `npm run check`; isolation unchanged.

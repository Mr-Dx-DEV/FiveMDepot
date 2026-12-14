# Phase 4C database report | 14 December 2026

**Local only. Migration `0004_identity_core.sql` implemented and verified on disposable local D1.** No remote migration, no hosted database change, no seeded account, no default credential, no real data. Migrations `0001`–`0003` are unchanged. Owner authorization: Phase 4C local, 14 December 2026.

This report reconciles the [draft design](AUTH_DATABASE_DESIGN.md) with the [independent review](PHASE4_INDEPENDENT_REVIEW.md#database-review), the [correction plan](PHASE4_SECURITY_CORRECTION_PLAN.md) and the owner decisions OD-6, OD-10, OD-11 and OD-14 (provisional). Where they differ, this report and the migration govern.

## Table disposition

| Table | Migration | Reason |
|---|---|---|
| `users` | **0004** | Account, lifecycle, verified mailbox, security version |
| `oauth_identities` | **0004** | Provider + immutable subject. Needed by every provider flow |
| `sessions` | **0004** | Session authority, restricted states (R4) |
| `auth_tokens` | **0004** | Replaces draft `one_time_tokens`. Pre-user signup intent (R1), verify, login, email change, reauth |
| `auth_operations` | **0004** | New. Abort anchor for guarded batches (R2) and idempotency ledger (R10) |
| `security_events` | **0004** | Minimal authentication telemetry, 180 days provisional |
| `rate_limit_counters` | **0004** | Atomic reservations (R8) |
| `activity_log` | existing (0001/0002) | Administrator audit, 2 years provisional. Unchanged |
| `consent_records` | **Deferred** to the 4D migration | OD-13 (Terms and Privacy model) is not decided. Freezing a consent schema now would pre-empt it |
| `oauth_transactions` | **Deferred** to 4E | OAuth endpoints are out of scope. `sessions` already exposes the composite key `(id, user_id)` the review requires for it |
| `user_roles`, bootstrap marker, `webauthn_credentials`, `recovery_codes` | **Deferred** to 4H | OD-8 open. Staff sessions are blocked in D1 until then |
| `totp_factors` | **Deferred** (no adoption) | Review assurance limit on TOTP step tracking |
| `password_credentials` | **Excluded** | Passwords deferred (OD-3, OD-7) |
| `profiles`, `roles`, `permissions`, `account_links`, `mfa_factors` | **Not created** | Unchanged rationale from the draft design |

Migration numbering after 0004 is no longer fixed to "0005 = staff": the next approved milestone takes the next number.

## Changes from the draft schema

- **`users`.** No `username` (OD-11), no `avatar_key` (OD-16 open), no `last_login_at` (minimisation). New `onboarding` status with a mandatory `onboarding_expires_at` deadline; `security_version` (monotonic); `last_op` (guard mark). Constraints: verified ⇒ email present; active ⇒ verified email and display name; deleted ⇔ `deleted_at` and scrubbed contact. Email is canonical ASCII lower case with exactly one `@` (application policy in `domain/email-address.ts`, no alias rules).
- **`oauth_identities`.** No `email_at_link` or `provider_username` snapshot. Discord subjects are decimal strings of at most 20 digits. Ownership, provider, subject and link time are immutable.
- **`sessions`.** Random public `id` separate from `token_hash`; `state` column for restricted contexts; `primary_method` enum; `security_version`; `proof_at` (primary proof time); `revoked_op`. No `remember` (OD-6), no IP, device or country (minimisation; add later only with a purpose). Time order `proof ≤ created ≤ last_seen ≤ idle ≤ absolute`.
- **`auth_tokens`.** Nullable `user_id` so a signup intent exists before any account (R1). Mutually exclusive shapes per purpose; browser `binding_hash`; session binding through the composite FK `(session_id, user_id) → sessions(id, user_id)`; `security_version`; distinct terminal states (`consumed_*` vs `superseded_at`). At most one outstanding proof per purpose and subject.
- **`security_events`.** No IP or country. Event names are dotted slugs, details must be a JSON object of at most 1,024 bytes.
- **`rate_limit_counters`.** Adds `dimension` and `cap`, named `rate_limit_cap` CHECK, window at most 32 days.

## Integrity rules

- Keys: UUID text checked by shape and byte length; digests are lower-case hex of exactly 64 bytes; ASCII-only columns compare character and byte length (rejects NUL and multibyte).
- Times: canonical `YYYY-MM-DDTHH:MM:SS.sssZ`, validated by `strftime(...) = value`, which also rejects impossible dates such as 30 February.
- Stable invariants are CHECKs. Policy that may change lives in 19 replaceable triggers (`RAISE(ABORT, '<code>')`), because SQLite cannot alter a CHECK without rebuilding a table that other tables reference.

| Trigger group | Rule |
|---|---|
| users (7) | Immutable id, creation time and deleted rows; monotonic security version; allowed status transitions only (deletion states blocked until OD-12); verified email only with a proof consumed by the same operation at the same instant for the same address (insert and update); delete only `onboarding` rows; any status change revokes sessions and supersedes proofs; a security-version bump revokes older sessions and proofs |
| oauth_identities (2) | No ownership transfer or subject change; link only to `onboarding` or `active` accounts |
| sessions (4) | Staff sessions disabled until 4H; owner must be eligible for the state with the current security version; OD-6 lifetimes; only touch and revocation may change; revoked rows final; no revival after idle expiry |
| auth_tokens (4) | Per-purpose lifetimes (login and reauth 15 min, others 24 h); owner and bound session eligibility; only terminal columns change, once |
| ledgers (2) | `auth_operations` and `security_events` append-only |

## Deletion behaviour

| Action | Effect |
|---|---|
| Delete an `onboarding` user | Cascades to its sessions, identities and tokens. No purge job runs it in 4C |
| Delete any other user | Aborted (`user_delete_restricted`) until OD-12 |
| Soft lifecycle (`pending_deletion`, `deleted`) | Unreachable until OD-12; the CHECK already requires scrubbed contact for `deleted` |
| Delete a session | Cascades to tokens bound to it |
| `security_events`, `activity_log`, `auth_operations` | No foreign keys, survive account changes, purged only by age |

## No automatic account merging

Nothing joins or links on email. `ux_users_email` makes a second account with a taken address fail; a signup proof for an existing address fails atomically without touching the existing account (tested). Provider identities are keyed by `(provider, provider_subject)` and can never be moved. Linking a provider to an existing account is a 4E flow that needs explicit fresh proof.

## Open items

Restricted-state lifetimes (15 min / 1 h) and the onboarding deadline (24 h) are proposed engineering defaults awaiting owner confirmation. OD-12, OD-13, OD-15 and OD-8 schema parts remain open. Retention periods are provisional (OD-14).

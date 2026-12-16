# Authentication database design (D1)

> **14 December 2026 update.** The [owner decisions](PHASE4_APPROVED_DECISIONS.md) and [security corrections](PHASE4_SECURITY_CORRECTION_PLAN.md) govern this original proposal wherever they differ. Preserve original milestone IDs. Passwords and import are out of scope, staff MFA is mandatory. Local 4B awaits the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record). No live setup. Use the [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md) for future instructions.

> **Phase 4G (15 December 2026, accepted locally).** [`0012_account_lifecycle.sql`](../../worker/migrations/0012_account_lifecycle.sql) adds `reauth_grants`, `notification_preferences`, `account_exports`, `deletion_requests` and `deletion_notices`, guards that repeat every lifecycle rule, and the guarded `active>deleted` tombstone transition. [`0013_proof_request_times.sql`](../../worker/migrations/0013_proof_request_times.sql) forward-corrects the 0009 `proof_requests` time checks (preflight plus NULL-safe insert trigger; 0009 unchanged). Details: [PHASE4G_IMPLEMENTATION_REPORT](PHASE4G_IMPLEMENTATION_REPORT.md#schema-forward-only-00010011-unchanged). [`0014_lifecycle_seals.sql`](../../worker/migrations/0014_lifecycle_seals.sql) (independent-review correction) makes every lifecycle marker reference the operation ledger through a deferred foreign key, adds seal triggers that check the complete request, cancellation and purge, enforces strict hold ordering, and checks historical ledger and tombstone consistency. Migration 0015 adds purged-owner preflight and delivery protection.

> **Phase 4F (14 December 2026, local only).** [`0010_mail_deliveries.sql`](../../worker/migrations/0010_mail_deliveries.sql) adds `mail_deliveries` (logical send id, template, class, state, recipient user id, times; no address, link, token or body) with forward-only triggers, purged after 7 days except `held` rows. [`0011_delivery_times_and_restart.sql`](../../worker/migrations/0011_delivery_times_and_restart.sql) rebuilds it with NULL-safe canonical time checks and drops `signup_restart_proved`: an abandoned onboarding row is now released only by a statement of the final verification batch that creates its replacement.

> **Phase 4E review correction (14 December 2026, local only).** [`0009_rebind_provenance.sql`](../../worker/migrations/0009_rebind_provenance.sql) adds `auth_tokens.rebound_from` and the `proof_requests` table. Requests store a keyed digest of (purpose, address) and the requesting browser binding, and expire with the proof window. Triggers make the marker final and validated, require it on any same-batch reissue, and abort any adoption whose signup proof was rebound. Purged after expiry.
>
> **Phase 4E (14 December 2026, local only).** [`0008_oauth_transactions.sql`](../../worker/migrations/0008_oauth_transactions.sql) adds two tables. `oauth_transactions` stores the state SHA-256, the browser binding digest, provider, intent, exact callback, safe return path and the account/session for links. It also holds an AES-256-GCM sealed PKCE verifier and nonce, cleared on the single claim, plus 10 min expiry, the terminal outcome and a 30 min browser-bound pending signup subject. `oauth_operations` is the seal ledger. It also replaces `sessions_require_claim`, copying the 0006 branches verbatim plus one OAuth sign-in branch. Triggers enforce immutability, single claim, single completion within 2 min, single adoption by a same-browser signup proof and fresh link sessions. Retention is 24 h for finished rows and expiry for unclaimed ones. No provider token, code or raw state is stored. No future number is reserved. Each new migration takes the next free number when it is authorized ([owner rule](PHASE4_APPROVED_DECISIONS.md#review-package-approvals)). See the [OAuth security report](PHASE4E_OAUTH_SECURITY_REPORT.md).

> **Phase 4C implemented locally (14 December 2026).** The authoritative schema is
> [`0004_identity_core.sql`](../../worker/migrations/0004_identity_core.sql), reconciled in the
> [4C database report](PHASE4C_DATABASE_REPORT.md). The draft SQL below is historical rationale only:
> `one_time_tokens` became `auth_tokens` (pre-user signup intent, browser binding), `sessions` gained a
> public id and restricted states, `auth_operations` was added for atomic guards and idempotency,
> `username`, `avatar_key` and `password_credentials` were dropped, `consent_records` and
> `oauth_transactions` were deferred, and staff tables remain for 4H. Applied to local D1 only.

**Design for owner review · 14 December 2026.** At the time of this draft no migration file existed. The SQL below was the draft for Phase 4C. The final files are written with tests, applied
locally first, and never edit migrations `0001`–`0003`.

## 1. Existing schema (inspected)

| Migration | Tables | Relevance to identity |
|---|---|---|
| `0001_platform.sql`, repaired by `0002_platform_integrity.sql` | `site_settings`, `activity_log`, `webhook_events` | `activity_log` is the audit trail (`user_id` is plain TEXT without a foreign key, `actor_type` in `user/admin/system/webhook`, `ip_hash`). Reused for admin and account audit entries |
| `0003_catalogue.sql` | `categories`, `tag_groups`, `tags`, `category_tags`, `products`, `product_tags` | No user references yet. Reviews, wishlist and owners were deferred to Phases 4 and 6 |

Conventions carried over (MIGRATION_PLAN §4.1, existing migrations): TEXT UUID keys with
`typeof`/length checks, `TEXT + CHECK` enums, ISO-8601 UTC text times checked with `GLOB`, JSON in
TEXT with `json_valid`, `RESTRICT` on records that must survive, `CASCADE` only on purely dependent
rows, and every `LIKE`/`GLOB` pattern under D1's 50-byte limit.

**Confirmed D1 limits** ([D1 limits](https://developers.cloudflare.com/d1/platform/limits/)): 100
bound parameters per query, 50 queries per invocation on Free and 1,000 on Paid (a `batch()` counts
as one), 500 MB per database on Free and 10 GB on Paid, Time Travel 7 days on Free and 30 on Paid.
Each database processes queries one at a time.

## 2. Table overview

| Table | Purpose | Rows per user |
|---|---|---|
| `users` | Account, profile fields, status | 1 |
| `password_credentials` | Password hash and parameters, only for users who set a password | 0–1 |
| `oauth_identities` | Google/Discord subject bound to a user. No provider tokens stored | 0–2 |
| `sessions` | Hashed session tokens, expiry, assurance level | few |
| `one_time_tokens` | Email verification, magic link, password reset, email change | transient |
| `oauth_transactions` | State, PKCE verifier and nonce for an OAuth round trip | transient |
| `user_roles` | Staff role grants. Customers have no row | 0–n |
| `webauthn_credentials` | Passkeys | 0–n |
| `totp_factors` | Encrypted TOTP secret (administrator backup factor) | 0–1 |
| `recovery_codes` | Hashed single-use recovery codes | 0–10 |
| `consent_records` | Append-only acceptance of Terms and Privacy versions | few |
| `security_events` | High-volume authentication telemetry (logins, failures, resets) | many |
| `rate_limit_counters` | Strict per-account and per-email counters | transient |

**Deliberately not created:**

- `profiles`: display name, username and avatar key live on `users` (one-to-one; a join adds a
  query without a security benefit). Revisit only if the profile grows large or public.
- `roles` and `permissions` tables: roles are a fixed `CHECK` list and the role→permission map is
  code reviewed in Git. A runtime-editable permission table would be an extra privilege-escalation
  surface. `user_roles` records who holds which role.
- `account_links`: linking is the `oauth_identities` row itself.
- `mfa_factors` umbrella table: passkeys and TOTP differ in columns; two narrow tables are clearer.
- A separate audit table: administrative and account changes use the existing `activity_log`.
  `security_events` exists only because authentication telemetry is high-volume and has a shorter
  retention period than audited writes.

## 3. Draft SQL (Phase 4C, `0004_identity_core.sql`)

Time check abbreviation used below: `ts(col)` means
`col GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'`. The real migration spells it out.

```sql
CREATE TABLE users (
  id                TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  email             TEXT CHECK (email IS NULL OR (length(email) BETWEEN 3 AND 254 AND email = lower(email))),
  email_verified_at TEXT CHECK (email_verified_at IS NULL OR ts(email_verified_at)),
  username          TEXT CHECK (username IS NULL OR (length(username) BETWEEN 3 AND 24
                      AND username NOT GLOB '*[^a-z0-9_]*')),
  display_name      TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 2 AND 50),
  avatar_key        TEXT CHECK (avatar_key IS NULL OR length(avatar_key) <= 200),  -- R2 key, Phase 6
  status            TEXT NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active', 'suspended', 'banned', 'pending_deletion', 'deleted')),
  status_reason     TEXT CHECK (status_reason IS NULL OR length(status_reason) <= 500),
  username_changed_at TEXT,
  last_login_at     TEXT,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  deleted_at        TEXT,
  CHECK (status <> 'deleted' OR (deleted_at IS NOT NULL AND email IS NULL))
);
CREATE UNIQUE INDEX ux_users_email ON users (email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX ux_users_username ON users (username) WHERE username IS NOT NULL;
CREATE INDEX idx_users_unverified ON users (created_at) WHERE email_verified_at IS NULL AND status = 'active';

CREATE TABLE password_credentials (
  user_id     TEXT NOT NULL PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  hash        TEXT NOT NULL CHECK (length(hash) BETWEEN 40 AND 400),  -- PHC-style string
  algorithm   TEXT NOT NULL CHECK (algorithm IN ('scrypt')),           -- extend only by migration
  params_version INTEGER NOT NULL CHECK (params_version >= 1),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE oauth_identities (
  id               TEXT NOT NULL PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  provider         TEXT NOT NULL CHECK (provider IN ('google', 'discord')),
  provider_subject TEXT NOT NULL CHECK (length(provider_subject) BETWEEN 1 AND 255),
  email_at_link    TEXT CHECK (email_at_link IS NULL OR length(email_at_link) <= 254),
  email_verified_by_provider INTEGER NOT NULL DEFAULT 0 CHECK (email_verified_by_provider IN (0, 1)),
  provider_username TEXT CHECK (provider_username IS NULL OR length(provider_username) <= 100),
  linked_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_used_at     TEXT,
  UNIQUE (provider, provider_subject),
  UNIQUE (user_id, provider)
);

CREATE TABLE sessions (
  id                  TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 64),  -- hex SHA-256 of the token
  user_id             TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind                TEXT NOT NULL CHECK (kind IN ('customer', 'staff')),
  remember            INTEGER NOT NULL DEFAULT 0 CHECK (remember IN (0, 1)),
  auth_methods        TEXT NOT NULL CHECK (json_valid(auth_methods)),     -- e.g. ["oauth:google","passkey"]
  mfa_verified_at     TEXT,
  reauthenticated_at  TEXT NOT NULL,
  created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_seen_at        TEXT NOT NULL,
  idle_expires_at     TEXT NOT NULL,
  absolute_expires_at TEXT NOT NULL,
  revoked_at          TEXT,
  revoke_reason       TEXT CHECK (revoke_reason IS NULL OR revoke_reason IN
                        ('logout', 'logout_all', 'password_change', 'password_reset', 'email_change',
                         'role_change', 'status_change', 'user_revoked', 'admin_revoked', 'rotated',
                         'mfa_change', 'deleted')),
  ip_hash             TEXT,
  device_label        TEXT CHECK (device_label IS NULL OR length(device_label) <= 100),
  country             TEXT CHECK (country IS NULL OR length(country) = 2)
);
CREATE INDEX idx_sessions_user ON sessions (user_id, revoked_at);
CREATE INDEX idx_sessions_expiry ON sessions (absolute_expires_at);

CREATE TABLE one_time_tokens (
  id          TEXT NOT NULL PRIMARY KEY,
  token_hash  TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  purpose     TEXT NOT NULL CHECK (purpose IN ('email_verify', 'magic_link', 'password_reset', 'email_change')),
  user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  target_email TEXT CHECK (target_email IS NULL OR length(target_email) <= 254),  -- email_change only
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at  TEXT NOT NULL,
  consumed_at TEXT,
  superseded_at TEXT,
  CHECK (purpose <> 'email_change' OR target_email IS NOT NULL)
);
CREATE INDEX idx_ott_user_purpose ON one_time_tokens (user_id, purpose, consumed_at);
CREATE INDEX idx_ott_expiry ON one_time_tokens (expires_at);

CREATE TABLE oauth_transactions (
  id            TEXT NOT NULL PRIMARY KEY,
  state_hash    TEXT NOT NULL UNIQUE CHECK (length(state_hash) = 64),
  binding_hash  TEXT NOT NULL CHECK (length(binding_hash) = 64),  -- hash of the __Host-fd_oauth cookie
  provider      TEXT NOT NULL CHECK (provider IN ('google', 'discord')),
  intent        TEXT NOT NULL CHECK (intent IN ('login', 'link', 'reauth')),
  user_id       TEXT REFERENCES users (id) ON DELETE CASCADE,     -- required for link and reauth
  session_id    TEXT REFERENCES sessions (id) ON DELETE CASCADE,
  code_verifier TEXT NOT NULL CHECK (length(code_verifier) BETWEEN 43 AND 128),
  nonce         TEXT,
  return_to     TEXT NOT NULL DEFAULT '/account' CHECK (substr(return_to, 1, 1) = '/' AND substr(return_to, 1, 2) <> '//'),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at    TEXT NOT NULL,
  consumed_at   TEXT,
  CHECK (intent = 'login' OR (user_id IS NOT NULL AND session_id IS NOT NULL))
);
CREATE INDEX idx_oauth_tx_expiry ON oauth_transactions (expires_at);

CREATE TABLE consent_records (
  id         TEXT NOT NULL PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  document   TEXT NOT NULL CHECK (document IN ('terms', 'privacy', 'marketing_email')),
  version    TEXT NOT NULL CHECK (length(version) BETWEEN 1 AND 40),
  decision   TEXT NOT NULL CHECK (decision IN ('accepted', 'withdrawn')),
  method     TEXT NOT NULL CHECK (method IN ('registration', 'oauth_signup', 'reacceptance', 'settings')),
  ip_hash    TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_consent_user ON consent_records (user_id, document, created_at);

CREATE TABLE security_events (
  id         TEXT NOT NULL PRIMARY KEY,
  user_id    TEXT,                    -- no FK: failures may reference no user; survives deletion
  event      TEXT NOT NULL CHECK (length(event) BETWEEN 1 AND 60),  -- e.g. login.failed, session.revoked
  outcome    TEXT NOT NULL CHECK (outcome IN ('success', 'failure', 'blocked', 'info')),
  method     TEXT CHECK (method IS NULL OR length(method) <= 30),
  ip_hash    TEXT,
  country    TEXT,
  details    TEXT CHECK (details IS NULL OR json_valid(details)),  -- never secrets, tokens or raw emails
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_secev_user ON security_events (user_id, created_at);
CREATE INDEX idx_secev_created ON security_events (created_at);

CREATE TABLE rate_limit_counters (
  bucket       TEXT NOT NULL CHECK (length(bucket) = 64),  -- HMAC(purpose|subject), never raw email or IP
  window_start TEXT NOT NULL,
  count        INTEGER NOT NULL CHECK (count >= 0),
  expires_at   TEXT NOT NULL,
  PRIMARY KEY (bucket, window_start)
) WITHOUT ROWID;
CREATE INDEX idx_rlc_expiry ON rate_limit_counters (expires_at);
```

Staff schema draft (Phase 4H; takes the next free migration number when authorized, with no reservation):

```sql
CREATE TABLE user_roles (
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  role       TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'catalogue_editor', 'support')),
  granted_by TEXT REFERENCES users (id) ON DELETE RESTRICT,  -- NULL only for the audited bootstrap
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, role)
) WITHOUT ROWID;
CREATE INDEX idx_user_roles_role ON user_roles (role);

CREATE TABLE webauthn_credentials (
  id            TEXT NOT NULL PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  credential_id TEXT NOT NULL UNIQUE,            -- base64url
  public_key    BLOB NOT NULL,
  sign_count    INTEGER NOT NULL DEFAULT 0 CHECK (sign_count >= 0),
  transports    TEXT CHECK (transports IS NULL OR json_valid(transports)),
  aaguid        TEXT,
  backup_eligible INTEGER NOT NULL CHECK (backup_eligible IN (0, 1)),
  backed_up     INTEGER NOT NULL CHECK (backed_up IN (0, 1)),
  label         TEXT CHECK (label IS NULL OR length(label) <= 60),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_used_at  TEXT
);
CREATE INDEX idx_webauthn_user ON webauthn_credentials (user_id);

CREATE TABLE totp_factors (
  user_id          TEXT NOT NULL PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  secret_encrypted TEXT NOT NULL,   -- AES-GCM with MFA_ENCRYPTION_KEY, key version prefixed
  key_version      INTEGER NOT NULL,
  confirmed_at     TEXT,            -- NULL until the first valid code is entered
  last_used_step   INTEGER,         -- rejects reuse of the same 30-second code
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE recovery_codes (
  id         TEXT NOT NULL PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL UNIQUE CHECK (length(code_hash) = 64),  -- HMAC-SHA-256 of a high-entropy code
  batch_id   TEXT NOT NULL,
  used_at    TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_recovery_user ON recovery_codes (user_id, used_at);
```

Notes on choices:

- **Session lookup:** the cookie holds a random 32-byte token; the row key is its SHA-256. A plain
  hash is sufficient because the token has 256 bits of entropy (no salt or slow hash needed). A D1
  read leak does not reveal usable cookies.
- **One-time and recovery codes:** stored as HMAC-SHA-256 with a key derived from `SESSION_SECRET`,
  so a database copy alone cannot be used to test guesses offline.
- **OAuth provider tokens are not stored.** The site needs only the subject and the profile claims
  at sign-in. This removes a token-leak class entirely.
- **`code_verifier` at rest** for at most 10 minutes. Acceptable because it is useless without the
  matching single-use authorization code. Rows are deleted on consumption.
- **Last-administrator protection** is enforced in code inside the same `db.batch()` as the role
  change: a conditional `DELETE … WHERE (SELECT count(*) FROM user_roles WHERE role IN
  ('owner','admin')) > 1`, with `changes` checked.

## 4. Relationships

```
users 1─┬─0..1 password_credentials
        ├─0..n oauth_identities         UNIQUE(provider, provider_subject)
        ├─0..n sessions                 ← oauth_transactions.session_id (link/reauth)
        ├─0..n one_time_tokens
        ├─0..n user_roles               (staff only)
        ├─0..n webauthn_credentials
        ├─0..1 totp_factors
        ├─0..n recovery_codes
        ├─0..n consent_records          RESTRICT (kept after deletion)
        ├─ (n)  security_events         no FK, pseudonymous after deletion
        └─ (n)  activity_log            existing, no FK
Future: orders, entitlements, reviews, wishlist, tebex_customer_links → users RESTRICT
```

Users are never hard-deleted while financial or consent records reference them. Deletion anonymises
the row (`status = 'deleted'`, email NULL, display name placeholder) and cascades only dependent
authentication rows.

## 5. Expiration handling and retention

A daily Cron Trigger (`scheduled` handler, Phase 4G) runs bounded `DELETE … LIMIT`-style batches.
Cron Triggers are **Confirmed** available on Free (5 per account) and Paid
([limits](https://developers.cloudflare.com/workers/platform/limits/)). Expiry is also enforced on
every read, so cleanup is housekeeping, not a security control.

| Data | Retention (recommendation, OD-14) |
|---|---|
| `oauth_transactions` | Delete on consumption; purge expired after 1 day |
| `one_time_tokens` | Purge 7 days after expiry or consumption |
| `sessions` | Purge 30 days after revocation or absolute expiry (keeps "recent sign-ins" history short) |
| `rate_limit_counters` | Purge after `expires_at` |
| Unverified users with no activity | Delete after 7 days |
| `security_events` | 180 days, then delete |
| `activity_log` (admin and account audit) | At least 2 years; legal review with D9 |
| `consent_records` | Life of the account plus the legal limitation period (legal review) |
| `users` marked deleted | Anonymised row kept while orders or entitlements reference it |

## 6. Migration strategy

1. Additive migrations only: `0004_identity_core.sql` and `0005_identity_guards.sql` (4C), and `0006_identity_consent_login.sql` (4D: immutable `consent_documents`, append-only `consent_records` bound to the activation operation, and a replacement `sessions_require_claim` that adds the same-batch login proof branch; see the [4D report](PHASE4D_IMPLEMENTATION_REPORT.md#database-migration-0006-additive)). The [0007 activation guards](../../worker/migrations/0007_activation_guards.sql) require complete consent and protect abandoned signup restart. OAuth uses 0008. Later migrations take the next free number when authorized, are forward-only, and never renumber or edit an applied file.
   No change to `0001`–`0003`, so the previous Worker version stays compatible and rollback of the
   code does not require a schema rollback.
2. Tests in `worker/test/workers/` for each migration: fresh apply, upgrade from `0003`, constraint
   rejections (bad enums, duplicate `(provider, subject)`, duplicate email, `//` return paths), and
   foreign-key behaviour, matching the existing `d1-migrations` and `d1-upgrade` tests.
3. Apply locally with `npm run db:migrate:local`. Remote development D1 (`fivemdepot-dev`) only after
   owner approval in the session. Never `fivemdepot-db`.
4. No user import in Phase 4 unless D7 is decided. If a migration is approved later, it runs as a
   separate offline transform with synthetic rehearsal first; imported users get
   `email_verified_at` only where an OAuth provider proved it, no password hash (reset required), and
   never a staff role.

## 7. Backup and recovery

- **Time Travel** restores a database to a point in time: 7 days on Free, 30 days on Paid
  (**Confirmed**). Restores are limited to 10 per 10 minutes per database.
- **Exports** with `wrangler d1 export` by the owner before each identity migration on a hosted
  database, kept outside Git in encrypted storage. Exports contain password hashes, emails and
  hashed tokens, so treat them as secret.
- **Restore drill** in Phase 4J on a throwaway local database: export, restore, verify row counts and
  that restored sessions are still revocable.
- **After any restore** of a production identity database: revoke all sessions (a restore can
  resurrect revoked ones), force re-verification of email changes made after the restore point, and
  review `user_roles` against `activity_log`.
- **Secrets are not in the database**, so restoring D1 never restores a leaked secret. Rotating
  `SESSION_SECRET` invalidates CSRF tokens and HMAC-stored codes; rotate `MFA_ENCRYPTION_KEY` with a
  key version and re-encryption job, never by replacement.

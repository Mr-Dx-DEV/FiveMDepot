-- Migration 0004: identity core (Phase 4C, local foundation only).
--
-- Additive. No change to 0001-0003, so the previous Worker release stays compatible.
-- Design: docs/project/AUTH_DATABASE_DESIGN.md as amended by PHASE4C_DATABASE_REPORT.md,
-- PHASE4_SECURITY_CORRECTION_PLAN.md (R1-R11) and PHASE4_INDEPENDENT_REVIEW.md.
--
--   users              account, lifecycle status, verified mailbox, security version
--   oauth_identities   provider + immutable subject bound to one user (never by email)
--   sessions           SHA-256 digest of a 256-bit opaque token, public id, restricted states
--   auth_tokens        HMAC digests of single-use email capabilities (signup, verify, login, ...)
--   auth_operations    one row per guarded transition: abort anchor (R2) and idempotency ledger (R10)
--   security_events    minimal authentication telemetry (no IP, no raw email, no secrets)
--   rate_limit_counters atomic all-or-nothing reservations keyed by HMAC buckets (R8)
--
-- Deferred: consent_records (OD-13), oauth_transactions (4E), user_roles, webauthn, recovery codes
-- and bootstrap marker (4H, OD-8), password_credentials (passwords deferred), avatar (OD-16).
--
-- Stable invariants are CHECK constraints. Policy that may change (timeouts, transitions, staff
-- enablement) lives in triggers, which a later migration can drop and recreate without rebuilding
-- a table that other tables reference. Error names in RAISE(ABORT, ...) are matched by the Worker.
-- Times: canonical ISO-8601 UTC with milliseconds, validated by strftime round trip (real calendar).
-- D1 limits LIKE/GLOB patterns to 50 bytes: every pattern here is shorter.
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

CREATE TABLE users (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND substr(id, 9, 1) = '-' AND substr(id, 14, 1) = '-' AND substr(id, 19, 1) = '-' AND substr(id, 24, 1) = '-'
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  -- Normalised by the Worker (domain/email-address.ts). ASCII only, lower case, one '@'.
  email TEXT CHECK (email IS NULL OR (typeof(email) = 'text' AND length(email) BETWEEN 3 AND 254
    AND length(CAST(email AS BLOB)) = length(email) AND email = lower(email)
    AND email NOT GLOB ('*[' || char(1) || '-' || char(32) || char(127) || ']*')
    AND instr(email, '@') > 1 AND instr(email, '@') < length(email) AND email NOT GLOB '*@*@*')),
  -- Set only together with a consumed mailbox proof of the same operation (trigger below, R1).
  email_verified_at TEXT CHECK (email_verified_at IS NULL OR (typeof(email_verified_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', email_verified_at) = email_verified_at)),
  -- OD-11: display name only, no public username. Collected from the claimant after proof.
  display_name TEXT CHECK (display_name IS NULL OR (typeof(display_name) = 'text'
    AND display_name = trim(display_name) AND length(display_name) BETWEEN 1 AND 50
    AND length(CAST(display_name AS BLOB)) <= 200 AND instr(display_name, char(0)) = 0
    AND display_name NOT GLOB ('*[' || char(1) || '-' || char(31) || char(127) || ']*'))),
  status TEXT NOT NULL CHECK (status IN ('onboarding', 'active', 'suspended', 'banned', 'pending_deletion', 'deleted')),
  -- Bumped to invalidate every session and outstanding proof at once (only ever increases).
  security_version INTEGER NOT NULL DEFAULT 1 CHECK (typeof(security_version) = 'integer' AND security_version >= 1),
  onboarding_expires_at TEXT CHECK (onboarding_expires_at IS NULL OR (typeof(onboarding_expires_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', onboarding_expires_at) = onboarding_expires_at)),
  -- Fresh operation id of the last guarded transition, so a batch can prove it won (R2).
  last_op TEXT CHECK (last_op IS NULL OR (typeof(last_op) = 'text' AND length(last_op) = 36
    AND length(CAST(last_op AS BLOB)) = 36 AND length(replace(last_op, '-', '')) = 32
    AND replace(last_op, '-', '') NOT GLOB '*[^0-9a-f]*')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (typeof(created_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (typeof(updated_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) = updated_at),
  deleted_at TEXT CHECK (deleted_at IS NULL OR (typeof(deleted_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', deleted_at) = deleted_at)),
  CONSTRAINT users_verified_needs_email CHECK (email_verified_at IS NULL OR email IS NOT NULL),
  CONSTRAINT users_active_needs_proof CHECK (status <> 'active'
    OR (email IS NOT NULL AND email_verified_at IS NOT NULL AND display_name IS NOT NULL)),
  CONSTRAINT users_onboarding_deadline CHECK ((status = 'onboarding') = (onboarding_expires_at IS NOT NULL)),
  CONSTRAINT users_deleted_scrubbed CHECK ((status = 'deleted') = (deleted_at IS NOT NULL)
    AND (status <> 'deleted' OR (email IS NULL AND email_verified_at IS NULL AND display_name IS NULL))),
  CHECK (created_at <= updated_at)
);

CREATE UNIQUE INDEX ux_users_email ON users (email) WHERE email IS NOT NULL;
CREATE INDEX idx_users_onboarding ON users (onboarding_expires_at) WHERE status = 'onboarding';

CREATE TABLE oauth_identities (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'discord')),
  -- Immutable, case-sensitive provider subject. Discord ids are decimal snowflakes kept as text.
  provider_subject TEXT NOT NULL CHECK (typeof(provider_subject) = 'text'
    AND length(provider_subject) BETWEEN 1 AND 255 AND length(CAST(provider_subject AS BLOB)) = length(provider_subject)
    AND provider_subject NOT GLOB ('*[' || char(1) || '-' || char(32) || char(127) || ']*')
    AND (provider <> 'discord' OR (length(provider_subject) <= 20 AND provider_subject NOT GLOB '*[^0-9]*'))),
  linked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    CHECK (typeof(linked_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', linked_at) = linked_at),
  last_used_at TEXT CHECK (last_used_at IS NULL OR (typeof(last_used_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', last_used_at) = last_used_at)),
  CONSTRAINT ux_oauth_provider_subject UNIQUE (provider, provider_subject),
  CONSTRAINT ux_oauth_user_provider UNIQUE (user_id, provider)
);

CREATE TABLE sessions (
  -- Public, random session id (safe to show in a device list). Never the token or its digest.
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  -- Lower-case hex SHA-256 of the 32 random bytes in the cookie. The raw token is never stored.
  token_hash TEXT NOT NULL CHECK (typeof(token_hash) = 'text' AND length(token_hash) = 64
    AND length(CAST(token_hash AS BLOB)) = 64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('customer', 'staff')),
  -- Restricted states are separate rows: every privilege transition rotates to a new session (R4).
  state TEXT NOT NULL CHECK (state IN ('onboarding', 'active', 'mfa_pending', 'enrollment', 'recovery')),
  primary_method TEXT NOT NULL CHECK (primary_method IN ('google', 'discord', 'email_link')),
  security_version INTEGER NOT NULL CHECK (typeof(security_version) = 'integer' AND security_version >= 1),
  proof_at TEXT NOT NULL CHECK (typeof(proof_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', proof_at) = proof_at),
  mfa_verified_at TEXT CHECK (mfa_verified_at IS NULL OR (typeof(mfa_verified_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', mfa_verified_at) = mfa_verified_at)),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  last_seen_at TEXT NOT NULL CHECK (typeof(last_seen_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', last_seen_at) = last_seen_at),
  idle_expires_at TEXT NOT NULL CHECK (typeof(idle_expires_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', idle_expires_at) = idle_expires_at),
  absolute_expires_at TEXT NOT NULL CHECK (typeof(absolute_expires_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', absolute_expires_at) = absolute_expires_at),
  revoked_at TEXT CHECK (revoked_at IS NULL OR (typeof(revoked_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', revoked_at) = revoked_at)),
  revoke_reason TEXT CHECK (revoke_reason IS NULL OR revoke_reason IN
    ('logout', 'logout_all', 'rotated', 'status_change', 'security_version', 'user_revoked', 'admin_revoked')),
  revoked_op TEXT CHECK (revoked_op IS NULL OR (typeof(revoked_op) = 'text' AND length(revoked_op) = 36
    AND length(CAST(revoked_op AS BLOB)) = 36 AND length(replace(revoked_op, '-', '')) = 32
    AND replace(revoked_op, '-', '') NOT GLOB '*[^0-9a-f]*')),
  CONSTRAINT ux_sessions_token UNIQUE (token_hash),
  -- Composite parent key so later tables can bind a session to its owner (e.g. OAuth link, 4E).
  CONSTRAINT ux_sessions_id_user UNIQUE (id, user_id),
  CONSTRAINT sessions_kind_state CHECK ((kind = 'customer' AND state IN ('onboarding', 'active'))
    OR (kind = 'staff' AND state IN ('mfa_pending', 'enrollment', 'recovery', 'active'))),
  CONSTRAINT sessions_staff_mfa CHECK (kind <> 'staff' OR state <> 'active' OR mfa_verified_at IS NOT NULL),
  CONSTRAINT sessions_customer_no_mfa CHECK (kind <> 'customer' OR mfa_verified_at IS NULL),
  CONSTRAINT sessions_time_order CHECK (proof_at <= created_at AND created_at <= last_seen_at
    AND last_seen_at <= idle_expires_at AND idle_expires_at <= absolute_expires_at AND created_at < absolute_expires_at),
  CONSTRAINT sessions_revocation CHECK ((revoked_at IS NULL) = (revoke_reason IS NULL)
    AND (revoked_op IS NULL OR revoked_at IS NOT NULL))
);

CREATE INDEX idx_sessions_user ON sessions (user_id, revoked_at);
CREATE INDEX idx_sessions_absolute ON sessions (absolute_expires_at);
CREATE INDEX idx_sessions_revoked ON sessions (revoked_at) WHERE revoked_at IS NOT NULL;
CREATE UNIQUE INDEX ux_sessions_revoked_op ON sessions (revoked_op) WHERE revoked_op IS NOT NULL;

CREATE TABLE auth_tokens (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  -- HMAC-SHA-256 (purpose-bound key) of a random 256-bit capability. Raw value is never stored.
  token_hash TEXT NOT NULL CHECK (typeof(token_hash) = 'text' AND length(token_hash) = 64
    AND length(CAST(token_hash AS BLOB)) = 64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
  purpose TEXT NOT NULL CHECK (purpose IN ('signup', 'email_verify', 'login', 'email_change', 'reauth')),
  user_id TEXT REFERENCES users (id) ON DELETE CASCADE,
  session_id TEXT,
  target_email TEXT CHECK (target_email IS NULL OR (typeof(target_email) = 'text' AND length(target_email) BETWEEN 3 AND 254
    AND length(CAST(target_email AS BLOB)) = length(target_email) AND target_email = lower(target_email)
    AND target_email NOT GLOB ('*[' || char(1) || '-' || char(32) || char(127) || ']*')
    AND instr(target_email, '@') > 1 AND instr(target_email, '@') < length(target_email) AND target_email NOT GLOB '*@*@*')),
  -- SHA-256 of the initiating browser's binding cookie value (R6).
  binding_hash TEXT CHECK (binding_hash IS NULL OR (typeof(binding_hash) = 'text' AND length(binding_hash) = 64
    AND length(CAST(binding_hash AS BLOB)) = 64 AND binding_hash NOT GLOB '*[^0-9a-f]*')),
  security_version INTEGER CHECK (security_version IS NULL OR (typeof(security_version) = 'integer' AND security_version >= 1)),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  expires_at TEXT NOT NULL CHECK (typeof(expires_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', expires_at) = expires_at),
  consumed_at TEXT CHECK (consumed_at IS NULL OR (typeof(consumed_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', consumed_at) = consumed_at)),
  consumed_op TEXT CHECK (consumed_op IS NULL OR (typeof(consumed_op) = 'text' AND length(consumed_op) = 36
    AND length(CAST(consumed_op AS BLOB)) = 36 AND length(replace(consumed_op, '-', '')) = 32
    AND replace(consumed_op, '-', '') NOT GLOB '*[^0-9a-f]*')),
  superseded_at TEXT CHECK (superseded_at IS NULL OR (typeof(superseded_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', superseded_at) = superseded_at)),
  CONSTRAINT ux_auth_tokens_hash UNIQUE (token_hash),
  FOREIGN KEY (session_id, user_id) REFERENCES sessions (id, user_id) ON DELETE CASCADE,
  CONSTRAINT auth_tokens_window CHECK (created_at < expires_at),
  CONSTRAINT auth_tokens_terminal CHECK ((consumed_at IS NULL) = (consumed_op IS NULL)
    AND (consumed_at IS NULL OR superseded_at IS NULL)),
  -- Mutually exclusive subject shapes per purpose. A signup intent has no user row yet (R1).
  CONSTRAINT auth_tokens_shape CHECK (
    (purpose = 'signup' AND user_id IS NULL AND session_id IS NULL AND target_email IS NOT NULL
      AND binding_hash IS NOT NULL AND security_version IS NULL)
    OR (purpose = 'email_verify' AND user_id IS NOT NULL AND target_email IS NOT NULL
      AND binding_hash IS NOT NULL AND security_version IS NOT NULL)
    OR (purpose = 'login' AND user_id IS NOT NULL AND session_id IS NULL AND target_email IS NULL
      AND binding_hash IS NOT NULL AND security_version IS NOT NULL)
    OR (purpose = 'email_change' AND user_id IS NOT NULL AND session_id IS NOT NULL AND target_email IS NOT NULL
      AND security_version IS NOT NULL)
    OR (purpose = 'reauth' AND user_id IS NOT NULL AND session_id IS NOT NULL AND target_email IS NULL
      AND security_version IS NOT NULL))
);

-- At most one outstanding proof per purpose and subject. Issue supersedes the previous one first.
CREATE UNIQUE INDEX ux_auth_tokens_outstanding_user ON auth_tokens (purpose, user_id)
  WHERE user_id IS NOT NULL AND consumed_at IS NULL AND superseded_at IS NULL;
CREATE UNIQUE INDEX ux_auth_tokens_outstanding_signup ON auth_tokens (purpose, target_email)
  WHERE user_id IS NULL AND consumed_at IS NULL AND superseded_at IS NULL;
CREATE UNIQUE INDEX ux_auth_tokens_consumed_op ON auth_tokens (consumed_op) WHERE consumed_op IS NOT NULL;
CREATE INDEX idx_auth_tokens_expiry ON auth_tokens (expires_at);
CREATE INDEX idx_auth_tokens_session ON auth_tokens (session_id, user_id) WHERE session_id IS NOT NULL;
CREATE INDEX idx_auth_tokens_user ON auth_tokens (user_id) WHERE user_id IS NOT NULL;

-- One row per guarded transition. target_id comes from a subquery that only finds the row this
-- exact operation changed; when the guard lost, it is NULL and the NOT NULL constraint aborts the
-- whole batch (R2). The unique id doubles as the idempotency and reconciliation key (R10).
CREATE TABLE auth_operations (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  kind TEXT NOT NULL CHECK (kind IN ('auth_token.consume', 'session.rotate', 'session.revoke', 'user.transition')),
  actor_user_id TEXT CHECK (actor_user_id IS NULL OR (typeof(actor_user_id) = 'text' AND length(actor_user_id) = 36)),
  target_type TEXT NOT NULL CHECK (target_type IN ('auth_token', 'session', 'user')),
  target_id TEXT NOT NULL CHECK (typeof(target_id) = 'text' AND length(target_id) = 36),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at)
);

CREATE INDEX idx_auth_operations_created ON auth_operations (created_at);

CREATE TABLE security_events (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  -- No foreign key: failures may name no user and history outlives the session rows.
  user_id TEXT CHECK (user_id IS NULL OR (typeof(user_id) = 'text' AND length(user_id) = 36)),
  event TEXT NOT NULL CHECK (typeof(event) = 'text' AND length(event) BETWEEN 3 AND 60
    AND event NOT GLOB '*[^a-z0-9._]*' AND event GLOB '[a-z]*.[a-z]*'),
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'failure', 'blocked', 'info')),
  method TEXT CHECK (method IS NULL OR method IN ('google', 'discord', 'email_link')),
  operation_id TEXT CHECK (operation_id IS NULL OR (typeof(operation_id) = 'text' AND length(operation_id) = 36)),
  -- Allowlisted keys only (lib/security-events.ts). Never tokens, codes, raw email or IP.
  details TEXT CHECK (details IS NULL OR (json_valid(details) AND json_type(details) = 'object'
    AND length(CAST(details AS BLOB)) <= 1024)),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at)
);

CREATE INDEX idx_security_events_user ON security_events (user_id, created_at) WHERE user_id IS NOT NULL;
CREATE INDEX idx_security_events_created ON security_events (created_at);

CREATE TABLE rate_limit_counters (
  -- HMAC-SHA-256 of environment, action, dimension, subject and window. Never a raw email or IP.
  bucket TEXT NOT NULL CHECK (typeof(bucket) = 'text' AND length(bucket) = 64
    AND length(CAST(bucket AS BLOB)) = 64 AND bucket NOT GLOB '*[^0-9a-f]*'),
  window_start TEXT NOT NULL CHECK (typeof(window_start) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', window_start) = window_start),
  dimension TEXT NOT NULL CHECK (dimension IN ('source', 'account', 'email_target', 'action', 'global_cost')),
  count INTEGER NOT NULL CHECK (typeof(count) = 'integer' AND count >= 1),
  cap INTEGER NOT NULL CHECK (typeof(cap) = 'integer' AND cap >= 0),
  expires_at TEXT NOT NULL CHECK (typeof(expires_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', expires_at) = expires_at),
  -- A reservation past the cap fails this named constraint and aborts every dimension of the batch.
  CONSTRAINT rate_limit_cap CHECK (count <= cap),
  CONSTRAINT rate_limit_window CHECK (window_start < expires_at AND julianday(expires_at) - julianday(window_start) <= 32),
  PRIMARY KEY (bucket, window_start)
) WITHOUT ROWID;

CREATE INDEX idx_rate_limit_expiry ON rate_limit_counters (expires_at);

-- ---------------------------------------------------------------------------------------------
-- Triggers: users
-- ---------------------------------------------------------------------------------------------

CREATE TRIGGER users_identity_immutable BEFORE UPDATE ON users
WHEN NEW.id IS NOT OLD.id OR NEW.created_at IS NOT OLD.created_at OR OLD.status = 'deleted'
  OR NEW.security_version < OLD.security_version
BEGIN
  SELECT RAISE(ABORT, 'user_immutable');
END;

-- Lifecycle transitions. Deletion states stay unreachable until OD-12 is approved; a later
-- migration replaces this trigger.
CREATE TRIGGER users_status_transition BEFORE UPDATE OF status ON users
WHEN NEW.status IS NOT OLD.status AND (OLD.status || '>' || NEW.status) NOT IN
  ('onboarding>active', 'active>suspended', 'active>banned', 'suspended>active', 'suspended>banned', 'banned>active')
BEGIN
  SELECT RAISE(ABORT, 'user_status_transition');
END;

-- R1: a verified mailbox needs a proof consumed by this same operation, at the same instant, for
-- this exact address (and user). An older proof or another address cannot be replayed.
CREATE TRIGGER users_insert_verified_needs_proof BEFORE INSERT ON users
WHEN NEW.email_verified_at IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM auth_tokens t WHERE NEW.last_op IS NOT NULL AND t.consumed_op = NEW.last_op
    AND t.purpose = 'signup' AND t.user_id IS NULL AND t.target_email = NEW.email
    AND t.consumed_at = NEW.email_verified_at)
BEGIN
  SELECT RAISE(ABORT, 'email_proof_required');
END;

CREATE TRIGGER users_update_verified_needs_proof BEFORE UPDATE OF email, email_verified_at ON users
WHEN NEW.email_verified_at IS NOT NULL
  AND (OLD.email_verified_at IS NULL OR NEW.email_verified_at IS NOT OLD.email_verified_at OR NEW.email IS NOT OLD.email)
  AND NOT EXISTS (
    SELECT 1 FROM auth_tokens t WHERE NEW.last_op IS NOT NULL AND NEW.last_op IS NOT OLD.last_op
      AND t.consumed_op = NEW.last_op AND t.user_id = NEW.id
      AND t.purpose IN ('email_verify', 'email_change') AND t.target_email = NEW.email
      AND t.consumed_at = NEW.email_verified_at)
BEGIN
  SELECT RAISE(ABORT, 'email_proof_required');
END;

-- Until OD-12 only abandoned onboarding rows may be removed (and their dependants cascade).
CREATE TRIGGER users_delete_restricted BEFORE DELETE ON users
WHEN OLD.status <> 'onboarding'
BEGIN
  SELECT RAISE(ABORT, 'user_delete_restricted');
END;

-- Any status change ends every live session and outstanding proof of the account.
CREATE TRIGGER users_status_revokes AFTER UPDATE OF status ON users
WHEN NEW.status IS NOT OLD.status
BEGIN
  UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), revoke_reason = 'status_change'
    WHERE user_id = NEW.id AND revoked_at IS NULL;
  UPDATE auth_tokens SET superseded_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE user_id = NEW.id AND consumed_at IS NULL AND superseded_at IS NULL;
END;

CREATE TRIGGER users_security_version_revokes AFTER UPDATE OF security_version ON users
WHEN NEW.security_version > OLD.security_version
BEGIN
  UPDATE sessions SET revoked_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), revoke_reason = 'security_version'
    WHERE user_id = NEW.id AND revoked_at IS NULL AND security_version < NEW.security_version;
  UPDATE auth_tokens SET superseded_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE user_id = NEW.id AND consumed_at IS NULL AND superseded_at IS NULL AND security_version < NEW.security_version;
END;

-- ---------------------------------------------------------------------------------------------
-- Triggers: oauth_identities (never transfer ownership; link only to a live account)
-- ---------------------------------------------------------------------------------------------

CREATE TRIGGER oauth_identities_immutable BEFORE UPDATE ON oauth_identities
WHEN NEW.id IS NOT OLD.id OR NEW.user_id IS NOT OLD.user_id OR NEW.provider IS NOT OLD.provider
  OR NEW.provider_subject IS NOT OLD.provider_subject OR NEW.linked_at IS NOT OLD.linked_at
BEGIN
  SELECT RAISE(ABORT, 'oauth_identity_immutable');
END;

CREATE TRIGGER oauth_identities_user_live BEFORE INSERT ON oauth_identities
WHEN NOT EXISTS (SELECT 1 FROM users u WHERE u.id = NEW.user_id AND u.status IN ('onboarding', 'active'))
BEGIN
  SELECT RAISE(ABORT, 'oauth_identity_user_ineligible');
END;

-- ---------------------------------------------------------------------------------------------
-- Triggers: sessions. OD-6 lifetimes (ms): customer 24 h idle / 7 d absolute, staff 30 min / 8 h,
-- restricted states 15 min / 1 h (proposed engineering default, owner confirmation pending).
-- ---------------------------------------------------------------------------------------------

-- Fail closed: no role model exists until 4H. The 4H migration replaces this trigger.
CREATE TRIGGER sessions_staff_disabled BEFORE INSERT ON sessions
WHEN NEW.kind = 'staff'
BEGIN
  SELECT RAISE(ABORT, 'staff_sessions_disabled');
END;

CREATE TRIGGER sessions_user_eligible BEFORE INSERT ON sessions
WHEN NOT EXISTS (
  SELECT 1 FROM users u WHERE u.id = NEW.user_id AND u.security_version = NEW.security_version
    AND ((NEW.state = 'onboarding' AND u.status = 'onboarding')
      OR (NEW.state <> 'onboarding' AND u.status = 'active' AND u.email_verified_at IS NOT NULL)))
BEGIN
  SELECT RAISE(ABORT, 'session_user_ineligible');
END;

CREATE TRIGGER sessions_insert_lifetime BEFORE INSERT ON sessions
WHEN NEW.revoked_at IS NOT NULL
  OR CAST(round((julianday(NEW.absolute_expires_at) - julianday(NEW.created_at)) * 86400000) AS INTEGER) >
    CASE WHEN NEW.state <> 'active' THEN 3600000 WHEN NEW.kind = 'customer' THEN 604800000 ELSE 28800000 END
  OR CAST(round((julianday(NEW.idle_expires_at) - julianday(NEW.last_seen_at)) * 86400000) AS INTEGER) >
    CASE WHEN NEW.state <> 'active' THEN 900000 WHEN NEW.kind = 'customer' THEN 86400000 ELSE 1800000 END
BEGIN
  SELECT RAISE(ABORT, 'session_lifetime');
END;

-- Only touch (last_seen/idle) and revocation may change. Revoked rows are final, an expired row
-- can never be touched back to life, and absolute expiry can never move.
CREATE TRIGGER sessions_update_guard BEFORE UPDATE ON sessions
WHEN OLD.revoked_at IS NOT NULL
  OR NEW.id IS NOT OLD.id OR NEW.token_hash IS NOT OLD.token_hash OR NEW.user_id IS NOT OLD.user_id
  OR NEW.kind IS NOT OLD.kind OR NEW.state IS NOT OLD.state OR NEW.primary_method IS NOT OLD.primary_method
  OR NEW.security_version IS NOT OLD.security_version OR NEW.proof_at IS NOT OLD.proof_at
  OR NEW.mfa_verified_at IS NOT OLD.mfa_verified_at OR NEW.created_at IS NOT OLD.created_at
  OR NEW.absolute_expires_at IS NOT OLD.absolute_expires_at
  OR (NEW.revoked_at IS NOT NULL AND (NEW.last_seen_at IS NOT OLD.last_seen_at OR NEW.idle_expires_at IS NOT OLD.idle_expires_at))
  OR (NEW.idle_expires_at IS NOT OLD.idle_expires_at AND NEW.last_seen_at IS OLD.last_seen_at)
  OR (NEW.last_seen_at IS NOT OLD.last_seen_at
    AND (NEW.last_seen_at < OLD.last_seen_at OR NEW.last_seen_at >= OLD.idle_expires_at))
  OR CAST(round((julianday(NEW.idle_expires_at) - julianday(NEW.last_seen_at)) * 86400000) AS INTEGER) >
    CASE WHEN NEW.state <> 'active' THEN 900000 WHEN NEW.kind = 'customer' THEN 86400000 ELSE 1800000 END
BEGIN
  SELECT RAISE(ABORT, 'session_immutable');
END;

-- ---------------------------------------------------------------------------------------------
-- Triggers: auth_tokens. Lifetimes: login and reauth 15 min, verify, change and signup 24 h.
-- ---------------------------------------------------------------------------------------------

CREATE TRIGGER auth_tokens_insert_guard BEFORE INSERT ON auth_tokens
WHEN NEW.consumed_at IS NOT NULL OR NEW.superseded_at IS NOT NULL
  OR CAST(round((julianday(NEW.expires_at) - julianday(NEW.created_at)) * 86400000) AS INTEGER) >
    CASE WHEN NEW.purpose IN ('login', 'reauth') THEN 900000 ELSE 86400000 END
BEGIN
  SELECT RAISE(ABORT, 'auth_token_invalid');
END;

CREATE TRIGGER auth_tokens_user_eligible BEFORE INSERT ON auth_tokens
WHEN NEW.user_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM users u WHERE u.id = NEW.user_id AND u.security_version = NEW.security_version
    AND ((NEW.purpose = 'email_verify' AND u.status IN ('onboarding', 'active'))
      OR (NEW.purpose <> 'email_verify' AND u.status = 'active' AND u.email_verified_at IS NOT NULL)))
BEGIN
  SELECT RAISE(ABORT, 'auth_token_user_ineligible');
END;

CREATE TRIGGER auth_tokens_session_eligible BEFORE INSERT ON auth_tokens
WHEN NEW.session_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM sessions s WHERE s.id = NEW.session_id AND s.user_id = NEW.user_id AND s.revoked_at IS NULL
    AND s.kind = 'customer' AND (s.state = 'active' OR (NEW.purpose = 'email_verify' AND s.state = 'onboarding')))
BEGIN
  SELECT RAISE(ABORT, 'auth_token_session_ineligible');
END;

-- Single use: only the terminal columns may change, once.
CREATE TRIGGER auth_tokens_update_guard BEFORE UPDATE ON auth_tokens
WHEN OLD.consumed_at IS NOT NULL OR OLD.superseded_at IS NOT NULL
  OR NEW.id IS NOT OLD.id OR NEW.token_hash IS NOT OLD.token_hash OR NEW.purpose IS NOT OLD.purpose
  OR NEW.user_id IS NOT OLD.user_id OR NEW.session_id IS NOT OLD.session_id OR NEW.target_email IS NOT OLD.target_email
  OR NEW.binding_hash IS NOT OLD.binding_hash OR NEW.security_version IS NOT OLD.security_version
  OR NEW.created_at IS NOT OLD.created_at OR NEW.expires_at IS NOT OLD.expires_at
BEGIN
  SELECT RAISE(ABORT, 'auth_token_final');
END;

-- ---------------------------------------------------------------------------------------------
-- Append-only ledgers
-- ---------------------------------------------------------------------------------------------

CREATE TRIGGER auth_operations_append_only BEFORE UPDATE ON auth_operations
BEGIN
  SELECT RAISE(ABORT, 'append_only');
END;

CREATE TRIGGER security_events_append_only BEFORE UPDATE ON security_events
BEGIN
  SELECT RAISE(ABORT, 'append_only');
END;

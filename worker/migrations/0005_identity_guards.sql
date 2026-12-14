-- Forward repair for the local-only 0004 foundation. Apply before identity writes.
-- An unexpected pre-existing identity population needs separate review, never a silent upgrade.
CREATE TABLE identity_preflight (n INTEGER NOT NULL CHECK (n = 0));
INSERT INTO identity_preflight SELECT EXISTS (SELECT 1 FROM users) OR EXISTS (SELECT 1 FROM auth_tokens)
  OR EXISTS (SELECT 1 FROM security_events) OR EXISTS (SELECT 1 FROM auth_operations)
  OR EXISTS (SELECT 1 FROM rate_limit_counters);
DROP TABLE identity_preflight;

-- A claim cannot commit without its seal, even if a caller omits the final statement.
ALTER TABLE auth_tokens ADD COLUMN claim_guard TEXT GENERATED ALWAYS AS (consumed_op) VIRTUAL
  REFERENCES auth_operations(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE sessions ADD COLUMN rotation_guard TEXT GENERATED ALWAYS AS (revoked_op) VIRTUAL
  REFERENCES auth_operations(id) DEFERRABLE INITIALLY DEFERRED;

CREATE UNIQUE INDEX ux_users_last_op ON users(last_op) WHERE last_op IS NOT NULL;
CREATE INDEX idx_events_operation ON security_events(operation_id) WHERE operation_id IS NOT NULL;
CREATE INDEX idx_sessions_idle ON sessions(idle_expires_at);
CREATE INDEX idx_tokens_consumed ON auth_tokens(consumed_at) WHERE consumed_at IS NOT NULL;
CREATE INDEX idx_tokens_superseded ON auth_tokens(superseded_at) WHERE superseded_at IS NOT NULL;

-- SQLite CHECK accepts NULL. IS NOT catches failed parses as well as normalized dates.

CREATE TRIGGER users_utc_insert BEFORE INSERT ON users
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.email_verified_at, '+0 seconds') IS NOT NEW.email_verified_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.onboarding_expires_at, '+0 seconds') IS NOT NEW.onboarding_expires_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.updated_at, '+0 seconds') IS NOT NEW.updated_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.deleted_at, '+0 seconds') IS NOT NEW.deleted_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

CREATE TRIGGER users_utc_update BEFORE UPDATE ON users
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.email_verified_at, '+0 seconds') IS NOT NEW.email_verified_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.onboarding_expires_at, '+0 seconds') IS NOT NEW.onboarding_expires_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.updated_at, '+0 seconds') IS NOT NEW.updated_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.deleted_at, '+0 seconds') IS NOT NEW.deleted_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

CREATE TRIGGER oauth_identities_utc_insert BEFORE INSERT ON oauth_identities
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.linked_at, '+0 seconds') IS NOT NEW.linked_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.last_used_at, '+0 seconds') IS NOT NEW.last_used_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

CREATE TRIGGER oauth_identities_utc_update BEFORE UPDATE ON oauth_identities
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.linked_at, '+0 seconds') IS NOT NEW.linked_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.last_used_at, '+0 seconds') IS NOT NEW.last_used_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

CREATE TRIGGER sessions_utc_insert BEFORE INSERT ON sessions
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.proof_at, '+0 seconds') IS NOT NEW.proof_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.mfa_verified_at, '+0 seconds') IS NOT NEW.mfa_verified_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.last_seen_at, '+0 seconds') IS NOT NEW.last_seen_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.idle_expires_at, '+0 seconds') IS NOT NEW.idle_expires_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.absolute_expires_at, '+0 seconds') IS NOT NEW.absolute_expires_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.revoked_at, '+0 seconds') IS NOT NEW.revoked_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

CREATE TRIGGER sessions_utc_update BEFORE UPDATE ON sessions
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.proof_at, '+0 seconds') IS NOT NEW.proof_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.mfa_verified_at, '+0 seconds') IS NOT NEW.mfa_verified_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.last_seen_at, '+0 seconds') IS NOT NEW.last_seen_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.idle_expires_at, '+0 seconds') IS NOT NEW.idle_expires_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.absolute_expires_at, '+0 seconds') IS NOT NEW.absolute_expires_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.revoked_at, '+0 seconds') IS NOT NEW.revoked_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

CREATE TRIGGER auth_tokens_utc_insert BEFORE INSERT ON auth_tokens
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.expires_at, '+0 seconds') IS NOT NEW.expires_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.consumed_at, '+0 seconds') IS NOT NEW.consumed_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.superseded_at, '+0 seconds') IS NOT NEW.superseded_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

CREATE TRIGGER auth_tokens_utc_update BEFORE UPDATE ON auth_tokens
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.expires_at, '+0 seconds') IS NOT NEW.expires_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.consumed_at, '+0 seconds') IS NOT NEW.consumed_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.superseded_at, '+0 seconds') IS NOT NEW.superseded_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

CREATE TRIGGER auth_operations_utc_insert BEFORE INSERT ON auth_operations
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

CREATE TRIGGER security_events_utc_insert BEFORE INSERT ON security_events
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

CREATE TRIGGER rate_limit_counters_utc_insert BEFORE INSERT ON rate_limit_counters
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.window_start, '+0 seconds') IS NOT NEW.window_start
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.expires_at, '+0 seconds') IS NOT NEW.expires_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

CREATE TRIGGER rate_limit_counters_utc_update BEFORE UPDATE ON rate_limit_counters
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.window_start, '+0 seconds') IS NOT NEW.window_start
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.expires_at, '+0 seconds') IS NOT NEW.expires_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

-- A token claim is sealed by the final operation insert in the same guarded batch.
-- No subsequent use, even with an identical supplied time. Never reserve unproved mail.
CREATE TRIGGER users_signup_guard BEFORE INSERT ON users
WHEN NEW.status <> 'onboarding' OR (NEW.email IS NOT NULL AND NEW.email_verified_at IS NULL)
  OR NEW.onboarding_expires_at <= NEW.created_at
  OR NEW.onboarding_expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+1 day')
  OR (NEW.email_verified_at IS NOT NULL AND NEW.email_verified_at IS NOT NEW.created_at)
  OR EXISTS (SELECT 1 FROM auth_operations WHERE id = NEW.last_op)
  OR EXISTS (SELECT 1 FROM users WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'email_proof_required');
END;

CREATE TRIGGER users_deadline_guard BEFORE UPDATE ON users
WHEN NEW.updated_at < OLD.updated_at
  OR (OLD.status = 'onboarding' AND
    ((NEW.status = 'onboarding' AND NEW.onboarding_expires_at IS NOT OLD.onboarding_expires_at)
      OR (NEW.status = 'active' AND NEW.updated_at >= OLD.onboarding_expires_at)))
BEGIN
  SELECT RAISE(ABORT, 'user_status_transition');
END;

CREATE TRIGGER users_mailbox_guard BEFORE UPDATE OF email, email_verified_at ON users
WHEN (NEW.email IS NOT NULL AND NEW.email_verified_at IS NULL)
  OR (NEW.email_verified_at IS NOT NULL AND (
    NEW.email_verified_at IS NOT NEW.updated_at OR NEW.last_op IS OLD.last_op
    OR EXISTS (SELECT 1 FROM auth_operations WHERE id = NEW.last_op)
    OR NOT EXISTS (SELECT 1 FROM auth_tokens t WHERE t.consumed_op = NEW.last_op
      AND t.security_version = OLD.security_version AND t.user_id = OLD.id
      AND ((t.purpose = 'email_verify' AND OLD.status = 'onboarding'
            AND OLD.email IS NULL AND OLD.onboarding_expires_at > NEW.updated_at)
        OR (t.purpose = 'email_change' AND OLD.status = 'active'
            AND NEW.security_version = OLD.security_version + 1)))))
BEGIN
  SELECT RAISE(ABORT, 'email_proof_required');
END;

CREATE TRIGGER tokens_context_guard BEFORE INSERT ON auth_tokens
WHEN (NEW.purpose = 'email_verify' AND NOT EXISTS (
    SELECT 1 FROM users WHERE id = NEW.user_id AND status = 'onboarding'
      AND email IS NULL AND onboarding_expires_at > NEW.created_at))
  OR (NEW.session_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM sessions WHERE id = NEW.session_id AND security_version = NEW.security_version
      AND created_at <= NEW.created_at AND idle_expires_at > NEW.created_at AND absolute_expires_at > NEW.created_at))
BEGIN
  SELECT RAISE(ABORT, 'auth_token_user_ineligible');
END;

CREATE TRIGGER tokens_claim_guard BEFORE UPDATE OF consumed_at ON auth_tokens
WHEN NEW.consumed_at IS NOT NULL AND (NEW.consumed_at < OLD.created_at OR NEW.consumed_at >= OLD.expires_at
  OR EXISTS (SELECT 1 FROM auth_operations WHERE id = NEW.consumed_op))
BEGIN
  SELECT RAISE(ABORT, 'auth_token_invalid');
END;

CREATE TRIGGER sessions_start_guard BEFORE INSERT ON sessions
WHEN NEW.created_at IS NOT NEW.last_seen_at OR (NEW.state = 'onboarding' AND NOT EXISTS (
  SELECT 1 FROM users WHERE id = NEW.user_id AND onboarding_expires_at > NEW.created_at))
BEGIN
  SELECT RAISE(ABORT, 'session_user_ineligible');
END;

-- Reject replacement through conflicting natural keys before SQLite can implicitly delete rows.
CREATE TRIGGER users_no_replace BEFORE INSERT ON users
WHEN EXISTS (SELECT 1 FROM users WHERE email = NEW.email)
BEGIN
  SELECT RAISE(ABORT, 'email_taken');
END;

CREATE TRIGGER oauth_no_replace BEFORE INSERT ON oauth_identities
WHEN EXISTS (SELECT 1 FROM oauth_identities WHERE id = NEW.id OR
  (provider = NEW.provider AND (provider_subject = NEW.provider_subject OR user_id = NEW.user_id)))
  OR (NEW.provider = 'discord' AND NEW.provider_subject LIKE '0%')
BEGIN
  SELECT RAISE(ABORT, 'oauth_identity_immutable');
END;

CREATE TRIGGER operations_guard BEFORE INSERT ON auth_operations
WHEN NEW.target_id IS NOT NULL AND (EXISTS (SELECT 1 FROM auth_operations WHERE id = NEW.id)
  OR (NEW.kind = 'user.transition' AND (NEW.target_type <> 'user' OR NEW.target_id IS NOT NEW.actor_user_id
    OR NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.target_id AND last_op = NEW.id AND updated_at = NEW.created_at)))
  OR (NEW.kind IN ('session.revoke','session.rotate') AND (NEW.target_type <> 'session'
    OR NOT EXISTS (SELECT 1 FROM sessions WHERE id = NEW.target_id AND user_id = NEW.actor_user_id
      AND revoked_op = NEW.id AND revoked_at = NEW.created_at)))
  OR (NEW.kind = 'auth_token.consume' AND (NEW.target_type <> 'auth_token'
    OR NOT EXISTS (SELECT 1 FROM auth_tokens WHERE id = NEW.target_id AND consumed_op = NEW.id
      AND consumed_at = NEW.created_at AND user_id IS NEW.actor_user_id))))
BEGIN
  SELECT RAISE(ABORT, 'operation_replayed');
END;

-- The only issuance paths in 4C are an in-flight signup claim and an onboarding
-- rotation. Future primary login methods need their own reviewed proof predicates.
CREATE TRIGGER sessions_require_claim BEFORE INSERT ON sessions
WHEN NEW.kind = 'customer' AND (
  EXISTS (SELECT 1 FROM sessions WHERE user_id = NEW.user_id AND state = NEW.state AND created_at = NEW.created_at)
  OR
  (NEW.state = 'onboarding' AND NOT EXISTS (
    SELECT 1 FROM users u JOIN auth_tokens t ON t.consumed_op = u.last_op
    WHERE u.id = NEW.user_id AND t.purpose = 'signup' AND t.target_email = u.email
      AND NEW.primary_method = 'email_link' AND NEW.proof_at = t.consumed_at AND NEW.created_at = t.consumed_at
      AND NOT EXISTS (SELECT 1 FROM auth_operations WHERE id = t.consumed_op)))
  OR (NEW.state = 'active' AND NOT EXISTS (
    SELECT 1 FROM sessions s WHERE s.user_id = NEW.user_id AND s.state = 'onboarding'
      AND s.primary_method = NEW.primary_method AND s.proof_at = NEW.proof_at
      AND s.revoked_at = NEW.created_at AND s.revoke_reason = 'rotated' AND s.revoked_op IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM auth_operations WHERE id = s.revoked_op))))
BEGIN
  SELECT RAISE(ABORT, 'session_user_ineligible');
END;

CREATE TRIGGER events_no_replace BEFORE INSERT ON security_events
WHEN EXISTS (SELECT 1 FROM security_events WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'append_only');
END;

CREATE TRIGGER tokens_no_replace BEFORE INSERT ON auth_tokens
WHEN EXISTS (SELECT 1 FROM auth_tokens WHERE id = NEW.id OR token_hash = NEW.token_hash)
  OR EXISTS (SELECT 1 FROM auth_tokens WHERE purpose = NEW.purpose AND consumed_at IS NULL
    AND superseded_at IS NULL AND (user_id = NEW.user_id OR (user_id IS NULL AND target_email = NEW.target_email)))
BEGIN
  SELECT RAISE(ABORT, 'auth_token_invalid');
END;

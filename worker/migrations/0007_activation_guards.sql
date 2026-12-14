-- Phase 4D forward correction. No inferred consent or backfill for historical users.
-- Every new activation must have an in-flight rotation, two current records and a seal.
-- 0005 validates the user.transition target and actor. 0006 validates document/action/time.
CREATE TABLE signup_activations (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  operation_id TEXT UNIQUE NOT NULL REFERENCES auth_operations(id) DEFERRABLE INITIALLY DEFERRED
) WITHOUT ROWID;

CREATE TRIGGER signup_activation_bound BEFORE INSERT ON signup_activations
WHEN EXISTS (SELECT 1 FROM signup_activations WHERE user_id = NEW.user_id OR operation_id = NEW.operation_id)
  OR EXISTS (SELECT 1 FROM auth_operations WHERE id = NEW.operation_id)
  OR NOT EXISTS (
    SELECT 1 FROM users u JOIN sessions s ON s.user_id = u.id
    WHERE u.id = NEW.user_id AND u.status = 'active' AND u.last_op = NEW.operation_id
      AND u.email_verified_at IS NOT NULL AND s.security_version = u.security_version
      AND s.kind = 'customer' AND s.state = 'onboarding' AND s.revoke_reason = 'rotated'
      AND s.revoked_op IS NOT NULL AND s.revoked_at = u.updated_at
      AND s.created_at <= u.updated_at AND s.idle_expires_at > u.updated_at AND s.absolute_expires_at > u.updated_at
      AND NOT EXISTS (SELECT 1 FROM auth_operations WHERE id = s.revoked_op))
BEGIN
  SELECT RAISE(ABORT, 'consent_invalid');
END;

CREATE TRIGGER signup_activation_record AFTER UPDATE OF status ON users
WHEN OLD.status = 'onboarding' AND NEW.status = 'active'
BEGIN
  INSERT INTO signup_activations (user_id, operation_id) VALUES (NEW.id, NEW.last_op);
END;

CREATE TRIGGER signup_activation_no_update BEFORE UPDATE ON signup_activations
BEGIN
  SELECT RAISE(ABORT, 'consent_immutable');
END;

CREATE TRIGGER signup_activation_no_delete BEFORE DELETE ON signup_activations
BEGIN
  SELECT RAISE(ABORT, 'consent_immutable');
END;

CREATE TRIGGER signup_consent_owner BEFORE INSERT ON consent_records
WHEN NOT EXISTS (SELECT 1 FROM signup_activations WHERE user_id = NEW.user_id AND operation_id = NEW.operation_id)
BEGIN
  SELECT RAISE(ABORT, 'consent_invalid');
END;

CREATE TRIGGER signup_consent_seal BEFORE INSERT ON auth_operations
WHEN EXISTS (SELECT 1 FROM signup_activations a WHERE a.operation_id = NEW.id
  AND (NEW.kind <> 'user.transition' OR NEW.actor_user_id IS NOT a.user_id OR NEW.target_id IS NOT a.user_id
    OR (SELECT count(*) FROM consent_records c WHERE c.operation_id = NEW.id
      AND c.user_id = a.user_id AND c.created_at = NEW.created_at) <> 2))
BEGIN
  SELECT RAISE(ABORT, 'consent_invalid');
END;

-- A fresh mailbox proof, not a public send request, authorizes replacement of
-- an abandoned local email-only signup. A later failure restores the old row.
CREATE TRIGGER signup_restart_proved AFTER UPDATE OF consumed_at ON auth_tokens
WHEN NEW.purpose = 'signup' AND NEW.consumed_at IS NOT NULL
BEGIN
  DELETE FROM users WHERE email = NEW.target_email AND status = 'onboarding'
    AND NOT EXISTS (SELECT 1 FROM oauth_identities WHERE user_id = users.id)
    AND (onboarding_expires_at <= NEW.consumed_at OR NOT EXISTS (
      SELECT 1 FROM sessions s WHERE s.user_id = users.id AND s.revoked_at IS NULL
        AND s.idle_expires_at > NEW.consumed_at AND s.absolute_expires_at > NEW.consumed_at));
END;

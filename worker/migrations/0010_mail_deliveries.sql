-- Migration 0010: Phase 4F local foundations (delivery records and expired onboarding restart).
--
-- Additive. 0001-0009 stay byte-for-byte unchanged. Local D1 only until a hosted migration is
-- separately approved.
--
--   mail_deliveries        one row per logical send (proof id or notice id). It holds no address,
--                          link, token or body. user_id is kept only so a notice held back by
--                          budget can find its recipient later. State moves forward only.
--   signup_restart_proved  replaced (OQ1): an EXPIRED, never-activated onboarding row is now
--                          released by a fresh mailbox proof even when a provider identity was
--                          attached to it. Its identity, sessions, proofs and OAuth adoption rows
--                          cascade; nothing is transferred. Active accounts are never matched.
--
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

CREATE TABLE mail_deliveries (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  template TEXT NOT NULL CHECK (typeof(template) = 'text' AND length(template) BETWEEN 3 AND 40
    AND template NOT GLOB '*[^-a-z]*'),
  class TEXT NOT NULL CHECK (class IN ('routine', 'recovery', 'critical')),
  user_id TEXT CHECK (user_id IS NULL OR (typeof(user_id) = 'text' AND length(user_id) = 36)),
  state TEXT NOT NULL CHECK (state IN ('held', 'pending', 'accepted', 'rejected', 'suppressed', 'delayed', 'unknown')),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  updated_at TEXT NOT NULL CHECK (typeof(updated_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', updated_at) = updated_at),
  -- Only a never-attempted critical notice may be held for later capacity.
  CONSTRAINT mail_deliveries_held CHECK (state <> 'held' OR (class = 'critical' AND user_id IS NOT NULL)),
  CONSTRAINT mail_deliveries_order CHECK (created_at <= updated_at)
);

CREATE INDEX idx_mail_deliveries_state ON mail_deliveries (state, created_at);
CREATE INDEX idx_mail_deliveries_created ON mail_deliveries (created_at);

CREATE TRIGGER mail_deliveries_insert_guard BEFORE INSERT ON mail_deliveries
WHEN NEW.state NOT IN ('held', 'pending') OR EXISTS (SELECT 1 FROM mail_deliveries WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'mail_delivery_invalid');
END;

-- Late acknowledgements may only move forward; rejected and suppressed are final.
CREATE TRIGGER mail_deliveries_update_guard BEFORE UPDATE ON mail_deliveries
WHEN NEW.id IS NOT OLD.id OR NEW.template IS NOT OLD.template OR NEW.class IS NOT OLD.class
  OR NEW.user_id IS NOT OLD.user_id OR NEW.created_at IS NOT OLD.created_at OR NEW.updated_at < OLD.updated_at
  OR (OLD.state || '>' || NEW.state) NOT IN (
    'held>pending', 'held>rejected',
    'pending>accepted', 'pending>rejected', 'pending>suppressed', 'pending>delayed', 'pending>unknown',
    'unknown>accepted', 'unknown>rejected', 'unknown>suppressed', 'unknown>delayed',
    'delayed>accepted', 'delayed>rejected', 'delayed>suppressed',
    'accepted>rejected', 'accepted>suppressed')
BEGIN
  SELECT RAISE(ABORT, 'mail_delivery_invalid');
END;

DROP TRIGGER signup_restart_proved;

CREATE TRIGGER signup_restart_proved AFTER UPDATE OF consumed_at ON auth_tokens
WHEN NEW.purpose = 'signup' AND NEW.consumed_at IS NOT NULL
BEGIN
  DELETE FROM users WHERE email = NEW.target_email AND status = 'onboarding'
    AND (onboarding_expires_at <= NEW.consumed_at OR (
      NOT EXISTS (SELECT 1 FROM oauth_identities WHERE user_id = users.id)
      AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = users.id AND s.revoked_at IS NULL
        AND s.idle_expires_at > NEW.consumed_at AND s.absolute_expires_at > NEW.consumed_at)));
END;

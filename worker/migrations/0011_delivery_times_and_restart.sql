-- Migration 0011: Phase 4F review corrections.
--
-- 0001-0010 stay byte-for-byte unchanged. Local D1 only until a hosted migration is separately
-- approved.
--
--   signup_restart_proved  removed. It fired on any consumption of a signup proof, including the
--                          consumption that only reissues it. Releasing an abandoned onboarding
--                          row is now a statement of the final verification batch, directly before
--                          the replacement account is created (releaseAbandonedSignupStatement).
--                          Without that statement a replacement fails on the unique address, so
--                          the old row stays.
--   mail_deliveries        rebuilt with NULL-safe canonical time checks. A CHECK that compares
--                          strftime() with "=" passes unparseable values, because NULL is not
--                          false. An existing non-canonical row aborts this migration unchanged;
--                          nothing is rewritten or dropped.
--
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

DROP TRIGGER signup_restart_proved;

CREATE TABLE mail_deliveries_checked (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  template TEXT NOT NULL CHECK (typeof(template) = 'text' AND length(template) BETWEEN 3 AND 40
    AND template NOT GLOB '*[^-a-z]*'),
  class TEXT NOT NULL CHECK (class IN ('routine', 'recovery', 'critical')),
  user_id TEXT CHECK (user_id IS NULL OR (typeof(user_id) = 'text' AND length(user_id) = 36)),
  state TEXT NOT NULL CHECK (state IN ('held', 'pending', 'accepted', 'rejected', 'suppressed', 'delayed', 'unknown')),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at, '+0 seconds') IS created_at),
  updated_at TEXT NOT NULL CHECK (typeof(updated_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', updated_at, '+0 seconds') IS updated_at),
  -- Only a never-attempted critical notice may be held for later capacity.
  CONSTRAINT mail_deliveries_held CHECK (state <> 'held' OR (class = 'critical' AND user_id IS NOT NULL)),
  CONSTRAINT mail_deliveries_order CHECK (created_at <= updated_at)
);

-- Copied before the guards exist, so rows keep the state they had already reached.
INSERT INTO mail_deliveries_checked (id, template, class, user_id, state, created_at, updated_at)
SELECT id, template, class, user_id, state, created_at, updated_at FROM mail_deliveries;

DROP TABLE mail_deliveries;

ALTER TABLE mail_deliveries_checked RENAME TO mail_deliveries;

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

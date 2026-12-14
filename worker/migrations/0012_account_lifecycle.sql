-- Migration 0012: Phase 4G local account lifecycle (reauthentication grants, preferences, export
-- usage, deletion requests and the guarded final purge).
--
-- Additive and forward-only. 0001-0011 stay byte-for-byte unchanged. Local D1 only until a hosted
-- migration is separately approved.
--
--   reauth_grants            one action-specific grant per emailed 'reauth' proof. Bound to user,
--                            session, browser binding, security version and action. Confirmed once
--                            by consuming that proof, then used once within ten minutes by the
--                            protected write in the same batch. A recent sign-in never qualifies.
--   notification_preferences optional customer sign-in notices (no row means on). Critical notices
--                            are mandatory and never stored here.
--   account_exports          atomic once-per-24-hours export reservation, only with a used grant.
--   deletion_requests        OQ8 restricted 14-day grace. The account stays 'active'; an open
--                            request restricts it. Cancellation needs its own grant. A legal hold
--                            blocks purge. Purge tombstones the user row (consent and audit stay).
--   deletion_notices         links a deletion notice delivery to its request, so a held notice is
--                            re-checked for freshness and carries the request's own dates.
--   users_status_transition  replaced (copied verbatim) with one more edge: active>deleted, which a
--                            separate guard allows only inside the purge of a due, unheld request
--                            after every session, proof, identity and preference row is gone.
--
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

CREATE TABLE reauth_grants (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  token_id TEXT NOT NULL UNIQUE REFERENCES auth_tokens (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('export', 'delete', 'deletion_cancel')),
  binding_hash TEXT NOT NULL CHECK (typeof(binding_hash) = 'text' AND length(binding_hash) = 64
    AND length(CAST(binding_hash AS BLOB)) = 64 AND binding_hash NOT GLOB '*[^0-9a-f]*'),
  security_version INTEGER NOT NULL CHECK (typeof(security_version) = 'integer' AND security_version >= 1),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at, '+0 seconds') IS created_at),
  expires_at TEXT NOT NULL CHECK (typeof(expires_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', expires_at, '+0 seconds') IS expires_at),
  confirmed_at TEXT CHECK (confirmed_at IS NULL OR (typeof(confirmed_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', confirmed_at, '+0 seconds') IS confirmed_at)),
  confirm_op TEXT CHECK (confirm_op IS NULL OR (typeof(confirm_op) = 'text' AND length(confirm_op) = 36)),
  used_at TEXT CHECK (used_at IS NULL OR (typeof(used_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', used_at, '+0 seconds') IS used_at)),
  used_op TEXT CHECK (used_op IS NULL OR (typeof(used_op) = 'text' AND length(used_op) = 36)),
  FOREIGN KEY (session_id, user_id) REFERENCES sessions (id, user_id) ON DELETE CASCADE,
  CONSTRAINT reauth_grants_window CHECK (created_at < expires_at),
  CONSTRAINT reauth_grants_confirm CHECK ((confirmed_at IS NULL) = (confirm_op IS NULL)),
  CONSTRAINT reauth_grants_use CHECK ((used_at IS NULL) = (used_op IS NULL) AND (used_at IS NULL OR confirmed_at IS NOT NULL))
);

CREATE INDEX idx_reauth_grants_session ON reauth_grants (session_id, user_id, action);
CREATE INDEX idx_reauth_grants_user ON reauth_grants (user_id);
CREATE UNIQUE INDEX ux_reauth_grants_confirm_op ON reauth_grants (confirm_op) WHERE confirm_op IS NOT NULL;
CREATE UNIQUE INDEX ux_reauth_grants_used_op ON reauth_grants (used_op) WHERE used_op IS NOT NULL;

CREATE TABLE notification_preferences (
  user_id TEXT NOT NULL PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  login_alerts INTEGER NOT NULL CHECK (typeof(login_alerts) = 'integer' AND login_alerts IN (0, 1)),
  updated_at TEXT NOT NULL CHECK (typeof(updated_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', updated_at, '+0 seconds') IS updated_at)
) WITHOUT ROWID;

CREATE TABLE account_exports (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at, '+0 seconds') IS created_at)
);

CREATE INDEX idx_account_exports_user ON account_exports (user_id, created_at);

CREATE TABLE deletion_requests (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  -- The user row is tombstoned, never deleted, so the request stays as evidence.
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  requested_at TEXT NOT NULL CHECK (typeof(requested_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', requested_at, '+0 seconds') IS requested_at),
  -- OD-12: exactly 14 days after the request. Purge is allowed at this instant, never before.
  purge_after TEXT NOT NULL CHECK (typeof(purge_after) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', requested_at, '+14 days') IS purge_after),
  request_op TEXT NOT NULL UNIQUE CHECK (typeof(request_op) = 'text' AND length(request_op) = 36),
  cancelled_at TEXT CHECK (cancelled_at IS NULL OR (typeof(cancelled_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', cancelled_at, '+0 seconds') IS cancelled_at)),
  cancel_op TEXT UNIQUE CHECK (cancel_op IS NULL OR (typeof(cancel_op) = 'text' AND length(cancel_op) = 36)),
  -- Legal hold (OD-12: holds need legal review). Never shown to the customer.
  hold INTEGER NOT NULL DEFAULT 0 CHECK (typeof(hold) = 'integer' AND hold IN (0, 1)),
  hold_changed_at TEXT CHECK (hold_changed_at IS NULL OR (typeof(hold_changed_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', hold_changed_at, '+0 seconds') IS hold_changed_at)),
  purged_at TEXT CHECK (purged_at IS NULL OR (typeof(purged_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', purged_at, '+0 seconds') IS purged_at)),
  purge_op TEXT UNIQUE CHECK (purge_op IS NULL OR (typeof(purge_op) = 'text' AND length(purge_op) = 36)),
  CONSTRAINT deletion_requests_cancel CHECK ((cancelled_at IS NULL) = (cancel_op IS NULL)
    AND (cancelled_at IS NULL OR cancelled_at >= requested_at)),
  CONSTRAINT deletion_requests_purge CHECK ((purged_at IS NULL) = (purge_op IS NULL)
    AND (purged_at IS NULL OR (purged_at >= purge_after AND hold = 0))),
  CONSTRAINT deletion_requests_terminal CHECK (cancelled_at IS NULL OR purged_at IS NULL)
);

-- At most one open request per account.
CREATE UNIQUE INDEX ux_deletion_requests_open ON deletion_requests (user_id) WHERE cancelled_at IS NULL AND purged_at IS NULL;
CREATE INDEX idx_deletion_requests_due ON deletion_requests (purge_after) WHERE cancelled_at IS NULL AND purged_at IS NULL;

CREATE TABLE deletion_notices (
  delivery_id TEXT NOT NULL PRIMARY KEY REFERENCES mail_deliveries (id) ON DELETE CASCADE,
  request_id TEXT NOT NULL REFERENCES deletion_requests (id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('scheduled', 'cancelled'))
) WITHOUT ROWID;

CREATE INDEX idx_deletion_notices_request ON deletion_notices (request_id);

-- ---------------------------------------------------------------------------------------------
-- Reauthentication grants
-- ---------------------------------------------------------------------------------------------

-- Issued in the same batch as its own fresh 'reauth' proof (same owner, session, browser, version
-- and window). 'delete' only without an open request, 'deletion_cancel' only with one.
CREATE TRIGGER reauth_grants_insert_guard BEFORE INSERT ON reauth_grants
WHEN NEW.confirmed_at IS NOT NULL OR NEW.used_at IS NOT NULL
  OR EXISTS (SELECT 1 FROM reauth_grants WHERE id = NEW.id OR token_id = NEW.token_id)
  OR NOT EXISTS (SELECT 1 FROM auth_tokens t WHERE t.id = NEW.token_id AND t.purpose = 'reauth'
    AND t.user_id = NEW.user_id AND t.session_id = NEW.session_id AND t.binding_hash = NEW.binding_hash
    AND t.security_version = NEW.security_version AND t.created_at = NEW.created_at AND t.expires_at = NEW.expires_at
    AND t.consumed_at IS NULL AND t.superseded_at IS NULL)
  OR (NEW.action = 'delete' AND EXISTS (SELECT 1 FROM deletion_requests
    WHERE user_id = NEW.user_id AND cancelled_at IS NULL AND purged_at IS NULL))
  OR (NEW.action = 'deletion_cancel' AND NOT EXISTS (SELECT 1 FROM deletion_requests
    WHERE user_id = NEW.user_id AND cancelled_at IS NULL AND purged_at IS NULL))
BEGIN
  SELECT RAISE(ABORT, 'reauth_grant_invalid');
END;

-- Binding columns never change. Confirm once, only by the unsealed consumption of its own proof.
-- Use once, after confirmation, within ten minutes, while its session and version are current.
CREATE TRIGGER reauth_grants_update_guard BEFORE UPDATE ON reauth_grants
WHEN NEW.id IS NOT OLD.id OR NEW.token_id IS NOT OLD.token_id OR NEW.user_id IS NOT OLD.user_id
  OR NEW.session_id IS NOT OLD.session_id OR NEW.action IS NOT OLD.action OR NEW.binding_hash IS NOT OLD.binding_hash
  OR NEW.security_version IS NOT OLD.security_version OR NEW.created_at IS NOT OLD.created_at
  OR NEW.expires_at IS NOT OLD.expires_at
  OR (OLD.confirmed_at IS NOT NULL AND (NEW.confirmed_at IS NOT OLD.confirmed_at OR NEW.confirm_op IS NOT OLD.confirm_op))
  OR (OLD.used_at IS NOT NULL AND (NEW.used_at IS NOT OLD.used_at OR NEW.used_op IS NOT OLD.used_op))
  OR (OLD.confirmed_at IS NULL AND NEW.confirmed_at IS NOT NULL AND (NEW.used_at IS NOT NULL
    OR NEW.confirmed_at < OLD.created_at OR NEW.confirmed_at >= OLD.expires_at
    OR EXISTS (SELECT 1 FROM auth_operations WHERE id = NEW.confirm_op)
    OR NOT EXISTS (SELECT 1 FROM auth_tokens t WHERE t.id = OLD.token_id AND t.consumed_op = NEW.confirm_op
      AND t.consumed_at = NEW.confirmed_at)))
  OR (OLD.used_at IS NULL AND NEW.used_at IS NOT NULL AND (OLD.confirmed_at IS NULL
    OR NEW.used_at < OLD.confirmed_at
    OR CAST(round((julianday(NEW.used_at) - julianday(OLD.confirmed_at)) * 86400000) AS INTEGER) >= 600000
    OR NOT EXISTS (SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = OLD.session_id AND s.user_id = OLD.user_id AND s.kind = 'customer' AND s.state = 'active'
        AND s.revoked_at IS NULL AND s.created_at <= NEW.used_at AND s.idle_expires_at > NEW.used_at
        AND s.absolute_expires_at > NEW.used_at AND s.security_version = OLD.security_version
        AND u.security_version = OLD.security_version AND u.status = 'active' AND u.email_verified_at IS NOT NULL)))
BEGIN
  SELECT RAISE(ABORT, 'reauth_grant_invalid');
END;

-- ---------------------------------------------------------------------------------------------
-- Restricted grace: writes that an open deletion request forbids, enforced inside D1 as well as
-- by the routes (domain/auth-state.ts). Phase 5 checkout must add the same predicate.
-- ---------------------------------------------------------------------------------------------

CREATE TRIGGER users_pending_deletion_profile BEFORE UPDATE OF display_name ON users
WHEN NEW.status <> 'deleted' AND NEW.display_name IS NOT OLD.display_name AND EXISTS (
  SELECT 1 FROM deletion_requests WHERE user_id = NEW.id AND cancelled_at IS NULL AND purged_at IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'account_pending_deletion');
END;

CREATE TRIGGER notification_preferences_insert_guard BEFORE INSERT ON notification_preferences
WHEN NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND status = 'active')
  OR EXISTS (SELECT 1 FROM deletion_requests WHERE user_id = NEW.user_id AND cancelled_at IS NULL AND purged_at IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'account_pending_deletion');
END;

CREATE TRIGGER notification_preferences_update_guard BEFORE UPDATE ON notification_preferences
WHEN NEW.user_id IS NOT OLD.user_id OR NEW.updated_at < OLD.updated_at
  OR NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND status = 'active')
  OR EXISTS (SELECT 1 FROM deletion_requests WHERE user_id = NEW.user_id AND cancelled_at IS NULL AND purged_at IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'account_pending_deletion');
END;

CREATE TRIGGER oauth_tx_pending_deletion BEFORE INSERT ON oauth_transactions
WHEN NEW.intent = 'link' AND EXISTS (SELECT 1 FROM deletion_requests
  WHERE user_id = NEW.user_id AND cancelled_at IS NULL AND purged_at IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'oauth_transaction_invalid');
END;

-- ---------------------------------------------------------------------------------------------
-- Export usage: one per rolling 24 hours, only together with a used 'export' grant.
-- ---------------------------------------------------------------------------------------------

CREATE TRIGGER account_exports_insert_guard BEFORE INSERT ON account_exports
WHEN EXISTS (SELECT 1 FROM account_exports WHERE id = NEW.id)
  OR NOT EXISTS (SELECT 1 FROM reauth_grants g WHERE g.used_op = NEW.id AND g.used_at = NEW.created_at
    AND g.action = 'export' AND g.user_id = NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'reauth_grant_invalid');
END;

CREATE TRIGGER account_exports_daily BEFORE INSERT ON account_exports
WHEN EXISTS (SELECT 1 FROM account_exports WHERE user_id = NEW.user_id
  AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '-1 day'))
BEGIN
  SELECT RAISE(ABORT, 'account_export_limited');
END;

CREATE TRIGGER account_exports_no_update BEFORE UPDATE ON account_exports
BEGIN
  SELECT RAISE(ABORT, 'append_only');
END;

-- ---------------------------------------------------------------------------------------------
-- Deletion requests
-- ---------------------------------------------------------------------------------------------

CREATE TRIGGER deletion_requests_insert_guard BEFORE INSERT ON deletion_requests
WHEN NEW.cancelled_at IS NOT NULL OR NEW.purged_at IS NOT NULL OR NEW.hold <> 0 OR NEW.hold_changed_at IS NOT NULL
  OR EXISTS (SELECT 1 FROM deletion_requests WHERE id = NEW.id)
  OR NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND status = 'active' AND email_verified_at IS NOT NULL)
  OR NOT EXISTS (SELECT 1 FROM reauth_grants g WHERE g.used_op = NEW.request_op AND g.used_at = NEW.requested_at
    AND g.action = 'delete' AND g.user_id = NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'deletion_request_invalid');
END;

-- Final once cancelled or purged. Cancel needs a used 'deletion_cancel' grant at that instant.
-- Purge needs the grace period over and no hold. A hold changes alone, only while open.
CREATE TRIGGER deletion_requests_update_guard BEFORE UPDATE ON deletion_requests
WHEN NEW.id IS NOT OLD.id OR NEW.user_id IS NOT OLD.user_id OR NEW.requested_at IS NOT OLD.requested_at
  OR NEW.purge_after IS NOT OLD.purge_after OR NEW.request_op IS NOT OLD.request_op
  OR OLD.cancelled_at IS NOT NULL OR OLD.purged_at IS NOT NULL
  OR (NEW.cancelled_at IS NOT NULL AND (NEW.hold IS NOT OLD.hold OR NEW.hold_changed_at IS NOT OLD.hold_changed_at
    OR NOT EXISTS (SELECT 1 FROM reauth_grants g WHERE g.used_op = NEW.cancel_op AND g.used_at = NEW.cancelled_at
      AND g.action = 'deletion_cancel' AND g.user_id = OLD.user_id)))
  OR (NEW.purged_at IS NOT NULL AND (NEW.hold IS NOT OLD.hold OR NEW.hold_changed_at IS NOT OLD.hold_changed_at
    OR OLD.hold <> 0 OR NEW.purged_at < OLD.purge_after
    OR EXISTS (SELECT 1 FROM auth_operations WHERE id = NEW.purge_op)))
  OR (NEW.hold IS NOT OLD.hold AND (NEW.hold_changed_at IS NULL OR NEW.hold_changed_at IS OLD.hold_changed_at
    OR NEW.hold_changed_at < OLD.requested_at))
  OR (NEW.hold IS OLD.hold AND NEW.hold_changed_at IS NOT OLD.hold_changed_at)
BEGIN
  SELECT RAISE(ABORT, 'deletion_request_immutable');
END;

CREATE TRIGGER deletion_requests_no_delete BEFORE DELETE ON deletion_requests
BEGIN
  SELECT RAISE(ABORT, 'deletion_request_immutable');
END;

CREATE TRIGGER deletion_notices_insert_guard BEFORE INSERT ON deletion_notices
WHEN NOT EXISTS (SELECT 1 FROM mail_deliveries m JOIN deletion_requests d ON d.id = NEW.request_id
  WHERE m.id = NEW.delivery_id AND m.user_id = d.user_id AND m.class = 'critical'
    AND m.template = CASE NEW.kind WHEN 'scheduled' THEN 'deletion-scheduled' ELSE 'deletion-cancelled' END)
BEGIN
  SELECT RAISE(ABORT, 'mail_delivery_invalid');
END;

CREATE TRIGGER deletion_notices_no_update BEFORE UPDATE ON deletion_notices
BEGIN
  SELECT RAISE(ABORT, 'append_only');
END;

-- ---------------------------------------------------------------------------------------------
-- Final purge. Replaces the 0004 transition trigger (edges copied verbatim) and adds active>deleted.
-- ---------------------------------------------------------------------------------------------

DROP TRIGGER users_status_transition;

CREATE TRIGGER users_status_transition BEFORE UPDATE OF status ON users
WHEN NEW.status IS NOT OLD.status AND (OLD.status || '>' || NEW.status) NOT IN
  ('onboarding>active', 'active>suspended', 'active>banned', 'suspended>active', 'suspended>banned', 'banned>active',
   'active>deleted')
BEGIN
  SELECT RAISE(ABORT, 'user_status_transition');
END;

-- A tombstone only for the request this same unsealed operation purged at this instant, and only
-- after every credential, session, identity, preference and grant row of the account is gone.
CREATE TRIGGER users_purge_guard BEFORE UPDATE OF status ON users
WHEN NEW.status = 'deleted' AND OLD.status IS NOT 'deleted' AND (
  NEW.deleted_at IS NOT NEW.updated_at OR NEW.last_op IS OLD.last_op
  OR EXISTS (SELECT 1 FROM auth_operations WHERE id = NEW.last_op)
  OR NOT EXISTS (SELECT 1 FROM deletion_requests d WHERE d.user_id = OLD.id AND d.purge_op = NEW.last_op
    AND d.purged_at = NEW.deleted_at AND d.cancelled_at IS NULL AND d.hold = 0)
  OR EXISTS (SELECT 1 FROM sessions WHERE user_id = OLD.id)
  OR EXISTS (SELECT 1 FROM auth_tokens WHERE user_id = OLD.id OR target_email = OLD.email)
  OR EXISTS (SELECT 1 FROM oauth_identities WHERE user_id = OLD.id)
  OR EXISTS (SELECT 1 FROM reauth_grants WHERE user_id = OLD.id)
  OR EXISTS (SELECT 1 FROM notification_preferences WHERE user_id = OLD.id)
  OR EXISTS (SELECT 1 FROM oauth_transactions WHERE user_id = OLD.id OR adopted_user_id = OLD.id))
BEGIN
  SELECT RAISE(ABORT, 'account_purge_invalid');
END;

-- The seal of a purge operation requires the tombstone it describes.
CREATE TRIGGER auth_operations_purge_seal BEFORE INSERT ON auth_operations
WHEN EXISTS (SELECT 1 FROM deletion_requests WHERE purge_op = NEW.id) AND NOT EXISTS (
  SELECT 1 FROM users u JOIN deletion_requests d ON d.user_id = u.id
  WHERE d.purge_op = NEW.id AND u.status = 'deleted' AND u.last_op = NEW.id AND u.deleted_at = d.purged_at
    AND NEW.kind = 'user.transition' AND NEW.created_at = d.purged_at)
BEGIN
  SELECT RAISE(ABORT, 'account_purge_invalid');
END;

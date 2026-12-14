-- Migration 0014: Phase 4G independent-review corrections (lifecycle seals and hold ordering).
--
-- Additive and forward-only. 0001-0013 stay byte-for-byte unchanged. Local D1 only until a hosted
-- migration is separately approved.
--
-- Review finding 1 (lifecycle integrity). In 0012 a seal trigger checked a transition only if its
-- operation row was inserted, so a bare completion marker (purged_at/purge_op, or a cancellation)
-- could commit with no operation, no tombstone and no cleanup, lifting the grace restriction of a
-- still-active account. Now every lifecycle marker (request, cancellation, purge) references the
-- operation ledger through a DEFERRABLE INITIALLY DEFERRED foreign key (the 0005 pattern), so it
-- cannot commit without its operation row; the marker must precede its seal; and the seal checks
-- at insert time that the transition it describes is complete: same user, action, instant and
-- operation, the used grant, the user row change, the security event and, for a purge, the
-- tombstone and the removal of every personal row (including deliveries and export reservations).
--
-- Review finding 2 (hold ordering). A hold change must be strictly newer than the previous change
-- (never before the request), and a purge must be strictly newer than the last hold change.
--
-- Existing data: the preflight refuses to apply (the whole migration aborts, nothing changes) while
-- any existing lifecycle row is inconsistent. An operator must inspect such rows; nothing repairs
-- them silently. Retention keeps ledger rows that a deletion request references (identity-retention).

CREATE TABLE lifecycle_preflight (n INTEGER NOT NULL CHECK (n = 0));
INSERT INTO lifecycle_preflight SELECT EXISTS (
  SELECT 1 FROM deletion_requests d WHERE
    NOT EXISTS (SELECT 1 FROM auth_operations o WHERE o.id = d.request_op AND o.kind = 'user.transition'
      AND o.target_id = d.user_id AND o.created_at = d.requested_at)
    OR (d.cancel_op IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth_operations o WHERE o.id = d.cancel_op
      AND o.kind = 'user.transition' AND o.target_id = d.user_id AND o.created_at = d.cancelled_at))
    OR (d.purge_op IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth_operations o WHERE o.id = d.purge_op
      AND o.kind = 'user.transition' AND o.target_id = d.user_id AND o.created_at = d.purged_at))
    OR (d.purge_op IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = d.user_id AND u.status = 'deleted'
      AND u.deleted_at = d.purged_at))
    OR (d.hold_changed_at IS NOT NULL AND (d.hold_changed_at < d.requested_at
      OR (d.purged_at IS NOT NULL AND d.purged_at <= d.hold_changed_at)))
) OR EXISTS (SELECT 1 FROM users u WHERE u.status = 'deleted' AND NOT EXISTS (
  SELECT 1 FROM deletion_requests d WHERE d.user_id = u.id AND d.purged_at IS NOT NULL));
DROP TABLE lifecycle_preflight;

-- A lifecycle marker cannot commit without its operation row, even if a caller omits the seal.
ALTER TABLE deletion_requests ADD COLUMN request_seal TEXT GENERATED ALWAYS AS (request_op) VIRTUAL
  REFERENCES auth_operations(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE deletion_requests ADD COLUMN cancel_seal TEXT GENERATED ALWAYS AS (cancel_op) VIRTUAL
  REFERENCES auth_operations(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE deletion_requests ADD COLUMN purge_seal TEXT GENERATED ALWAYS AS (purge_op) VIRTUAL
  REFERENCES auth_operations(id) DEFERRABLE INITIALLY DEFERRED;

-- The marker precedes its seal, so the seal trigger below always sees the transition it seals.
-- (0012 already requires this of a purge.)
CREATE TRIGGER deletion_requests_unsealed_insert BEFORE INSERT ON deletion_requests
WHEN EXISTS (SELECT 1 FROM auth_operations WHERE id = NEW.request_op)
BEGIN
  SELECT RAISE(ABORT, 'deletion_request_invalid');
END;

CREATE TRIGGER deletion_requests_unsealed_cancel BEFORE UPDATE ON deletion_requests
WHEN NEW.cancel_op IS NOT NULL AND OLD.cancel_op IS NULL AND EXISTS (SELECT 1 FROM auth_operations WHERE id = NEW.cancel_op)
BEGIN
  SELECT RAISE(ABORT, 'deletion_request_immutable');
END;

-- Hold changes strictly in order, never before the request; no purge at or before the last change.
CREATE TRIGGER deletion_requests_hold_order BEFORE UPDATE ON deletion_requests
WHEN (NEW.hold IS NOT OLD.hold AND (NEW.hold_changed_at IS NULL OR NEW.hold_changed_at < OLD.requested_at
    OR (OLD.hold_changed_at IS NOT NULL AND NEW.hold_changed_at <= OLD.hold_changed_at)))
  OR (NEW.purged_at IS NOT NULL AND OLD.purged_at IS NULL AND OLD.hold_changed_at IS NOT NULL
    AND NEW.purged_at <= OLD.hold_changed_at)
BEGIN
  SELECT RAISE(ABORT, 'deletion_request_immutable');
END;

-- Seal of a request: the used 'delete' grant at that instant, the user row raised to a new security
-- version under this operation, and its event. Same user, operation, action and instant throughout.
CREATE TRIGGER deletion_request_seal BEFORE INSERT ON auth_operations
WHEN EXISTS (SELECT 1 FROM deletion_requests WHERE request_op = NEW.id) AND NOT EXISTS (
  SELECT 1 FROM deletion_requests d
    JOIN users u ON u.id = d.user_id
    JOIN reauth_grants g ON g.used_op = NEW.id
  WHERE d.request_op = NEW.id AND NEW.kind = 'user.transition' AND NEW.target_type = 'user'
    AND NEW.target_id = d.user_id AND NEW.actor_user_id = d.user_id AND NEW.created_at = d.requested_at
    AND d.cancelled_at IS NULL AND d.purged_at IS NULL AND d.hold = 0
    AND g.user_id = d.user_id AND g.action = 'delete' AND g.used_at = d.requested_at
    AND u.status = 'active' AND u.last_op = NEW.id AND u.updated_at = d.requested_at
    AND u.security_version > g.security_version
    AND EXISTS (SELECT 1 FROM security_events e WHERE e.operation_id = NEW.id AND e.user_id = d.user_id
      AND e.event = 'deletion.requested' AND e.outcome = 'success' AND e.created_at = d.requested_at))
BEGIN
  SELECT RAISE(ABORT, 'deletion_transition_invalid');
END;

-- Seal of a cancellation: the used 'deletion_cancel' grant at that instant, the user row under this
-- operation, every held 'scheduled' notice of the account withdrawn, and its event.
CREATE TRIGGER deletion_cancel_seal BEFORE INSERT ON auth_operations
WHEN EXISTS (SELECT 1 FROM deletion_requests WHERE cancel_op = NEW.id) AND NOT EXISTS (
  SELECT 1 FROM deletion_requests d
    JOIN users u ON u.id = d.user_id
    JOIN reauth_grants g ON g.used_op = NEW.id
  WHERE d.cancel_op = NEW.id AND NEW.kind = 'user.transition' AND NEW.target_type = 'user'
    AND NEW.target_id = d.user_id AND NEW.actor_user_id = d.user_id AND NEW.created_at = d.cancelled_at
    AND d.purged_at IS NULL
    AND g.user_id = d.user_id AND g.action = 'deletion_cancel' AND g.used_at = d.cancelled_at
    AND u.status = 'active' AND u.last_op = NEW.id AND u.updated_at = d.cancelled_at
    AND NOT EXISTS (SELECT 1 FROM mail_deliveries m JOIN deletion_notices n ON n.delivery_id = m.id
      JOIN deletion_requests r ON r.id = n.request_id
      WHERE r.user_id = d.user_id AND n.kind = 'scheduled' AND m.state = 'held')
    AND EXISTS (SELECT 1 FROM security_events e WHERE e.operation_id = NEW.id AND e.user_id = d.user_id
      AND e.event = 'deletion.cancelled' AND e.outcome = 'success' AND e.created_at = d.cancelled_at))
BEGIN
  SELECT RAISE(ABORT, 'deletion_transition_invalid');
END;

-- Seal of a purge (in addition to 0012 auth_operations_purge_seal): the operation targets the
-- request's own user, the tombstone holds no personal data, every personal row of the account is
-- gone (including deliveries and export reservations), and the final event exists.
CREATE TRIGGER deletion_purge_seal BEFORE INSERT ON auth_operations
WHEN EXISTS (SELECT 1 FROM deletion_requests WHERE purge_op = NEW.id) AND NOT EXISTS (
  SELECT 1 FROM deletion_requests d JOIN users u ON u.id = d.user_id
  WHERE d.purge_op = NEW.id AND NEW.kind = 'user.transition' AND NEW.target_type = 'user'
    AND NEW.target_id = d.user_id AND NEW.actor_user_id = d.user_id AND NEW.created_at = d.purged_at
    AND d.cancelled_at IS NULL AND d.hold = 0
    AND u.status = 'deleted' AND u.last_op = NEW.id AND u.deleted_at = d.purged_at AND u.updated_at = d.purged_at
    AND u.email IS NULL AND u.email_verified_at IS NULL AND u.display_name IS NULL
    AND NOT EXISTS (SELECT 1 FROM sessions WHERE user_id = d.user_id)
    AND NOT EXISTS (SELECT 1 FROM auth_tokens WHERE user_id = d.user_id)
    AND NOT EXISTS (SELECT 1 FROM oauth_identities WHERE user_id = d.user_id)
    AND NOT EXISTS (SELECT 1 FROM oauth_transactions WHERE user_id = d.user_id OR adopted_user_id = d.user_id)
    AND NOT EXISTS (SELECT 1 FROM reauth_grants WHERE user_id = d.user_id)
    AND NOT EXISTS (SELECT 1 FROM notification_preferences WHERE user_id = d.user_id)
    AND NOT EXISTS (SELECT 1 FROM account_exports WHERE user_id = d.user_id)
    AND NOT EXISTS (SELECT 1 FROM mail_deliveries WHERE user_id = d.user_id)
    AND EXISTS (SELECT 1 FROM security_events e WHERE e.operation_id = NEW.id AND e.user_id = d.user_id
      AND e.event = 'account.purged' AND e.outcome = 'success' AND e.created_at = d.purged_at))
BEGIN
  SELECT RAISE(ABORT, 'account_purge_invalid');
END;

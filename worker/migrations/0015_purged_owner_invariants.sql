-- Migration 0015: Phase 4G independent-review round 1 corrections (purged-owner invariants).
--
-- Additive and forward-only. 0001-0014 stay byte-for-byte unchanged. Local D1 only until a hosted
-- migration is separately approved.
--
-- 0014 seals every new purge with its full cleanup (deletion_purge_seal), but its preflight only
-- checked the ledger identity and tombstone of purges committed before it. A 0013 purge that kept
-- owner-linked rows (for example mail deliveries) therefore upgraded silently. This migration
-- refuses to apply (the whole migration aborts, nothing changes, the ledger stays at 14) while any
-- purged account is inconsistent:
--   - the tombstone still holds personal data or does not match the purge instant;
--   - any owner-linked row survives: session, proof, provider identity, OAuth round trip, grant,
--     preference, export reservation or mail delivery;
--   - the purge, request or cancellation operation does not match its request (kind, target,
--     actor, instant), or a deleted account still has an open request. Earlier cancelled requests
--     of a purged account are legitimate and kept. Only rows that retention keeps are required: lifecycle operations are kept
--     while their request exists (identity-retention); security events may legitimately expire, so
--     their absence is never a refusal reason.
-- An operator must inspect such rows. Nothing is erased or repaired automatically.
--
-- It also closes the one owner-linked table without a live-owner insert check: a mail delivery
-- can no longer be recorded for a deleted (tombstoned) account.

CREATE TABLE purged_owner_preflight (n INTEGER NOT NULL CHECK (n = 0));
INSERT INTO purged_owner_preflight SELECT EXISTS (
  SELECT 1 FROM deletion_requests d JOIN users u ON u.id = d.user_id
  WHERE d.purged_at IS NOT NULL AND (
    u.status IS NOT 'deleted' OR u.deleted_at IS NOT d.purged_at
    OR u.email IS NOT NULL OR u.email_verified_at IS NOT NULL OR u.display_name IS NOT NULL
    OR EXISTS (SELECT 1 FROM sessions WHERE user_id = d.user_id)
    OR EXISTS (SELECT 1 FROM auth_tokens WHERE user_id = d.user_id)
    OR EXISTS (SELECT 1 FROM oauth_identities WHERE user_id = d.user_id)
    OR EXISTS (SELECT 1 FROM oauth_transactions WHERE user_id = d.user_id OR adopted_user_id = d.user_id)
    OR EXISTS (SELECT 1 FROM reauth_grants WHERE user_id = d.user_id)
    OR EXISTS (SELECT 1 FROM notification_preferences WHERE user_id = d.user_id)
    OR EXISTS (SELECT 1 FROM account_exports WHERE user_id = d.user_id)
    OR EXISTS (SELECT 1 FROM mail_deliveries WHERE user_id = d.user_id)
    OR NOT EXISTS (SELECT 1 FROM auth_operations o WHERE o.id = d.purge_op AND o.kind = 'user.transition'
      AND o.target_type = 'user' AND o.target_id = d.user_id AND o.actor_user_id IS d.user_id AND o.created_at = d.purged_at))
) OR EXISTS (
  SELECT 1 FROM deletion_requests d WHERE
    NOT EXISTS (SELECT 1 FROM auth_operations o WHERE o.id = d.request_op AND o.kind = 'user.transition'
      AND o.target_type = 'user' AND o.target_id = d.user_id AND o.actor_user_id IS d.user_id AND o.created_at = d.requested_at)
    OR (d.cancel_op IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth_operations o WHERE o.id = d.cancel_op
      AND o.kind = 'user.transition' AND o.target_type = 'user' AND o.target_id = d.user_id
      AND o.actor_user_id IS d.user_id AND o.created_at = d.cancelled_at))
    OR (d.purged_at IS NULL AND d.cancelled_at IS NULL AND EXISTS (SELECT 1 FROM users u WHERE u.id = d.user_id AND u.status = 'deleted'))
);
DROP TABLE purged_owner_preflight;

CREATE TRIGGER mail_deliveries_deleted_owner BEFORE INSERT ON mail_deliveries
WHEN NEW.user_id IS NOT NULL AND EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND status = 'deleted')
BEGIN
  SELECT RAISE(ABORT, 'mail_delivery_invalid');
END;

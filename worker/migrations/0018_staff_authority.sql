-- Preserve the sole-owner recovery freeze, but never freeze a second grant
-- behind another recovering owner. The view contains one row per eligible user.
CREATE TRIGGER staff_recovery_quorum BEFORE UPDATE OF state ON staff_members
WHEN NEW.state='recovering' AND (
 NOT EXISTS(SELECT 1 FROM staff_roles WHERE user_id=OLD.user_id)
 OR NOT EXISTS(SELECT 1 FROM staff_context WHERE action='recover' AND actor=OLD.user_id)
 OR (EXISTS(SELECT 1 FROM staff_roles WHERE user_id<>OLD.user_id)
     AND NOT EXISTS(SELECT 1 FROM staff_owners WHERE user_id<>OLD.user_id)))
BEGIN
  SELECT RAISE(ABORT,'last_owner');
END;

-- The 0012 and 0014 lifecycle and strict timestamp guards remain in force.
CREATE TRIGGER staff_hold_authority BEFORE UPDATE OF hold,hold_changed_at ON deletion_requests
WHEN (NEW.hold IS NOT OLD.hold OR NEW.hold_changed_at IS NOT OLD.hold_changed_at)
 AND NOT EXISTS(SELECT 1 FROM staff_context c JOIN staff_owners o ON o.user_id=c.actor
   JOIN staff_proofs p ON p.operation=c.operation
   WHERE c.target=OLD.id AND c.at_time=NEW.hold_changed_at
   AND c.action=CASE NEW.hold WHEN 1 THEN 'hold' ELSE 'release' END)
BEGIN
  SELECT RAISE(ABORT,'deletion_request_immutable: staff_proof');
END;
CREATE TRIGGER staff_hold_complete BEFORE DELETE ON staff_context
WHEN OLD.action IN ('hold','release') AND NOT EXISTS(
 SELECT 1 FROM deletion_requests d JOIN staff_alerts a ON a.recipient=d.user_id
 WHERE a.operation=OLD.operation AND d.id=OLD.target AND d.hold_changed_at=OLD.at_time
 AND d.hold=(OLD.action='hold') AND d.cancelled_at IS NULL AND d.purged_at IS NULL)
BEGIN
  SELECT RAISE(ABORT,'staff_hold_incomplete');
END;

-- An offline transfer is exceptional. Bind the independently authorized preparation
-- to the precise source grant, source version and successor membership. The approval
-- is a reference, never a substitute for external operator authentication.
CREATE TABLE staff_transfer_preparations (
  approval TEXT PRIMARY KEY NOT NULL,
  operation TEXT UNIQUE NOT NULL REFERENCES activity_log(id),
  source_grant TEXT NOT NULL REFERENCES activity_log(id),
  source_version INTEGER NOT NULL
);
ALTER TABLE staff_members ADD COLUMN transfer_approval TEXT REFERENCES staff_transfer_preparations(approval);
CREATE VIEW staff_loss_sources AS
 SELECT r.user_id,r.operation,u.security_version FROM staff_roles r JOIN users u ON u.id=r.user_id
 WHERE EXISTS(SELECT 1 FROM staff_bootstrap)
 AND NOT EXISTS(SELECT 1 FROM staff_owners o WHERE o.user_id<>r.user_id);
CREATE TRIGGER staff_prepare_guard BEFORE INSERT ON staff_transfer_preparations
WHEN EXISTS(SELECT 1 FROM staff_transfer_preparations
 WHERE approval=NEW.approval OR operation=NEW.operation OR rowid=NEW.rowid)
 OR EXISTS(SELECT 1 FROM staff_transfers WHERE approval=NEW.approval)
 OR NOT EXISTS(SELECT 1 FROM staff_context c JOIN activity_log a ON a.id=c.operation
 JOIN staff_loss_sources s ON s.user_id=json_extract(a.details,'$.from')
 WHERE c.action='prepare-transfer' AND c.actor='offline' AND c.operation=NEW.operation
 AND json_extract(a.details,'$.approval')=NEW.approval AND c.target<>s.user_id
 AND s.operation=NEW.source_grant AND s.security_version=NEW.source_version)
BEGIN
  SELECT RAISE(ABORT,'staff_transfer');
END;
CREATE TRIGGER staff_prepare_static BEFORE UPDATE ON staff_transfer_preparations BEGIN
  SELECT RAISE(ABORT,'staff_transfer');
END;
CREATE TRIGGER staff_prepare_keep BEFORE DELETE ON staff_transfer_preparations BEGIN
  SELECT RAISE(ABORT,'staff_transfer');
END;
CREATE TRIGGER staff_preparation_bound BEFORE UPDATE OF transfer_approval ON staff_members BEGIN
  SELECT RAISE(ABORT,'staff_transfer');
END;
CREATE TRIGGER staff_successor_guard BEFORE INSERT ON staff_roles
WHEN (SELECT transfer_approval FROM staff_members WHERE user_id=NEW.user_id) IS NOT
 (SELECT approval FROM staff_transfers WHERE operation=NEW.operation)
BEGIN
  SELECT RAISE(ABORT,'staff_transfer');
END;
CREATE TRIGGER staff_transfer_authority BEFORE INSERT ON staff_transfers
WHEN NOT EXISTS(SELECT 1 FROM staff_context c JOIN activity_log a ON a.id=c.operation
 JOIN staff_members m ON m.user_id=c.target JOIN staff_transfer_preparations p ON p.approval=m.transfer_approval
 JOIN staff_loss_sources s ON s.operation=p.source_grant AND s.security_version=p.source_version
 WHERE c.operation=NEW.operation AND c.actor='offline' AND c.action='transfer'
 AND p.approval=NEW.approval AND json_extract(a.details,'$.approval')=NEW.approval
 AND json_extract(a.details,'$.from')=s.user_id)
BEGIN
  SELECT RAISE(ABORT,'staff_transfer');
END;

-- A transfer must remove exactly the named lost grant, revoke it and notify
-- its former owner even when another grant is frozen in recovery.
CREATE TRIGGER staff_transfer_source BEFORE DELETE ON staff_roles
WHEN EXISTS(SELECT 1 FROM staff_context WHERE action='transfer')
 AND NOT EXISTS(SELECT 1 FROM staff_context c JOIN staff_transfers t ON t.operation=c.operation
   JOIN staff_transfer_preparations p ON p.approval=t.approval WHERE p.source_grant=OLD.operation)
BEGIN
  SELECT RAISE(ABORT,'staff_transfer');
END;
CREATE TRIGGER staff_transfer_complete BEFORE DELETE ON staff_context
WHEN OLD.action='transfer' AND NOT EXISTS(
  SELECT 1 FROM staff_transfers t JOIN staff_transfer_preparations p ON p.approval=t.approval
  JOIN activity_log a ON a.id=t.operation JOIN users u ON u.id=json_extract(a.details,'$.from')
  JOIN staff_alerts n ON n.operation=t.operation AND n.recipient=u.id
  WHERE t.operation=OLD.operation AND u.security_version=p.source_version+1
    AND NOT EXISTS(SELECT 1 FROM staff_members WHERE user_id=u.id))
BEGIN
  SELECT RAISE(ABORT,'staff_transfer');
END;

-- Extend the existing challenge and receipt predicates without relaxing other actions.
DROP TRIGGER staff_context_valid;
CREATE TRIGGER staff_context_valid BEFORE INSERT ON staff_context
WHEN EXISTS(SELECT 1 FROM staff_context) OR NOT EXISTS (SELECT 1 FROM activity_log a WHERE a.id=NEW.operation AND a.user_id=NEW.actor
  AND a.entity_id=NEW.target AND a.action=NEW.action AND a.created_at=NEW.at_time
  AND ((a.actor_type='system' AND a.ip_hash IS NULL) OR (a.actor_type='admin' AND length(a.ip_hash)=64)) AND json_extract(a.details,'$.result')='success'
  AND ((a.actor_type='system' AND NEW.actor='offline' AND NEW.parent IS NULL AND NEW.action IN ('invite','prepare-transfer','bootstrap','transfer'))
    OR (a.actor_type='admin' AND NEW.actor<>'offline' AND NEW.parent IS NOT NULL)))
BEGIN
  SELECT RAISE(ABORT,'staff_operation');
END;
DROP TRIGGER staff_context_session;
CREATE TRIGGER staff_context_session BEFORE INSERT ON staff_context
WHEN NEW.actor<>'offline' AND NOT EXISTS(
 SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id JOIN staff_verified v ON v.id=u.id
 LEFT JOIN staff_bindings b ON b.session_id=s.id
 WHERE s.id=NEW.parent AND s.user_id=NEW.actor AND u.security_version=s.security_version
 AND s.revoked_at IS NULL AND s.created_at<=NEW.at_time AND s.idle_expires_at>NEW.at_time AND s.absolute_expires_at>NEW.at_time
 AND ((NEW.action='start' AND s.kind='customer' AND s.state='active'
   AND EXISTS(SELECT 1 FROM auth_tokens t WHERE t.user_id=s.user_id AND t.purpose='login'
     AND t.consumed_at=s.proof_at AND t.security_version=s.security_version AND t.binding_hash=NEW.binding
     AND s.proof_at>strftime('%Y-%m-%dT%H:%M:%fZ',NEW.at_time,'-5 minutes')))
 OR (s.kind='staff' AND b.binding=NEW.binding AND (
   NEW.action IN ('options','refresh','logout')
   OR (s.state='mfa_pending' AND NEW.action IN ('invalid-code','recover'))
   OR (EXISTS(SELECT 1 FROM staff_challenges h WHERE h.session_id=s.id
       AND h.issued<=NEW.at_time AND h.expires>NEW.at_time AND json_extract(h.intent,'$.action')=NEW.action
       AND (NEW.action='drop-key' OR coalesce(json_extract(h.intent,'$.target'),NEW.actor)=NEW.target))
     AND ((NEW.action='authenticate' AND s.state='mfa_pending')
       OR (NEW.action='register' AND s.state IN ('enrollment','recovery'))
       OR (s.state='active' AND s.mfa_verified_at IS NOT NULL
         AND EXISTS(SELECT 1 FROM staff_owners WHERE user_id=s.user_id)
         AND NEW.action IN ('invite','grant','remove','suspend','ban','restore','hold','release','codes','register','drop-key'))))))))
BEGIN
  SELECT RAISE(ABORT,'staff_proof');
END;
DROP TRIGGER staff_members_insert;
CREATE TRIGGER staff_members_insert BEFORE INSERT ON staff_members
WHEN NEW.state<>'invited' OR EXISTS(SELECT 1 FROM staff_members WHERE user_id=NEW.user_id OR rowid=NEW.rowid)
 OR NOT EXISTS(SELECT 1 FROM staff_context c JOIN staff_verified v ON v.id=c.target
 WHERE c.target=NEW.user_id AND c.actor<>c.target AND c.operation=NEW.generation AND (
   (c.action='invite' AND NEW.transfer_approval IS NULL AND (
     (c.actor='offline' AND NOT EXISTS(SELECT 1 FROM staff_bootstrap)
       AND NOT EXISTS(SELECT 1 FROM staff_members) AND NOT EXISTS(SELECT 1 FROM staff_roles))
     OR (EXISTS(SELECT 1 FROM staff_owners WHERE user_id=c.actor)
       AND EXISTS(SELECT 1 FROM staff_proofs WHERE operation=c.operation))))
   OR (c.action='prepare-transfer' AND EXISTS(SELECT 1 FROM staff_transfer_preparations p
       WHERE p.operation=c.operation AND p.approval=NEW.transfer_approval))))
BEGIN
  SELECT RAISE(ABORT,'staff_invite');
END;

CREATE TRIGGER staff_invite_complete BEFORE DELETE ON staff_context
WHEN OLD.action IN ('invite','prepare-transfer') AND (
 (OLD.actor<>'offline' AND EXISTS(SELECT 1 FROM staff_challenges WHERE session_id=OLD.parent))
 OR NOT EXISTS(SELECT 1 FROM staff_members m JOIN users u ON u.id=m.user_id
   JOIN staff_receipts r ON r.operation=OLD.operation WHERE m.user_id=OLD.target
   AND m.state='invited' AND m.generation=OLD.operation AND u.security_version=r.version_before+1)
 OR EXISTS(SELECT 1 FROM (SELECT user_id FROM staff_roles UNION SELECT OLD.target) recipients
   WHERE NOT EXISTS(SELECT 1 FROM staff_alerts a WHERE a.operation=OLD.operation AND a.recipient=recipients.user_id)))
BEGIN
  SELECT RAISE(ABORT,'staff_invite_incomplete');
END;

-- Committed generations survive session rotation and retention. Only uncommitted
-- keys belong to a restricted session. Missing, revoked or obsolete sessions end
-- staging immediately, even if the committed generation is itself in recovery.
CREATE VIEW staff_staging AS
 SELECT k.id,k.user_id,coalesce(min(s.idle_expires_at,s.absolute_expires_at),'') AS deadline
 FROM staff_credentials k JOIN staff_members m ON m.user_id=k.user_id
 JOIN users u ON u.id=m.user_id
 LEFT JOIN sessions s ON s.id=k.generation AND s.user_id=k.user_id AND s.kind='staff'
   AND s.state IN ('enrollment','recovery') AND s.revoked_at IS NULL AND s.security_version=u.security_version
 WHERE k.generation<>m.generation;
DROP TRIGGER staff_key_delete;
CREATE TRIGGER staff_key_delete BEFORE DELETE ON staff_credentials
WHEN NOT EXISTS(SELECT 1 FROM staff_context WHERE (actor=OLD.user_id AND action IN ('register','drop-key','logout'))
 OR (actor=OLD.user_id AND action IN ('start','options','recover') AND EXISTS(
    SELECT 1 FROM staff_staging k WHERE k.id=OLD.id AND k.deadline<=staff_context.at_time))
 OR (target=OLD.user_id AND action IN ('remove','ban','suspend')) OR action='transfer')
BEGIN
  SELECT RAISE(ABORT,'staff_factor');
END;

CREATE TRIGGER staff_cleanup_staging AFTER INSERT ON staff_context
WHEN NEW.action IN ('start','options','register','recover')
BEGIN
  DELETE FROM staff_credentials WHERE user_id=NEW.actor AND id IN (
    SELECT id FROM staff_staging WHERE user_id=NEW.actor AND deadline<=NEW.at_time);
END;

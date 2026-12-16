-- Isolated staff authority. Keep the customer operation vocabulary closed.
-- A staff operation has an append-only receipt and a transaction-local authorization.
CREATE TRIGGER activity_no_change BEFORE UPDATE ON activity_log BEGIN
  SELECT RAISE(ABORT,'audit_immutable');
END;
CREATE TRIGGER activity_no_delete BEFORE DELETE ON activity_log BEGIN
  SELECT RAISE(ABORT,'audit_immutable');
END;
-- Preserve the duplicate-key diagnostic even for REPLACE, which can bypass delete triggers.
CREATE TRIGGER activity_no_replace BEFORE INSERT ON activity_log
WHEN EXISTS (SELECT 1 FROM activity_log WHERE id=NEW.id OR rowid=NEW.rowid)
BEGIN
  SELECT RAISE(ABORT,'audit_immutable: UNIQUE constraint on activity_log key');
END;

-- A failed predicate inserts zero here and aborts the entire D1 batch.
CREATE TABLE staff_assert (ok INTEGER PRIMARY KEY CHECK(ok=1));
INSERT INTO staff_assert SELECT 0 WHERE EXISTS(SELECT 1 FROM sessions WHERE kind='staff');
CREATE TABLE staff_bootstrap (singleton INTEGER PRIMARY KEY CHECK(singleton=1), operation TEXT NOT NULL REFERENCES activity_log(id));
CREATE TRIGGER bootstrap_once BEFORE INSERT ON staff_bootstrap WHEN EXISTS(SELECT 1 FROM staff_bootstrap)
BEGIN
  SELECT RAISE(ABORT,'bootstrap_used');
END;
CREATE TRIGGER bootstrap_no_reset BEFORE DELETE ON staff_bootstrap BEGIN
  SELECT RAISE(ABORT,'bootstrap_used');
END;
CREATE TRIGGER bootstrap_no_change BEFORE UPDATE ON staff_bootstrap BEGIN
  SELECT RAISE(ABORT,'bootstrap_used');
END;

CREATE TABLE staff_members (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id),
  state TEXT NOT NULL CHECK(state IN ('invited','ready','recovering')),
  generation TEXT NOT NULL,
  failures INTEGER NOT NULL DEFAULT 0,
  retry_at TEXT
);
CREATE TABLE staff_roles (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES staff_members(user_id),
  role TEXT NOT NULL CHECK(role='owner'),
  operation TEXT UNIQUE NOT NULL REFERENCES activity_log(id)
);
CREATE TABLE staff_credentials (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES staff_members(user_id) ON DELETE CASCADE,
  generation TEXT NOT NULL,
  public_key TEXT NOT NULL UNIQUE,
  counter INTEGER NOT NULL CHECK(counter>=0),
  synced INTEGER NOT NULL CHECK(synced IN (0,1))
);
CREATE INDEX staff_keys ON staff_credentials(user_id,generation);
CREATE UNIQUE INDEX staff_sync ON staff_credentials(user_id,generation) WHERE synced=1;
CREATE TABLE staff_codes (
  digest TEXT PRIMARY KEY NOT NULL CHECK(length(digest)=64),
  user_id TEXT NOT NULL REFERENCES staff_members(user_id) ON DELETE CASCADE
);
CREATE INDEX staff_codes_owner ON staff_codes(user_id);
CREATE TABLE staff_bindings (
  session_id TEXT PRIMARY KEY NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  binding TEXT NOT NULL CHECK(length(binding)=64),
  parent TEXT UNIQUE NOT NULL,
  operation TEXT UNIQUE NOT NULL REFERENCES activity_log(id)
);
CREATE TABLE staff_challenges (
  session_id TEXT PRIMARY KEY NOT NULL REFERENCES staff_bindings(session_id) ON DELETE CASCADE,
  nonce TEXT UNIQUE NOT NULL,
  intent TEXT NOT NULL,
  issued TEXT NOT NULL,
  expires TEXT NOT NULL CHECK(expires > issued AND julianday(expires) IS NOT NULL
    AND julianday(issued) IS NOT NULL AND round((julianday(expires)-julianday(issued))*86400000)<=300000)
);
-- Transactional capture outbox, no addresses, tokens or raw request data.
CREATE TABLE staff_alerts (
  operation TEXT NOT NULL REFERENCES activity_log(id),
  recipient TEXT NOT NULL,
  PRIMARY KEY(operation,recipient)
);
CREATE VIEW staff_verified AS
 SELECT u.id FROM users u WHERE u.status='active' AND u.email_verified_at IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM deletion_requests d WHERE d.user_id=u.id AND d.cancelled_at IS NULL AND d.purged_at IS NULL);
CREATE VIEW staff_ready AS
 SELECT m.user_id FROM staff_members m JOIN staff_verified u ON u.id=m.user_id
 WHERE m.state='ready' AND (SELECT count(*) FROM staff_credentials k
 WHERE k.user_id=m.user_id AND k.generation=m.generation)>=2;
CREATE VIEW staff_owners AS
 SELECT r.user_id FROM staff_roles r JOIN staff_ready m ON m.user_id=r.user_id WHERE role='owner';

-- No context can survive commit. D1 defers the impossible foreign key until batch end.
CREATE TABLE staff_empty (id INTEGER PRIMARY KEY CHECK(id IS NULL));
CREATE TABLE staff_context (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1) REFERENCES staff_empty(id) DEFERRABLE INITIALLY DEFERRED,
  operation TEXT UNIQUE NOT NULL REFERENCES activity_log(id),
  action TEXT NOT NULL, actor TEXT NOT NULL, target TEXT NOT NULL,
  parent TEXT, successor TEXT, binding TEXT, at_time TEXT NOT NULL
);
CREATE TRIGGER staff_context_valid BEFORE INSERT ON staff_context
WHEN NOT EXISTS (SELECT 1 FROM activity_log a WHERE a.id=NEW.operation AND a.user_id=NEW.actor
  AND a.entity_id=NEW.target AND a.action=NEW.action AND a.created_at=NEW.at_time
  AND ((a.actor_type='system' AND a.ip_hash IS NULL) OR (a.actor_type='admin' AND length(a.ip_hash)=64)) AND json_extract(a.details,'$.result')='success'
  AND ((a.actor_type='system' AND NEW.actor='offline' AND NEW.action IN ('invite','bootstrap','transfer'))
    OR (a.actor_type='admin' AND NEW.parent IS NOT NULL)))
BEGIN
  SELECT RAISE(ABORT,'staff_operation');
END;
-- A receipt extends the operation ledger without rebuilding auth_operations or
-- changing the meaning of existing customer seals. Capture the pre-write version.
CREATE TABLE staff_receipts (
  operation TEXT PRIMARY KEY NOT NULL REFERENCES activity_log(id),
  version_before INTEGER
);
CREATE TRIGGER staff_seal AFTER INSERT ON staff_context BEGIN
  INSERT INTO staff_receipts VALUES(NEW.operation,(SELECT security_version FROM users WHERE id=NEW.target));
END;
CREATE TRIGGER staff_receipt_delete BEFORE DELETE ON staff_receipts BEGIN
  SELECT RAISE(ABORT,'staff_replay');
END;
CREATE TRIGGER staff_receipt_update BEFORE UPDATE ON staff_receipts BEGIN
  SELECT RAISE(ABORT,'staff_replay');
END;
CREATE TRIGGER staff_context_static BEFORE UPDATE ON staff_context BEGIN
  SELECT RAISE(ABORT,'staff_operation');
END;
CREATE TRIGGER staff_members_insert BEFORE INSERT ON staff_members
WHEN NEW.state<>'invited' OR EXISTS(SELECT 1 FROM staff_members WHERE user_id=NEW.user_id OR rowid=NEW.rowid)
 OR NOT EXISTS(SELECT 1 FROM staff_context WHERE action='invite' AND target=NEW.user_id)
BEGIN
  SELECT RAISE(ABORT,'staff_invite');
END;
CREATE TRIGGER staff_member_guard BEFORE UPDATE ON staff_members
WHEN NEW.user_id<>OLD.user_id OR NOT EXISTS(SELECT 1 FROM staff_context WHERE actor=NEW.user_id
 AND action IN ('register','recover','invalid-code'))
BEGIN
  SELECT RAISE(ABORT,'staff_member');
END;
CREATE TRIGGER staff_role_insert BEFORE INSERT ON staff_roles
WHEN NOT EXISTS(SELECT 1 FROM staff_context c JOIN staff_ready r ON r.user_id=c.target
 WHERE c.target=NEW.user_id AND c.operation=NEW.operation AND c.actor<>c.target
 AND (SELECT count(*) FROM staff_codes WHERE user_id=c.target)=10
 AND ((c.action='bootstrap' AND EXISTS(SELECT 1 FROM staff_bootstrap WHERE operation=c.operation)
       AND NOT EXISTS(SELECT 1 FROM staff_roles))
   OR (c.action='transfer' AND EXISTS(SELECT 1 FROM staff_bootstrap))
   OR (c.action='grant' AND EXISTS(SELECT 1 FROM staff_owners WHERE user_id=c.actor))))
 OR EXISTS(SELECT 1 FROM staff_roles WHERE user_id=NEW.user_id OR rowid=NEW.rowid)
BEGIN
  SELECT RAISE(ABORT,'staff_grant');
END;
CREATE TRIGGER staff_role_update BEFORE UPDATE ON staff_roles BEGIN
  SELECT RAISE(ABORT,'staff_grant');
END;
CREATE TRIGGER staff_role_delete BEFORE DELETE ON staff_roles
WHEN NOT EXISTS(SELECT 1 FROM staff_context WHERE (target=OLD.user_id AND action IN ('remove','suspend','ban')) OR action='transfer')
 OR NOT EXISTS(SELECT 1 FROM staff_owners WHERE user_id<>OLD.user_id)
BEGIN
  SELECT RAISE(ABORT,'last_owner');
END;
CREATE TRIGGER staff_account_guard BEFORE UPDATE ON users
WHEN (NEW.status<>'active' OR NEW.email_verified_at IS NULL OR NEW.email IS NOT OLD.email)
 AND EXISTS(SELECT 1 FROM staff_members WHERE user_id=OLD.id)
BEGIN
  SELECT RAISE(ABORT,'staff_offboard_first');
END;
CREATE TRIGGER staff_deletion_guard BEFORE INSERT ON deletion_requests
WHEN EXISTS(SELECT 1 FROM staff_members WHERE user_id=NEW.user_id)
BEGIN
  SELECT RAISE(ABORT,'staff_offboard_first');
END;
CREATE TRIGGER staff_key_insert BEFORE INSERT ON staff_credentials
WHEN NOT EXISTS(SELECT 1 FROM staff_context WHERE action='register' AND actor=NEW.user_id)
 OR EXISTS(SELECT 1 FROM staff_credentials WHERE id=NEW.id OR public_key=NEW.public_key OR rowid=NEW.rowid)
BEGIN
  SELECT RAISE(ABORT,'staff_factor');
END;
CREATE TRIGGER staff_key_update BEFORE UPDATE ON staff_credentials
WHEN NEW.id<>OLD.id OR NEW.public_key<>OLD.public_key OR NEW.user_id<>OLD.user_id OR NEW.generation<>OLD.generation
 OR NEW.synced<>OLD.synced OR NEW.counter<OLD.counter
 OR NOT EXISTS(SELECT 1 FROM staff_context WHERE actor=OLD.user_id)
BEGIN
  SELECT RAISE(ABORT,'staff_factor');
END;
CREATE TRIGGER staff_key_delete BEFORE DELETE ON staff_credentials
WHEN NOT EXISTS(SELECT 1 FROM staff_context WHERE (actor=OLD.user_id AND action IN ('register','drop-key','logout'))
 OR (target=OLD.user_id AND action IN ('remove','ban','suspend')) OR action='transfer')
BEGIN
  SELECT RAISE(ABORT,'staff_factor');
END;
CREATE TRIGGER staff_keep_two AFTER DELETE ON staff_credentials
WHEN EXISTS(SELECT 1 FROM staff_roles WHERE user_id=OLD.user_id)
 AND EXISTS(SELECT 1 FROM staff_members WHERE user_id=OLD.user_id AND state='ready')
 AND NOT EXISTS(SELECT 1 FROM staff_ready WHERE user_id=OLD.user_id)
BEGIN
  SELECT RAISE(ABORT,'staff_two_keys');
END;
CREATE TRIGGER staff_code_insert BEFORE INSERT ON staff_codes
WHEN NOT EXISTS(SELECT 1 FROM staff_context WHERE actor=NEW.user_id AND action IN ('register','codes'))
 OR EXISTS(SELECT 1 FROM staff_codes WHERE digest=NEW.digest OR rowid=NEW.rowid)
BEGIN
  SELECT RAISE(ABORT,'staff_code');
END;
CREATE TRIGGER staff_code_static BEFORE UPDATE ON staff_codes BEGIN
  SELECT RAISE(ABORT,'staff_code');
END;

DROP TRIGGER sessions_staff_disabled;
CREATE TABLE staff_proofs (operation TEXT PRIMARY KEY NOT NULL REFERENCES staff_receipts(operation));
CREATE TRIGGER staff_session_proof BEFORE INSERT ON sessions
WHEN NEW.kind='staff' AND NOT EXISTS(
 SELECT 1 FROM staff_context c JOIN sessions s ON s.id=c.parent
 JOIN staff_members m ON m.user_id=s.user_id
 WHERE c.successor=NEW.id AND c.actor=NEW.user_id AND s.user_id=NEW.user_id
 AND c.at_time=NEW.created_at AND s.proof_at=NEW.proof_at AND s.primary_method=NEW.primary_method
 AND ((c.action<>'recover' AND s.revoked_at IS NULL AND s.security_version=NEW.security_version)
   OR (c.action='recover' AND s.revoke_reason='security_version' AND s.security_version+1=NEW.security_version
       AND EXISTS(SELECT 1 FROM staff_proofs WHERE operation=c.operation)))
 AND s.created_at<=c.at_time AND s.idle_expires_at>c.at_time AND s.absolute_expires_at>c.at_time
 AND ((c.action='start' AND s.kind='customer' AND s.state='active' AND NEW.mfa_verified_at IS NULL
   AND ((NEW.state='enrollment' AND m.state='invited') OR (NEW.state='mfa_pending' AND EXISTS(SELECT 1 FROM staff_roles WHERE user_id=c.actor))))
 OR (s.kind='staff' AND s.state='mfa_pending' AND
   ((NEW.state='active' AND c.action='authenticate' AND NEW.mfa_verified_at=c.at_time AND EXISTS(SELECT 1 FROM staff_owners WHERE user_id=c.actor))
    OR (NEW.state='recovery' AND c.action='recover' AND m.state='recovering' AND NEW.mfa_verified_at IS NULL)))))
BEGIN
  SELECT RAISE(ABORT,'staff_sessions_disabled');
END;
CREATE TRIGGER staff_session_rotate AFTER INSERT ON sessions WHEN NEW.kind='staff' BEGIN
  INSERT INTO staff_bindings SELECT NEW.id,binding,parent,operation FROM staff_context;
  UPDATE sessions SET revoked_at=NEW.created_at,revoke_reason='rotated' WHERE id=(SELECT parent FROM staff_context) AND revoked_at IS NULL;
END;

CREATE TABLE staff_transfers (approval TEXT PRIMARY KEY NOT NULL, operation TEXT UNIQUE NOT NULL REFERENCES activity_log(id));
CREATE TRIGGER staff_bootstrap_guard BEFORE INSERT ON staff_bootstrap
WHEN NOT EXISTS(SELECT 1 FROM staff_context WHERE action='bootstrap' AND operation=NEW.operation)
BEGIN
  SELECT RAISE(ABORT,'bootstrap_invalid');
END;
CREATE TRIGGER staff_transfer_no_change BEFORE UPDATE ON staff_transfers BEGIN
  SELECT RAISE(ABORT,'staff_transfer');
END;
CREATE TRIGGER staff_transfer_no_delete BEFORE DELETE ON staff_transfers BEGIN
  SELECT RAISE(ABORT,'staff_transfer');
END;
CREATE TRIGGER staff_bindings_static BEFORE UPDATE ON staff_bindings BEGIN
  SELECT RAISE(ABORT,'staff_binding');
END;
CREATE TRIGGER staff_bindings_guard BEFORE INSERT ON staff_bindings
WHEN NOT EXISTS(SELECT 1 FROM staff_context WHERE successor=NEW.session_id AND parent=NEW.parent AND operation=NEW.operation)
BEGIN
  SELECT RAISE(ABORT,'staff_binding');
END;

-- A web authorization must still match the live predecessor and its unspent
-- ceremony at batch time. Only a verified assertion in the Worker reaches this point.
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
         AND NEW.action IN ('grant','remove','suspend','ban','restore','hold','release','codes','register','drop-key'))))))))
BEGIN
  SELECT RAISE(ABORT,'staff_proof');
END;
CREATE TRIGGER staff_receipt_once BEFORE INSERT ON staff_receipts
WHEN EXISTS(SELECT 1 FROM staff_receipts WHERE operation=NEW.operation OR rowid=NEW.rowid)
BEGIN
  SELECT RAISE(ABORT,'staff_replay');
END;
CREATE TRIGGER staff_transfer_once BEFORE INSERT ON staff_transfers
WHEN EXISTS(SELECT 1 FROM staff_transfers WHERE approval=NEW.approval OR operation=NEW.operation OR rowid=NEW.rowid)
 OR NOT EXISTS(SELECT 1 FROM staff_context WHERE action='transfer' AND operation=NEW.operation)
BEGIN
  SELECT RAISE(ABORT,'staff_transfer');
END;
CREATE TRIGGER staff_context_finish BEFORE DELETE ON staff_context
WHEN (OLD.action IN ('authenticate','register','grant','remove','suspend','ban','restore','hold','release','codes','drop-key')
 AND EXISTS(SELECT 1 FROM staff_challenges WHERE session_id=OLD.parent))
 OR (OLD.action IN ('start','authenticate','recover') AND NOT EXISTS(
   SELECT 1 FROM staff_bindings WHERE parent=OLD.parent AND operation=OLD.operation AND session_id=OLD.successor))
 OR (OLD.action IN ('bootstrap','grant','transfer') AND NOT EXISTS(
   SELECT 1 FROM staff_roles WHERE user_id=OLD.target AND operation=OLD.operation))
 OR (OLD.action='transfer' AND NOT EXISTS(SELECT 1 FROM staff_transfers WHERE operation=OLD.operation))
 OR (OLD.action IN ('grant','remove','transfer','bootstrap','register','drop-key','codes','recover','authenticate','suspend','ban','restore','hold','release')
   AND EXISTS(SELECT 1 FROM staff_roles r WHERE NOT EXISTS(
     SELECT 1 FROM staff_alerts a WHERE a.operation=OLD.operation AND a.recipient=r.user_id)))
BEGIN
  SELECT RAISE(ABORT,'staff_incomplete');
END;
CREATE TRIGGER staff_challenge_insert BEFORE INSERT ON staff_challenges
WHEN NOT EXISTS(SELECT 1 FROM staff_context WHERE parent=NEW.session_id AND action='options')
BEGIN
  SELECT RAISE(ABORT,'staff_challenge');
END;
CREATE TRIGGER staff_challenge_static BEFORE UPDATE ON staff_challenges BEGIN
  SELECT RAISE(ABORT,'staff_challenge');
END;

-- Bind accepted active actions to the credential compare-and-set, and recovery
-- to actual code consumption. Proof records only contain the operation id.
CREATE TRIGGER staff_assertion_claim AFTER UPDATE OF counter ON staff_credentials
BEGIN
  INSERT INTO staff_proofs SELECT operation FROM staff_context WHERE actor=NEW.user_id;
END;
CREATE TRIGGER staff_code_claim BEFORE DELETE ON staff_codes
WHEN EXISTS(SELECT 1 FROM staff_context WHERE action='recover' AND actor=OLD.user_id)
BEGIN
  INSERT INTO staff_proofs SELECT operation FROM staff_context;
END;
CREATE TRIGGER staff_code_delete BEFORE DELETE ON staff_codes
WHEN NOT EXISTS(SELECT 1 FROM staff_context WHERE
 (actor=OLD.user_id AND action IN ('recover','codes','register')) OR
 (target=OLD.user_id AND action IN ('remove','ban','suspend')) OR action='transfer')
BEGIN
  SELECT RAISE(ABORT,'staff_code');
END;
CREATE TRIGGER staff_context_effects BEFORE DELETE ON staff_context
WHEN ((OLD.action IN ('authenticate','recover','grant','remove','suspend','ban','restore','hold','release','codes','drop-key')
  OR (OLD.action='register' AND EXISTS(SELECT 1 FROM sessions WHERE id=OLD.parent AND state='active')))
  AND NOT EXISTS(SELECT 1 FROM staff_proofs WHERE operation=OLD.operation))
 OR ((OLD.action IN ('invite','bootstrap','transfer','recover','grant','remove','suspend','ban','restore','codes','drop-key')
  OR (OLD.action='register' AND EXISTS(SELECT 1 FROM staff_members WHERE user_id=OLD.actor AND state='ready')))
  AND NOT EXISTS(SELECT 1 FROM users u JOIN staff_receipts r ON r.operation=OLD.operation
    WHERE u.id=OLD.target AND u.security_version=r.version_before+1))
BEGIN
  SELECT RAISE(ABORT,'staff_effect_missing');
END;

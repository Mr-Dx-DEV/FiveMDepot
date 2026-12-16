-- E3. An identity belongs to exactly one winning OAuth operation. Keep that seal
-- while the identity lives. Browser transactions and mailbox proofs still expire.
ALTER TABLE oauth_identities ADD COLUMN creation_op TEXT
  REFERENCES oauth_operations(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE oauth_transactions ADD COLUMN linked_subject TEXT;

-- Only pre-0016 adoptions have independent evidence of the subject. A historical
-- link recorded the identity id alone. Refuse those, expired evidence, and
-- ambiguous or incomplete adoptions for review. Never infer a grant from email.
CREATE TABLE oauth_provenance_check (valid INTEGER NOT NULL CHECK (valid = 1));
CREATE VIEW oauth_historical_adoptions AS
SELECT i.id, t.adopted_op
FROM oauth_identities i
JOIN oauth_transactions t ON t.adopted_user_id = i.user_id AND t.adopted_at = i.linked_at
  AND t.provider = i.provider AND t.provider_subject = i.provider_subject
JOIN oauth_operations a ON a.id = t.adopted_op AND a.kind = 'adopt' AND a.transaction_id = t.id
  AND a.actor_user_id = i.user_id AND a.created_at = i.linked_at
JOIN oauth_operations c ON c.id = t.completed_op AND c.kind = 'complete' AND c.transaction_id = t.id
  AND c.actor_user_id IS NULL AND c.created_at = t.completed_at
JOIN users u ON u.id = i.user_id AND u.created_at = i.linked_at AND u.email_verified_at = i.linked_at
JOIN auth_tokens p ON p.binding_hash = t.binding_hash AND p.purpose = 'signup' AND p.target_email = u.email
  AND p.consumed_at = i.linked_at AND p.rebound_from IS NULL AND p.created_at > t.completed_at
JOIN auth_operations g ON g.id = p.consumed_op AND g.target_id = p.id AND g.kind = 'auth_token.consume'
  AND g.created_at = p.consumed_at
WHERE t.outcome = 'pending_signup' AND t.intent = 'login' AND t.adopted_at < t.pending_expires_at
  AND t.claimed_at <= t.completed_at AND t.completed_at <= t.adopted_at;

INSERT INTO oauth_provenance_check
SELECT NOT EXISTS (
  SELECT 1 FROM oauth_identities i
  WHERE (SELECT count(*) FROM oauth_historical_adoptions a WHERE a.id = i.id) <> 1
     OR EXISTS (SELECT 1 FROM oauth_transactions t WHERE t.identity_id = i.id AND t.outcome = 'linked')
);
UPDATE oauth_identities SET creation_op =
  (SELECT adopted_op FROM oauth_historical_adoptions a WHERE a.id = oauth_identities.id);
DROP VIEW oauth_historical_adoptions;
DROP TABLE oauth_provenance_check;

CREATE UNIQUE INDEX ux_oauth_identity_creation ON oauth_identities(creation_op);

CREATE TRIGGER oauth_identity_creation_immutable BEFORE UPDATE OF creation_op ON oauth_identities
WHEN NEW.creation_op IS NOT OLD.creation_op
BEGIN
  SELECT RAISE(ABORT, 'oauth_identity_immutable');
END;

-- 0008 reserves provider_subject for pending_signup. Bind a link's exact
-- provider response once at completion, before inserting its deferred identity.
CREATE TRIGGER oauth_link_subject_insert BEFORE INSERT ON oauth_transactions
WHEN NEW.linked_subject IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'oauth_transaction_invalid');
END;

CREATE TRIGGER oauth_link_subject_update BEFORE UPDATE ON oauth_transactions
WHEN (OLD.completed_at IS NOT NULL AND NEW.linked_subject IS NOT OLD.linked_subject)
  OR (OLD.completed_at IS NULL AND (
    (NEW.outcome IS 'linked') <> (NEW.linked_subject IS NOT NULL)
    OR (NEW.outcome = 'linked' AND NOT EXISTS (
      SELECT 1 FROM sessions s WHERE s.id = NEW.session_id AND s.user_id = NEW.user_id
        AND s.primary_method = 'email_link' AND s.proof_at <= NEW.completed_at
        AND NEW.completed_at < NEW.expires_at))))
  OR (OLD.adopted_at IS NULL AND NEW.adopted_at IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM oauth_operations o JOIN users u ON u.id = NEW.adopted_user_id
    JOIN auth_tokens p ON p.consumed_op = u.last_op AND p.target_email = u.email
    WHERE o.id = OLD.completed_op AND o.kind = 'complete' AND o.transaction_id = OLD.id
      AND o.created_at = OLD.completed_at AND o.actor_user_id IS NULL
      AND u.created_at = NEW.adopted_at AND p.created_at > OLD.completed_at))
BEGIN
  SELECT RAISE(ABORT, 'oauth_transaction_invalid');
END;

-- 0008/0009 enforce the live session or unsealed, direct mailbox proof at
-- transition time. Require the exact transition at insertion, before its seal.
CREATE TRIGGER oauth_identity_creation BEFORE INSERT ON oauth_identities
WHEN NEW.creation_op IS NULL
  OR EXISTS (SELECT 1 FROM oauth_operations WHERE id = NEW.creation_op)
  OR EXISTS (SELECT 1 FROM oauth_identities WHERE creation_op = NEW.creation_op)
  OR (NOT EXISTS (
    SELECT 1 FROM oauth_transactions t
    WHERE t.completed_op = NEW.creation_op AND t.completed_at = NEW.linked_at
      AND t.intent = 'link' AND t.outcome = 'linked' AND t.identity_id = NEW.id
      AND t.user_id = NEW.user_id AND t.provider = NEW.provider AND t.linked_subject = NEW.provider_subject
  ) AND NOT EXISTS (
    SELECT 1 FROM oauth_transactions t
    WHERE t.adopted_op = NEW.creation_op AND t.adopted_at = NEW.linked_at
      AND t.intent = 'login' AND t.outcome = 'pending_signup'
      AND t.adopted_user_id = NEW.user_id AND t.provider = NEW.provider AND t.provider_subject = NEW.provider_subject
  ))
BEGIN
  SELECT RAISE(ABORT, 'oauth_transaction_invalid');
END;

-- Prevent sealing against a pre-existing identity, using one operation for
-- two transitions, or discarding the winning transaction before its seal.
CREATE TRIGGER oauth_identity_creation_seal BEFORE INSERT ON oauth_operations
WHEN NEW.transaction_id IS NOT NULL AND (
  EXISTS (SELECT 1 FROM oauth_transactions t WHERE t.completed_op = NEW.id
    AND (NEW.kind <> 'complete' OR (t.outcome = 'linked' AND NOT EXISTS (
      SELECT 1 FROM oauth_identities i WHERE i.id = t.identity_id AND i.creation_op = NEW.id
        AND i.provider_subject = t.linked_subject))))
  OR EXISTS (SELECT 1 FROM oauth_transactions t WHERE t.adopted_op = NEW.id
    AND (NEW.kind <> 'adopt' OR NOT EXISTS (
      SELECT 1 FROM oauth_identities i WHERE i.creation_op = NEW.id
        AND i.provider = t.provider AND i.provider_subject = t.provider_subject AND i.user_id = t.adopted_user_id))))
BEGIN
  SELECT RAISE(ABORT, 'operation_replayed');
END;

CREATE TRIGGER oauth_identity_creation_pending BEFORE DELETE ON oauth_transactions
WHEN (OLD.outcome = 'linked' AND NOT EXISTS (SELECT 1 FROM oauth_operations WHERE id = OLD.completed_op))
  OR (OLD.adopted_op IS NOT NULL AND NOT EXISTS (SELECT 1 FROM oauth_operations WHERE id = OLD.adopted_op))
BEGIN
  SELECT RAISE(ABORT, 'operation_replayed');
END;

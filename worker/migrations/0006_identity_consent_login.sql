-- Migration 0006: Phase 4D local foundations (versioned consent and passwordless login issuance).
--
-- Additive. 0001-0005 stay byte-for-byte unchanged. Local D1 only until a hosted migration is
-- separately approved. Numbered sequentially after 0005 as the 4C review requires; staff and MFA
-- tables (4H) and OAuth transactions (4E) take later numbers.
--
--   consent_documents  immutable, monotonic versions of the Terms of Service and Privacy Policy
--                      (OD-13 technical design; synthetic versions locally, no legal wording here)
--   consent_records    append-only Terms acceptance and separate Privacy acknowledgement, written
--                      only inside the guarded activation of the verified owner (R1, R9)
--   sessions_require_claim  replaced to add one reviewed proof predicate: an active customer
--                      session from a consumed, browser-bound login proof in the same batch
--
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

CREATE TABLE consent_documents (
  document TEXT NOT NULL CHECK (document IN ('terms', 'privacy')),
  -- Short opaque label such as 2026-12-14.1. The text itself lives outside D1; its digest pins it.
  version TEXT NOT NULL CHECK (typeof(version) = 'text' AND length(version) BETWEEN 1 AND 40
    AND length(CAST(version AS BLOB)) = length(version) AND version NOT GLOB '*[^-A-Za-z0-9._]*'),
  content_sha256 TEXT NOT NULL CHECK (typeof(content_sha256) = 'text' AND length(content_sha256) = 64
    AND length(CAST(content_sha256 AS BLOB)) = 64 AND content_sha256 NOT GLOB '*[^0-9a-f]*'),
  effective_at TEXT NOT NULL CHECK (typeof(effective_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', effective_at) = effective_at),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  PRIMARY KEY (document, version)
) WITHOUT ROWID;

CREATE UNIQUE INDEX ux_consent_documents_effective ON consent_documents (document, effective_at);

CREATE TABLE consent_records (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  document TEXT NOT NULL,
  version TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('accepted', 'acknowledged')),
  method TEXT NOT NULL CHECK (method IN ('signup')),
  -- The user.transition operation that activated the account in the same batch.
  operation_id TEXT NOT NULL CHECK (typeof(operation_id) = 'text' AND length(operation_id) = 36
    AND length(CAST(operation_id AS BLOB)) = 36 AND length(replace(operation_id, '-', '')) = 32
    AND replace(operation_id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  CONSTRAINT consent_records_document FOREIGN KEY (document, version)
    REFERENCES consent_documents (document, version) ON DELETE RESTRICT,
  -- Terms are accepted; the Privacy Policy is acknowledged separately, never bundled.
  CONSTRAINT consent_records_action CHECK ((document = 'terms' AND action = 'accepted')
    OR (document = 'privacy' AND action = 'acknowledged')),
  CONSTRAINT ux_consent_records_operation UNIQUE (operation_id, document)
);

CREATE INDEX idx_consent_records_user ON consent_records (user_id, document, created_at);

-- Published versions never change, disappear or move backwards in time.
CREATE TRIGGER consent_documents_insert_guard BEFORE INSERT ON consent_documents
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.effective_at, '+0 seconds') IS NOT NEW.effective_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
  OR NEW.effective_at < NEW.created_at
  OR EXISTS (SELECT 1 FROM consent_documents WHERE document = NEW.document
    AND (version = NEW.version OR effective_at >= NEW.effective_at))
BEGIN
  SELECT RAISE(ABORT, 'consent_immutable');
END;

CREATE TRIGGER consent_documents_no_update BEFORE UPDATE ON consent_documents
BEGIN
  SELECT RAISE(ABORT, 'consent_immutable');
END;

CREATE TRIGGER consent_documents_no_delete BEFORE DELETE ON consent_documents
BEGIN
  SELECT RAISE(ABORT, 'consent_immutable');
END;

-- A record is valid only for the version current at that instant, only once per document at
-- signup, and only inside the unsealed activation of a verified account (same operation, same
-- instant). A client cannot forge consent for another account or replay an older activation.
CREATE TRIGGER consent_records_bound BEFORE INSERT ON consent_records
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
  OR EXISTS (SELECT 1 FROM consent_records WHERE id = NEW.id
    OR (operation_id = NEW.operation_id AND document = NEW.document)
    OR (user_id = NEW.user_id AND document = NEW.document AND method = 'signup'))
  OR EXISTS (SELECT 1 FROM auth_operations WHERE id = NEW.operation_id)
  OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = NEW.user_id AND u.last_op = NEW.operation_id
    AND u.status = 'active' AND u.email IS NOT NULL AND u.email_verified_at IS NOT NULL
    AND u.updated_at = NEW.created_at)
  OR NEW.version IS NOT (SELECT d.version FROM consent_documents d WHERE d.document = NEW.document
    AND d.effective_at <= NEW.created_at ORDER BY d.effective_at DESC LIMIT 1)
BEGIN
  SELECT RAISE(ABORT, 'consent_invalid');
END;

CREATE TRIGGER consent_records_no_update BEFORE UPDATE ON consent_records
BEGIN
  SELECT RAISE(ABORT, 'consent_immutable');
END;

CREATE TRIGGER consent_records_no_delete BEFORE DELETE ON consent_records
BEGIN
  SELECT RAISE(ABORT, 'consent_immutable');
END;

-- Replaces the 0005 predicate (unchanged branches copied verbatim) and adds exactly one new
-- issuance path: an active customer session for the owner of a login proof that this same,
-- still unsealed operation consumed at this instant, at the owner's current security version.
DROP TRIGGER sessions_require_claim;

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
      AND NOT EXISTS (SELECT 1 FROM auth_operations WHERE id = s.revoked_op))
    AND NOT EXISTS (
    SELECT 1 FROM auth_tokens t JOIN users u ON u.id = t.user_id
    WHERE t.purpose = 'login' AND t.user_id = NEW.user_id AND t.consumed_op IS NOT NULL
      AND t.consumed_at = NEW.created_at AND NEW.proof_at = t.consumed_at AND NEW.primary_method = 'email_link'
      AND t.security_version = NEW.security_version AND u.status = 'active' AND u.email_verified_at IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM auth_operations WHERE id = t.consumed_op))))
BEGIN
  SELECT RAISE(ABORT, 'session_user_ineligible');
END;

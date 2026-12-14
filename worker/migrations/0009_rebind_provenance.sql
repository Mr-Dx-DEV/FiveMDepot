-- Phase 4E correction (independent review F1, corrections C1 and C2). Additive and forward-only:
-- 0001-0008 are unchanged. Next free number under the owner's numbering rule (no reservations).
--
-- C1  A proof issued by cross-browser recovery ("rebind") records the proof it replaced. Such a
--     proof can verify a mailbox but never adopts a pending provider identity: only a proof that
--     this browser requested itself, by entering the address, can do that. D1 enforces both the
--     marker (a reissue in the same batch must carry it) and the adoption refusal.
-- C2  Every admitted signup or login request records a keyed digest of (purpose, address) for the
--     requesting browser. Rebind needs a live record for the presenting browser. Only digests are
--     stored. Records expire with the proof lifetime and are purged afterwards.

ALTER TABLE auth_tokens ADD COLUMN rebound_from TEXT
  CHECK (rebound_from IS NULL OR (typeof(rebound_from) = 'text' AND length(rebound_from) = 36));

CREATE INDEX idx_auth_tokens_rebound ON auth_tokens (rebound_from) WHERE rebound_from IS NOT NULL;

CREATE TABLE proof_requests (
  id TEXT PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36),
  purpose TEXT NOT NULL CHECK (purpose IN ('signup', 'login')),
  binding_hash TEXT NOT NULL CHECK (length(binding_hash) = 64 AND binding_hash NOT GLOB '*[^0-9a-f]*'),
  target_digest TEXT NOT NULL CHECK (length(target_digest) = 64 AND target_digest NOT GLOB '*[^0-9a-f]*'),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  expires_at TEXT NOT NULL CHECK (typeof(expires_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', expires_at) = expires_at),
  CONSTRAINT proof_requests_window CHECK (expires_at > created_at
    AND CAST(round((julianday(expires_at) - julianday(created_at)) * 86400000) AS INTEGER) <= 1800000)
);

CREATE INDEX idx_proof_requests_lookup ON proof_requests (binding_hash, purpose, target_digest, expires_at);
CREATE INDEX idx_proof_requests_expiry ON proof_requests (expires_at);

CREATE TRIGGER proof_requests_append_only BEFORE UPDATE ON proof_requests
BEGIN
  SELECT RAISE(ABORT, 'proof_request_immutable');
END;

-- The marker never changes after issue (0004's update guard predates the column).
CREATE TRIGGER auth_tokens_rebound_final BEFORE UPDATE OF rebound_from ON auth_tokens
WHEN NEW.rebound_from IS NOT OLD.rebound_from
BEGIN
  SELECT RAISE(ABORT, 'auth_token_final');
END;

-- A marked proof replaces exactly one proof for the same owner and purpose, consumed by the same
-- in-flight (unsealed) operation at this instant from ANOTHER browser, and the presenting browser
-- holds a live request record for that purpose.
CREATE TRIGGER auth_tokens_rebound_guard BEFORE INSERT ON auth_tokens
WHEN NEW.rebound_from IS NOT NULL AND (
  NOT EXISTS (
    SELECT 1 FROM auth_tokens o
    WHERE o.id = NEW.rebound_from AND o.purpose = NEW.purpose AND o.consumed_at = NEW.created_at
      AND o.user_id IS NEW.user_id AND o.target_email IS NEW.target_email AND o.session_id IS NULL
      AND NEW.session_id IS NULL AND o.binding_hash IS NOT NULL AND o.binding_hash IS NOT NEW.binding_hash
      AND NOT EXISTS (SELECT 1 FROM auth_operations a WHERE a.id = o.consumed_op))
  OR NOT EXISTS (
    SELECT 1 FROM proof_requests r
    WHERE r.binding_hash = NEW.binding_hash AND r.purpose = NEW.purpose
      AND r.created_at <= NEW.created_at AND r.expires_at > NEW.created_at))
BEGIN
  SELECT RAISE(ABORT, 'auth_token_rebound_invalid');
END;

-- Provenance: a proof issued in the same batch that consumed another live proof for the same
-- owner and purpose is a reissue and must say so. No unmarked path can bypass C1.
CREATE TRIGGER auth_tokens_rebound_required BEFORE INSERT ON auth_tokens
WHEN NEW.rebound_from IS NULL AND EXISTS (
  SELECT 1 FROM auth_tokens o
  WHERE o.purpose = NEW.purpose AND o.consumed_at = NEW.created_at
    AND o.user_id IS NEW.user_id AND o.target_email IS NEW.target_email
    AND NOT EXISTS (SELECT 1 FROM auth_operations a WHERE a.id = o.consumed_op))
BEGIN
  SELECT RAISE(ABORT, 'auth_token_rebound_required');
END;

-- C1 adoption: in addition to 0008's oauth_tx_update_guard, the signup proof consumed at this
-- instant by the new account's operation must be a direct (never rebound) proof of this browser.
CREATE TRIGGER oauth_tx_adopt_direct_proof BEFORE UPDATE OF adopted_at ON oauth_transactions
WHEN OLD.adopted_at IS NULL AND NEW.adopted_at IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM users u JOIN auth_tokens t ON t.consumed_op = u.last_op
  WHERE u.id = NEW.adopted_user_id AND t.purpose = 'signup' AND t.binding_hash = OLD.binding_hash
    AND t.consumed_at = NEW.adopted_at AND t.rebound_from IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'oauth_transaction_invalid');
END;

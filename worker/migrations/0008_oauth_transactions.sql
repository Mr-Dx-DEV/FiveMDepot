-- Migration 0008: Phase 4E local OAuth foundations (Google OIDC and Discord OAuth 2.0).
--
-- Additive. 0001-0007 stay byte-for-byte unchanged. Local D1 only until a hosted migration is
-- separately approved. Staff, MFA and bootstrap (4H) take 0009 or later.
--
--   oauth_operations    seal ledger for OAuth completions and pending-identity adoption. A row is
--                       written last in the same guarded batch; until then the transition is
--                       "in flight" and the session and adoption predicates below can see it.
--   oauth_transactions  one browser-, provider-, intent-, callback- and (for linking) session-bound
--                       authorization round trip. Stores only the SHA-256 of the state, the browser
--                       binding digest and an AES-256-GCM sealed blob holding the PKCE verifier and
--                       the OIDC nonce (cleared when the callback claims the row). No provider
--                       tokens, codes or raw state are ever stored.
--   sessions_require_claim  replaced to add exactly one issuance path: an active customer session
--                       for the owner of an existing provider identity, granted by an OAuth login
--                       transaction that this same, still unsealed operation completed now.
--
-- Pending signup: an unknown provider subject is held on its completed transaction, bound to the
-- initiating browser for a short time. Only a signup mailbox proof consumed by that same browser
-- in the same batch may adopt it (R1). A matching email address never links anything.
--
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

CREATE TABLE oauth_operations (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  kind TEXT NOT NULL CHECK (kind IN ('complete', 'adopt')),
  -- From a subquery that finds only the row this exact operation changed. NULL aborts the batch.
  transaction_id TEXT NOT NULL CHECK (typeof(transaction_id) = 'text' AND length(transaction_id) = 36),
  actor_user_id TEXT CHECK (actor_user_id IS NULL OR (typeof(actor_user_id) = 'text' AND length(actor_user_id) = 36)),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at)
);

CREATE INDEX idx_oauth_operations_created ON oauth_operations (created_at);

CREATE TABLE oauth_transactions (
  id TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36 AND length(CAST(id AS BLOB)) = 36
    AND length(replace(id, '-', '')) = 32 AND replace(id, '-', '') NOT GLOB '*[^0-9a-f]*'),
  -- SHA-256 of the 256-bit random state. The raw state only travels through the provider.
  state_hash TEXT NOT NULL CHECK (typeof(state_hash) = 'text' AND length(state_hash) = 64
    AND length(CAST(state_hash AS BLOB)) = 64 AND state_hash NOT GLOB '*[^0-9a-f]*'),
  provider TEXT NOT NULL CHECK (provider IN ('google', 'discord')),
  intent TEXT NOT NULL CHECK (intent IN ('login', 'link')),
  -- SHA-256 of the initiating browser's __Host-fd_bind token.
  binding_hash TEXT NOT NULL CHECK (typeof(binding_hash) = 'text' AND length(binding_hash) = 64
    AND length(CAST(binding_hash AS BLOB)) = 64 AND binding_hash NOT GLOB '*[^0-9a-f]*'),
  user_id TEXT,
  session_id TEXT,
  -- Exact configured callback of this provider (no query, fragment or wildcard).
  redirect_uri TEXT NOT NULL CHECK (typeof(redirect_uri) = 'text' AND length(redirect_uri) <= 200
    AND length(CAST(redirect_uri AS BLOB)) = length(redirect_uri)
    AND (redirect_uri GLOB 'https://[a-z0-9]*' OR redirect_uri GLOB 'http://localhost:8787/*')
    AND substr(redirect_uri, -length('/auth/' || provider || '/callback')) = '/auth/' || provider || '/callback'
    AND redirect_uri NOT GLOB '*[?#@\\ ]*'),
  -- Validated internal path (domain/safe-redirect.ts), re-checked here as a coarse backstop.
  return_to TEXT NOT NULL CHECK (typeof(return_to) = 'text' AND length(return_to) BETWEEN 1 AND 512
    AND substr(return_to, 1, 1) = '/' AND substr(return_to, 2, 1) NOT IN ('/', '\')
    AND return_to NOT GLOB ('*[\' || char(1) || '-' || char(32) || char(127) || ']*')),
  -- base64url(iv || AES-256-GCM ciphertext) of the PKCE verifier and nonce. NULL once claimed.
  sealed TEXT CHECK (sealed IS NULL OR (typeof(sealed) = 'text' AND length(sealed) BETWEEN 40 AND 400
    AND sealed NOT GLOB '*[^A-Za-z0-9_-]*')),
  created_at TEXT NOT NULL CHECK (typeof(created_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at),
  expires_at TEXT NOT NULL CHECK (typeof(expires_at) = 'text' AND strftime('%Y-%m-%dT%H:%M:%fZ', expires_at) = expires_at),
  -- Single-use claim before the code exchange (compare-and-set by the callback).
  claimed_at TEXT CHECK (claimed_at IS NULL OR (typeof(claimed_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', claimed_at) = claimed_at)),
  claim_op TEXT CHECK (claim_op IS NULL OR (typeof(claim_op) = 'text' AND length(claim_op) = 36
    AND length(replace(claim_op, '-', '')) = 32 AND replace(claim_op, '-', '') NOT GLOB '*[^0-9a-f]*')),
  -- Terminal outcome, written once in a guarded batch and sealed by oauth_operations.
  completed_at TEXT CHECK (completed_at IS NULL OR (typeof(completed_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', completed_at) = completed_at)),
  completed_op TEXT REFERENCES oauth_operations (id) DEFERRABLE INITIALLY DEFERRED
    CHECK (completed_op IS NULL OR (typeof(completed_op) = 'text' AND length(completed_op) = 36)),
  outcome TEXT CHECK (outcome IS NULL OR outcome IN ('signed_in', 'linked', 'pending_signup', 'rejected', 'failed')),
  identity_id TEXT REFERENCES oauth_identities (id) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED,
  -- Only for pending_signup: the unknown subject awaiting mailbox proof in this browser.
  provider_subject TEXT CHECK (provider_subject IS NULL OR (typeof(provider_subject) = 'text'
    AND length(provider_subject) BETWEEN 1 AND 255 AND length(CAST(provider_subject AS BLOB)) = length(provider_subject)
    AND provider_subject NOT GLOB ('*[' || char(1) || '-' || char(32) || char(127) || ']*'))),
  pending_expires_at TEXT CHECK (pending_expires_at IS NULL OR (typeof(pending_expires_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', pending_expires_at) = pending_expires_at)),
  adopted_at TEXT CHECK (adopted_at IS NULL OR (typeof(adopted_at) = 'text'
    AND strftime('%Y-%m-%dT%H:%M:%fZ', adopted_at) = adopted_at)),
  adopted_op TEXT REFERENCES oauth_operations (id) DEFERRABLE INITIALLY DEFERRED
    CHECK (adopted_op IS NULL OR (typeof(adopted_op) = 'text' AND length(adopted_op) = 36)),
  adopted_user_id TEXT REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT ux_oauth_transactions_state UNIQUE (state_hash),
  FOREIGN KEY (session_id, user_id) REFERENCES sessions (id, user_id) ON DELETE CASCADE,
  CONSTRAINT oauth_tx_window CHECK (created_at < expires_at
    AND CAST(round((julianday(expires_at) - julianday(created_at)) * 86400000) AS INTEGER) <= 600000),
  CONSTRAINT oauth_tx_intent CHECK ((intent = 'login' AND user_id IS NULL AND session_id IS NULL)
    OR (intent = 'link' AND user_id IS NOT NULL AND session_id IS NOT NULL)),
  CONSTRAINT oauth_tx_claim CHECK ((claimed_at IS NULL) = (claim_op IS NULL) AND (claimed_at IS NULL) = (sealed IS NOT NULL)),
  CONSTRAINT oauth_tx_completion CHECK ((completed_at IS NULL) = (completed_op IS NULL)
    AND (completed_at IS NULL) = (outcome IS NULL) AND (completed_at IS NULL OR claimed_at IS NOT NULL)),
  CONSTRAINT oauth_tx_pending CHECK (((outcome IS 'pending_signup') = (provider_subject IS NOT NULL))
    AND ((outcome IS 'pending_signup') = (pending_expires_at IS NOT NULL))
    AND (outcome IS 'pending_signup' OR adopted_at IS NULL)
    AND (provider <> 'discord' OR provider_subject IS NULL
      OR (length(provider_subject) <= 20 AND provider_subject NOT GLOB '*[^0-9]*' AND provider_subject NOT LIKE '0%'))),
  CONSTRAINT oauth_tx_adoption CHECK ((adopted_at IS NULL) = (adopted_op IS NULL) AND (adopted_at IS NULL) = (adopted_user_id IS NULL)),
  CONSTRAINT oauth_tx_outcome_intent CHECK (outcome IS NULL OR outcome IN ('rejected', 'failed')
    OR (outcome IN ('signed_in', 'pending_signup') AND intent = 'login') OR (outcome = 'linked' AND intent = 'link'))
);

CREATE INDEX idx_oauth_tx_expiry ON oauth_transactions (expires_at);
CREATE INDEX idx_oauth_tx_binding ON oauth_transactions (binding_hash, claimed_at);
CREATE INDEX idx_oauth_tx_session ON oauth_transactions (session_id, user_id) WHERE session_id IS NOT NULL;
CREATE INDEX idx_oauth_tx_identity ON oauth_transactions (identity_id) WHERE identity_id IS NOT NULL;
CREATE INDEX idx_oauth_tx_adopted_user ON oauth_transactions (adopted_user_id) WHERE adopted_user_id IS NOT NULL;
CREATE UNIQUE INDEX ux_oauth_tx_claim_op ON oauth_transactions (claim_op) WHERE claim_op IS NOT NULL;
CREATE UNIQUE INDEX ux_oauth_tx_completed_op ON oauth_transactions (completed_op) WHERE completed_op IS NOT NULL;
CREATE UNIQUE INDEX ux_oauth_tx_adopted_op ON oauth_transactions (adopted_op) WHERE adopted_op IS NOT NULL;
CREATE INDEX idx_oauth_tx_pending ON oauth_transactions (binding_hash, pending_expires_at)
  WHERE outcome = 'pending_signup' AND adopted_at IS NULL;
CREATE INDEX idx_oauth_tx_completed ON oauth_transactions (completed_at) WHERE completed_at IS NOT NULL;

-- ---------------------------------------------------------------------------------------------
-- Insert: a fresh, unclaimed, live-bound round trip. Linking needs a live full customer session of
-- the same account whose primary proof is at most 10 minutes old (fresh authentication, R5).
-- ---------------------------------------------------------------------------------------------

CREATE TRIGGER oauth_tx_insert_guard BEFORE INSERT ON oauth_transactions
WHEN NEW.claimed_at IS NOT NULL OR NEW.completed_at IS NOT NULL OR NEW.sealed IS NULL
  OR NEW.provider_subject IS NOT NULL OR NEW.identity_id IS NOT NULL OR NEW.adopted_at IS NOT NULL
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.expires_at, '+0 seconds') IS NOT NEW.expires_at
  OR EXISTS (SELECT 1 FROM oauth_transactions WHERE id = NEW.id OR state_hash = NEW.state_hash)
  OR (NEW.intent = 'link' AND NOT EXISTS (
    SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.id = NEW.session_id AND s.user_id = NEW.user_id AND s.kind = 'customer' AND s.state = 'active'
      AND s.revoked_at IS NULL AND s.created_at <= NEW.created_at AND s.idle_expires_at > NEW.created_at
      AND s.absolute_expires_at > NEW.created_at AND s.security_version = u.security_version
      AND u.status = 'active' AND u.email_verified_at IS NOT NULL
      AND s.proof_at >= strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '-600 seconds')))
BEGIN
  SELECT RAISE(ABORT, 'oauth_transaction_invalid');
END;

-- ---------------------------------------------------------------------------------------------
-- Update: the binding columns never change. Claim once inside the lifetime, clearing the sealed
-- secrets. Complete once, within two minutes of the claim, with outcome-specific preconditions.
-- Adopt once, only with a signup proof consumed now by the same browser (R1).
-- ---------------------------------------------------------------------------------------------

CREATE TRIGGER oauth_tx_update_guard BEFORE UPDATE ON oauth_transactions
WHEN NEW.id IS NOT OLD.id OR NEW.state_hash IS NOT OLD.state_hash OR NEW.provider IS NOT OLD.provider
  OR NEW.intent IS NOT OLD.intent OR NEW.binding_hash IS NOT OLD.binding_hash OR NEW.user_id IS NOT OLD.user_id
  OR NEW.session_id IS NOT OLD.session_id OR NEW.redirect_uri IS NOT OLD.redirect_uri
  OR NEW.return_to IS NOT OLD.return_to OR NEW.created_at IS NOT OLD.created_at OR NEW.expires_at IS NOT OLD.expires_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.claimed_at, '+0 seconds') IS NOT NEW.claimed_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.completed_at, '+0 seconds') IS NOT NEW.completed_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.pending_expires_at, '+0 seconds') IS NOT NEW.pending_expires_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.adopted_at, '+0 seconds') IS NOT NEW.adopted_at
  -- Claim: once, inside the window.
  OR (OLD.claimed_at IS NOT NULL AND (NEW.claimed_at IS NOT OLD.claimed_at OR NEW.claim_op IS NOT OLD.claim_op))
  OR (OLD.claimed_at IS NULL AND NEW.claimed_at IS NOT NULL
    AND (NEW.claimed_at < OLD.created_at OR NEW.claimed_at >= OLD.expires_at OR NEW.completed_at IS NOT NULL))
  -- Completion: once, after the claim, bounded exchange time.
  OR (OLD.completed_at IS NOT NULL AND (NEW.completed_at IS NOT OLD.completed_at OR NEW.completed_op IS NOT OLD.completed_op
    OR NEW.outcome IS NOT OLD.outcome OR (NEW.identity_id IS NOT OLD.identity_id AND NEW.identity_id IS NOT NULL)
    OR NEW.provider_subject IS NOT OLD.provider_subject OR NEW.pending_expires_at IS NOT OLD.pending_expires_at))
  OR (OLD.completed_at IS NULL AND (NEW.identity_id IS NOT NULL OR NEW.provider_subject IS NOT NULL) AND NEW.completed_at IS NULL)
  OR (OLD.completed_at IS NULL AND NEW.completed_at IS NOT NULL AND (OLD.claimed_at IS NULL
    OR NEW.completed_at < OLD.claimed_at
    OR CAST(round((julianday(NEW.completed_at) - julianday(OLD.claimed_at)) * 86400000) AS INTEGER) > 120000
    OR EXISTS (SELECT 1 FROM oauth_operations WHERE id = NEW.completed_op)
    OR (NEW.outcome IN ('signed_in', 'linked') AND NEW.identity_id IS NULL)
    OR (NEW.outcome NOT IN ('signed_in', 'linked') AND NEW.identity_id IS NOT NULL)
    OR (NEW.outcome = 'signed_in' AND NOT EXISTS (SELECT 1 FROM oauth_identities i
      WHERE i.id = NEW.identity_id AND i.provider = OLD.provider))
    OR (NEW.outcome = 'pending_signup' AND (
      NEW.pending_expires_at <= NEW.completed_at
      OR CAST(round((julianday(NEW.pending_expires_at) - julianday(NEW.completed_at)) * 86400000) AS INTEGER) > 1800000
      OR EXISTS (SELECT 1 FROM oauth_identities i WHERE i.provider = OLD.provider AND i.provider_subject = NEW.provider_subject)))
    OR (NEW.outcome = 'linked' AND NOT EXISTS (
      SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = OLD.session_id AND s.user_id = OLD.user_id AND s.kind = 'customer' AND s.state = 'active'
        AND s.revoked_at IS NULL AND s.idle_expires_at > NEW.completed_at AND s.absolute_expires_at > NEW.completed_at
        AND s.security_version = u.security_version AND u.status = 'active' AND u.email_verified_at IS NOT NULL
        AND s.proof_at >= strftime('%Y-%m-%dT%H:%M:%fZ', NEW.completed_at, '-600 seconds')))))
  -- Adoption: once, live, same browser as an in-flight signup proof consumed at this instant.
  OR (OLD.adopted_at IS NOT NULL AND (NEW.adopted_at IS NOT OLD.adopted_at OR NEW.adopted_op IS NOT OLD.adopted_op
    OR NEW.adopted_user_id IS NOT OLD.adopted_user_id))
  OR (OLD.adopted_at IS NULL AND NEW.adopted_at IS NOT NULL AND (OLD.outcome IS NOT 'pending_signup'
    OR NEW.adopted_at >= OLD.pending_expires_at OR NEW.adopted_at < OLD.completed_at
    OR EXISTS (SELECT 1 FROM oauth_operations WHERE id = NEW.adopted_op)
    OR NOT EXISTS (
      SELECT 1 FROM users u JOIN auth_tokens t ON t.consumed_op = u.last_op
      WHERE u.id = NEW.adopted_user_id AND u.status = 'onboarding' AND u.email_verified_at = NEW.adopted_at
        AND t.purpose = 'signup' AND t.binding_hash = OLD.binding_hash AND t.consumed_at = NEW.adopted_at
        AND NOT EXISTS (SELECT 1 FROM auth_operations WHERE id = t.consumed_op))))
BEGIN
  SELECT RAISE(ABORT, 'oauth_transaction_invalid');
END;

-- ---------------------------------------------------------------------------------------------
-- Seal ledger: append-only, bound to the exact row and instant this operation changed.
-- ---------------------------------------------------------------------------------------------

-- A NULL transaction (lost claim) skips this trigger so the NOT NULL anchor reports 'lost'.
CREATE TRIGGER oauth_operations_guard BEFORE INSERT ON oauth_operations
WHEN NEW.transaction_id IS NOT NULL AND (
  strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
  OR EXISTS (SELECT 1 FROM oauth_operations WHERE id = NEW.id)
  OR (NEW.kind = 'complete' AND NOT EXISTS (
    SELECT 1 FROM oauth_transactions t WHERE t.id = NEW.transaction_id AND t.completed_op = NEW.id
      AND t.completed_at = NEW.created_at
      AND (t.outcome <> 'linked' OR EXISTS (SELECT 1 FROM oauth_identities i WHERE i.id = t.identity_id
        AND i.user_id = t.user_id AND i.provider = t.provider AND i.linked_at = t.completed_at))
      AND (t.outcome NOT IN ('signed_in', 'linked') OR NEW.actor_user_id IS (SELECT user_id FROM oauth_identities WHERE id = t.identity_id))))
  OR (NEW.kind = 'adopt' AND NOT EXISTS (
    SELECT 1 FROM oauth_transactions t JOIN oauth_identities i
      ON i.provider = t.provider AND i.provider_subject = t.provider_subject AND i.user_id = t.adopted_user_id
    WHERE t.id = NEW.transaction_id AND t.adopted_op = NEW.id AND t.adopted_at = NEW.created_at
      AND i.linked_at = t.adopted_at AND NEW.actor_user_id IS t.adopted_user_id)))
BEGIN
  SELECT RAISE(ABORT, 'operation_replayed');
END;

CREATE TRIGGER oauth_operations_append_only BEFORE UPDATE ON oauth_operations
BEGIN
  SELECT RAISE(ABORT, 'append_only');
END;

-- ---------------------------------------------------------------------------------------------
-- Session issuance. Replaces the 0006 predicate (its branches copied verbatim) and adds one path:
-- an active customer session for the active, verified owner of the identity that an OAuth login
-- transaction resolved, completed by this same unsealed operation at this instant, with the
-- provider as primary method and the owner's current security version.
-- ---------------------------------------------------------------------------------------------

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
      AND NOT EXISTS (SELECT 1 FROM auth_operations WHERE id = t.consumed_op))
    AND NOT EXISTS (
    SELECT 1 FROM oauth_transactions t JOIN oauth_identities i ON i.id = t.identity_id JOIN users u ON u.id = i.user_id
    WHERE t.outcome = 'signed_in' AND t.intent = 'login' AND t.completed_op IS NOT NULL
      AND t.completed_at = NEW.created_at AND NEW.proof_at = t.completed_at
      AND i.provider = t.provider AND NEW.primary_method = t.provider AND i.user_id = NEW.user_id
      AND u.status = 'active' AND u.email_verified_at IS NOT NULL AND u.security_version = NEW.security_version
      AND NOT EXISTS (SELECT 1 FROM oauth_operations WHERE id = t.completed_op))))
BEGIN
  SELECT RAISE(ABORT, 'session_user_ineligible');
END;

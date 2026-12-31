-- Migration 0022: staff commerce confirmations, reconciliation bookkeeping and delivery foundations
-- (Phase 5 corrections C-5 and C-6, Phase 6 foundations).
--
-- Additive. 0001-0021 stay byte-for-byte unchanged. One trigger is replaced: staff_context_session
-- is the 0018 text with the commerce actions added to its closed list, nothing else.
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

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
         AND NEW.action IN ('invite','grant','remove','suspend','ban','restore','hold','release','codes','register','drop-key',
           'order.status','order.attribute','order.reconcile','refund.decide','entitlement.grant','entitlement.revoke','package.map',
           'package.sync','rights.verify','product.status','file.publish','file.withdraw','issue.resolve'))))))))
BEGIN
  SELECT RAISE(ABORT,'staff_proof');
END;

-- One passkey proof for one commerce change. The staff session endpoint writes it after it has
-- verified the assertion. The commerce batch uses it up, so a change that fails leaves it unused.
CREATE TABLE staff_confirmations (
  operation  TEXT NOT NULL PRIMARY KEY REFERENCES activity_log (id),
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  actor      TEXT NOT NULL CHECK (length(actor) = 36),
  action     TEXT NOT NULL CHECK (action IN ('order.status','order.attribute','order.reconcile','refund.decide','entitlement.grant','entitlement.revoke','package.map',
   'package.sync','rights.verify','product.status','file.publish','file.withdraw','issue.resolve')),
  target     TEXT NOT NULL CHECK (length(target) BETWEEN 1 AND 200),
  issued_at  TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', issued_at) = issued_at),
  expires_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', expires_at) = expires_at AND expires_at > issued_at
    AND round((julianday(expires_at) - julianday(issued_at)) * 86400000) <= 300000),
  used_at    TEXT CHECK (used_at IS NULL OR (used_at >= issued_at AND used_at < expires_at))
) STRICT;
CREATE INDEX idx_staff_confirmations_open ON staff_confirmations (session_id, action, target) WHERE used_at IS NULL;

CREATE TRIGGER staff_confirmation_insert BEFORE INSERT ON staff_confirmations
WHEN NEW.used_at IS NOT NULL OR EXISTS (SELECT 1 FROM staff_confirmations WHERE operation = NEW.operation)
  OR NOT EXISTS (SELECT 1 FROM staff_context c JOIN staff_proofs p ON p.operation = c.operation
    WHERE c.operation = NEW.operation AND c.parent = NEW.session_id AND c.actor = NEW.actor
      AND c.action = NEW.action AND c.target = NEW.target AND c.at_time = NEW.issued_at)
BEGIN
  SELECT RAISE(ABORT, 'staff_confirmation');
END;

-- Used once, by a staff session that is still live, from an account that is still an owner.
CREATE TRIGGER staff_confirmation_use BEFORE UPDATE ON staff_confirmations
WHEN OLD.used_at IS NOT NULL OR NEW.used_at IS NULL
  OR NEW.operation IS NOT OLD.operation OR NEW.session_id IS NOT OLD.session_id OR NEW.actor IS NOT OLD.actor
  OR NEW.action IS NOT OLD.action OR NEW.target IS NOT OLD.target OR NEW.issued_at IS NOT OLD.issued_at
  OR NEW.expires_at IS NOT OLD.expires_at
  OR NOT EXISTS (SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id JOIN staff_owners o ON o.user_id = u.id
    WHERE s.id = NEW.session_id AND s.user_id = NEW.actor AND s.kind = 'staff' AND s.state = 'active'
      AND s.mfa_verified_at IS NOT NULL AND s.revoked_at IS NULL AND s.security_version = u.security_version
      AND s.idle_expires_at > NEW.used_at AND s.absolute_expires_at > NEW.used_at)
BEGIN
  SELECT RAISE(ABORT, 'staff_confirmation');
END;

CREATE TRIGGER staff_confirmation_complete BEFORE DELETE ON staff_context
WHEN OLD.action IN ('order.status','order.attribute','order.reconcile','refund.decide','entitlement.grant','entitlement.revoke','package.map',
   'package.sync','rights.verify','product.status','file.publish','file.withdraw','issue.resolve')
  AND (EXISTS (SELECT 1 FROM staff_challenges WHERE session_id = OLD.parent)
    OR NOT EXISTS (SELECT 1 FROM staff_confirmations WHERE operation = OLD.operation AND used_at IS NULL))
BEGIN
  SELECT RAISE(ABORT, 'staff_incomplete');
END;

-- Who closed an issue, when and why. A closed issue stays closed.
ALTER TABLE commerce_issues ADD COLUMN resolved_by TEXT REFERENCES users (id);
ALTER TABLE commerce_issues ADD COLUMN resolved_at TEXT CHECK (resolved_at IS NULL OR resolved_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z');
ALTER TABLE commerce_issues ADD COLUMN resolution TEXT CHECK (resolution IS NULL OR length(resolution) BETWEEN 10 AND 1000);
CREATE TRIGGER commerce_issue_closed BEFORE UPDATE ON commerce_issues WHEN OLD.status = 'resolved'
BEGIN
  SELECT RAISE(ABORT, 'commerce_issue_closed');
END;

-- When the scheduled job last asked Tebex about an order or a checkout. No provider data is kept.
CREATE TABLE commerce_checks (
  kind       TEXT NOT NULL CHECK (kind IN ('order', 'checkout', 'packages')),
  ref        TEXT NOT NULL CHECK (length(ref) BETWEEN 1 AND 64),
  checked_at TEXT NOT NULL CHECK (checked_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  result     TEXT NOT NULL CHECK (length(result) BETWEEN 1 AND 40),
  PRIMARY KEY (kind, ref)
) STRICT, WITHOUT ROWID;

-- The recorded licence of a product and how it reaches the buyer (AGENTS.md 2.8). `reference` points
-- to the evidence the owner keeps. 'tebex': delivered by Tebex and Cfx.re, this site holds no file.
CREATE TABLE product_rights (
  product_id  TEXT NOT NULL PRIMARY KEY REFERENCES products (id) ON DELETE RESTRICT,
  basis       TEXT NOT NULL CHECK (basis IN ('own_work', 'commissioned', 'licensed')),
  reference   TEXT NOT NULL CHECK (length(trim(reference)) BETWEEN 5 AND 500),
  delivery    TEXT NOT NULL CHECK (delivery IN ('tebex', 'site_file')),
  verified_by TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  verified_at TEXT NOT NULL CHECK (verified_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;

-- Private files (R2). The object key is never shown to anyone outside the staff pages.
CREATE TABLE product_files (
  id           TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  product_id   TEXT NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  version      TEXT NOT NULL CHECK (length(trim(version)) BETWEEN 1 AND 50),
  file_name    TEXT NOT NULL CHECK (length(file_name) BETWEEN 1 AND 120 AND file_name NOT GLOB '*[^A-Za-z0-9._-]*' AND file_name NOT GLOB '.*'),
  object_key   TEXT NOT NULL UNIQUE CHECK (length(object_key) BETWEEN 1 AND 300),
  size_bytes   INTEGER NOT NULL CHECK (size_bytes > 0),
  sha256       TEXT NOT NULL CHECK (length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
  status       TEXT NOT NULL CHECK (status IN ('active', 'withdrawn')),
  published_by TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  published_at TEXT NOT NULL CHECK (published_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  withdrawn_at TEXT CHECK (withdrawn_at IS NULL OR withdrawn_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  CHECK ((status = 'withdrawn') = (withdrawn_at IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX idx_product_files_active ON product_files (product_id) WHERE status = 'active';

CREATE TRIGGER product_files_rights BEFORE INSERT ON product_files
WHEN NOT EXISTS (SELECT 1 FROM product_rights r JOIN products p ON p.id = r.product_id
  WHERE r.product_id = NEW.product_id AND r.delivery = 'site_file' AND p.rights_status = 'verified')
BEGIN
  SELECT RAISE(ABORT, 'product_rights_required');
END;
CREATE TRIGGER product_files_fixed BEFORE UPDATE ON product_files
WHEN OLD.status = 'withdrawn' OR NEW.status IS NOT 'withdrawn' OR NEW.id IS NOT OLD.id OR NEW.product_id IS NOT OLD.product_id
  OR NEW.version IS NOT OLD.version OR NEW.file_name IS NOT OLD.file_name OR NEW.object_key IS NOT OLD.object_key
  OR NEW.size_bytes IS NOT OLD.size_bytes OR NEW.sha256 IS NOT OLD.sha256
BEGIN
  SELECT RAISE(ABORT, 'product_file_fixed');
END;

-- One row per download link: permission, single use and audit record in one place. Only the hash of
-- the link's secret is stored.
CREATE TABLE downloads (
  id             TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  token_hash     TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  user_id        TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  entitlement_id TEXT NOT NULL REFERENCES entitlements (id) ON DELETE RESTRICT,
  file_id        TEXT NOT NULL REFERENCES product_files (id) ON DELETE RESTRICT,
  issued_at      TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', issued_at) = issued_at),
  expires_at     TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', expires_at) = expires_at AND expires_at > issued_at
    AND round((julianday(expires_at) - julianday(issued_at)) * 86400000) <= 300000),
  used_at        TEXT CHECK (used_at IS NULL OR (used_at >= issued_at AND used_at < expires_at))
) STRICT;
CREATE INDEX idx_downloads_user ON downloads (user_id, issued_at);

-- Whether this account may have this file now. Checked when a link is made and again when it is used.
CREATE VIEW deliverable AS
  SELECT e.id AS entitlement_id, e.user_id, f.id AS file_id, e.product_id
  FROM entitlements e
  JOIN users u ON u.id = e.user_id AND u.status = 'active'
  JOIN products p ON p.id = e.product_id AND p.rights_status = 'verified'
  JOIN product_rights r ON r.product_id = p.id AND r.delivery = 'site_file'
  JOIN product_files f ON f.product_id = p.id AND f.status = 'active'
  WHERE e.status = 'active'
    AND (e.order_line_id IS NULL OR EXISTS (SELECT 1 FROM order_lines l JOIN orders o ON o.id = l.order_id
      WHERE l.id = e.order_line_id AND o.status = 'paid' AND o.user_id = e.user_id));

CREATE TRIGGER downloads_issue BEFORE INSERT ON downloads
WHEN NEW.used_at IS NOT NULL OR NOT EXISTS (SELECT 1 FROM deliverable d
  WHERE d.entitlement_id = NEW.entitlement_id AND d.user_id = NEW.user_id AND d.file_id = NEW.file_id)
BEGIN
  SELECT RAISE(ABORT, 'download_refused');
END;
CREATE TRIGGER downloads_use BEFORE UPDATE ON downloads
WHEN OLD.used_at IS NOT NULL OR NEW.used_at IS NULL OR NEW.id IS NOT OLD.id OR NEW.token_hash IS NOT OLD.token_hash
  OR NEW.user_id IS NOT OLD.user_id OR NEW.entitlement_id IS NOT OLD.entitlement_id OR NEW.file_id IS NOT OLD.file_id
  OR NEW.issued_at IS NOT OLD.issued_at OR NEW.expires_at IS NOT OLD.expires_at
  OR NOT EXISTS (SELECT 1 FROM deliverable d
    WHERE d.entitlement_id = NEW.entitlement_id AND d.user_id = NEW.user_id AND d.file_id = NEW.file_id)
BEGIN
  SELECT RAISE(ABORT, 'download_refused');
END;
CREATE TRIGGER downloads_keep BEFORE DELETE ON downloads
BEGIN
  SELECT RAISE(ABORT, 'download_record');
END;

-- Migration number: 0031 — the published text of the Terms, the Privacy Policy, the Refund Policy and the
-- contact page. Adds one table. Changes no row and no other table.
--
-- 0006 keeps only the fingerprint of the Terms and the Privacy Policy. The text people read has to be the text
-- they agree to, so it stands here with the same version and fingerprint. The Worker compares the text with
-- its fingerprint on every read. Without all four texts there is no checkout, and without the first two no
-- new account. Only the owner's tool adds a text, with the reference of the approval
-- (scripts/owner-provision.mjs). This file holds no legal wording.
--
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

CREATE TABLE legal_texts (
  document TEXT NOT NULL CHECK (document IN ('terms', 'privacy', 'refunds', 'contact')),
  version TEXT NOT NULL CHECK (length(version) BETWEEN 1 AND 40 AND version NOT GLOB '*[^-A-Za-z0-9._]*'),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 200000),
  content_sha256 TEXT NOT NULL CHECK (length(content_sha256) = 64 AND content_sha256 NOT GLOB '*[^0-9a-f]*'),
  -- Who approved this wording, and when. A sample for local tests says so and counts in development only.
  approval TEXT NOT NULL CHECK (length(trim(approval)) BETWEEN 5 AND 200),
  synthetic INTEGER NOT NULL DEFAULT 0 CHECK (synthetic IN (0, 1)),
  effective_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', effective_at) IS effective_at),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) IS created_at),
  PRIMARY KEY (document, version)
) STRICT, WITHOUT ROWID;

-- Like the versions in 0006: a text never changes, disappears or takes effect before an older one.
CREATE TRIGGER legal_texts_insert_guard BEFORE INSERT ON legal_texts
WHEN NEW.effective_at < NEW.created_at
  OR EXISTS (SELECT 1 FROM legal_texts t WHERE t.document = NEW.document AND (t.version = NEW.version OR t.effective_at >= NEW.effective_at))
  OR (NEW.document IN ('terms', 'privacy') AND NOT EXISTS (SELECT 1 FROM consent_documents d WHERE d.document = NEW.document
    AND d.version = NEW.version AND d.content_sha256 = NEW.content_sha256 AND d.effective_at = NEW.effective_at))
BEGIN
  SELECT RAISE(ABORT, 'legal_text_immutable');
END;
CREATE TRIGGER legal_texts_no_update BEFORE UPDATE ON legal_texts
BEGIN
  SELECT RAISE(ABORT, 'legal_text_immutable');
END;
CREATE TRIGGER legal_texts_no_delete BEFORE DELETE ON legal_texts
BEGIN
  SELECT RAISE(ABORT, 'legal_text_immutable');
END;

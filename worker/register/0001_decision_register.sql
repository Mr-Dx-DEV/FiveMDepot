-- Decision register, migration 0001: a separate database (binding REGISTER), never restored together with
-- the main one.
--
-- It records what no one else can prove: checkouts, requests and decisions of this site. IDs, outcomes and
-- times only. No name, address, email, token or free text. Entries are numbered without gaps and never change.
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

CREATE TABLE entries (
  seq          INTEGER NOT NULL PRIMARY KEY CHECK (seq > 0),
  -- An operation has one 'intent' before the change and at most one outcome after it.
  operation    TEXT NOT NULL CHECK (length(operation) = 36),
  phase        TEXT NOT NULL CHECK (phase IN ('intent', 'committed', 'cancelled')),
  store        TEXT NOT NULL CHECK (length(store) BETWEEN 3 AND 200),
  epoch        TEXT NOT NULL CHECK (length(epoch) BETWEEN 1 AND 64),
  action       TEXT NOT NULL CHECK (length(action) BETWEEN 3 AND 60),
  refs         TEXT NOT NULL CHECK (json_valid(refs) AND json_type(refs) = 'object' AND length(refs) <= 4000),
  actor        TEXT CHECK (actor IS NULL OR length(actor) = 36),
  -- The evidence version a decision was made on.
  evidence     TEXT CHECK (evidence IS NULL OR length(evidence) <= 80),
  effective_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', effective_at) = effective_at),
  recorded_at  TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', recorded_at) = recorded_at)
) STRICT;
CREATE UNIQUE INDEX idx_entries_intent ON entries (operation) WHERE phase = 'intent';
CREATE UNIQUE INDEX idx_entries_outcome ON entries (operation) WHERE phase <> 'intent';

CREATE TRIGGER entries_order BEFORE INSERT ON entries
WHEN NEW.seq IS NOT (SELECT COALESCE(MAX(seq), 0) + 1 FROM entries)
  OR (NEW.phase <> 'intent' AND NOT EXISTS (SELECT 1 FROM entries i WHERE i.operation = NEW.operation AND i.phase = 'intent'
    AND i.store = NEW.store AND i.epoch = NEW.epoch AND i.action = NEW.action AND i.refs = NEW.refs))
BEGIN
  SELECT RAISE(ABORT, 'register_order');
END;
CREATE TRIGGER entries_fixed BEFORE UPDATE ON entries BEGIN SELECT RAISE(ABORT, 'register_fixed'); END;
CREATE TRIGGER entries_keep BEFORE DELETE ON entries BEGIN SELECT RAISE(ABORT, 'register_fixed'); END;

-- The copies the owner keeps outside this account. `fingerprint` covers the entries 1 to through_seq.
CREATE TABLE copies (
  through_seq  INTEGER NOT NULL CHECK (through_seq > 0),
  fingerprint  TEXT NOT NULL CHECK (length(fingerprint) = 64 AND fingerprint NOT GLOB '*[^0-9a-f]*'),
  holder       TEXT NOT NULL CHECK (length(trim(holder)) BETWEEN 3 AND 100),
  confirmed_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', confirmed_at) = confirmed_at),
  PRIMARY KEY (through_seq, holder)
) STRICT;
CREATE TRIGGER copies_real BEFORE INSERT ON copies WHEN NOT EXISTS (SELECT 1 FROM entries WHERE seq = NEW.through_seq)
BEGIN
  SELECT RAISE(ABORT, 'register_order');
END;
CREATE TRIGGER copies_fixed BEFORE UPDATE ON copies BEGIN SELECT RAISE(ABORT, 'register_fixed'); END;
CREATE TRIGGER copies_keep BEFORE DELETE ON copies BEGIN SELECT RAISE(ABORT, 'register_fixed'); END;

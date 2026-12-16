-- Migration 0013: forward correction of the 0009 proof_requests time checks (owner-authorized,
-- narrow). 0001-0012 stay byte-for-byte unchanged.
--
-- 0009 compares strftime() with "=" in its CHECKs. An unparseable value makes that comparison NULL,
-- and a NULL CHECK passes, so a non-canonical created_at or expires_at could be stored. Such a row
-- would sort after every canonical instant and look permanently live to the rebind lookup. No
-- application writer produces one (proofRequestStatement always writes ISO-8601 UTC with ms).
--
-- This migration rebuilds nothing. It refuses to apply while any existing row is non-canonical
-- (the preflight aborts the whole migration, so nothing changes), then rejects such inserts with
-- the same NULL-safe test 0005 uses for the other identity tables. Updates are already refused by
-- proof_requests_append_only. Once both times are canonical, the 0009 window CHECK is decidable.

CREATE TABLE proof_requests_preflight (n INTEGER NOT NULL CHECK (n = 0));
INSERT INTO proof_requests_preflight SELECT EXISTS (SELECT 1 FROM proof_requests
  WHERE strftime('%Y-%m-%dT%H:%M:%fZ', created_at, '+0 seconds') IS NOT created_at
     OR strftime('%Y-%m-%dT%H:%M:%fZ', expires_at, '+0 seconds') IS NOT expires_at
     OR typeof(created_at) <> 'text' OR typeof(expires_at) <> 'text');
DROP TABLE proof_requests_preflight;

CREATE TRIGGER proof_requests_utc_insert BEFORE INSERT ON proof_requests
WHEN strftime('%Y-%m-%dT%H:%M:%fZ', NEW.created_at, '+0 seconds') IS NOT NEW.created_at
  OR strftime('%Y-%m-%dT%H:%M:%fZ', NEW.expires_at, '+0 seconds') IS NOT NEW.expires_at
BEGIN
  SELECT RAISE(ABORT, 'invalid_identity_time');
END;

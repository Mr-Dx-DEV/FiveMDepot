-- Agency intake only. No sample records, credentials, payment or developer entitlements.
CREATE TABLE agency_enquiries (
  reference TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE,
  fingerprint TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  brief TEXT NOT NULL,
  privacy_version TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('New','Under Review','Awaiting Information','Accepted','In Progress','Completed','Declined','Archived')),
  scope TEXT,
  minor INTEGER CHECK(minor IS NULL OR minor BETWEEN 1 AND 999999999),
  currency TEXT CHECK(currency IN ('USD','EUR','GBP','BDT')),
  timeline TEXT,
  delivery TEXT,
  developer TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  last_action TEXT NOT NULL,
  created TEXT NOT NULL,
  updated TEXT NOT NULL,
  expires TEXT NOT NULL
) STRICT;
CREATE INDEX agency_until ON agency_enquiries(expires);
CREATE INDEX agency_recent ON agency_enquiries(created);
CREATE INDEX agency_sender ON agency_enquiries(email,created);
CREATE INDEX agency_fingerprint ON agency_enquiries(fingerprint,created);
CREATE INDEX agency_queue ON agency_enquiries(status,updated);
CREATE TABLE agency_history (
  event TEXT PRIMARY KEY,
  reference TEXT NOT NULL REFERENCES agency_enquiries(reference) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  kind TEXT NOT NULL,
  detail TEXT NOT NULL,
  created TEXT NOT NULL
) STRICT;
CREATE INDEX agency_history_item ON agency_history(reference,created);
CREATE TABLE agency_outbox (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL REFERENCES agency_enquiries(reference) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('notice','ack','reply')),
  body TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('queued','sending','captured','accepted','failed','unknown')),
  attempts INTEGER NOT NULL DEFAULT 0,
  updated TEXT NOT NULL,
  provider_id TEXT
) STRICT;
CREATE INDEX agency_outbox_item ON agency_outbox(reference);
CREATE UNIQUE INDEX agency_one_notice ON agency_outbox(reference,kind) WHERE kind<>'reply';

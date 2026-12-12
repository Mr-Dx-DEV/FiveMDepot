-- Forward repair for 0001. D1 batches the migration. Validate every row by copying
-- to constrained tables before replacing any original. A violation aborts the entire
-- migration. Never coerce, deduplicate or discard invalid records here.
-- No application table references these three tables at this migration boundary.

CREATE TABLE site_settings_new (
  key         TEXT NOT NULL PRIMARY KEY CHECK (length(trim(key)) > 0 AND length(key) BETWEEN 1 AND 100),
  value       TEXT NOT NULL CHECK (json_valid(value)),
  description TEXT CHECK (description IS NULL OR length(description) <= 255),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by  TEXT
);

CREATE TABLE activity_log_new (
  id          TEXT NOT NULL PRIMARY KEY CHECK (length(trim(id)) > 0),
  user_id     TEXT,
  actor_type  TEXT NOT NULL CHECK (actor_type IN ('user', 'admin', 'system', 'webhook')),
  action      TEXT NOT NULL CHECK (length(action) BETWEEN 1 AND 100),
  entity_type TEXT CHECK (entity_type IS NULL OR length(entity_type) <= 50),
  entity_id   TEXT,
  details     TEXT CHECK (details IS NULL OR json_valid(details)),
  -- Salted hash of the client IP, never the raw address (privacy; MASTER_PLAN §5).
  ip_hash     TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE webhook_events_new (
  id           TEXT NOT NULL PRIMARY KEY CHECK (length(trim(id)) > 0),
  provider     TEXT NOT NULL CHECK (provider IN ('tebex')),
  event_id     TEXT NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
  event_type   TEXT NOT NULL CHECK (length(event_type) BETWEEN 1 AND 100),
  -- SHA-256 hex of the raw body (the body itself is not stored).
  payload_hash TEXT NOT NULL CHECK (typeof(payload_hash) = 'text' AND length(payload_hash) = 64
                               AND length(CAST(payload_hash AS BLOB)) = 64
                               AND payload_hash NOT GLOB '*[^0-9A-Fa-f]*'),
  status       TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processed', 'failed', 'ignored')),
  attempts     INTEGER NOT NULL DEFAULT 0 CHECK (typeof(attempts) = 'integer' AND attempts >= 0),
  last_error   TEXT CHECK (last_error IS NULL OR length(last_error) <= 500),
  received_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  processed_at TEXT,
  UNIQUE (provider, event_id)
);

INSERT INTO site_settings_new (key, value, description, updated_at, updated_by)
SELECT key, value, description, updated_at, updated_by FROM site_settings;

INSERT INTO activity_log_new (id, user_id, actor_type, action, entity_type, entity_id, details, ip_hash, created_at)
SELECT id, user_id, actor_type, action, entity_type, entity_id, details, ip_hash, created_at FROM activity_log;

INSERT INTO webhook_events_new (id, provider, event_id, event_type, payload_hash, status, attempts, last_error, received_at, processed_at)
SELECT id, provider, event_id, event_type, payload_hash, status, attempts, last_error, received_at, processed_at FROM webhook_events;

DROP TABLE site_settings;
ALTER TABLE site_settings_new RENAME TO site_settings;

DROP TABLE activity_log;
ALTER TABLE activity_log_new RENAME TO activity_log;

DROP TABLE webhook_events;
ALTER TABLE webhook_events_new RENAME TO webhook_events;

CREATE INDEX idx_activity_log_created ON activity_log (created_at);
CREATE INDEX idx_activity_log_user ON activity_log (user_id, created_at);
CREATE INDEX idx_activity_log_entity ON activity_log (entity_type, entity_id);
CREATE INDEX idx_webhook_events_status ON webhook_events (status, received_at);

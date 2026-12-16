-- Migration 0001: platform tables (D1 / SQLite).
--
-- First slice of schema v1 (docs/project/MIGRATION_PLAN.md §4.2). Only tables that every later
-- phase needs and that do not depend on open owner decisions (D3–D9):
--   site_settings   key/value settings (replaces the MariaDB table of the same name)
--   activity_log    audit trail; every admin write adds a row (AGENTS.md §4)
--   webhook_events  idempotency ledger for provider webhooks (Tebex, Phase 5)
--
-- Rules (MIGRATION_PLAN §4.1): UUID text keys, ENUM → TEXT + CHECK, JSON in TEXT + json_valid,
-- times as ISO-8601 UTC text. This is a new schema, not an import of database.sql.
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

CREATE TABLE site_settings (
  key         TEXT PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 100),
  value       TEXT NOT NULL CHECK (json_valid(value)),
  description TEXT CHECK (description IS NULL OR length(description) <= 255),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_by  TEXT
);

CREATE TABLE activity_log (
  id          TEXT PRIMARY KEY,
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

CREATE INDEX idx_activity_log_created ON activity_log (created_at);
CREATE INDEX idx_activity_log_user ON activity_log (user_id, created_at);
CREATE INDEX idx_activity_log_entity ON activity_log (entity_type, entity_id);

-- One row per provider event. The handler inserts or updates the row to 'processed' only after
-- the work succeeded, so a replay of a processed event is a no-op and a failed one can be retried.
CREATE TABLE webhook_events (
  id           TEXT PRIMARY KEY,
  provider     TEXT NOT NULL CHECK (provider IN ('tebex')),
  event_id     TEXT NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
  event_type   TEXT NOT NULL CHECK (length(event_type) BETWEEN 1 AND 100),
  -- SHA-256 hex of the raw body (the body itself is not stored).
  payload_hash TEXT NOT NULL CHECK (length(payload_hash) = 64),
  status       TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processed', 'failed', 'ignored')),
  attempts     INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error   TEXT CHECK (last_error IS NULL OR length(last_error) <= 500),
  received_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  processed_at TEXT,
  UNIQUE (provider, event_id)
);

CREATE INDEX idx_webhook_events_status ON webhook_events (status, received_at);

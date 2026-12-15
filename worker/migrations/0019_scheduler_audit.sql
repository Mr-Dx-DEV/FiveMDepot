-- Phase 15B: Durable audit log for the hosted scheduled identity handler.
-- Each cron invocation writes a START row (status='running') then updates it to
-- 'completed' or 'error' when done. The table is small (one row per cron fire)
-- and is periodically pruned by the scheduled handler itself.

CREATE TABLE IF NOT EXISTS identity_scheduled_runs (
  id              TEXT NOT NULL PRIMARY KEY,
  scheduled_at    TEXT NOT NULL,
  started_at      TEXT NOT NULL,
  finished_at     TEXT,
  status          TEXT NOT NULL CHECK (status IN ('running', 'completed', 'error')),
  error_message   TEXT
) STRICT;

CREATE INDEX IF NOT EXISTS idx_scheduled_runs_scheduled_at ON identity_scheduled_runs (scheduled_at);

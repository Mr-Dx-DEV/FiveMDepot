-- Migration 0023: when Tebex opened and won disputes (Phase 5, competing payment events).
--
-- Additive. Tebex does not promise the order of its events, so the dates it puts on them decide which
-- dispute event is the newest. One row per order that ever had a dispute event.
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

CREATE TABLE order_disputes (
  order_id  TEXT NOT NULL PRIMARY KEY REFERENCES orders (id) ON DELETE RESTRICT,
  opened_at TEXT CHECK (opened_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', opened_at) = opened_at),
  won_at    TEXT CHECK (won_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', won_at) = won_at)
) STRICT, WITHOUT ROWID;

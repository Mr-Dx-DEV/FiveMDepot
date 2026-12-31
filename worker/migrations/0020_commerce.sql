-- Migration 0020: commerce tables (Phase 5; parity COM-1–COM-11, H2, H3).
--
-- Additive only. Builds on:
--   0001_platform.sql  → webhook_events, activity_log
--   0003_catalogue.sql → products, categories
--   0004_identity_core → users
--
-- Rules: text UUIDs, integer minor units (cents), ISO-8601 UTC text, CHECK'd enums,
-- ON DELETE RESTRICT, STRICT tables. Never edit after first apply.
--
-- Selling gates (AGENTS.md §2.8, D3/D5): a product is purchasable only if
-- published + rights_status ≠ 'unverified' + product_packages row + active tebex_package.
-- Actual selling requires COMMERCE_ENABLED=enabled and all provider secrets.

-- Tebex package cache: synced from Headless API on a schedule.
CREATE TABLE tebex_packages (
  package_id  TEXT NOT NULL PRIMARY KEY CHECK (typeof(package_id) = 'text' AND length(trim(package_id)) > 0 AND length(package_id) <= 64),
  name        TEXT NOT NULL CHECK (typeof(name) = 'text' AND length(trim(name)) > 0 AND length(name) <= 255),
  base_minor  INTEGER NOT NULL CHECK (typeof(base_minor) = 'integer' AND base_minor >= 0),
  tax_minor   INTEGER NOT NULL DEFAULT 0 CHECK (typeof(tax_minor) = 'integer' AND tax_minor >= 0),
  total_minor INTEGER NOT NULL CHECK (typeof(total_minor) = 'integer' AND total_minor >= 0),
  currency    TEXT NOT NULL CHECK (typeof(currency) = 'text' AND length(currency) = 3 AND currency NOT GLOB '*[^A-Z]*'),
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  synced_at   TEXT NOT NULL CHECK (synced_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;

-- Product → Tebex package mapping (one active package per purchasable product).
CREATE TABLE product_packages (
  product_id TEXT NOT NULL PRIMARY KEY REFERENCES products (id) ON DELETE RESTRICT,
  package_id TEXT NOT NULL UNIQUE REFERENCES tebex_packages (package_id) ON DELETE RESTRICT
) STRICT;

-- Pending and completed checkout sessions.
-- basket_ident is the opaque string from Tebex; checkout_url is the redirect target.
CREATE TABLE checkouts (
  id           TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36),
  order_ref    TEXT NOT NULL UNIQUE CHECK (typeof(order_ref) = 'text' AND length(order_ref) = 36),
  user_id      TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  basket_ident TEXT CHECK (basket_ident IS NULL OR (typeof(basket_ident) = 'text' AND length(basket_ident) > 0 AND length(basket_ident) <= 100)),
  fingerprint  TEXT NOT NULL CHECK (typeof(fingerprint) = 'text' AND length(fingerprint) > 0 AND length(fingerprint) <= 200),
  lines        TEXT NOT NULL DEFAULT '[]' CHECK (CASE WHEN json_valid(lines) THEN json_type(lines) = 'array' ELSE 0 END),
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'redirected', 'completed', 'abandoned', 'expired')),
  checkout_url TEXT CHECK (checkout_url IS NULL OR (typeof(checkout_url) = 'text' AND length(checkout_url) > 0 AND length(checkout_url) <= 2000)),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                 CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  expires_at   TEXT NOT NULL CHECK (expires_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                 CHECK (updated_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;

CREATE INDEX idx_checkouts_user ON checkouts (user_id, created_at DESC);
CREATE INDEX idx_checkouts_status ON checkouts (status, expires_at);

-- Authoritative order ledger. Only created from verified Tebex webhooks/reconciliation.
-- Never store email, name or IP here (MASTER_PLAN §5).
CREATE TABLE orders (
  id                TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36),
  transaction_id    TEXT NOT NULL UNIQUE CHECK (typeof(transaction_id) = 'text' AND length(transaction_id) > 0 AND length(transaction_id) <= 100),
  checkout_id       TEXT REFERENCES checkouts (id) ON DELETE RESTRICT,
  user_id           TEXT REFERENCES users (id) ON DELETE RESTRICT,
  status            TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'refunded', 'disputed', 'charged_back', 'declined', 'review')),
  currency          TEXT NOT NULL CHECK (typeof(currency) = 'text' AND length(currency) = 3 AND currency NOT GLOB '*[^A-Z]*'),
  total_minor       INTEGER NOT NULL CHECK (typeof(total_minor) = 'integer' AND total_minor >= 0),
  tax_minor         INTEGER NOT NULL DEFAULT 0 CHECK (typeof(tax_minor) = 'integer' AND tax_minor >= 0),
  gateway_fee_minor INTEGER NOT NULL DEFAULT 0 CHECK (typeof(gateway_fee_minor) = 'integer' AND gateway_fee_minor >= 0),
  last_event_at     TEXT NOT NULL CHECK (last_event_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  last_op           TEXT NOT NULL CHECK (typeof(last_op) = 'text' AND length(last_op) > 0 AND length(last_op) <= 100),
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                      CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;

CREATE INDEX idx_orders_user ON orders (user_id, created_at DESC);
CREATE INDEX idx_orders_status ON orders (status, last_event_at);

-- Snapshot of what was in the basket at time of purchase.
CREATE TABLE order_lines (
  id          TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36),
  order_id    TEXT NOT NULL REFERENCES orders (id) ON DELETE RESTRICT,
  package_id  TEXT NOT NULL CHECK (typeof(package_id) = 'text' AND length(package_id) > 0 AND length(package_id) <= 64),
  product_id  TEXT REFERENCES products (id) ON DELETE RESTRICT,
  title_snap  TEXT NOT NULL CHECK (typeof(title_snap) = 'text' AND length(title_snap) > 0 AND length(title_snap) <= 255),
  quantity    INTEGER NOT NULL DEFAULT 1 CHECK (typeof(quantity) = 'integer' AND quantity > 0),
  paid_minor  INTEGER NOT NULL CHECK (typeof(paid_minor) = 'integer' AND paid_minor >= 0),
  UNIQUE (order_id, package_id)
) STRICT;

CREATE INDEX idx_order_lines_order ON order_lines (order_id);
CREATE INDEX idx_order_lines_product ON order_lines (product_id);

-- One row per product per order line. Access = user is active + at least one active row.
-- File delivery (Phase 6) gates on this table; it does not check email or session tokens.
CREATE TABLE entitlements (
  id            TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36),
  user_id       TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  product_id    TEXT NOT NULL REFERENCES products (id) ON DELETE RESTRICT,
  order_line_id TEXT REFERENCES order_lines (id) ON DELETE RESTRICT,
  source        TEXT NOT NULL DEFAULT 'tebex_purchase' CHECK (source IN ('tebex_purchase', 'staff_grant', 'free_claim')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
  granted_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                  CHECK (granted_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  revoked_at    TEXT CHECK (revoked_at IS NULL OR revoked_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  UNIQUE (order_line_id, product_id)
) STRICT;

CREATE INDEX idx_entitlements_user_product ON entitlements (user_id, product_id, status);
CREATE INDEX idx_entitlements_order_line ON entitlements (order_line_id);

-- Customer-initiated refund requests. Actual refunds are executed in Tebex; only
-- a webhook or reconciliation changes order state.
CREATE TABLE refund_requests (
  id          TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36),
  order_id    TEXT NOT NULL UNIQUE REFERENCES orders (id) ON DELETE RESTRICT,
  user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  reason      TEXT NOT NULL CHECK (typeof(reason) = 'text' AND length(trim(reason)) > 0 AND length(reason) <= 2000),
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'denied')),
  decided_by  TEXT REFERENCES users (id) ON DELETE RESTRICT,
  decided_at  TEXT CHECK (decided_at IS NULL OR decided_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;

CREATE INDEX idx_refund_requests_status ON refund_requests (status, created_at);

-- Outbox for order confirmation and refund notification emails.
CREATE TABLE email_outbox (
  id         TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36),
  dedupe_key TEXT NOT NULL UNIQUE CHECK (typeof(dedupe_key) = 'text' AND length(dedupe_key) > 0 AND length(dedupe_key) <= 200),
  template   TEXT NOT NULL CHECK (typeof(template) = 'text' AND length(template) > 0 AND length(template) <= 100),
  user_id    TEXT REFERENCES users (id) ON DELETE RESTRICT,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts   INTEGER NOT NULL DEFAULT 0 CHECK (typeof(attempts) = 'integer' AND attempts >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
               CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;

CREATE INDEX idx_email_outbox_status ON email_outbox (status, created_at);

-- Manual-resolution queue for mismatches and unattributable events.
CREATE TABLE commerce_issues (
  id             TEXT NOT NULL PRIMARY KEY CHECK (typeof(id) = 'text' AND length(id) = 36),
  kind           TEXT NOT NULL CHECK (typeof(kind) = 'text' AND length(kind) > 0 AND length(kind) <= 100),
  order_id       TEXT REFERENCES orders (id) ON DELETE RESTRICT,
  transaction_id TEXT CHECK (transaction_id IS NULL OR (typeof(transaction_id) = 'text' AND length(transaction_id) <= 100)),
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  note           TEXT NOT NULL DEFAULT '' CHECK (typeof(note) = 'text' AND length(note) <= 2000),
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
                   CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;

CREATE INDEX idx_commerce_issues_status ON commerce_issues (status, created_at);

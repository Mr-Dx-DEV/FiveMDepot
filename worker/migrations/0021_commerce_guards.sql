-- Migration 0021: commerce guards (Phase 5 correction assignment C-1, C-2, C-13, C-14).
--
-- Additive only. 0020 is already applied locally, so corrections live here.

-- Aborts a whole batch when a precondition read before it no longer holds. Never keeps a row:
-- code inserts 0 only when the precondition is false, and the CHECK then refuses it.
CREATE TABLE commerce_assert (
  ok INTEGER PRIMARY KEY CONSTRAINT commerce_state_changed CHECK (ok = 1)
) STRICT;

-- The data generation this database was last reconciled for. After a restore the operator raises
-- COMMERCE_DATA_EPOCH. Commerce stays closed until the safety ledger is applied and this matches.
CREATE TABLE commerce_state (
  singleton     INTEGER NOT NULL PRIMARY KEY CHECK (singleton = 1),
  data_epoch    TEXT NOT NULL CHECK (length(data_epoch) BETWEEN 1 AND 64),
  reconciled_at TEXT NOT NULL CHECK (reconciled_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;

INSERT INTO commerce_state (singleton, data_epoch, reconciled_at)
  VALUES (1, 'initial', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

CREATE TRIGGER commerce_state_keep BEFORE DELETE ON commerce_state
BEGIN
  SELECT RAISE(ABORT, 'commerce_state_required');
END;

-- Refunded and charged back are terminal. No later completion, dispute result or staff write revives them.
CREATE TRIGGER orders_terminal_status BEFORE UPDATE OF status ON orders
WHEN OLD.status IN ('refunded', 'charged_back') AND NEW.status IS NOT OLD.status
BEGIN
  SELECT RAISE(ABORT, 'order_status_terminal');
END;

-- The owner and checkout of an order may be filled in once and never changed.
CREATE TRIGGER orders_attribution_fixed BEFORE UPDATE OF user_id, checkout_id, transaction_id ON orders
WHEN NEW.transaction_id IS NOT OLD.transaction_id
  OR (OLD.user_id IS NOT NULL AND NEW.user_id IS NOT OLD.user_id)
  OR (OLD.checkout_id IS NOT NULL AND NEW.checkout_id IS NOT OLD.checkout_id)
BEGIN
  SELECT RAISE(ABORT, 'order_attribution_fixed');
END;

-- A revoked entitlement never becomes usable again. A new purchase creates a new row.
CREATE TRIGGER entitlements_revoked_terminal BEFORE UPDATE OF status ON entitlements
WHEN OLD.status = 'revoked' AND NEW.status IS NOT 'revoked'
BEGIN
  SELECT RAISE(ABORT, 'entitlement_revoked');
END;

-- Access exists only while its order supports it, whichever code path writes the row.
CREATE TRIGGER entitlements_order_insert BEFORE INSERT ON entitlements
WHEN NEW.order_line_id IS NOT NULL AND NEW.status IS NOT 'revoked' AND NOT EXISTS (
  SELECT 1 FROM order_lines l JOIN orders o ON o.id = l.order_id
  WHERE l.id = NEW.order_line_id AND o.user_id = NEW.user_id
    AND ((NEW.status = 'active' AND o.status = 'paid') OR (NEW.status = 'suspended' AND o.status = 'disputed')))
BEGIN
  SELECT RAISE(ABORT, 'entitlement_order_state');
END;

CREATE TRIGGER entitlements_order_activate BEFORE UPDATE OF status ON entitlements
WHEN NEW.status = 'active' AND OLD.status IS NOT 'active' AND NEW.order_line_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE l.id = NEW.order_line_id AND o.status = 'paid')
BEGIN
  SELECT RAISE(ABORT, 'entitlement_order_state');
END;

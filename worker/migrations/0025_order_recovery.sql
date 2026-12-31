-- Migration 0025: recovery after a database restore (Phase 5, MP25C corrections).
--
-- Additive. Two triggers are replaced by their old text plus the recovery case. 0001-0024 stay unchanged.
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

-- Why an order that was open before a restore is closed on the restored copy.
--   confirm: Tebex has to report the recorded payment again.
--   decide:  a person had opened it, so a person has to decide again.
ALTER TABLE order_evidence ADD COLUMN recovery TEXT CHECK (recovery IS NULL OR recovery IN ('confirm', 'decide'));

-- 0024 text, except that reopening a restored order keeps its unsent "your order is open" email.
DROP TRIGGER supersede_order_notice;
CREATE TRIGGER supersede_order_notice AFTER UPDATE OF status ON orders
WHEN OLD.status <> NEW.status
BEGIN
  UPDATE email_outbox SET status = 'failed'
  WHERE status = 'pending' AND user_id = OLD.user_id
    AND substr(dedupe_key, length(template) + 2, 36) = OLD.id
    AND NOT (NEW.status = 'paid' AND template IN ('order_confirmation', 'order_restored')
      AND EXISTS (SELECT 1 FROM order_evidence e WHERE e.order_id = OLD.id AND e.recovery IS NOT NULL));
END;

-- 0021 text, except that a restore may also record suspended access of an order under review.
DROP TRIGGER entitlements_order_insert;
CREATE TRIGGER entitlements_order_insert BEFORE INSERT ON entitlements
WHEN NEW.order_line_id IS NOT NULL AND NEW.status IS NOT 'revoked' AND NOT EXISTS (
  SELECT 1 FROM order_lines l JOIN orders o ON o.id = l.order_id
  WHERE l.id = NEW.order_line_id AND o.user_id = NEW.user_id
    AND ((NEW.status = 'active' AND o.status = 'paid') OR (NEW.status = 'suspended' AND o.status IN ('disputed', 'review'))))
BEGIN
  SELECT RAISE(ABORT, 'entitlement_order_state');
END;

-- Taking the ledger for a restore closes the database (data_epoch 'closed'). A request that passed
-- the epoch check just before must not change an order or send an email the ledger does not know.
CREATE TRIGGER orders_closed_insert BEFORE INSERT ON orders
WHEN EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;
CREATE TRIGGER orders_closed_update BEFORE UPDATE ON orders
WHEN EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;
CREATE TRIGGER email_outbox_closed BEFORE UPDATE OF status ON email_outbox
WHEN NEW.status = 'sent' AND EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;

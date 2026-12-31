-- Migration 0028: which refunds a person accepted, and which evidence a decision was confirmed for (Phase 5, MP28B corrections).
--
-- Additive. 0001-0027 stay unchanged.
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

-- The refund amounts the owner accepted. Before, "accepted" was read from the absence of a hold, so a
-- later refund made the site forget the earlier decision.
ALTER TABLE order_evidence ADD COLUMN accepted_refunds TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(accepted_refunds));

-- Weighed and not held: the owner accepted these amounts.
UPDATE order_evidence SET accepted_refunds = counted_refunds
WHERE refund_hold = 0 AND EXISTS (SELECT 1 FROM orders o WHERE o.id = order_evidence.order_id AND o.status NOT IN ('refunded', 'charged_back'));

-- Held again after the owner had already opened the order despite an unclear refund. Which of the
-- amounts that decision covered was not kept, so no lookup may decide this order.
UPDATE order_evidence SET accepted_refunds = '["unknown"]'
WHERE refund_hold = 1 AND EXISTS (
  SELECT 1 FROM activity_log a JOIN commerce_issues i ON i.order_id = a.entity_id AND i.kind = 'refund_unclear'
  WHERE a.entity_type = 'order' AND a.entity_id = order_evidence.order_id AND a.details ->> 'to' = 'paid'
    AND ((a.action = 'commerce.order.status_change' AND a.created_at > i.created_at)
      OR (a.action = 'commerce.restore.decision' AND a.details ->> 'action' = 'commerce.order.status_change' AND a.details ->> 'at' > i.created_at)));

-- The evidence of an order at the moment its owner confirmed a decision with a passkey. A decision is
-- saved only while this is still the evidence (routes/admin-commerce.ts), so a refund that arrives in
-- between needs a fresh look and a fresh confirmation. Compares what was counted, never two clocks.
CREATE VIEW order_evidence_version AS
SELECT o.id AS order_id, COALESCE((SELECT e.revision FROM order_evidence e WHERE e.order_id = o.id), 0)
  || '.' || (SELECT COUNT(*) FROM commerce_issues i WHERE i.order_id = o.id) AS version
FROM orders o;

CREATE TABLE decision_evidence (
  operation TEXT NOT NULL PRIMARY KEY REFERENCES staff_confirmations (operation) ON DELETE CASCADE,
  version   TEXT NOT NULL
) STRICT;

CREATE TRIGGER staff_confirmation_evidence AFTER INSERT ON staff_confirmations WHEN NEW.action = 'order.status'
BEGIN
  INSERT INTO decision_evidence (operation, version)
  SELECT NEW.operation, v.version FROM order_evidence_version v WHERE v.order_id = substr(NEW.target, 1, 36);
END;

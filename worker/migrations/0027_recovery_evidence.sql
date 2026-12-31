-- Migration 0027: evidence that outlives a dispute, and issues on a closed database (Phase 5, MP27B corrections).
--
-- Additive. 0001-0026 stay unchanged.
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

-- The refund amounts already weighed against the recorded payment. A lookup that reports one of them
-- again is old news, whatever happened to the order since. A signed event with its own ID never is.
ALTER TABLE order_evidence ADD COLUMN counted_refunds TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(counted_refunds));

-- Earlier versions did not keep the amounts. Then no lookup can be told from the accepted refund.
UPDATE order_evidence SET counted_refunds = '["unknown"]'
WHERE EXISTS (SELECT 1 FROM commerce_issues i WHERE i.order_id = order_evidence.order_id AND i.kind = 'refund_unclear');

-- 0026 stops events and staff changes on a closed database. An issue or a refund request can also be
-- the only thing that work under way writes. The ledger is already taken, so it must be refused too.
CREATE TRIGGER commerce_issues_closed_insert BEFORE INSERT ON commerce_issues
WHEN EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;
CREATE TRIGGER commerce_issues_closed_update BEFORE UPDATE ON commerce_issues
WHEN EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;
CREATE TRIGGER refund_requests_closed_insert BEFORE INSERT ON refund_requests
WHEN EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;

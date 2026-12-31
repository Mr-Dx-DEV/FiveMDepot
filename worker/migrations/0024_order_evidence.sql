-- Payment and hold evidence survives status changes and issue resolution.
-- Only normalized amounts, package IDs, checkout reference and status, never raw payloads.
CREATE TABLE order_evidence (
  order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  completion TEXT CHECK (completion IS NULL OR json_valid(completion)),
  pending_refunds TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(pending_refunds)),
  refund_hold INTEGER NOT NULL DEFAULT 0 CHECK (refund_hold IN (0,1)),
  undated_open INTEGER NOT NULL DEFAULT 0 CHECK (undated_open IN (0,1))
) STRICT, WITHOUT ROWID;

-- Do not infer a resolution from a missing opening date, including on upgraded orders.
INSERT INTO order_evidence (order_id, revision, refund_hold, undated_open)
SELECT o.id, 1, EXISTS (SELECT 1 FROM commerce_issues i WHERE i.order_id = o.id AND i.kind = 'refund_unclear' AND i.status = 'open'),
  o.status = 'disputed' AND d.opened_at IS NULL
FROM orders o LEFT JOIN order_disputes d ON d.order_id = o.id;

-- A second change can return to the same status before the scheduler runs.
-- Invalidate the old notice in the same transaction, even when timestamps tie.
CREATE TRIGGER supersede_order_notice AFTER UPDATE OF status ON orders
WHEN OLD.status <> NEW.status
BEGIN
  UPDATE email_outbox SET status = 'failed'
  WHERE status = 'pending' AND user_id = OLD.user_id
    AND substr(dedupe_key, length(template) + 2, 36) = OLD.id;
END;

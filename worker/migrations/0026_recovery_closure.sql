-- Migration 0026: closing a database for a restore (Phase 5, MP26B corrections).
--
-- Additive. 0001-0025 stay unchanged.
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

-- The COMMERCE_DATA_EPOCH of a running Worker that this database refused. Set by that Worker, and
-- cleared when one is accepted again. It proves that the new epoch is deployed before a ledger is taken.
ALTER TABLE commerce_state ADD COLUMN refused_epoch TEXT CHECK (refused_epoch IS NULL OR length(refused_epoch) BETWEEN 1 AND 64);

-- 0025 closes orders and emails. The ledger now also holds payment events and staff decisions, so
-- work already under way must not add one that the ledger does not know. Tebex sends its event again.
CREATE TRIGGER webhook_events_closed_insert BEFORE INSERT ON webhook_events
WHEN EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;
CREATE TRIGGER webhook_events_closed_update BEFORE UPDATE ON webhook_events
WHEN EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;
-- Every staff change writes its audit row in the same transaction, so this stops the change as well.
CREATE TRIGGER staff_commerce_closed BEFORE INSERT ON activity_log
WHEN NEW.action GLOB 'commerce.*' AND EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;

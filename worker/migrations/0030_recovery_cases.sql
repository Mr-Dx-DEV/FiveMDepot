-- Migration 0030: cases, holds, payment evidence and receipts (Phase 5, MP32A contract).
--
-- Number 0029 is reserved for good and never used again. Its file was a candidate that rewrote decision
-- times of refund requests. It was rejected (MP30B finding 7), is in no commit and is recorded in no
-- database outside disposable tests. A database that nevertheless has it keeps it: nothing here depends
-- on it. Whether a hosted database has it is checked there before this file is applied (runbook).
--
-- Nothing of the past is rewritten. Where the record is doubtful this opens a case and holds the order.
-- Never edit this file after it has been applied anywhere; add a new numbered migration instead.

-- ── What Tebex said ─────────────────────────────────────────────────────────

-- One row per signed event or answered lookup of a payment. Never changed. `source`: 'event' is signed by
-- Tebex, 'lookup' answers a question of this site, 'record' was taken from what 0028 and earlier kept.
CREATE TABLE payment_evidence (
  event_id       TEXT NOT NULL PRIMARY KEY CHECK (length(event_id) BETWEEN 1 AND 300),
  transaction_id TEXT NOT NULL CHECK (length(transaction_id) BETWEEN 1 AND 100),
  type           TEXT NOT NULL CHECK (length(type) BETWEEN 1 AND 100),
  source         TEXT NOT NULL CHECK (source IN ('event', 'lookup', 'record')),
  price_minor    INTEGER NOT NULL CHECK (price_minor >= 0),
  price_currency TEXT NOT NULL CHECK (length(price_currency) = 3),
  paid_minor     INTEGER NOT NULL CHECK (paid_minor >= 0),
  paid_currency  TEXT NOT NULL CHECK (length(paid_currency) = 3),
  order_ref      TEXT CHECK (order_ref IS NULL OR length(order_ref) BETWEEN 1 AND 100),
  facts          TEXT CHECK (facts IS NULL OR json_valid(facts)),
  -- The date Tebex put on it. Null: it had none that can be used.
  occurred_at    TEXT CHECK (occurred_at IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', occurred_at) = occurred_at),
  created_at     TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;
CREATE INDEX idx_payment_evidence_transaction ON payment_evidence (transaction_id, type);

INSERT INTO payment_evidence (event_id, transaction_id, type, source, price_minor, price_currency, paid_minor, paid_currency, created_at)
SELECT 'record:completed:' || o.id, o.transaction_id, 'payment.completed', 'record', e.completion ->> '$.price.minor', e.completion ->> '$.price.currency',
  e.completion ->> '$.paid.minor', e.completion ->> '$.paid.currency', o.created_at
FROM orders o JOIN order_evidence e ON e.order_id = o.id WHERE e.completion IS NOT NULL;
-- Refunds that wait for the amounts of their payment, or were weighed against them.
INSERT INTO payment_evidence (event_id, transaction_id, type, source, price_minor, price_currency, paid_minor, paid_currency, created_at)
SELECT 'record:refund:' || o.id || ':' || j.value, o.transaction_id, 'payment.refunded', 'record', j.value ->> '$[0].minor', j.value ->> '$[0].currency',
  j.value ->> '$[1].minor', j.value ->> '$[1].currency', o.last_event_at
FROM orders o JOIN order_evidence e ON e.order_id = o.id, json_each(e.pending_refunds) j WHERE json_valid(j.value)
UNION
SELECT 'record:refund:' || o.id || ':' || j.value, o.transaction_id, 'payment.refunded', 'record', j.value ->> '$[0].minor', j.value ->> '$[0].currency',
  j.value ->> '$[1].minor', j.value ->> '$[1].currency', o.last_event_at
FROM orders o JOIN order_evidence e ON e.order_id = o.id, json_each(e.counted_refunds) j WHERE json_valid(j.value);
-- An order that staff closed has last_op 'admin_status_change': there is no such evidence, so none is made up.
INSERT INTO payment_evidence (event_id, transaction_id, type, source, price_minor, price_currency, paid_minor, paid_currency, created_at)
SELECT 'record:closed:' || o.id, o.transaction_id, CASE o.status WHEN 'refunded' THEN 'payment.refunded' ELSE 'payment.dispute.lost' END, 'record',
  o.total_minor, o.currency, o.total_minor, o.currency, o.last_event_at
FROM orders o WHERE (o.status = 'refunded' AND o.last_op IN ('payment.refunded', 'payment.completed')) OR (o.status = 'charged_back' AND o.last_op = 'payment.dispute.lost');

CREATE TRIGGER payment_evidence_fixed BEFORE UPDATE ON payment_evidence
BEGIN
  SELECT RAISE(ABORT, 'payment_evidence_fixed');
END;
CREATE TRIGGER payment_evidence_keep BEFORE DELETE ON payment_evidence
BEGIN
  SELECT RAISE(ABORT, 'payment_evidence_fixed');
END;

-- How Tebex ended a payment. Refunded: the whole recorded amount. Charged back: a signed lost dispute.
CREATE VIEW provider_outcome AS
SELECT p.transaction_id, 'charged_back' AS outcome FROM payment_evidence p WHERE p.type = 'payment.dispute.lost' AND p.source IN ('event', 'record')
UNION
SELECT p.transaction_id, 'refunded' FROM payment_evidence p WHERE p.type = 'payment.refunded' AND (
  (p.source = 'record' AND p.event_id GLOB 'record:closed:*')
  OR EXISTS (SELECT 1 FROM payment_evidence c WHERE c.transaction_id = p.transaction_id AND c.type = 'payment.completed'
    AND c.price_minor = p.price_minor AND c.price_currency = p.price_currency AND c.paid_minor = p.paid_minor AND c.paid_currency = p.paid_currency)
  OR (NOT EXISTS (SELECT 1 FROM payment_evidence c WHERE c.transaction_id = p.transaction_id AND c.type = 'payment.completed')
    AND EXISTS (SELECT 1 FROM orders o WHERE o.transaction_id = p.transaction_id AND o.total_minor = p.price_minor AND o.currency = p.price_currency
      AND o.total_minor = p.paid_minor AND o.currency = p.paid_currency)));

CREATE TRIGGER orders_provider_evidence_insert BEFORE INSERT ON orders
WHEN NEW.status IN ('refunded', 'charged_back') AND NOT EXISTS (
  SELECT 1 FROM provider_outcome p WHERE p.transaction_id = NEW.transaction_id AND p.outcome = NEW.status)
BEGIN
  SELECT RAISE(ABORT, 'order_provider_evidence');
END;
CREATE TRIGGER orders_provider_evidence_update BEFORE UPDATE OF status ON orders
WHEN NEW.status IN ('refunded', 'charged_back') AND NEW.status IS NOT OLD.status AND NOT EXISTS (
  SELECT 1 FROM provider_outcome p WHERE p.transaction_id = NEW.transaction_id AND p.outcome = NEW.status)
BEGIN
  SELECT RAISE(ABORT, 'order_provider_evidence');
END;

-- ── Cases ───────────────────────────────────────────────────────────────────

-- Something a person has to settle. It may name an order, a payment or an account that is not in this
-- database. A case never expires, and its claims are never deleted.
CREATE TABLE recovery_cases (
  id             TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  reference      TEXT NOT NULL UNIQUE CHECK (length(reference) = 13 AND reference GLOB 'RC-*' AND substr(reference, 4) NOT GLOB '*[^0-9A-F]*'),
  -- What it is about, for example payment:<transaction> or claim:<account>:<transaction>. One open case each.
  subject        TEXT NOT NULL CHECK (length(subject) BETWEEN 5 AND 200),
  transaction_id TEXT CHECK (transaction_id IS NULL OR length(transaction_id) BETWEEN 1 AND 100),
  -- The person whose ownership is established. Null: nobody sees more than that a report was received.
  user_id        TEXT REFERENCES users (id) ON DELETE RESTRICT,
  -- The staff member in charge. Null: the store owner.
  owner_id       TEXT REFERENCES users (id) ON DELETE RESTRICT,
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'settled')),
  outcome        TEXT CHECK (outcome IS NULL OR outcome IN ('released', 'closed')),
  next_action    TEXT NOT NULL CHECK (length(next_action) BETWEEN 5 AND 500),
  -- Provisional targets: two working days, 14 days. Passing one escalates the case and never ends it.
  respond_by     TEXT NOT NULL CHECK (respond_by GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  resolve_by     TEXT NOT NULL CHECK (resolve_by GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  opened_at      TEXT NOT NULL CHECK (opened_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  settled_at     TEXT CHECK (settled_at IS NULL OR settled_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  settled_by     TEXT REFERENCES users (id) ON DELETE RESTRICT,
  resolution     TEXT CHECK (resolution IS NULL OR length(resolution) BETWEEN 10 AND 1000),
  CHECK ((status = 'settled') = (outcome IS NOT NULL AND settled_at IS NOT NULL AND settled_by IS NOT NULL AND resolution IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX idx_recovery_cases_open ON recovery_cases (subject) WHERE status = 'open';
CREATE INDEX idx_recovery_cases_transaction ON recovery_cases (transaction_id);
CREATE INDEX idx_recovery_cases_user ON recovery_cases (user_id);

-- Every reason, with the record it is about and where the knowledge comes from.
CREATE TABLE case_items (
  id         TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  case_id    TEXT NOT NULL REFERENCES recovery_cases (id) ON DELETE RESTRICT,
  code       TEXT NOT NULL CHECK (length(code) BETWEEN 3 AND 60),
  entity     TEXT NOT NULL CHECK (length(entity) BETWEEN 3 AND 40),
  entity_id  TEXT NOT NULL CHECK (length(entity_id) BETWEEN 1 AND 200),
  detail     TEXT NOT NULL DEFAULT '' CHECK (length(detail) <= 2000),
  source     TEXT NOT NULL CHECK (source IN ('check', 'customer', 'staff', 'system', 'migration')),
  created_at TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  -- What the outside witness said when the comparison was reviewed: IDs, types, dates, statuses and amounts,
  -- never text. A settlement has to meet it (lib/commerce-settlement.ts). Null: the reason needs no such fact.
  facts      TEXT CHECK (facts IS NULL OR (json_valid(facts) AND json_type(facts) = 'object' AND length(facts) <= 4000))
) STRICT;
-- A checkout that a case names (lib/commerce-checkout.ts reads it on every way to a payment page).
CREATE UNIQUE INDEX idx_case_items_unique ON case_items(case_id, code, entity, entity_id, detail, ifnull(facts, ''));
CREATE INDEX idx_case_items_entity ON case_items (entity, entity_id);
CREATE TABLE case_events (
  id         TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  case_id    TEXT NOT NULL REFERENCES recovery_cases (id) ON DELETE RESTRICT,
  kind       TEXT NOT NULL CHECK (kind IN ('opened', 'finding', 'claim', 'linked', 'overdue', 'settled')),
  -- An account ID, or 'system' or 'operator'.
  actor      TEXT NOT NULL CHECK (length(actor) BETWEEN 5 AND 36),
  note       TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 1000),
  created_at TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;
CREATE INDEX idx_case_events_case ON case_events (case_id, created_at);
-- What a signed-in customer says. It proves nothing by itself. `proof_at`: when that person last signed in.
CREATE TABLE case_claims (
  id         TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  case_id    TEXT NOT NULL REFERENCES recovery_cases (id) ON DELETE RESTRICT,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  statement  TEXT NOT NULL CHECK (length(trim(statement)) BETWEEN 10 AND 1000),
  proof_at   TEXT NOT NULL CHECK (proof_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  created_at TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;
CREATE INDEX idx_case_claims_user ON case_claims (user_id, case_id);

CREATE TRIGGER recovery_cases_keep BEFORE DELETE ON recovery_cases BEGIN SELECT RAISE(ABORT, 'case_record'); END;
CREATE TRIGGER case_items_fixed BEFORE UPDATE ON case_items BEGIN SELECT RAISE(ABORT, 'case_record'); END;
CREATE TRIGGER case_items_keep BEFORE DELETE ON case_items BEGIN SELECT RAISE(ABORT, 'case_record'); END;
CREATE TRIGGER case_events_fixed BEFORE UPDATE ON case_events BEGIN SELECT RAISE(ABORT, 'case_record'); END;
CREATE TRIGGER case_events_keep BEFORE DELETE ON case_events BEGIN SELECT RAISE(ABORT, 'case_record'); END;
CREATE TRIGGER case_claims_fixed BEFORE UPDATE ON case_claims BEGIN SELECT RAISE(ABORT, 'case_record'); END;
CREATE TRIGGER case_claims_keep BEFORE DELETE ON case_claims BEGIN SELECT RAISE(ABORT, 'case_record'); END;

-- ── Holds ───────────────────────────────────────────────────────────────────

-- While one is open the purchase gives no access and cannot be opened by any code path. It names the
-- payment and not the order, so it also covers a payment whose order arrives later.
CREATE TABLE commerce_holds (
  case_id        TEXT NOT NULL REFERENCES recovery_cases (id) ON DELETE RESTRICT,
  transaction_id TEXT NOT NULL CHECK (length(transaction_id) BETWEEN 1 AND 100),
  created_at     TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  released_at    TEXT CHECK (released_at IS NULL OR released_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  PRIMARY KEY (case_id, transaction_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX idx_commerce_holds_open ON commerce_holds (transaction_id) WHERE released_at IS NULL;

-- Access to this product through this payment ended for good. It stays so if the access record is lost.
CREATE TABLE access_bars (
  transaction_id TEXT NOT NULL CHECK (length(transaction_id) BETWEEN 1 AND 100),
  product_id     TEXT NOT NULL CHECK (length(product_id) BETWEEN 1 AND 64),
  -- The time of the decision as recorded. Null when no record gives one.
  revoked_at     TEXT CHECK (revoked_at IS NULL OR revoked_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  case_id        TEXT NOT NULL REFERENCES recovery_cases (id) ON DELETE RESTRICT,
  created_at     TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  PRIMARY KEY (transaction_id, product_id)
) STRICT, WITHOUT ROWID;
CREATE TRIGGER access_bars_fixed BEFORE UPDATE ON access_bars BEGIN SELECT RAISE(ABORT, 'case_record'); END;
CREATE TRIGGER access_bars_keep BEFORE DELETE ON access_bars BEGIN SELECT RAISE(ABORT, 'case_record'); END;

CREATE TRIGGER commerce_holds_apply AFTER INSERT ON commerce_holds
BEGIN
  UPDATE entitlements SET status = 'suspended' WHERE status = 'active' AND order_line_id IN (
    SELECT l.id FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE o.transaction_id = NEW.transaction_id);
  UPDATE email_outbox SET status = 'failed' WHERE status = 'pending' AND template IN ('order_confirmation', 'order_restored', 'order_review')
    AND EXISTS (SELECT 1 FROM orders o WHERE o.transaction_id = NEW.transaction_id AND o.id = substr(dedupe_key, length(template) + 2, 36));
END;
CREATE TRIGGER commerce_holds_release BEFORE UPDATE ON commerce_holds
WHEN OLD.released_at IS NOT NULL OR NEW.released_at IS NULL OR NEW.case_id IS NOT OLD.case_id OR NEW.transaction_id IS NOT OLD.transaction_id
  OR NEW.created_at IS NOT OLD.created_at
  OR NOT EXISTS (SELECT 1 FROM recovery_cases c WHERE c.id = OLD.case_id AND c.status = 'settled' AND c.outcome = 'released')
BEGIN
  SELECT RAISE(ABORT, 'commerce_held');
END;
CREATE TRIGGER commerce_holds_keep BEFORE DELETE ON commerce_holds BEGIN SELECT RAISE(ABORT, 'case_record'); END;

CREATE TRIGGER orders_held_insert BEFORE INSERT ON orders
WHEN NEW.status = 'paid' AND EXISTS (SELECT 1 FROM commerce_holds h WHERE h.transaction_id = NEW.transaction_id AND h.released_at IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'commerce_held');
END;
CREATE TRIGGER orders_held_update BEFORE UPDATE OF status ON orders
WHEN NEW.status = 'paid' AND OLD.status IS NOT 'paid' AND EXISTS (
  SELECT 1 FROM commerce_holds h WHERE h.transaction_id = NEW.transaction_id AND h.released_at IS NULL)
BEGIN
  SELECT RAISE(ABORT, 'commerce_held');
END;
CREATE TRIGGER entitlements_held_insert BEFORE INSERT ON entitlements
WHEN NEW.status = 'active' AND EXISTS (SELECT 1 FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE l.id = NEW.order_line_id
  AND (EXISTS (SELECT 1 FROM commerce_holds h WHERE h.transaction_id = o.transaction_id AND h.released_at IS NULL)
    OR EXISTS (SELECT 1 FROM access_bars b WHERE b.transaction_id = o.transaction_id AND b.product_id = NEW.product_id)))
BEGIN
  SELECT RAISE(ABORT, 'commerce_held');
END;
CREATE TRIGGER entitlements_held_update BEFORE UPDATE OF status ON entitlements
WHEN NEW.status = 'active' AND OLD.status IS NOT 'active' AND EXISTS (SELECT 1 FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE l.id = NEW.order_line_id
  AND (EXISTS (SELECT 1 FROM commerce_holds h WHERE h.transaction_id = o.transaction_id AND h.released_at IS NULL)
    OR EXISTS (SELECT 1 FROM access_bars b WHERE b.transaction_id = o.transaction_id AND b.product_id = NEW.product_id)))
BEGIN
  SELECT RAISE(ABORT, 'commerce_held');
END;
CREATE TRIGGER email_outbox_held BEFORE UPDATE OF status ON email_outbox
WHEN NEW.status = 'sent' AND OLD.template IN ('order_confirmation', 'order_restored') AND EXISTS (
  SELECT 1 FROM orders o JOIN commerce_holds h ON h.transaction_id = o.transaction_id AND h.released_at IS NULL
  WHERE o.id = substr(OLD.dedupe_key, length(OLD.template) + 2, 36))
BEGIN
  SELECT RAISE(ABORT, 'commerce_held');
END;

-- ── Access only through a purchase ──────────────────────────────────────────

CREATE TRIGGER entitlements_purchase_only BEFORE INSERT ON entitlements
WHEN NEW.status IS NOT 'revoked' AND (NEW.source IS NOT 'tebex_purchase' OR NOT EXISTS (
  SELECT 1 FROM order_lines l WHERE l.id = NEW.order_line_id AND l.product_id = NEW.product_id))
BEGIN
  SELECT RAISE(ABORT, 'entitlement_order_state');
END;

-- ── Who owns an order ───────────────────────────────────────────────────────

-- The proof by which a case gave an order its buyer. `register_seq`: the entry of the decision register,
-- a second database, that names the same checkout, account and products.
CREATE TABLE case_links (
  order_id     TEXT NOT NULL PRIMARY KEY REFERENCES orders (id) ON DELETE RESTRICT,
  case_id      TEXT NOT NULL REFERENCES recovery_cases (id) ON DELETE RESTRICT,
  user_id      TEXT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  checkout_id  TEXT NOT NULL REFERENCES checkouts (id) ON DELETE RESTRICT,
  evidence_id  TEXT NOT NULL REFERENCES payment_evidence (event_id) ON DELETE RESTRICT,
  register_seq INTEGER NOT NULL CHECK (register_seq > 0),
  operation    TEXT NOT NULL CHECK (length(operation) = 36),
  created_at   TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT;
-- The claim, the payment and the checkout all name one account, and nobody else has an open claim to it.
CREATE TRIGGER case_links_proof BEFORE INSERT ON case_links
WHEN NOT EXISTS (
  SELECT 1 FROM orders o JOIN checkouts c ON c.id = NEW.checkout_id AND c.user_id = NEW.user_id
  JOIN payment_evidence p ON p.event_id = NEW.evidence_id AND p.transaction_id = o.transaction_id AND p.type = 'payment.completed'
    AND p.source IN ('event', 'lookup') AND p.order_ref = c.order_ref
  JOIN recovery_cases k ON k.id = NEW.case_id AND k.status = 'open' AND k.transaction_id = o.transaction_id
  JOIN case_claims m ON m.case_id = k.id AND m.user_id = NEW.user_id
  WHERE o.id = NEW.order_id AND o.user_id IS NULL AND (o.checkout_id IS NULL OR o.checkout_id = c.id))
  OR EXISTS (SELECT 1 FROM orders x WHERE x.checkout_id = NEW.checkout_id AND x.id <> NEW.order_id AND x.status <> 'declined')
  OR EXISTS (SELECT 1 FROM case_claims m JOIN recovery_cases k ON k.id = m.case_id AND k.status = 'open'
    WHERE k.transaction_id = (SELECT o.transaction_id FROM orders o WHERE o.id = NEW.order_id) AND m.user_id <> NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'order_attribution_fixed');
END;
CREATE TRIGGER case_links_fixed BEFORE UPDATE ON case_links BEGIN SELECT RAISE(ABORT, 'case_record'); END;
CREATE TRIGGER case_links_keep BEFORE DELETE ON case_links BEGIN SELECT RAISE(ABORT, 'case_record'); END;

-- Stronger than the guard of 0029, for every order and code path: whoever names a buyer needs the checkout
-- of that very account. An order that was ever held also needs the proof above. An order whose lost buyer
-- was restricted never gets another one.
CREATE TRIGGER orders_buyer_proof BEFORE UPDATE OF user_id ON orders
WHEN OLD.user_id IS NULL AND NEW.user_id IS NOT NULL AND (
  EXISTS (SELECT 1 FROM commerce_issues i WHERE i.order_id = OLD.id AND i.kind = 'restore_buyer_restricted')
  OR NOT EXISTS (SELECT 1 FROM checkouts c WHERE c.id = NEW.checkout_id AND c.user_id = NEW.user_id
    AND (EXISTS (SELECT 1 FROM payment_evidence p WHERE p.transaction_id = OLD.transaction_id AND p.order_ref = c.order_ref)
      OR EXISTS (SELECT 1 FROM case_links k WHERE k.order_id = OLD.id AND k.user_id = NEW.user_id AND k.checkout_id = c.id)))
  OR (EXISTS (SELECT 1 FROM commerce_holds h WHERE h.transaction_id = OLD.transaction_id)
    AND NOT EXISTS (SELECT 1 FROM case_links k WHERE k.order_id = OLD.id AND k.user_id = NEW.user_id AND k.checkout_id = NEW.checkout_id)))
BEGIN
  SELECT RAISE(ABORT, 'order_attribution_fixed');
END;
CREATE TRIGGER orders_buyer_insert BEFORE INSERT ON orders
WHEN NEW.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM checkouts c WHERE c.id = NEW.checkout_id AND c.user_id = NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'order_attribution_fixed');
END;
-- Only now, so an order was never without one of the two guards.
DROP TRIGGER IF EXISTS orders_restricted_buyer;

-- ── Receipts of the decision register ───────────────────────────────────────

-- The counterpart of one entry in the register (worker/register). Written in the transaction of the change
-- it belongs to. 'pending': the register does not hold the outcome yet. 'barred': proof that the change was
-- not made here and can no longer be made, because its receipt number is taken.
CREATE TABLE commerce_receipts (
  operation  TEXT NOT NULL PRIMARY KEY CHECK (length(operation) = 36),
  -- Null only for a restriction that was set while the register could not be reached.
  seq        INTEGER UNIQUE CHECK (seq IS NULL OR seq > 0),
  epoch      TEXT NOT NULL CHECK (length(epoch) BETWEEN 1 AND 64),
  action     TEXT NOT NULL CHECK (length(action) BETWEEN 3 AND 60),
  refs       TEXT NOT NULL CHECK (json_valid(refs) AND length(refs) <= 4000),
  actor      TEXT CHECK (actor IS NULL OR length(actor) = 36),
  evidence   TEXT CHECK (evidence IS NULL OR length(evidence) <= 80),
  -- The order whose access this decision opens. It counts as held until the register holds the outcome.
  opens      TEXT CHECK (opens IS NULL OR length(opens) = 36),
  state      TEXT NOT NULL CHECK (state IN ('pending', 'final', 'barred')),
  created_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', created_at) = created_at)
) STRICT;
CREATE INDEX idx_commerce_receipts_pending ON commerce_receipts (created_at) WHERE state = 'pending';
CREATE INDEX idx_commerce_receipts_opens ON commerce_receipts (opens) WHERE opens IS NOT NULL AND state = 'pending';
CREATE TRIGGER commerce_receipts_change BEFORE UPDATE ON commerce_receipts
WHEN OLD.state IS NOT 'pending' OR NEW.state NOT IN ('pending', 'final') OR (NEW.state = 'final' AND NEW.seq IS NULL)
  OR (OLD.seq IS NOT NULL AND NEW.seq IS NOT OLD.seq) OR NEW.operation IS NOT OLD.operation OR NEW.epoch IS NOT OLD.epoch
  OR NEW.action IS NOT OLD.action OR NEW.refs IS NOT OLD.refs OR NEW.actor IS NOT OLD.actor OR NEW.evidence IS NOT OLD.evidence
  OR NEW.opens IS NOT OLD.opens OR NEW.created_at IS NOT OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'receipt_fixed');
END;
CREATE TRIGGER commerce_receipts_keep BEFORE DELETE ON commerce_receipts BEGIN SELECT RAISE(ABORT, 'receipt_fixed'); END;

-- The account states the register already holds. `operation` is the entry with the newest one.
CREATE TABLE account_receipts (
  user_id   TEXT NOT NULL PRIMARY KEY CHECK (length(user_id) = 36),
  state     TEXT NOT NULL CHECK (length(state) BETWEEN 3 AND 60),
  operation TEXT NOT NULL CHECK (length(operation) = 36)
) STRICT, WITHOUT ROWID;

-- ── What is shown and what can be used ──────────────────────────────────────

-- The one state that pages, mail and staff show. An end that Tebex did not report is never shown as one.
CREATE VIEW order_standing AS
SELECT o.id AS order_id, o.user_id, o.transaction_id,
  EXISTS (SELECT 1 FROM commerce_holds h WHERE h.transaction_id = o.transaction_id AND h.released_at IS NULL) AS held,
  (SELECT c.reference FROM commerce_holds h JOIN recovery_cases c ON c.id = h.case_id
    WHERE h.transaction_id = o.transaction_id AND h.released_at IS NULL ORDER BY c.opened_at, c.id LIMIT 1) AS reference,
  CASE
    WHEN o.status IN ('refunded', 'charged_back') THEN COALESCE(
      (SELECT p.outcome FROM provider_outcome p WHERE p.transaction_id = o.transaction_id ORDER BY p.outcome = o.status DESC LIMIT 1), 'on_hold')
    WHEN EXISTS (SELECT 1 FROM commerce_holds h WHERE h.transaction_id = o.transaction_id AND h.released_at IS NULL)
      OR EXISTS (SELECT 1 FROM commerce_receipts r WHERE r.opens = o.id AND r.state = 'pending') THEN 'on_hold'
    ELSE o.status
  END AS shown
FROM orders o;

-- Access that can be used now. Every read of access goes through this.
CREATE VIEW usable_access AS
SELECT e.id, e.user_id, e.product_id, e.order_line_id, e.source, e.granted_at
FROM entitlements e
JOIN users u ON u.id = e.user_id AND u.status = 'active'
JOIN order_lines l ON l.id = e.order_line_id AND l.product_id = e.product_id
JOIN orders o ON o.id = l.order_id AND o.status = 'paid' AND o.user_id = e.user_id
JOIN order_standing s ON s.order_id = o.id AND s.shown = 'paid'
WHERE e.status = 'active' AND NOT EXISTS (SELECT 1 FROM access_bars b WHERE b.transaction_id = o.transaction_id AND b.product_id = e.product_id);

-- 0022 text on top of it.
DROP VIEW deliverable;
CREATE VIEW deliverable AS
  SELECT e.id AS entitlement_id, e.user_id, f.id AS file_id, e.product_id
  FROM usable_access e
  JOIN products p ON p.id = e.product_id AND p.rights_status = 'verified'
  JOIN product_rights r ON r.product_id = p.id AND r.delivery = 'site_file'
  JOIN product_files f ON f.product_id = p.id AND f.status = 'active';

-- ── Staff decisions ─────────────────────────────────────────────────────────

-- 0028 text, plus cases, what Tebex reported and the state of the account. The same report again is nothing new.
DROP VIEW order_evidence_version;
CREATE VIEW order_evidence_version AS
SELECT o.id AS order_id, COALESCE((SELECT e.revision FROM order_evidence e WHERE e.order_id = o.id), 0)
  || '.' || (SELECT COUNT(*) FROM commerce_issues i WHERE i.order_id = o.id)
  || '.' || (SELECT COUNT(*) FROM (SELECT DISTINCT p.type, p.price_minor, p.price_currency, p.paid_minor, p.paid_currency, p.order_ref
    FROM payment_evidence p WHERE p.transaction_id = o.transaction_id))
  || '.' || ((SELECT COUNT(*) FROM case_events v JOIN recovery_cases c ON c.id = v.case_id WHERE c.transaction_id = o.transaction_id)
    + (SELECT COUNT(*) FROM case_items i JOIN recovery_cases c ON c.id = i.case_id WHERE c.transaction_id = o.transaction_id))
  || '.' || COALESCE((SELECT substr(u.status, 1, 2) || (SELECT COUNT(*) FROM deletion_requests d WHERE d.user_id = u.id AND d.cancelled_at IS NULL)
    FROM users u WHERE u.id = o.user_id), '-') AS version
FROM orders o;
CREATE VIEW case_version AS
SELECT c.id AS case_id, (SELECT COUNT(*) FROM case_events v WHERE v.case_id = c.id) || '.' || (SELECT COUNT(*) FROM case_items i WHERE i.case_id = c.id)
  || '/' || COALESCE((SELECT v.version FROM orders o JOIN order_evidence_version v ON v.order_id = o.id WHERE o.transaction_id = c.transaction_id), '-') AS version
FROM recovery_cases c;

-- Four new actions, so the closed list of 0022 is rebuilt. Every row is kept as it is.
CREATE TABLE decision_evidence_old (operation TEXT NOT NULL PRIMARY KEY, version TEXT NOT NULL) STRICT;
INSERT INTO decision_evidence_old SELECT operation, version FROM decision_evidence;
DROP TRIGGER staff_confirmation_complete;
DROP TRIGGER staff_confirmation_evidence;
DROP TABLE decision_evidence;
CREATE TABLE staff_confirmations_new (
  operation  TEXT NOT NULL PRIMARY KEY REFERENCES activity_log (id),
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  actor      TEXT NOT NULL CHECK (length(actor) = 36),
  action     TEXT NOT NULL CHECK (action IN ('order.status','order.attribute','order.reconcile','refund.decide','entitlement.grant','entitlement.revoke','package.map',
   'package.sync','rights.verify','product.status','file.publish','file.withdraw','issue.resolve','order.pause','case.link','case.settle','recovery.open')),
  target     TEXT NOT NULL CHECK (length(target) BETWEEN 1 AND 200),
  issued_at  TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', issued_at) = issued_at),
  expires_at TEXT NOT NULL CHECK (strftime('%Y-%m-%dT%H:%M:%fZ', expires_at) = expires_at AND expires_at > issued_at
    AND round((julianday(expires_at) - julianday(issued_at)) * 86400000) <= 300000),
  used_at    TEXT CHECK (used_at IS NULL OR (used_at >= issued_at AND used_at < expires_at))
) STRICT;
INSERT INTO staff_confirmations_new SELECT operation, session_id, actor, action, target, issued_at, expires_at, used_at FROM staff_confirmations;
DROP TABLE staff_confirmations;
ALTER TABLE staff_confirmations_new RENAME TO staff_confirmations;
CREATE INDEX idx_staff_confirmations_open ON staff_confirmations (session_id, action, target) WHERE used_at IS NULL;
CREATE TABLE decision_evidence (
  operation TEXT NOT NULL PRIMARY KEY REFERENCES staff_confirmations (operation) ON DELETE CASCADE,
  version   TEXT NOT NULL
) STRICT;
INSERT INTO decision_evidence SELECT operation, version FROM decision_evidence_old;
DROP TABLE decision_evidence_old;

-- 0022 text.
CREATE TRIGGER staff_confirmation_insert BEFORE INSERT ON staff_confirmations
WHEN NEW.used_at IS NOT NULL OR EXISTS (SELECT 1 FROM staff_confirmations WHERE operation = NEW.operation)
  OR NOT EXISTS (SELECT 1 FROM staff_context c JOIN staff_proofs p ON p.operation = c.operation
    WHERE c.operation = NEW.operation AND c.parent = NEW.session_id AND c.actor = NEW.actor
      AND c.action = NEW.action AND c.target = NEW.target AND c.at_time = NEW.issued_at)
BEGIN
  SELECT RAISE(ABORT, 'staff_confirmation');
END;
-- 0022 text, plus the receipt: a confirmed change without its entry in the register is refused. Only a
-- change that takes something away may go ahead while the register cannot be reached.
CREATE TRIGGER staff_confirmation_use BEFORE UPDATE ON staff_confirmations
WHEN OLD.used_at IS NOT NULL OR NEW.used_at IS NULL
  OR NEW.operation IS NOT OLD.operation OR NEW.session_id IS NOT OLD.session_id OR NEW.actor IS NOT OLD.actor
  OR NEW.action IS NOT OLD.action OR NEW.target IS NOT OLD.target OR NEW.issued_at IS NOT OLD.issued_at
  OR NEW.expires_at IS NOT OLD.expires_at
  OR NOT EXISTS (SELECT 1 FROM commerce_receipts r WHERE r.operation = NEW.operation AND r.state = 'pending' AND r.action = NEW.action AND r.actor = NEW.actor
    AND (r.seq IS NOT NULL OR NEW.action IN ('order.pause', 'entitlement.revoke', 'file.withdraw')
      OR (NEW.action = 'product.status' AND NEW.target GLOB '*:draft') OR (NEW.action = 'package.map' AND NEW.target GLOB '*:')))
  OR NOT EXISTS (SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id JOIN staff_owners o ON o.user_id = u.id
    WHERE s.id = NEW.session_id AND s.user_id = NEW.actor AND s.kind = 'staff' AND s.state = 'active'
      AND s.mfa_verified_at IS NOT NULL AND s.revoked_at IS NULL AND s.security_version = u.security_version
      AND s.idle_expires_at > NEW.used_at AND s.absolute_expires_at > NEW.used_at)
BEGIN
  SELECT RAISE(ABORT, 'staff_confirmation');
END;
CREATE TRIGGER staff_confirmation_complete BEFORE DELETE ON staff_context
WHEN OLD.action IN ('order.status','order.attribute','order.reconcile','refund.decide','entitlement.grant','entitlement.revoke','package.map',
   'package.sync','rights.verify','product.status','file.publish','file.withdraw','issue.resolve','order.pause','case.link','case.settle','recovery.open')
  AND (EXISTS (SELECT 1 FROM staff_challenges WHERE session_id = OLD.parent)
    OR NOT EXISTS (SELECT 1 FROM staff_confirmations WHERE operation = OLD.operation AND used_at IS NULL))
BEGIN
  SELECT RAISE(ABORT, 'staff_incomplete');
END;
-- 0028 text, also for the decisions on a case.
CREATE TRIGGER staff_confirmation_evidence AFTER INSERT ON staff_confirmations WHEN NEW.action IN ('order.status', 'case.link', 'case.settle')
BEGIN
  INSERT INTO decision_evidence (operation, version)
  SELECT NEW.operation, v.version FROM order_evidence_version v WHERE NEW.action = 'order.status' AND v.order_id = substr(NEW.target, 1, 36)
  UNION ALL SELECT NEW.operation, v.version FROM case_version v WHERE NEW.action <> 'order.status' AND v.case_id = substr(NEW.target, 1, 36);
END;

-- 0022 text without 'order.attribute' and 'entitlement.grant', and with the four new actions.
DROP TRIGGER staff_context_session;
CREATE TRIGGER staff_context_session BEFORE INSERT ON staff_context
WHEN NEW.actor<>'offline' AND NOT EXISTS(
 SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id JOIN staff_verified v ON v.id=u.id
 LEFT JOIN staff_bindings b ON b.session_id=s.id
 WHERE s.id=NEW.parent AND s.user_id=NEW.actor AND u.security_version=s.security_version
 AND s.revoked_at IS NULL AND s.created_at<=NEW.at_time AND s.idle_expires_at>NEW.at_time AND s.absolute_expires_at>NEW.at_time
 AND ((NEW.action='start' AND s.kind='customer' AND s.state='active'
   AND EXISTS(SELECT 1 FROM auth_tokens t WHERE t.user_id=s.user_id AND t.purpose='login'
     AND t.consumed_at=s.proof_at AND t.security_version=s.security_version AND t.binding_hash=NEW.binding
     AND s.proof_at>strftime('%Y-%m-%dT%H:%M:%fZ',NEW.at_time,'-5 minutes')))
 OR (s.kind='staff' AND b.binding=NEW.binding AND (
   NEW.action IN ('options','refresh','logout')
   OR (s.state='mfa_pending' AND NEW.action IN ('invalid-code','recover'))
   OR (EXISTS(SELECT 1 FROM staff_challenges h WHERE h.session_id=s.id
       AND h.issued<=NEW.at_time AND h.expires>NEW.at_time AND json_extract(h.intent,'$.action')=NEW.action
       AND (NEW.action='drop-key' OR coalesce(json_extract(h.intent,'$.target'),NEW.actor)=NEW.target))
     AND ((NEW.action='authenticate' AND s.state='mfa_pending')
       OR (NEW.action='register' AND s.state IN ('enrollment','recovery'))
       OR (s.state='active' AND s.mfa_verified_at IS NOT NULL
         AND EXISTS(SELECT 1 FROM staff_owners WHERE user_id=s.user_id)
         AND NEW.action IN ('invite','grant','remove','suspend','ban','restore','hold','release','codes','register','drop-key',
           'order.status','order.reconcile','refund.decide','entitlement.revoke','package.map',
           'package.sync','rights.verify','product.status','file.publish','file.withdraw','issue.resolve',
           'order.pause','case.link','case.settle','recovery.open'))))))))
BEGIN
  SELECT RAISE(ABORT,'staff_proof');
END;

-- A case ends only with the passkey confirmation of exactly that case and outcome, used in the same transaction.
CREATE TRIGGER recovery_cases_settle BEFORE UPDATE ON recovery_cases
WHEN OLD.status = 'settled' OR NEW.id IS NOT OLD.id OR NEW.reference IS NOT OLD.reference OR NEW.subject IS NOT OLD.subject
  OR NEW.opened_at IS NOT OLD.opened_at OR (OLD.user_id IS NOT NULL AND NEW.user_id IS NOT OLD.user_id)
  OR (OLD.transaction_id IS NOT NULL AND NEW.transaction_id IS NOT OLD.transaction_id)
  OR (NEW.status = 'settled' AND NOT EXISTS (SELECT 1 FROM staff_confirmations s WHERE s.action = 'case.settle'
    AND s.target = OLD.id || ':' || NEW.outcome AND s.actor = NEW.settled_by AND s.used_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM recovery_cases c WHERE c.id <> OLD.id AND c.settled_at = s.used_at AND c.subject = OLD.subject)))
BEGIN
  SELECT RAISE(ABORT, 'case_record');
END;

-- ── Closed database ─────────────────────────────────────────────────────────

-- 0025 to 0027 stop orders, events, issues, requests and staff changes. These are the remaining ways to
-- start or open something. Cases, holds and everything that takes access away still work.
CREATE TRIGGER checkouts_closed_insert BEFORE INSERT ON checkouts
WHEN EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;
CREATE TRIGGER checkouts_closed_update BEFORE UPDATE OF status ON checkouts
WHEN NEW.status IN ('open', 'redirected', 'completed') AND EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;
-- A checkout whose payment a case holds, or that already has a payment, never gets a payment page again.
CREATE TRIGGER checkouts_held_redirect BEFORE UPDATE OF status ON checkouts
WHEN NEW.status = 'redirected' AND (
  EXISTS (SELECT 1 FROM case_items i JOIN commerce_holds h ON h.case_id = i.case_id AND h.released_at IS NULL
    WHERE i.entity = 'checkout' AND i.entity_id IN (NEW.id, NEW.order_ref))
  OR EXISTS (SELECT 1 FROM orders o JOIN commerce_holds h ON h.transaction_id = o.transaction_id AND h.released_at IS NULL WHERE o.checkout_id = NEW.id)
  OR EXISTS (SELECT 1 FROM payment_evidence p JOIN commerce_holds h ON h.transaction_id = p.transaction_id AND h.released_at IS NULL WHERE p.order_ref = NEW.order_ref)
  OR EXISTS (SELECT 1 FROM orders o WHERE o.checkout_id = NEW.id AND o.status <> 'declined'))
BEGIN
  SELECT RAISE(ABORT, 'commerce_held');
END;
CREATE TRIGGER entitlements_closed_insert BEFORE INSERT ON entitlements
WHEN NEW.status = 'active' AND EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;
CREATE TRIGGER entitlements_closed_update BEFORE UPDATE OF status ON entitlements
WHEN NEW.status = 'active' AND OLD.status IS NOT 'active' AND EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed')
BEGIN
  SELECT RAISE(ABORT, 'commerce_closed');
END;

-- Signed events that arrived while this database was not in use. They are not applied: Tebex sends them again.
CREATE TABLE refused_events (
  event_id    TEXT NOT NULL PRIMARY KEY CHECK (length(event_id) BETWEEN 1 AND 200),
  type        TEXT NOT NULL CHECK (length(type) BETWEEN 1 AND 100),
  facts       TEXT,
  received_at TEXT NOT NULL CHECK (received_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z')
) STRICT, WITHOUT ROWID;

-- Exact membership at the final write, including events received within the cutoff millisecond.
CREATE VIEW recovery_boundary AS SELECT json_array(
  (SELECT json_group_array(json_array(event_id,type,received_at,facts) ORDER BY event_id) FROM refused_events),
  (SELECT json_group_array(json_array(id,status,user_id) ORDER BY id) FROM recovery_cases),
  (SELECT json_group_array(id ORDER BY id) FROM case_items),
  (SELECT json_group_array(id ORDER BY id) FROM case_claims),
  (SELECT json_group_array(id ORDER BY id) FROM case_events),
  (SELECT json_group_array(json_array(case_id,transaction_id,released_at) ORDER BY case_id,transaction_id) FROM commerce_holds),
  (SELECT json_group_array(json_array(operation,state) ORDER BY operation) FROM commerce_receipts WHERE action <> 'recovery.open')
) AS value;

-- One comparison whose cases are in place, and its way to an open store (lib/commerce-recovery.ts).
CREATE TABLE recovery_runs (
  id                 TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  epoch              TEXT NOT NULL CHECK (length(epoch) BETWEEN 1 AND 64 AND epoch <> 'closed'),
  fingerprint        TEXT NOT NULL CHECK (length(fingerprint) = 64 AND fingerprint NOT GLOB '*[^0-9a-f]*'),
  cutoff             TEXT NOT NULL CHECK (cutoff GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  boundary           TEXT NOT NULL,
  register_hash      TEXT NOT NULL,
  snapshot_hash      TEXT NOT NULL,
  -- Reasons why the store as a whole may not open. Anything but 0 can never be approved.
  blockers           INTEGER NOT NULL CHECK (blockers >= 0),
  findings           INTEGER NOT NULL CHECK (findings >= 0),
  applied_by         TEXT NOT NULL CHECK (length(applied_by) BETWEEN 3 AND 100),
  created_at         TEXT NOT NULL CHECK (created_at GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*Z'),
  second_fingerprint TEXT,
  second_by          TEXT CHECK (second_by IS NULL OR length(second_by) BETWEEN 3 AND 100),
  second_at          TEXT,
  operation          TEXT UNIQUE CHECK (operation IS NULL OR length(operation) = 36),
  state              TEXT NOT NULL DEFAULT 'checked' CHECK (state IN ('checked', 'confirmed', 'approved', 'opened', 'stale')),
  CHECK (state NOT IN ('confirmed', 'approved', 'opened') OR (blockers = 0 AND second_fingerprint = fingerprint AND second_by IS NOT NULL
    AND lower(trim(second_by)) <> lower(trim(applied_by)) AND second_at IS NOT NULL)),
  CHECK (state NOT IN ('approved', 'opened') OR operation IS NOT NULL)
) STRICT;
CREATE UNIQUE INDEX idx_recovery_runs_live ON recovery_runs (epoch) WHERE state <> 'stale';
CREATE TRIGGER recovery_runs_insert BEFORE INSERT ON recovery_runs
WHEN NEW.state IS NOT 'checked' OR NOT EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed' AND refused_epoch = NEW.epoch)
  OR EXISTS (SELECT 1 FROM commerce_receipts WHERE epoch = NEW.epoch AND action <> 'recovery.open')
BEGIN
  SELECT RAISE(ABORT, 'recovery_run');
END;
CREATE TRIGGER recovery_runs_change BEFORE UPDATE ON recovery_runs
WHEN NEW.boundary IS NOT OLD.boundary OR NEW.register_hash IS NOT OLD.register_hash OR NEW.snapshot_hash IS NOT OLD.snapshot_hash
  OR NEW.id IS NOT OLD.id OR NEW.epoch IS NOT OLD.epoch OR NEW.fingerprint IS NOT OLD.fingerprint OR NEW.cutoff IS NOT OLD.cutoff
  OR NEW.blockers IS NOT OLD.blockers OR NEW.findings IS NOT OLD.findings OR NEW.applied_by IS NOT OLD.applied_by
  OR NOT ((OLD.state = 'checked' AND NEW.state IN ('confirmed', 'stale')) OR (OLD.state = 'confirmed' AND NEW.state IN ('approved', 'stale'))
    OR (OLD.state = 'approved' AND NEW.state IN ('opened', 'stale')))
  OR (NEW.state = 'approved' AND NOT EXISTS (SELECT 1 FROM staff_confirmations s WHERE s.operation = NEW.operation AND s.action = 'recovery.open'
    AND s.target = OLD.id || ':' || OLD.fingerprint AND s.used_at IS NOT NULL))
BEGIN
  SELECT RAISE(ABORT, 'recovery_run');
END;
CREATE TRIGGER recovery_runs_keep BEFORE DELETE ON recovery_runs BEGIN SELECT RAISE(ABORT, 'recovery_run'); END;

-- A database opens for another epoch only through an approved run whose approval the register already holds.
CREATE TRIGGER commerce_state_opening BEFORE UPDATE OF data_epoch ON commerce_state
WHEN NEW.data_epoch IS NOT 'closed' AND NEW.data_epoch IS NOT OLD.data_epoch AND NOT (OLD.data_epoch = 'closed' AND EXISTS (
  SELECT 1 FROM recovery_runs r JOIN commerce_receipts c ON c.operation = r.operation AND c.state = 'final' AND c.action = 'recovery.open'
  WHERE r.epoch = NEW.data_epoch AND r.state = 'approved' AND r.boundary = (SELECT value FROM recovery_boundary)
    AND NOT EXISTS (SELECT 1 FROM refused_events e WHERE e.received_at > r.cutoff)))
BEGIN
  SELECT RAISE(ABORT, 'commerce_opening');
END;

-- ── What earlier versions left open ─────────────────────────────────────────

-- Orders that staff closed as refunded or charged back, orders that waited for the retired restore
-- procedure, and its open questions. Status, times and decisions stay as they are.
INSERT INTO recovery_cases (id, reference, subject, transaction_id, user_id, next_action, respond_by, resolve_by, opened_at)
SELECT lower(substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-4' || substr(h, 14, 3) || '-8' || substr(h, 18, 3) || '-' || substr(h, 21, 12)),
  'RC-' || substr(h, 23, 10), 'payment:' || tx, tx, user_id, 'Compare this payment with Tebex',
  strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+2 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+14 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM (SELECT hex(randomblob(16)) AS h, o.transaction_id AS tx, o.user_id FROM orders o
  WHERE (o.status IN ('refunded', 'charged_back') AND NOT EXISTS (SELECT 1 FROM payment_evidence p WHERE p.event_id = 'record:closed:' || o.id))
    OR EXISTS (SELECT 1 FROM order_evidence e WHERE e.order_id = o.id AND e.recovery IS NOT NULL)
    OR EXISTS (SELECT 1 FROM commerce_issues i WHERE i.order_id = o.id AND i.status = 'open' AND i.kind GLOB 'restore_*'));
INSERT INTO case_items (id, case_id, code, entity, entity_id, detail, source, created_at)
SELECT lower(substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-4' || substr(h, 14, 3) || '-8' || substr(h, 18, 3) || '-' || substr(h, 21, 12)),
  case_id, code, 'order', order_id, detail, 'migration', opened_at
FROM (
  SELECT hex(randomblob(16)) AS h, c.id AS case_id, c.opened_at, o.id AS order_id,
    'closed_without_tebex' AS code, 'Closed by staff as ' || o.status || '. Tebex has not reported that' AS detail
  FROM recovery_cases c JOIN orders o ON o.transaction_id = c.transaction_id
  WHERE o.status IN ('refunded', 'charged_back') AND NOT EXISTS (SELECT 1 FROM payment_evidence p WHERE p.event_id = 'record:closed:' || o.id)
  UNION ALL
  SELECT hex(randomblob(16)), c.id, c.opened_at, o.id, 'restore_unfinished', 'Waited for "' || e.recovery || '" of the retired restore procedure'
  FROM recovery_cases c JOIN orders o ON o.transaction_id = c.transaction_id JOIN order_evidence e ON e.order_id = o.id WHERE e.recovery IS NOT NULL
  UNION ALL
  SELECT hex(randomblob(16)), c.id, c.opened_at, o.id, i.kind, substr(i.note, 1, 1900) || ' (issue ' || i.id || ')'
  FROM recovery_cases c JOIN orders o ON o.transaction_id = c.transaction_id JOIN commerce_issues i ON i.order_id = o.id
  WHERE i.status = 'open' AND i.kind GLOB 'restore_*');
INSERT INTO case_events (id, case_id, kind, actor, note, created_at)
SELECT lower(substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-4' || substr(h, 14, 3) || '-8' || substr(h, 18, 3) || '-' || substr(h, 21, 12)),
  id, 'opened', 'system', 'Migration 0030', opened_at FROM (SELECT hex(randomblob(16)) AS h, id, opened_at FROM recovery_cases);
INSERT INTO commerce_holds (case_id, transaction_id, created_at) SELECT id, transaction_id, opened_at FROM recovery_cases;
-- Nobody is told of a refund or chargeback that Tebex has not reported.
UPDATE email_outbox SET status = 'failed' WHERE status = 'pending' AND template IN ('order_refunded', 'order_charged_back') AND EXISTS (
  SELECT 1 FROM orders o JOIN commerce_holds h ON h.transaction_id = o.transaction_id WHERE o.id = substr(dedupe_key, length(template) + 2, 36));

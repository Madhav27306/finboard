-- Outbound wires requested from a studio account.
-- Only the last four digits of the beneficiary account and routing numbers are stored.

CREATE TABLE wire_requests (
  id INTEGER PRIMARY KEY,
  from_account_id INTEGER NOT NULL REFERENCES accounts (id),
  beneficiary_name TEXT NOT NULL,
  beneficiary_bank TEXT NOT NULL,
  beneficiary_account_last4 TEXT NOT NULL CHECK (length(beneficiary_account_last4) = 4),
  beneficiary_routing_last4 TEXT NOT NULL CHECK (length(beneficiary_routing_last4) = 4),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (length(currency) = 3),
  memo TEXT,
  status TEXT NOT NULL CHECK (status IN (
    'draft',
    'pending_approval',
    'approved',
    'sent',
    'rejected',
    'cancelled'
  )),
  requested_by TEXT NOT NULL,
  requested_at TEXT NOT NULL,
  decided_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (
    (status IN ('draft', 'pending_approval') AND decided_at IS NULL)
    OR (status IN ('approved', 'sent', 'rejected') AND decided_at IS NOT NULL)
    OR status = 'cancelled'
  )
);

CREATE INDEX idx_wire_requests_status
  ON wire_requests (status, requested_at DESC);

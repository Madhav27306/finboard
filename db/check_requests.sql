-- Outbound checks drawn on a studio checking or savings account.
-- The payee address is the mailing address printed on the check.

CREATE TABLE check_requests (
  id INTEGER PRIMARY KEY,
  from_account_id INTEGER NOT NULL REFERENCES accounts (id),
  payee_name TEXT NOT NULL,
  payee_address TEXT NOT NULL,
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

CREATE INDEX idx_check_requests_status
  ON check_requests (status, requested_at DESC);

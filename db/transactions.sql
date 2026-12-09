-- Posted and pending activity. amount_cents is a signed cash-flow:
-- deposits and paydowns are positive, withdrawals and card charges are negative.

CREATE TABLE transactions (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts (id),
  posted_on TEXT NOT NULL CHECK (posted_on GLOB '????-??-??'),
  description TEXT NOT NULL,
  payee TEXT NOT NULL,
  category TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('pending', 'posted')),
  reference TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_transactions_account_posted
  ON transactions (account_id, posted_on DESC);

CREATE INDEX idx_transactions_status
  ON transactions (status);

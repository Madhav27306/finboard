-- Fieldnote Studio LLC books.
-- Cash-flow sign for every account, including the card: inflows are positive,
-- outflows are negative. Amounts elsewhere in this ledger are integer cents.
-- The seed script turns on PRAGMA foreign_keys before loading these files.

CREATE TABLE accounts (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('checking', 'savings', 'credit')),
  institution TEXT NOT NULL,
  last4 TEXT NOT NULL CHECK (length(last4) = 4),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (length(currency) = 3),
  opened_on TEXT NOT NULL CHECK (opened_on GLOB '????-??-??'),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

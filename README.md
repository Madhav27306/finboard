# FinBoard

Small-business finance dashboard for Fieldnote Studio’s sample books. The Transactions page searches the local SQLite ledger. Accounts is still a placeholder.

## Run

```bash
npm install
npm run db:seed
npm run dev
```

Vite prints a local URL. The dev server reads `data/finboard.sqlite` at `/api/transactions` and `/api/filters`. The seed script rebuilds that file from the SQL files. The database stays on this machine and is not committed.

Requires Node.js 22.13 or newer, which includes `node:sqlite`. No database server is required.

## Ledger

| File | Contents |
| --- | --- |
| `db/accounts.sql` | Checking, savings, and credit accounts |
| `db/transactions.sql` | Posted and pending activity |
| `db/wire_requests.sql` | Outbound wire requests |
| `db/seed.sql` | Sample books for October–December 2026 |

Amounts are integer cents. Inflows are positive and outflows are negative, including card charges. Wire rows store only the last four digits of beneficiary account and routing numbers.

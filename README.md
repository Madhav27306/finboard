# FinBoard

FinBoard is the bookkeeping desk for Fieldnote Studio, a small Seattle brand studio. It searches the local ledger, moves money by wire or check, and lets an admin flag, freeze, or close an account. Balances for the Accounts page are still a placeholder.

The books are a local SQLite file. Nothing in this app calls a bank. Sending a payment validates the instruction with a Harborlight Payments stub and records that provider’s reference.

## Setup

Requires Node.js 22.13 or newer. `node:sqlite` ships with that runtime, so there is no database server to install.

```bash
npm install
npm run db:seed
npm run dev
```

`npm run dev` prints a local URL, usually http://localhost:5173/. The seed script deletes `data/finboard.sqlite` and rebuilds it from `db/*.sql`. That file stays on this machine and is not committed.

```bash
npm test
npm run lint
npm run build
```

## What you can do

| Page | What it does |
| --- | --- |
| Transactions | Search the register by payee, description, reference, or category, and filter by account, status, direction, and date. The query lives in the URL. |
| Payments | Draft, submit, approve, reject, cancel, and send wires and checks. Only an active checking or savings account can move money. Sending posts the outflow. |
| Admin | Flag an account with a reason, or set it active, frozen, or closed. |
| Accounts | Placeholder for a later balance view. |

Sample books cover October–December 2026. Payroll starts frozen and flagged. The studio card is flagged and still active. One wire, to Mara Ellison, is already sent.

## Architecture

The browser and the API share one process during development. Vite serves the React app and mounts the ledger API as Connect middleware.

```
React pages
  src/domain     branded cents, ids, and dates; the ledger query and cash-flow unions
  src/api        typed fetch clients for search, payments, and admin
        │
        ▼
server/ledgerApi.ts    HTTP routes under /api
server/api.ts          SQL, the payment state machine, and account flags
server/provider.ts     Harborlight Payments stub
        │
        ▼
data/finboard.sqlite   accounts, transactions, wire_requests, check_requests
```

A wire or check moves `draft → pending_approval → approved → sent`. Reject and cancel stop the request. `sent`, `rejected`, and `cancelled` are final. On send, `server/api.ts` builds an instruction and calls `submitPayment`. The stub checks the amount, currency, origin account, and either the beneficiary or the payee. It does not open a socket. An accepted instruction returns a reference such as `HLP-W-1`. The API stores that reference on the request, posts a negative transaction, and commits. A validation failure returns 400 and rolls the status change back.

Amounts are integer cents. Inflows are positive and outflows are negative, including card charges. Wire rows keep only the last four digits of the beneficiary account and routing numbers.

| File | Contents |
| --- | --- |
| `db/accounts.sql` | Checking, savings, and credit accounts, plus state and review flag |
| `db/transactions.sql` | Posted and pending activity |
| `db/wire_requests.sql` | Outbound wires and the provider reference once sent |
| `db/check_requests.sql` | Outbound checks and the provider reference once sent |
| `db/seed.sql` | Sample books for October–December 2026 |

The domain types that keep those rules in TypeScript live in `src/domain/brand.ts` and `src/domain/ledger.ts`. `npm test` covers those parsers and the provider stub.

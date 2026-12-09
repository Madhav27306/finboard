import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dbPath = join(root, 'data', 'finboard.sqlite')
const files = ['accounts.sql', 'transactions.sql', 'wire_requests.sql', 'check_requests.sql', 'seed.sql']

mkdirSync(dirname(dbPath), { recursive: true })
rmSync(dbPath, { force: true })

const db = new DatabaseSync(dbPath)

try {
  db.exec('PRAGMA foreign_keys = ON;')
  for (const file of files) {
    db.exec(readFileSync(join(root, 'db', file), 'utf8'))
  }

  const counts = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM accounts) AS accounts,
      (SELECT COUNT(*) FROM transactions) AS transactions,
      (SELECT COUNT(*) FROM wire_requests) AS wire_requests,
      (SELECT COUNT(*) FROM check_requests) AS check_requests
  `).get()

  const balances = db.prepare(`
    SELECT a.name, COUNT(t.id) AS txn_count, COALESCE(SUM(t.amount_cents), 0) AS balance_cents
    FROM accounts a
    LEFT JOIN transactions t ON t.account_id = a.id
    GROUP BY a.id
    ORDER BY a.id
  `).all()

  console.log(`Seeded ${dbPath}`)
  console.log(
    `${counts.accounts} accounts, ${counts.transactions} transactions, ${counts.wire_requests} wire requests, ${counts.check_requests} check requests`,
  )
  for (const row of balances) {
    const sign = row.balance_cents < 0 ? '-' : ''
    const dollars = (Math.abs(row.balance_cents) / 100).toFixed(2)
    console.log(`  ${row.name}: ${row.txn_count} transactions, ${sign}$${dollars}`)
  }
} finally {
  db.close()
}

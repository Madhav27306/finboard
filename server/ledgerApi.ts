import { existsSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import type { Connect, Plugin } from 'vite'

type Direction = 'inflow' | 'outflow'
type Status = 'pending' | 'posted'

type TransactionQuery = {
  text: string
  accountId: number | null
  status: Status | null
  category: string | null
  from: string | null
  to: string | null
  direction: Direction | null
}

type QueryResult = { ok: true; query: TransactionQuery } | { ok: false; message: string }

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

const SEARCH_SQL = `
  SELECT
    t.id AS id,
    t.account_id AS accountId,
    a.name AS accountName,
    a.account_type AS accountType,
    a.last4 AS last4,
    t.posted_on AS postedOn,
    t.description AS description,
    t.payee AS payee,
    t.category AS category,
    t.amount_cents AS amountCents,
    t.status AS status,
    t.reference AS reference
  FROM transactions AS t
  JOIN accounts AS a ON a.id = t.account_id
  WHERE (
      ? = ''
      OR t.payee LIKE ? ESCAPE '\\'
      OR t.description LIKE ? ESCAPE '\\'
      OR IFNULL(t.reference, '') LIKE ? ESCAPE '\\'
      OR t.category LIKE ? ESCAPE '\\'
    )
    AND (? IS NULL OR t.account_id = ?)
    AND (? IS NULL OR t.status = ?)
    AND (? IS NULL OR t.category = ?)
    AND (? IS NULL OR t.posted_on >= ?)
    AND (? IS NULL OR t.posted_on <= ?)
    AND (
      ? IS NULL
      OR (? = 'inflow' AND t.amount_cents > 0)
      OR (? = 'outflow' AND t.amount_cents < 0)
    )
  ORDER BY t.posted_on DESC, t.id DESC
`

export function ledgerApiPlugin(): Plugin {
  return {
    name: 'finboard-ledger-api',
    configureServer(server) {
      server.middlewares.use(handleLedgerRequest)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handleLedgerRequest)
    },
  }
}

function handleLedgerRequest(
  req: IncomingMessage,
  res: ServerResponse,
  next: Connect.NextFunction,
): void {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (!url.pathname.startsWith('/api/')) {
    next()
    return
  }
  if (req.method !== 'GET') {
    send(res, 405, { error: 'Use GET for ledger queries.' })
    return
  }

  try {
    if (url.pathname === '/api/filters') {
      send(res, 200, readFilters())
      return
    }
    if (url.pathname === '/api/transactions') {
      const parsed = parseQuery(url.searchParams)
      if (!parsed.ok) {
        send(res, 400, { error: parsed.message })
        return
      }
      send(res, 200, readTransactions(parsed.query))
      return
    }
    send(res, 404, { error: 'Unknown ledger endpoint.' })
  } catch (error) {
    const missing = error instanceof LedgerMissingError
    send(res, missing ? 503 : 500, {
      error: missing ? error.message : 'The local ledger could not be read.',
    })
  }
}

function readFilters(): { accounts: unknown[]; categories: string[] } {
  return withDatabase((db) => {
    const accounts = db
      .prepare(
        `SELECT id, name, account_type AS accountType, last4
         FROM accounts
         ORDER BY id`,
      )
      .all()
    const categories = db
      .prepare(`SELECT DISTINCT category FROM transactions ORDER BY category`)
      .all()
      .map((row) => String(row.category))
    return { accounts, categories }
  })
}

function readTransactions(query: TransactionQuery): {
  transactions: unknown[]
  matched: number
  total: number
} {
  const like = likePattern(query.text)
  return withDatabase((db) => {
    const transactions = db.prepare(SEARCH_SQL).all(
      query.text,
      like,
      like,
      like,
      like,
      query.accountId,
      query.accountId,
      query.status,
      query.status,
      query.category,
      query.category,
      query.from,
      query.from,
      query.to,
      query.to,
      query.direction,
      query.direction,
      query.direction,
    )
    const totalRow = db.prepare(`SELECT COUNT(*) AS total FROM transactions`).get()
    const total = Number(totalRow?.total ?? 0)
    return { transactions, matched: transactions.length, total }
  })
}

function withDatabase<T>(read: (db: DatabaseSync) => T): T {
  const dbPath = join(process.cwd(), 'data', 'finboard.sqlite')
  if (!existsSync(dbPath)) {
    throw new LedgerMissingError('Ledger file is missing. Run npm run db:seed.')
  }
  const db = new DatabaseSync(dbPath, { readOnly: true })
  try {
    return read(db)
  } finally {
    db.close()
  }
}

function parseQuery(params: URLSearchParams): QueryResult {
  const text = params.get('q')?.trim() ?? ''
  const accountId = parseOptionalId(params.get('accountId'))
  if (accountId === 'invalid') return { ok: false, message: 'accountId must be a positive integer.' }
  const status = parseOptionalStatus(params.get('status'))
  if (status === 'invalid') return { ok: false, message: 'status must be posted or pending.' }
  const direction = parseOptionalDirection(params.get('direction'))
  if (direction === 'invalid') return { ok: false, message: 'direction must be inflow or outflow.' }
  const from = parseOptionalDate(params.get('from'))
  if (from === 'invalid') return { ok: false, message: 'from must be a YYYY-MM-DD date.' }
  const to = parseOptionalDate(params.get('to'))
  if (to === 'invalid') return { ok: false, message: 'to must be a YYYY-MM-DD date.' }
  const category = params.get('category')?.trim() ?? ''
  return {
    ok: true,
    query: {
      text,
      accountId,
      status,
      category: category === '' ? null : category,
      from,
      to,
      direction,
    },
  }
}

function parseOptionalId(value: string | null): number | null | 'invalid' {
  if (value === null || value === '') return null
  if (!/^[1-9]\d*$/.test(value)) return 'invalid'
  return Number(value)
}

function parseOptionalStatus(value: string | null): Status | null | 'invalid' {
  if (value === null || value === '') return null
  if (value === 'posted' || value === 'pending') return value
  return 'invalid'
}

function parseOptionalDirection(value: string | null): Direction | null | 'invalid' {
  if (value === null || value === '') return null
  if (value === 'inflow' || value === 'outflow') return value
  return 'invalid'
}

function parseOptionalDate(value: string | null): string | null | 'invalid' {
  if (value === null || value === '') return null
  if (!ISO_DATE.test(value)) return 'invalid'
  return value
}

function likePattern(text: string): string {
  const escaped = text.replace(/[\\%_]/g, (char) => `\\${char}`)
  return `%${escaped}%`
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

class LedgerMissingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LedgerMissingError'
  }
}

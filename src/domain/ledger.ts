import {
  parseAccountId,
  parseCents,
  parseIsoDate,
  type AccountId,
  type Cents,
  type IsoDate,
  type TransactionId,
} from './brand.ts'

export type AccountType = 'checking' | 'savings' | 'credit'

export type Direction = 'inflow' | 'outflow'

export type CashFlow =
  | { direction: 'inflow'; amount: Cents }
  | { direction: 'outflow'; amount: Cents }
  | { direction: 'flat'; amount: Cents }

export type AccountRef = {
  id: AccountId
  name: string
  accountType: AccountType
  last4: string
}

type TransactionBase = {
  id: TransactionId
  account: AccountRef
  description: string
  payee: string
  category: string
  reference: string | null
  flow: CashFlow
}

export type LedgerTransaction =
  | (TransactionBase & { status: 'posted'; postedOn: IsoDate })
  | (TransactionBase & { status: 'pending'; expectedOn: IsoDate })

export type TransactionQuery = {
  text: string
  accountId: AccountId | null
  status: LedgerTransaction['status'] | null
  category: string | null
  from: IsoDate | null
  to: IsoDate | null
  direction: Direction | null
}

export type FilterOptions = {
  accounts: AccountRef[]
  categories: string[]
}

export type TransactionSearchResult = {
  transactions: LedgerTransaction[]
  matched: number
  total: number
}

export type CashSummary = {
  count: number
  inflow: Cents
  outflow: Cents
  includesPending: boolean
}

export const emptyQuery: TransactionQuery = {
  text: '',
  accountId: null,
  status: null,
  category: null,
  from: null,
  to: null,
  direction: null,
}

export function cashFlowFromCents(signed: Cents): CashFlow {
  if (signed > 0) return { direction: 'inflow', amount: signed }
  if (signed < 0) {
    const magnitude = parseCents(-signed)
    if (!magnitude) return { direction: 'flat', amount: signed }
    return { direction: 'outflow', amount: magnitude }
  }
  return { direction: 'flat', amount: signed }
}

export function transactionDate(transaction: LedgerTransaction): IsoDate {
  switch (transaction.status) {
    case 'posted':
      return transaction.postedOn
    case 'pending':
      return transaction.expectedOn
  }
}

export function summarize(transactions: readonly LedgerTransaction[]): CashSummary {
  let inflow = 0
  let outflow = 0
  let includesPending = false
  for (const transaction of transactions) {
    if (transaction.status === 'pending') includesPending = true
    switch (transaction.flow.direction) {
      case 'inflow':
        inflow += transaction.flow.amount
        break
      case 'outflow':
        outflow += transaction.flow.amount
        break
      case 'flat':
        break
    }
  }
  return {
    count: transactions.length,
    inflow: (inflow as Cents),
    outflow: (outflow as Cents),
    includesPending,
  }
}

export function hasActiveFilters(query: TransactionQuery): boolean {
  return (
    query.text !== '' ||
    query.accountId !== null ||
    query.status !== null ||
    query.category !== null ||
    query.from !== null ||
    query.to !== null ||
    query.direction !== null
  )
}

export function dateRangeInverted(query: TransactionQuery): boolean {
  return query.from !== null && query.to !== null && query.from > query.to
}

export function queryFromSearchParams(params: URLSearchParams): TransactionQuery {
  const category = params.get('category')?.trim() ?? ''
  return {
    text: params.get('q')?.trim() ?? '',
    accountId: parseAccountId(params.get('accountId')),
    status: parseStatusParam(params.get('status')),
    category: category === '' ? null : category,
    from: parseIsoDate(params.get('from')),
    to: parseIsoDate(params.get('to')),
    direction: parseDirection(params.get('direction')),
  }
}

export function queryToSearchParams(query: TransactionQuery): URLSearchParams {
  const params = new URLSearchParams()
  if (query.text !== '') params.set('q', query.text)
  if (query.accountId !== null) params.set('accountId', String(query.accountId))
  if (query.status !== null) params.set('status', query.status)
  if (query.category !== null) params.set('category', query.category)
  if (query.from !== null) params.set('from', query.from)
  if (query.to !== null) params.set('to', query.to)
  if (query.direction !== null) params.set('direction', query.direction)
  return params
}

export function formatCashFlow(flow: CashFlow): string {
  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(flow.amount / 100)
  switch (flow.direction) {
    case 'inflow':
      return `+${formatted}`
    case 'outflow':
      return `−${formatted}`
    case 'flat':
      return formatted
  }
}

export function formatIsoDate(value: IsoDate): string {
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)))
}

function parseStatusParam(value: string | null): LedgerTransaction['status'] | null {
  if (value === 'posted' || value === 'pending') return value
  return null
}

function parseDirection(value: string | null): Direction | null {
  if (value === 'inflow' || value === 'outflow') return value
  return null
}

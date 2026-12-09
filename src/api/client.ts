import { parseAccountId, parseCents, parseIsoDate, parseTransactionId } from '../domain/brand.ts'
import {
  cashFlowFromCents,
  type AccountRef,
  type AccountType,
  type FilterOptions,
  type LedgerTransaction,
  type TransactionQuery,
  type TransactionSearchResult,
  queryToSearchParams,
} from '../domain/ledger.ts'

export type ApiError =
  | { code: 'bad_request'; message: string }
  | { code: 'unavailable'; message: string }
  | { code: 'network'; message: string }
  | { code: 'invalid_response'; message: string }

export type ClientResult<T> =
  | { status: 'success'; data: T }
  | { status: 'error'; error: ApiError }
  | { status: 'aborted' }

export async function requestJson(
  path: string,
  options?: { method?: string; body?: unknown; signal?: AbortSignal },
): Promise<ClientResult<unknown>> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options?.body !== undefined) headers['Content-Type'] = 'application/json'
  let response: Response
  try {
    response = await fetch(path, {
      method: options?.method ?? 'GET',
      signal: options?.signal,
      cache: 'no-store',
      headers,
      body: options?.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch (error) {
    if (isAbort(error)) return { status: 'aborted' }
    return {
      status: 'error',
      error: { code: 'network', message: 'The ledger API could not be reached.' },
    }
  }

  if (!response.ok) {
    return { status: 'error', error: await readError(response) }
  }

  try {
    return { status: 'success', data: await response.json() }
  } catch {
    return {
      status: 'error',
      error: { code: 'invalid_response', message: 'The ledger API returned invalid JSON.' },
    }
  }
}

export const ledgerClient = {
  loadFilters(signal?: AbortSignal): Promise<ClientResult<FilterOptions>> {
    return requestJson('/api/filters', { signal }).then((result) => withParser(result, parseFilterOptions))
  },

  searchTransactions(
    query: TransactionQuery,
    signal?: AbortSignal,
  ): Promise<ClientResult<TransactionSearchResult>> {
    const params = queryToSearchParams(query)
    const path = params.toString() === '' ? '/api/transactions' : `/api/transactions?${params.toString()}`
    return requestJson(path, { signal }).then((result) => withParser(result, parseSearchResult))
  },
}

export function withParser<T>(
  result: ClientResult<unknown>,
  parse: (value: unknown) => T | null,
): ClientResult<T> {
  if (result.status !== 'success') return result
  const data = parse(result.data)
  if (!data) {
    return {
      status: 'error',
      error: { code: 'invalid_response', message: 'The ledger API returned an unexpected payload.' },
    }
  }
  return { status: 'success', data }
}

async function readError(response: Response): Promise<ApiError> {
  let message = response.statusText || 'The ledger request failed.'
  try {
    const body: unknown = await response.json()
    if (isRecord(body) && typeof body.error === 'string' && body.error.trim() !== '') {
      message = body.error
    }
  } catch {
    // Keep the status text when the body is not JSON.
  }
  if (response.status === 400) return { code: 'bad_request', message }
  if (response.status === 503) return { code: 'unavailable', message }
  return { code: 'invalid_response', message }
}

function parseFilterOptions(value: unknown): FilterOptions | null {
  if (!isRecord(value) || !Array.isArray(value.accounts) || !Array.isArray(value.categories)) return null
  const accounts: AccountRef[] = []
  for (const entry of value.accounts) {
    const account = parseAccountRef(entry)
    if (!account) return null
    accounts.push(account)
  }
  const categories: string[] = []
  for (const entry of value.categories) {
    if (typeof entry !== 'string' || entry.trim() === '') return null
    categories.push(entry)
  }
  return { accounts, categories }
}

function parseSearchResult(value: unknown): TransactionSearchResult | null {
  if (!isRecord(value) || !Array.isArray(value.transactions)) return null
  if (typeof value.matched !== 'number' || typeof value.total !== 'number') return null
  if (!Number.isInteger(value.matched) || !Number.isInteger(value.total)) return null
  if (value.matched !== value.transactions.length || value.total < value.matched) return null

  const transactions: LedgerTransaction[] = []
  for (const entry of value.transactions) {
    const transaction = parseTransaction(entry)
    if (!transaction) return null
    transactions.push(transaction)
  }
  return { transactions, matched: value.matched, total: value.total }
}

function parseTransaction(value: unknown): LedgerTransaction | null {
  if (!isRecord(value)) return null
  const id = parseTransactionId(value.id)
  const account = parseAccountRef({
    id: value.accountId,
    name: value.accountName,
    accountType: value.accountType,
    last4: value.last4,
  })
  const signed = parseCents(value.amountCents)
  const category = typeof value.category === 'string' ? value.category : null
  const payee = typeof value.payee === 'string' ? value.payee : null
  const description = typeof value.description === 'string' ? value.description : null
  const reference = value.reference === null ? null : typeof value.reference === 'string' ? value.reference : undefined
  const date = parseIsoDate(value.postedOn)
  if (!id || !account || !signed || !category || !payee || !description || reference === undefined || !date) {
    return null
  }

  const base = {
    id,
    account,
    description,
    payee,
    category,
    reference,
    flow: cashFlowFromCents(signed),
  }

  if (value.status === 'posted') return { ...base, status: 'posted', postedOn: date }
  if (value.status === 'pending') return { ...base, status: 'pending', expectedOn: date }
  return null
}

function parseAccountRef(value: unknown): AccountRef | null {
  if (!isRecord(value)) return null
  const id = parseAccountId(value.id)
  const name = typeof value.name === 'string' ? value.name : null
  const last4 = typeof value.last4 === 'string' && /^\d{4}$/.test(value.last4) ? value.last4 : null
  const accountType = parseAccountType(value.accountType)
  if (!id || !name || !last4 || !accountType) return null
  return { id, name, accountType, last4 }
}

function parseAccountType(value: unknown): AccountType | null {
  if (value === 'checking' || value === 'savings' || value === 'credit') return value
  return null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

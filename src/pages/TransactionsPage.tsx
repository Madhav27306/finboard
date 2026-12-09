import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ledgerClient, type ApiError } from '../api/client.ts'
import { TransactionFilters } from '../components/TransactionFilters.tsx'
import { TransactionTable } from '../components/TransactionTable.tsx'
import {
  dateRangeInverted,
  emptyQuery,
  formatCashFlow,
  hasActiveFilters,
  queryFromSearchParams,
  queryToSearchParams,
  summarize,
  type CashFlow,
  type FilterOptions,
  type TransactionQuery,
  type TransactionSearchResult,
} from '../domain/ledger.ts'

type FiltersView =
  | { status: 'loading' }
  | { status: 'ready'; options: FilterOptions }
  | { status: 'error'; error: ApiError }

type SearchView =
  | { status: 'loading' }
  | { status: 'refreshing'; result: TransactionSearchResult }
  | { status: 'ready'; result: TransactionSearchResult }
  | { status: 'error'; error: ApiError }

export function TransactionsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryString = searchParams.toString()
  const query = useMemo(() => queryFromSearchParams(new URLSearchParams(queryString)), [queryString])
  const [filtersView, setFiltersView] = useState<FiltersView>({ status: 'loading' })
  const [searchView, setSearchView] = useState<SearchView>({ status: 'loading' })
  const [trackedQuery, setTrackedQuery] = useState(queryString)
  if (trackedQuery !== queryString) {
    setTrackedQuery(queryString)
    setSearchView((current) =>
      current.status === 'ready' || current.status === 'refreshing'
        ? { status: 'refreshing', result: current.result }
        : { status: 'loading' },
    )
  }

  useEffect(() => {
    const controller = new AbortController()
    void ledgerClient.loadFilters(controller.signal).then((result) => {
      if (result.status === 'aborted') return
      if (result.status === 'error') {
        setFiltersView({ status: 'error', error: result.error })
        return
      }
      setFiltersView({ status: 'ready', options: result.data })
    })
    return () => controller.abort()
  }, [])

  const requestId = useRef(0)
  useEffect(() => {
    const id = requestId.current + 1
    requestId.current = id
    const controller = new AbortController()
    void ledgerClient.searchTransactions(query, controller.signal).then((result) => {
      if (id !== requestId.current || result.status === 'aborted') return
      if (result.status === 'error') {
        setSearchView({ status: 'error', error: result.error })
        return
      }
      setSearchView({ status: 'ready', result: result.data })
    })
    return () => controller.abort()
  }, [query])

  function applyQuery(next: TransactionQuery) {
    setSearchParams(queryToSearchParams(next), { replace: true })
  }

  const options = filtersView.status === 'ready' ? filtersView.options : null
  const inverted = dateRangeInverted(query)

  return (
    <>
      <p className="lede">
        Search the Fieldnote Studio register by payee, description, reference, or category, and
        narrow it by account, status, direction, and date.
      </p>
      <TransactionFilters query={query} options={options} onChange={applyQuery} />
      {filtersView.status === 'error' ? <p className="banner">{filtersView.error.message}</p> : null}
      {inverted ? <p className="banner">The start date is after the end date.</p> : null}
      <SearchResults
        view={searchView}
        filtered={hasActiveFilters(query)}
        onClear={() => applyQuery(emptyQuery)}
      />
    </>
  )
}

function SearchResults({
  view,
  filtered,
  onClear,
}: {
  view: SearchView
  filtered: boolean
  onClear: () => void
}) {
  if (view.status === 'loading') {
    return <p className="results-meta">Loading the register…</p>
  }
  if (view.status === 'error') {
    return <p className="banner">{view.error.message}</p>
  }

  const { result } = view
  const summary = summarize(result.transactions)
  const refreshing = view.status === 'refreshing'

  return (
    <div aria-busy={refreshing}>
      <div className="results-bar">
        <p className="results-meta">
          {filtered
            ? `${summary.count} of ${result.total} ${result.total === 1 ? 'transaction' : 'transactions'}`
            : summary.count === 1
              ? '1 transaction'
              : `${summary.count} transactions`}
          {' · '}
          <span className={summary.inflow === 0 ? 'flow-flat' : 'flow-inflow'}>
            {formatCashFlow(summaryFlow('inflow', summary.inflow))}
          </span>
          {' in · '}
          <span className={summary.outflow === 0 ? 'flow-flat' : 'flow-outflow'}>
            {formatCashFlow(summaryFlow('outflow', summary.outflow))}
          </span>
          {' out'}
          {summary.includesPending ? ' · includes pending' : ''}
        </p>
        {filtered ? (
          <button type="button" className="text-button" onClick={onClear}>
            Clear filters
          </button>
        ) : null}
      </div>
      {summary.count === 0 ? (
        <p className="empty-register">No transactions match these filters.</p>
      ) : (
        <TransactionTable transactions={result.transactions} refreshing={refreshing} />
      )}
    </div>
  )
}

function summaryFlow(direction: 'inflow' | 'outflow', amount: CashFlow['amount']): CashFlow {
  if (amount === 0) return { direction: 'flat', amount }
  return { direction, amount }
}

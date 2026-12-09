import { parseAccountId, parseIsoDate } from '../domain/brand.ts'
import type { FilterOptions, TransactionQuery } from '../domain/ledger.ts'

type TransactionFiltersProps = {
  query: TransactionQuery
  options: FilterOptions | null
  onChange: (query: TransactionQuery) => void
}

export function TransactionFilters({ query, options, onChange }: TransactionFiltersProps) {
  const categories = options?.categories ?? []
  const categoryChoices =
    query.category && !categories.includes(query.category) ? [query.category, ...categories] : categories
  const accounts = options?.accounts ?? []
  const accountMissing =
    query.accountId !== null && !accounts.some((account) => account.id === query.accountId)

  return (
    <form className="filters" role="search" onSubmit={(event) => event.preventDefault()}>
      <label className="field search-field">
        <span>Search</span>
        <input
          type="search"
          value={query.text}
          placeholder="Payee, description, reference, or category"
          autoComplete="off"
          onChange={(event) => onChange({ ...query, text: event.target.value })}
        />
      </label>
      <label className="field">
        <span>Account</span>
        <select
          value={query.accountId === null ? '' : String(query.accountId)}
          onChange={(event) =>
            onChange({
              ...query,
              accountId: event.target.value === '' ? null : parseAccountId(event.target.value),
            })
          }
        >
          <option value="">All accounts</option>
          {accountMissing && query.accountId !== null ? (
            <option value={String(query.accountId)}>Account {query.accountId}</option>
          ) : null}
          {accounts.map((account) => (
            <option key={account.id} value={String(account.id)}>
              {account.name} · {account.last4}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Category</span>
        <select
          value={query.category ?? ''}
          onChange={(event) => onChange({ ...query, category: event.target.value || null })}
        >
          <option value="">All categories</option>
          {categoryChoices.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Status</span>
        <select
          value={query.status ?? ''}
          onChange={(event) =>
            onChange({
              ...query,
              status: event.target.value === 'posted' || event.target.value === 'pending' ? event.target.value : null,
            })
          }
        >
          <option value="">Posted and pending</option>
          <option value="posted">Posted</option>
          <option value="pending">Pending</option>
        </select>
      </label>
      <label className="field">
        <span>Direction</span>
        <select
          value={query.direction ?? ''}
          onChange={(event) =>
            onChange({
              ...query,
              direction:
                event.target.value === 'inflow' || event.target.value === 'outflow' ? event.target.value : null,
            })
          }
        >
          <option value="">Money in and out</option>
          <option value="inflow">Money in</option>
          <option value="outflow">Money out</option>
        </select>
      </label>
      <label className="field">
        <span>From</span>
        <input
          type="date"
          value={query.from ?? ''}
          max={query.to ?? undefined}
          onChange={(event) => onChange({ ...query, from: parseIsoDate(event.target.value) })}
        />
      </label>
      <label className="field">
        <span>To</span>
        <input
          type="date"
          value={query.to ?? ''}
          min={query.from ?? undefined}
          onChange={(event) => onChange({ ...query, to: parseIsoDate(event.target.value) })}
        />
      </label>
    </form>
  )
}

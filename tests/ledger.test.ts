import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseAccountId, parseCents, parseIsoDate, parseTransactionId } from '../src/domain/brand.ts'
import {
  cashFlowFromCents,
  dateRangeInverted,
  emptyQuery,
  formatCashFlow,
  formatIsoDate,
  hasActiveFilters,
  queryFromSearchParams,
  queryToSearchParams,
  summarize,
  transactionDate,
  type LedgerTransaction,
} from '../src/domain/ledger.ts'

describe('ledger types', () => {
  it('splits signed cents into a direction and a magnitude', () => {
    const inflow = cashFlowFromCents(mustCents(180000))
    const outflow = cashFlowFromCents(mustCents(-240000))
    const flat = cashFlowFromCents(mustCents(0))
    assert.deepEqual(inflow, { direction: 'inflow', amount: 180000 })
    assert.deepEqual(outflow, { direction: 'outflow', amount: 240000 })
    assert.deepEqual(flat, { direction: 'flat', amount: 0 })
  })

  it('reads the date from the matching status arm', () => {
    const posted = transaction({ cents: -100, status: 'posted', date: '2026-11-05' })
    const pending = transaction({ cents: -50, status: 'pending', date: '2026-12-08' })
    assert.equal(transactionDate(posted), '2026-11-05')
    assert.equal(transactionDate(pending), '2026-12-08')
  })

  it('summarizes inflows and outflows and notices pending rows', () => {
    const summary = summarize([
      transaction({ cents: 5000, status: 'posted', date: '2026-11-01' }),
      transaction({ cents: -1250, status: 'pending', date: '2026-11-02' }),
      transaction({ cents: 0, status: 'posted', date: '2026-11-03' }),
    ])
    assert.equal(summary.count, 3)
    assert.equal(summary.inflow, 5000)
    assert.equal(summary.outflow, 1250)
    assert.equal(summary.includesPending, true)
  })

  it('round-trips an active query through search params and drops empty fields', () => {
    const accountId = parseAccountId(4)
    const from = parseIsoDate('2026-10-01')
    const to = parseIsoDate('2026-12-31')
    assert.ok(accountId)
    assert.ok(from)
    assert.ok(to)
    const params = queryToSearchParams({
      text: 'Mara',
      accountId,
      status: 'posted',
      category: 'Contract labor',
      from,
      to,
      direction: 'outflow',
    })
    assert.equal(params.toString(), 'q=Mara&accountId=4&status=posted&category=Contract+labor&from=2026-10-01&to=2026-12-31&direction=outflow')
    const parsed = queryFromSearchParams(params)
    assert.equal(parsed.text, 'Mara')
    assert.equal(parsed.accountId, 4)
    assert.equal(parsed.status, 'posted')
    assert.equal(parsed.category, 'Contract labor')
    assert.equal(parsed.direction, 'outflow')
    assert.equal(queryToSearchParams(emptyQuery).toString(), '')
  })

  it('ignores unknown status and direction values instead of inventing a filter', () => {
    const parsed = queryFromSearchParams(new URLSearchParams('status=nope&direction=sideways&from=2026-02-29'))
    assert.equal(parsed.status, null)
    assert.equal(parsed.direction, null)
    assert.equal(parsed.from, null)
    assert.equal(hasActiveFilters(parsed), false)
    assert.equal(hasActiveFilters({ ...emptyQuery, text: 'Lyft' }), true)
  })

  it('detects an inverted date range', () => {
    const from = parseIsoDate('2026-12-09')
    const to = parseIsoDate('2026-10-01')
    assert.ok(from)
    assert.ok(to)
    assert.equal(dateRangeInverted({ ...emptyQuery, from, to }), true)
    assert.equal(dateRangeInverted({ ...emptyQuery, from: to, to: from }), false)
  })

  it('formats money with a sign only when the direction is not flat', () => {
    assert.equal(formatCashFlow({ direction: 'inflow', amount: mustCents(112464) }), '+$1,124.64')
    assert.equal(formatCashFlow({ direction: 'outflow', amount: mustCents(4200) }), '−$42.00')
    assert.equal(formatCashFlow({ direction: 'flat', amount: mustCents(0) }), '$0.00')
  })

  it('formats an ISO date in UTC so the calendar day does not shift', () => {
    const date = parseIsoDate('2026-12-09')
    assert.ok(date)
    assert.equal(formatIsoDate(date), 'Dec 9, 2026')
  })
})

function mustCents(value: number) {
  const cents = parseCents(value)
  if (cents === null) throw new Error(`Expected cents for ${value}.`)
  return cents
}

function transaction(input: { cents: number; status: 'posted' | 'pending'; date: string }): LedgerTransaction {
  const id = parseTransactionId(1)
  const accountId = parseAccountId(1)
  const date = parseIsoDate(input.date)
  if (!id || !accountId || !date) throw new Error('Expected a valid fixture.')
  const base = {
    id,
    account: { id: accountId, name: 'Operating', accountType: 'checking' as const, last4: '4418' },
    description: 'Fixture',
    payee: 'Mara Ellison',
    category: 'Contract labor',
    reference: null,
    flow: cashFlowFromCents(mustCents(input.cents)),
  }
  if (input.status === 'pending') return { ...base, status: 'pending', expectedOn: date }
  return { ...base, status: 'posted', postedOn: date }
}

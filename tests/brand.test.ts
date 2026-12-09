import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseAccountId, parseCents, parseIsoDate, parseTransactionId } from '../src/domain/brand.ts'

describe('branded parsers', () => {
  it('accepts integer cents, including zero and outflows', () => {
    assert.equal(parseCents(0), 0)
    assert.equal(parseCents(1250), 1250)
    assert.equal(parseCents(-4200), -4200)
  })

  it('rejects cents that are not integers', () => {
    assert.equal(parseCents(12.5), null)
    assert.equal(parseCents(Number.NaN), null)
    assert.equal(parseCents('1250'), null)
    assert.equal(parseCents(null), null)
  })

  it('parses account ids from numbers and numeric strings', () => {
    assert.equal(parseAccountId(1), 1)
    assert.equal(parseAccountId('4'), 4)
    assert.equal(parseAccountId(0), null)
    assert.equal(parseAccountId(-3), null)
    assert.equal(parseAccountId('1.5'), null)
    assert.equal(parseAccountId(''), null)
    assert.equal(parseAccountId('4a'), null)
  })

  it('parses transaction ids from positive integers only', () => {
    assert.equal(parseTransactionId(19), 19)
    assert.equal(parseTransactionId('19'), null)
    assert.equal(parseTransactionId(0), null)
  })

  it('accepts real calendar dates and rejects impossible ones', () => {
    assert.equal(parseIsoDate('2024-02-29'), '2024-02-29')
    assert.equal(parseIsoDate('2026-12-09'), '2026-12-09')
    assert.equal(parseIsoDate('2026-02-29'), null)
    assert.equal(parseIsoDate('2026-13-01'), null)
    assert.equal(parseIsoDate('2026-4-1'), null)
    assert.equal(parseIsoDate('December 9, 2026'), null)
  })
})

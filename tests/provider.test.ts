import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { MAX_AMOUNT_CENTS, submitPayment } from '../server/provider.ts'

const wire = {
  kind: 'wire',
  localId: 1,
  amountCents: 240000,
  currency: 'USD',
  originLast4: '4418',
  beneficiaryName: ' Mara Ellison ',
  beneficiaryBank: 'First Federal Credit Union',
  beneficiaryAccountLast4: '3310',
  beneficiaryRoutingLast4: '0210',
  memo: 'November packaging illustrations, PO-81',
}

const check = {
  kind: 'check',
  localId: 2,
  amountCents: 42000,
  currency: 'USD',
  originLast4: '4418',
  payeeName: 'Ballard Print Co.',
  payeeAddress: '5410 20th Ave NW, Seattle, WA 98107',
  memo: null,
}

describe('Harborlight Payments stub', () => {
  it('accepts a wire and returns a stable reference', () => {
    const first = submitPayment(wire)
    const second = submitPayment(wire)
    assert.equal(first.ok, true)
    assert.equal(second.ok, true)
    if (!first.ok || !second.ok) return
    assert.equal(first.acceptance.provider, 'harborlight-payments')
    assert.equal(first.acceptance.status, 'accepted')
    assert.equal(first.acceptance.kind, 'wire')
    assert.equal(first.acceptance.amountCents, 240000)
    assert.equal(first.acceptance.reference, 'HLP-W-1')
    assert.equal(second.acceptance.reference, first.acceptance.reference)
  })

  it('accepts a check with a null memo', () => {
    const result = submitPayment(check)
    assert.equal(result.ok, true)
    if (!result.ok) return
    assert.equal(result.acceptance.kind, 'check')
    assert.equal(result.acceptance.reference, 'HLP-C-2')
  })

  it('reports every invalid field on a wire', () => {
    const result = submitPayment({
      kind: 'wire',
      localId: 0,
      amountCents: 10.5,
      currency: 'EUR',
      originLast4: '441',
      beneficiaryName: ' ',
      beneficiaryBank: '',
      beneficiaryAccountLast4: '33',
      beneficiaryRoutingLast4: '021a',
      memo: 12,
    })
    assert.equal(result.ok, false)
    if (result.ok) return
    const fields = result.errors.map((error) => error.field)
    assert.deepEqual(fields, [
      'localId',
      'amountCents',
      'currency',
      'originLast4',
      'memo',
      'beneficiaryName',
      'beneficiaryBank',
      'beneficiaryAccountLast4',
      'beneficiaryRoutingLast4',
    ])
  })

  it('does not accept a check that only has wire beneficiary fields', () => {
    const result = submitPayment({ ...wire, kind: 'check' })
    assert.equal(result.ok, false)
    if (result.ok) return
    assert.deepEqual(
      result.errors.map((error) => error.field),
      ['payeeName', 'payeeAddress'],
    )
  })

  it('rejects an amount above the provider cap and a non-object body', () => {
    const capped = submitPayment({ ...check, amountCents: MAX_AMOUNT_CENTS + 1 })
    assert.equal(capped.ok, false)
    if (!capped.ok) assert.equal(capped.errors[0]?.field, 'amountCents')
    const body = submitPayment(null)
    assert.equal(body.ok, false)
    if (!body.ok) assert.equal(body.errors[0]?.field, 'instruction')
  })

  it('rejects an unknown kind before looking at payee or beneficiary fields', () => {
    const result = submitPayment({ ...wire, kind: 'ach' })
    assert.equal(result.ok, false)
    if (result.ok) return
    assert.deepEqual(
      result.errors.map((error) => error.field),
      ['kind'],
    )
  })
})

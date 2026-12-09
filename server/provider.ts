/**
 * Stand-in for Harborlight Payments, the studio's wire and check provider.
 * A live client would POST the instruction. This module only validates it and
 * returns a deterministic acceptance. It does not open a network connection.
 */

export const PROVIDER_NAME = 'harborlight-payments'
export const MAX_AMOUNT_CENTS = 100_000_000

export type PaymentInstruction = WireInstruction | CheckInstruction

export type WireInstruction = {
  kind: 'wire'
  localId: number
  amountCents: number
  currency: 'USD'
  originLast4: string
  beneficiaryName: string
  beneficiaryBank: string
  beneficiaryAccountLast4: string
  beneficiaryRoutingLast4: string
  memo: string | null
}

export type CheckInstruction = {
  kind: 'check'
  localId: number
  amountCents: number
  currency: 'USD'
  originLast4: string
  payeeName: string
  payeeAddress: string
  memo: string | null
}

export type ProviderAcceptance = {
  provider: typeof PROVIDER_NAME
  reference: string
  status: 'accepted'
  kind: PaymentInstruction['kind']
  amountCents: number
}

export type FieldError = {
  field: string
  message: string
}

export type ProviderResult =
  | { ok: true; acceptance: ProviderAcceptance }
  | { ok: false; errors: FieldError[] }

const LAST4 = /^\d{4}$/

export function submitPayment(input: unknown): ProviderResult {
  const errors: FieldError[] = []
  if (!isRecord(input)) {
    return { ok: false, errors: [{ field: 'instruction', message: 'Payment instruction must be an object.' }] }
  }

  const kind = input.kind === 'wire' || input.kind === 'check' ? input.kind : null
  if (!kind) errors.push({ field: 'kind', message: 'kind must be wire or check.' })

  const localId = positiveInt(input.localId)
  if (localId === null) errors.push({ field: 'localId', message: 'localId must be a positive integer.' })

  const amountCents = positiveInt(input.amountCents)
  if (amountCents === null) {
    errors.push({ field: 'amountCents', message: 'amountCents must be a positive integer.' })
  } else if (amountCents > MAX_AMOUNT_CENTS) {
    errors.push({ field: 'amountCents', message: 'amountCents cannot exceed $1,000,000.00.' })
  }

  if (input.currency !== 'USD') errors.push({ field: 'currency', message: 'currency must be USD.' })

  const originLast4 = last4(input.originLast4)
  if (!originLast4) errors.push({ field: 'originLast4', message: 'originLast4 must be 4 digits.' })

  const memo = optionalText(input.memo, 200)
  if (memo === undefined) errors.push({ field: 'memo', message: 'memo must be text of at most 200 characters, or null.' })

  let beneficiaryName: string | null = null
  let beneficiaryBank: string | null = null
  let beneficiaryAccountLast4: string | null = null
  let beneficiaryRoutingLast4: string | null = null
  let payeeName: string | null = null
  let payeeAddress: string | null = null

  if (kind === 'wire') {
    beneficiaryName = requiredText(input.beneficiaryName, 'beneficiaryName', 'Beneficiary name', errors)
    beneficiaryBank = requiredText(input.beneficiaryBank, 'beneficiaryBank', 'Beneficiary bank', errors)
    beneficiaryAccountLast4 = last4(input.beneficiaryAccountLast4)
    beneficiaryRoutingLast4 = last4(input.beneficiaryRoutingLast4)
    if (!beneficiaryAccountLast4) {
      errors.push({ field: 'beneficiaryAccountLast4', message: 'beneficiaryAccountLast4 must be 4 digits.' })
    }
    if (!beneficiaryRoutingLast4) {
      errors.push({ field: 'beneficiaryRoutingLast4', message: 'beneficiaryRoutingLast4 must be 4 digits.' })
    }
  }

  if (kind === 'check') {
    payeeName = requiredText(input.payeeName, 'payeeName', 'Payee name', errors)
    payeeAddress = requiredText(input.payeeAddress, 'payeeAddress', 'Payee address', errors)
  }

  if (
    !kind ||
    localId === null ||
    amountCents === null ||
    amountCents > MAX_AMOUNT_CENTS ||
    input.currency !== 'USD' ||
    !originLast4 ||
    memo === undefined ||
    errors.length > 0
  ) {
    return { ok: false, errors }
  }

  if (kind === 'wire') {
    if (!beneficiaryName || !beneficiaryBank || !beneficiaryAccountLast4 || !beneficiaryRoutingLast4) {
      return { ok: false, errors }
    }
    const instruction: WireInstruction = {
      kind,
      localId,
      amountCents,
      currency: 'USD',
      originLast4,
      beneficiaryName,
      beneficiaryBank,
      beneficiaryAccountLast4,
      beneficiaryRoutingLast4,
      memo,
    }
    return accept(instruction)
  }

  if (!payeeName || !payeeAddress) return { ok: false, errors }
  const instruction: CheckInstruction = {
    kind,
    localId,
    amountCents,
    currency: 'USD',
    originLast4,
    payeeName,
    payeeAddress,
    memo,
  }
  return accept(instruction)
}

function accept(instruction: PaymentInstruction): ProviderResult {
  const prefix = instruction.kind === 'wire' ? 'W' : 'C'
  return {
    ok: true,
    acceptance: {
      provider: PROVIDER_NAME,
      reference: `HLP-${prefix}-${instruction.localId}`,
      status: 'accepted',
      kind: instruction.kind,
      amountCents: instruction.amountCents,
    },
  }
}

function requiredText(value: unknown, field: string, label: string, errors: FieldError[]): string | null {
  if (typeof value !== 'string' || value.trim() === '') {
    errors.push({ field, message: `${label} is required.` })
    return null
  }
  const trimmed = value.trim()
  if (trimmed.length > 160) {
    errors.push({ field, message: `${label} must be 160 characters or fewer.` })
    return null
  }
  return trimmed
}

function optionalText(value: unknown, max: number): string | null | undefined {
  if (value === null) return null
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed.length > max) return undefined
  return trimmed === '' ? null : trimmed
}

function positiveInt(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) return null
  return value
}

function last4(value: unknown): string | null {
  if (typeof value !== 'string' || !LAST4.test(value)) return null
  return value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

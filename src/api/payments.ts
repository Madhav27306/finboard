import { parseCents, type Cents } from '../domain/brand.ts'
import { requestJson, withParser, type ClientResult } from './client.ts'

export type AccountState = 'active' | 'frozen' | 'closed'
export type PaymentStatus = 'draft' | 'pending_approval' | 'approved' | 'sent' | 'rejected' | 'cancelled'
export type PaymentAction = 'submit' | 'approve' | 'reject' | 'send' | 'cancel'

type PaymentBase = {
  id: number
  fromAccountId: number
  fromAccountName: string
  fromAccountState: AccountState
  fromAccountFlagged: boolean
  amount: Cents
  memo: string | null
  status: PaymentStatus
  providerReference: string | null
  requestedBy: string
  requestedAt: string
  decidedAt: string | null
}

export type WireRequest = PaymentBase & {
  kind: 'wire'
  beneficiaryName: string
  beneficiaryBank: string
  beneficiaryAccountLast4: string
  beneficiaryRoutingLast4: string
}

export type CheckRequest = PaymentBase & {
  kind: 'check'
  payeeName: string
  payeeAddress: string
}

export type FundingAccount = {
  id: number
  name: string
  accountType: 'checking' | 'savings'
  last4: string
  state: AccountState
}

export type WireDraft = {
  fromAccountId: number
  beneficiaryName: string
  beneficiaryBank: string
  beneficiaryAccountLast4: string
  beneficiaryRoutingLast4: string
  amountCents: number
  memo: string | null
  requestedBy: string
  submit: boolean
}

export type CheckDraft = {
  fromAccountId: number
  payeeName: string
  payeeAddress: string
  amountCents: number
  memo: string | null
  requestedBy: string
  submit: boolean
}

export function actionsFor(status: PaymentStatus): PaymentAction[] {
  switch (status) {
    case 'draft':
      return ['submit', 'cancel']
    case 'pending_approval':
      return ['approve', 'reject', 'cancel']
    case 'approved':
      return ['send', 'cancel']
    case 'sent':
    case 'rejected':
    case 'cancelled':
      return []
  }
}

export const paymentClient = {
  listWires(signal?: AbortSignal): Promise<ClientResult<{ wires: WireRequest[]; accounts: FundingAccount[] }>> {
    return requestJson('/api/wires', { signal }).then((result) => withParser(result, parseWireList))
  },
  createWire(draft: WireDraft): Promise<ClientResult<{ wire: WireRequest }>> {
    return requestJson('/api/wires', { method: 'POST', body: draft }).then((result) => withParser(result, parseWireBody))
  },
  actOnWire(id: number, type: PaymentAction): Promise<ClientResult<{ wire: WireRequest }>> {
    return requestJson(`/api/wires/${id}/actions`, { method: 'POST', body: { type } }).then((result) =>
      withParser(result, parseWireBody),
    )
  },
  listChecks(signal?: AbortSignal): Promise<ClientResult<{ checks: CheckRequest[]; accounts: FundingAccount[] }>> {
    return requestJson('/api/checks', { signal }).then((result) => withParser(result, parseCheckList))
  },
  createCheck(draft: CheckDraft): Promise<ClientResult<{ check: CheckRequest }>> {
    return requestJson('/api/checks', { method: 'POST', body: draft }).then((result) => withParser(result, parseCheckBody))
  },
  actOnCheck(id: number, type: PaymentAction): Promise<ClientResult<{ check: CheckRequest }>> {
    return requestJson(`/api/checks/${id}/actions`, { method: 'POST', body: { type } }).then((result) =>
      withParser(result, parseCheckBody),
    )
  },
}

function parseWireList(value: unknown): { wires: WireRequest[]; accounts: FundingAccount[] } | null {
  return parseCollection(value, 'wires', parseWire)
}

function parseCheckList(value: unknown): { checks: CheckRequest[]; accounts: FundingAccount[] } | null {
  return parseCollection(value, 'checks', parseCheck)
}

function parseWireBody(value: unknown): { wire: WireRequest } | null {
  if (!isRecord(value)) return null
  const wire = parseWire(value.wire)
  if (!wire) return null
  return { wire }
}

function parseCheckBody(value: unknown): { check: CheckRequest } | null {
  if (!isRecord(value)) return null
  const check = parseCheck(value.check)
  if (!check) return null
  return { check }
}

function parseCollection<T, K extends string>(
  value: unknown,
  key: K,
  parseItem: (entry: unknown) => T | null,
): ({ [P in K]: T[] } & { accounts: FundingAccount[] }) | null {
  if (!isRecord(value) || !Array.isArray(value[key]) || !Array.isArray(value.accounts)) return null
  const items: T[] = []
  for (const entry of value[key]) {
    const item = parseItem(entry)
    if (!item) return null
    items.push(item)
  }
  const accounts: FundingAccount[] = []
  for (const entry of value.accounts) {
    const account = parseFundingAccount(entry)
    if (!account) return null
    accounts.push(account)
  }
  return { [key]: items, accounts } as { [P in K]: T[] } & { accounts: FundingAccount[] }
}

function parseWire(value: unknown): WireRequest | null {
  const base = parseBase(value)
  if (!base || !isRecord(value) || value.kind !== 'wire') return null
  const beneficiaryName = text(value.beneficiaryName)
  const beneficiaryBank = text(value.beneficiaryBank)
  const beneficiaryAccountLast4 = last4(value.beneficiaryAccountLast4)
  const beneficiaryRoutingLast4 = last4(value.beneficiaryRoutingLast4)
  if (!beneficiaryName || !beneficiaryBank || !beneficiaryAccountLast4 || !beneficiaryRoutingLast4) return null
  return { ...base, kind: 'wire', beneficiaryName, beneficiaryBank, beneficiaryAccountLast4, beneficiaryRoutingLast4 }
}

function parseCheck(value: unknown): CheckRequest | null {
  const base = parseBase(value)
  if (!base || !isRecord(value) || value.kind !== 'check') return null
  const payeeName = text(value.payeeName)
  const payeeAddress = text(value.payeeAddress)
  if (!payeeName || !payeeAddress) return null
  return { ...base, kind: 'check', payeeName, payeeAddress }
}

function parseBase(value: unknown): PaymentBase | null {
  if (!isRecord(value)) return null
  const id = positiveInt(value.id)
  const fromAccountId = positiveInt(value.fromAccountId)
  const fromAccountName = text(value.fromAccountName)
  const fromAccountState = accountState(value.fromAccountState)
  const amount = parseCents(value.amountCents)
  const status = paymentStatus(value.status)
  const requestedBy = text(value.requestedBy)
  const requestedAt = text(value.requestedAt)
  const memo = value.memo === null ? null : text(value.memo)
  const decidedAt = value.decidedAt === null ? null : text(value.decidedAt)
  const providerReference = value.providerReference === null ? null : text(value.providerReference)
  if (
    id === null ||
    fromAccountId === null ||
    !fromAccountName ||
    !fromAccountState ||
    !amount ||
    amount <= 0 ||
    !status ||
    !requestedBy ||
    !requestedAt ||
    memo === undefined ||
    decidedAt === undefined ||
    providerReference === undefined ||
    typeof value.fromAccountFlagged !== 'boolean'
  ) {
    return null
  }
  return {
    id,
    fromAccountId,
    fromAccountName,
    fromAccountState,
    fromAccountFlagged: value.fromAccountFlagged,
    amount,
    memo,
    status,
    providerReference,
    requestedBy,
    requestedAt,
    decidedAt,
  }
}

function parseFundingAccount(value: unknown): FundingAccount | null {
  if (!isRecord(value)) return null
  const id = positiveInt(value.id)
  const name = text(value.name)
  const last4Value = last4(value.last4)
  const state = accountState(value.state)
  const accountType = value.accountType === 'checking' || value.accountType === 'savings' ? value.accountType : null
  if (id === null || !name || !last4Value || !state || !accountType) return null
  return { id, name, accountType, last4: last4Value, state }
}

function paymentStatus(value: unknown): PaymentStatus | null {
  if (
    value === 'draft' ||
    value === 'pending_approval' ||
    value === 'approved' ||
    value === 'sent' ||
    value === 'rejected' ||
    value === 'cancelled'
  ) {
    return value
  }
  return null
}

function accountState(value: unknown): AccountState | null {
  if (value === 'active' || value === 'frozen' || value === 'closed') return value
  return null
}

function positiveInt(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) return null
  return value
}

function text(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null
  return value
}

function last4(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}$/.test(value)) return null
  return value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

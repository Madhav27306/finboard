import { requestJson, withParser, type ClientResult } from './client.ts'
import type { AccountState } from './payments.ts'

export type AdminAccount = {
  id: number
  name: string
  accountType: 'checking' | 'savings' | 'credit'
  institution: string
  last4: string
  state: AccountState
  flagged: boolean
  flagReason: string | null
}

export const adminClient = {
  listAccounts(signal?: AbortSignal): Promise<ClientResult<{ accounts: AdminAccount[] }>> {
    return requestJson('/api/admin/accounts', { signal }).then((result) => withParser(result, parseAccounts))
  },
  setFlag(id: number, flag: { flagged: true; reason: string } | { flagged: false }): Promise<ClientResult<{ account: AdminAccount }>> {
    return requestJson(`/api/admin/accounts/${id}/flag`, { method: 'POST', body: flag }).then((result) =>
      withParser(result, parseAccount),
    )
  },
  setState(id: number, state: AccountState): Promise<ClientResult<{ account: AdminAccount }>> {
    return requestJson(`/api/admin/accounts/${id}/state`, { method: 'POST', body: { state } }).then((result) =>
      withParser(result, parseAccount),
    )
  },
}

function parseAccounts(value: unknown): { accounts: AdminAccount[] } | null {
  if (!isRecord(value) || !Array.isArray(value.accounts)) return null
  const accounts: AdminAccount[] = []
  for (const entry of value.accounts) {
    const account = parseAdminAccount(entry)
    if (!account) return null
    accounts.push(account)
  }
  return { accounts }
}

function parseAccount(value: unknown): { account: AdminAccount } | null {
  if (!isRecord(value)) return null
  const account = parseAdminAccount(value.account)
  if (!account) return null
  return { account }
}

function parseAdminAccount(value: unknown): AdminAccount | null {
  if (!isRecord(value)) return null
  const id = typeof value.id === 'number' && Number.isInteger(value.id) && value.id > 0 ? value.id : null
  const name = typeof value.name === 'string' ? value.name : null
  const institution = typeof value.institution === 'string' ? value.institution : null
  const last4 = typeof value.last4 === 'string' && /^\d{4}$/.test(value.last4) ? value.last4 : null
  const accountType =
    value.accountType === 'checking' || value.accountType === 'savings' || value.accountType === 'credit'
      ? value.accountType
      : null
  const state = value.state === 'active' || value.state === 'frozen' || value.state === 'closed' ? value.state : null
  const flagged = typeof value.flagged === 'boolean' ? value.flagged : null
  const flagReason = value.flagReason === null ? null : typeof value.flagReason === 'string' ? value.flagReason : undefined
  if (!id || !name || !institution || !last4 || !accountType || !state || flagged === null || flagReason === undefined) {
    return null
  }
  if (flagged && !flagReason) return null
  if (!flagged && flagReason) return null
  return { id, name, accountType, institution, last4, state, flagged, flagReason }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

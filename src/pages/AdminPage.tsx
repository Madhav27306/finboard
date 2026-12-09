import { useEffect, useState } from 'react'
import { adminClient, type AdminAccount } from '../api/admin.ts'
import type { AccountState } from '../api/payments.ts'

type Draft = {
  state: AccountState
  flagged: boolean
  flagReason: string
}

export function AdminPage() {
  const [accounts, setAccounts] = useState<AdminAccount[]>([])
  const [drafts, setDrafts] = useState<Record<number, Draft>>({})
  const [error, setError] = useState<string | null>(null)
  const [rowError, setRowError] = useState<Record<number, string>>({})
  const [busyId, setBusyId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    void adminClient.listAccounts(controller.signal).then((result) => {
      if (result.status === 'aborted') return
      if (result.status === 'error') {
        setError(result.error.message)
        setLoading(false)
        return
      }
      setAccounts(result.data.accounts)
      setDrafts(Object.fromEntries(result.data.accounts.map((account) => [account.id, draftFrom(account)])))
      setLoading(false)
    })
    return () => controller.abort()
  }, [])

  function updateDraft(id: number, patch: Partial<Draft>) {
    setDrafts((current) => {
      const existing = current[id]
      if (!existing) return current
      return { ...current, [id]: { ...existing, ...patch } }
    })
  }

  async function save(account: AdminAccount) {
    const draft = drafts[account.id]
    if (!draft) return
    if (draft.flagged && draft.flagReason.trim() === '') {
      setRowError((current) => ({ ...current, [account.id]: 'A flagged account needs a reason.' }))
      return
    }
    setBusyId(account.id)
    setRowError((current) => ({ ...current, [account.id]: '' }))
    if (draft.flagged !== account.flagged || (draft.flagged && draft.flagReason.trim() !== account.flagReason)) {
      const flagged = await adminClient.setFlag(
        account.id,
        draft.flagged ? { flagged: true, reason: draft.flagReason.trim() } : { flagged: false },
      )
      if (flagged.status === 'error') {
        setRowError((current) => ({ ...current, [account.id]: flagged.error.message }))
        setBusyId(null)
        return
      }
    }
    if (draft.state !== account.state) {
      const state = await adminClient.setState(account.id, draft.state)
      if (state.status === 'error') {
        setRowError((current) => ({ ...current, [account.id]: state.error.message }))
        setBusyId(null)
        return
      }
    }
    const refreshed = await adminClient.listAccounts()
    setBusyId(null)
    if (refreshed.status === 'error') {
      setError(refreshed.error.message)
      return
    }
    if (refreshed.status !== 'success') return
    setAccounts(refreshed.data.accounts)
    setDrafts(Object.fromEntries(refreshed.data.accounts.map((item) => [item.id, draftFrom(item)])))
  }

  return (
    <>
      <p className="lede">
        Flag an account for review, or freeze and close it. Frozen and closed accounts cannot submit, approve, or send
        wires and checks.
      </p>
      {error ? <p className="banner">{error}</p> : null}
      {loading ? <p className="results-meta">Loading accounts…</p> : null}
      <div className="request-list">
        {accounts.map((account) => {
          const draft = drafts[account.id] ?? draftFrom(account)
          return (
            <article className="request-card" key={account.id}>
              <header>
                <div>
                  <h3>
                    {account.name} · {account.last4}
                  </h3>
                  <p>
                    {account.institution} · {account.accountType}
                  </p>
                </div>
                <span className={`pill pill-${account.state}`}>{labelState(account.state)}</span>
              </header>
              <div className="filters">
                <label className="field">
                  <span>State</span>
                  <select
                    value={draft.state}
                    onChange={(event) => {
                      const value = event.target.value
                      if (value === 'active' || value === 'frozen' || value === 'closed') {
                        updateDraft(account.id, { state: value })
                      }
                    }}
                  >
                    <option value="active">Active</option>
                    <option value="frozen">Frozen</option>
                    <option value="closed">Closed</option>
                  </select>
                </label>
                <label className="field flag-field">
                  <span>Review flag</span>
                  <span className="check-line">
                    <input
                      type="checkbox"
                      checked={draft.flagged}
                      onChange={(event) => updateDraft(account.id, { flagged: event.target.checked })}
                    />
                    Flag this account
                  </span>
                </label>
                <label className="field search-field">
                  <span>Reason</span>
                  <input
                    value={draft.flagReason}
                    disabled={!draft.flagged}
                    onChange={(event) => updateDraft(account.id, { flagReason: event.target.value })}
                  />
                </label>
              </div>
              {rowError[account.id] ? <p className="banner">{rowError[account.id]}</p> : null}
              <div className="request-actions">
                <button type="button" className="button" disabled={busyId === account.id} onClick={() => void save(account)}>
                  Save {account.name}
                </button>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}

function draftFrom(account: AdminAccount): Draft {
  return { state: account.state, flagged: account.flagged, flagReason: account.flagReason ?? '' }
}

function labelState(state: AccountState): string {
  switch (state) {
    case 'active':
      return 'Active'
    case 'frozen':
      return 'Frozen'
    case 'closed':
      return 'Closed'
  }
}

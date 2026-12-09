import { useEffect, useState } from 'react'
import {
  actionsFor,
  paymentClient,
  type CheckRequest,
  type FundingAccount,
  type PaymentAction,
  type PaymentStatus,
  type WireRequest,
} from '../api/payments.ts'

type Kind = 'wire' | 'check'

const actionLabels: Record<PaymentAction, string> = {
  submit: 'Submit',
  approve: 'Approve',
  reject: 'Reject',
  send: 'Send',
  cancel: 'Cancel',
}

export function PaymentsPage() {
  const [kind, setKind] = useState<Kind>('wire')
  const [wires, setWires] = useState<WireRequest[]>([])
  const [checks, setChecks] = useState<CheckRequest[]>([])
  const [accounts, setAccounts] = useState<FundingAccount[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const load = kind === 'wire' ? paymentClient.listWires(controller.signal) : paymentClient.listChecks(controller.signal)
    void load.then((result) => {
      if (result.status === 'aborted') return
      if (result.status === 'error') {
        setError(result.error.message)
        setLoading(false)
        return
      }
      setError(null)
      setAccounts(result.data.accounts)
      if ('wires' in result.data) setWires(result.data.wires)
      else setChecks(result.data.checks)
      setLoading(false)
    })
    return () => controller.abort()
  }, [kind])

  async function refresh() {
    const result = kind === 'wire' ? await paymentClient.listWires() : await paymentClient.listChecks()
    if (result.status === 'error') {
      setError(result.error.message)
      return
    }
    if (result.status !== 'success') return
    setAccounts(result.data.accounts)
    if ('wires' in result.data) setWires(result.data.wires)
    else setChecks(result.data.checks)
  }

  async function act(id: number, action: PaymentAction) {
    setBusyId(id)
    setError(null)
    const result = kind === 'wire' ? await paymentClient.actOnWire(id, action) : await paymentClient.actOnCheck(id, action)
    setBusyId(null)
    if (result.status === 'error') {
      setError(result.error.message)
      return
    }
    if (result.status !== 'success') return
    await refresh()
  }

  const items = kind === 'wire' ? wires : checks

  return (
    <>
      <p className="lede">
        Draft, approve, and send wires and checks from an active checking or savings account. Sending posts the
        outflow to the register.
      </p>
      <div className="segmented" role="tablist" aria-label="Payment type">
        <button
          type="button"
          role="tab"
          aria-selected={kind === 'wire'}
          className={kind === 'wire' ? 'is-selected' : ''}
          onClick={() => {
            if (kind === 'wire') return
            setKind('wire')
            setLoading(true)
          }}
        >
          Wires
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={kind === 'check'}
          className={kind === 'check' ? 'is-selected' : ''}
          onClick={() => {
            if (kind === 'check') return
            setKind('check')
            setLoading(true)
          }}
        >
          Checks
        </button>
      </div>
      {error ? <p className="banner">{error}</p> : null}
      <RequestForm
        key={kind}
        kind={kind}
        accounts={accounts}
        onCreated={() => void refresh()}
        onError={(message) => setError(message)}
      />
      {loading ? <p className="results-meta">Loading {kind === 'wire' ? 'wires' : 'checks'}…</p> : null}
      {!loading && items.length === 0 ? <p className="empty-register">No {kind === 'wire' ? 'wires' : 'checks'} yet.</p> : null}
      <div className="request-list">
        {kind === 'wire'
          ? wires.map((wire) => (
              <RequestCard
                key={wire.id}
                title={wire.beneficiaryName}
                detail={`${wire.beneficiaryBank} · account ${wire.beneficiaryAccountLast4} · routing ${wire.beneficiaryRoutingLast4}`}
                request={wire}
                busy={busyId === wire.id}
                onAct={(action) => void act(wire.id, action)}
              />
            ))
          : checks.map((check) => (
              <RequestCard
                key={check.id}
                title={check.payeeName}
                detail={check.payeeAddress}
                request={check}
                busy={busyId === check.id}
                onAct={(action) => void act(check.id, action)}
              />
            ))}
      </div>
    </>
  )
}

function RequestForm({
  kind,
  accounts,
  onCreated,
  onError,
}: {
  kind: Kind
  accounts: FundingAccount[]
  onCreated: () => void
  onError: (message: string) => void
}) {
  const [fromAccountId, setFromAccountId] = useState('')
  const [name, setName] = useState('')
  const [second, setSecond] = useState('')
  const [accountLast4, setAccountLast4] = useState('')
  const [routingLast4, setRoutingLast4] = useState('')
  const [amount, setAmount] = useState('')
  const [memo, setMemo] = useState('')
  const [requestedBy, setRequestedBy] = useState('Priya Shah')
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(sendNow: boolean) {
    const amountCents = dollarsToCents(amount)
    const accountId = Number(fromAccountId)
    if (!Number.isInteger(accountId) || accountId <= 0) {
      setFormError('Choose an account.')
      return
    }
    if (amountCents === null) {
      setFormError('Enter an amount in dollars, such as 1250.00.')
      return
    }
    if (requestedBy.trim() === '') {
      setFormError('Requested by is required.')
      return
    }
    setSaving(true)
    setFormError(null)
    const result =
      kind === 'wire'
        ? await paymentClient.createWire({
            fromAccountId: accountId,
            beneficiaryName: name,
            beneficiaryBank: second,
            beneficiaryAccountLast4: accountLast4,
            beneficiaryRoutingLast4: routingLast4,
            amountCents,
            memo: memo.trim() === '' ? null : memo.trim(),
            requestedBy: requestedBy.trim(),
            submit: sendNow,
          })
        : await paymentClient.createCheck({
            fromAccountId: accountId,
            payeeName: name,
            payeeAddress: second,
            amountCents,
            memo: memo.trim() === '' ? null : memo.trim(),
            requestedBy: requestedBy.trim(),
            submit: sendNow,
          })
    setSaving(false)
    if (result.status === 'error') {
      setFormError(result.error.message)
      onError(result.error.message)
      return
    }
    if (result.status !== 'success') return
    setName('')
    setSecond('')
    setAccountLast4('')
    setRoutingLast4('')
    setAmount('')
    setMemo('')
    onCreated()
  }

  return (
    <form
      className="request-form"
      onSubmit={(event) => {
        event.preventDefault()
        void submit(true)
      }}
    >
      <h2>{kind === 'wire' ? 'New wire' : 'New check'}</h2>
      <div className="filters">
        <label className="field">
          <span>From account</span>
          <select value={fromAccountId} onChange={(event) => setFromAccountId(event.target.value)}>
            <option value="">Choose an account</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id} disabled={account.state !== 'active'}>
                {account.name} · {account.last4}
                {account.state === 'active' ? '' : ` (${account.state})`}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{kind === 'wire' ? 'Beneficiary' : 'Payee'}</span>
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="field">
          <span>{kind === 'wire' ? 'Bank' : 'Mailing address'}</span>
          <input value={second} onChange={(event) => setSecond(event.target.value)} />
        </label>
        {kind === 'wire' ? (
          <>
            <label className="field">
              <span>Account last 4</span>
              <input inputMode="numeric" maxLength={4} value={accountLast4} onChange={(event) => setAccountLast4(event.target.value)} />
            </label>
            <label className="field">
              <span>Routing last 4</span>
              <input inputMode="numeric" maxLength={4} value={routingLast4} onChange={(event) => setRoutingLast4(event.target.value)} />
            </label>
          </>
        ) : null}
        <label className="field">
          <span>Amount</span>
          <input inputMode="decimal" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label className="field">
          <span>Requested by</span>
          <input value={requestedBy} onChange={(event) => setRequestedBy(event.target.value)} />
        </label>
        <label className="field search-field">
          <span>Memo</span>
          <input value={memo} onChange={(event) => setMemo(event.target.value)} />
        </label>
      </div>
      {formError ? <p className="banner">{formError}</p> : null}
      <div className="request-actions">
        <button type="button" className="button button-quiet" disabled={saving} onClick={() => void submit(false)}>
          Save draft
        </button>
        <button type="submit" className="button" disabled={saving}>
          Submit for approval
        </button>
      </div>
    </form>
  )
}

function RequestCard({
  title,
  detail,
  request,
  busy,
  onAct,
}: {
  title: string
  detail: string
  request: WireRequest | CheckRequest
  busy: boolean
  onAct: (action: PaymentAction) => void
}) {
  const moneyBlocked = request.fromAccountState !== 'active'
  return (
    <article className="request-card">
      <header>
        <div>
          <h3>{title}</h3>
          <p>{detail}</p>
        </div>
        <StatusPill status={request.status} />
      </header>
      <p className="request-meta">
        <strong>{formatDollars(request.amount)}</strong>
        {' · '}
        {request.fromAccountName}
        {request.fromAccountState === 'active' ? '' : ` (${request.fromAccountState})`}
        {request.fromAccountFlagged ? ' · flagged' : ''}
        {' · '}
        {request.requestedBy}
      </p>
      {request.memo ? <p className="request-memo">{request.memo}</p> : null}
      {request.providerReference ? (
        <p className="request-memo">Harborlight Payments · {request.providerReference}</p>
      ) : null}
      <div className="request-actions">
        {actionsFor(request.status).map((action) => {
          const blocked = moneyBlocked && (action === 'submit' || action === 'approve' || action === 'send')
          return (
            <button
              key={action}
              type="button"
              className={action === 'cancel' || action === 'reject' ? 'button button-quiet' : 'button'}
              disabled={busy || blocked}
              onClick={() => onAct(action)}
            >
              {actionLabels[action]}
            </button>
          )
        })}
      </div>
    </article>
  )
}

function StatusPill({ status }: { status: PaymentStatus }) {
  const label = status === 'pending_approval' ? 'Pending approval' : status[0]?.toUpperCase() + status.slice(1)
  return <span className={`pill pill-${status}`}>{label}</span>
}

function dollarsToCents(input: string): number | null {
  const trimmed = input.trim()
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null
  const [whole, fraction = ''] = trimmed.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (!Number.isInteger(cents) || cents <= 0) return null
  return cents
}

function formatDollars(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
}

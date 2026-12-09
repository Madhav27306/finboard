import { existsSync } from 'node:fs'
import { DatabaseSync, type SQLOutputValue } from 'node:sqlite'
import { join } from 'node:path'
import { submitPayment } from './provider.ts'

export class LedgerMissingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LedgerMissingError'
  }
}

export type ApiResult<T> =
  | { ok: true; status: number; body: T }
  | { ok: false; status: number; error: string }

type Direction = 'inflow' | 'outflow'
type TxnStatus = 'pending' | 'posted'
type AccountState = 'active' | 'frozen' | 'closed'
type AccountType = 'checking' | 'savings' | 'credit'
type PaymentStatus = 'draft' | 'pending_approval' | 'approved' | 'sent' | 'rejected' | 'cancelled'
type PaymentAction = 'submit' | 'approve' | 'reject' | 'send' | 'cancel'
type PaymentKind = 'wire' | 'check'

type TransactionQuery = {
  text: string
  accountId: number | null
  status: TxnStatus | null
  category: string | null
  from: string | null
  to: string | null
  direction: Direction | null
}

type Row = Record<string, SQLOutputValue>

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const LAST4 = /^\d{4}$/
const ACCOUNT_STATES = new Set<AccountState>(['active', 'frozen', 'closed'])
const PAYMENT_ACTIONS = new Set<PaymentAction>(['submit', 'approve', 'reject', 'send', 'cancel'])

const SEARCH_SQL = `
  SELECT
    t.id AS id,
    t.account_id AS accountId,
    a.name AS accountName,
    a.account_type AS accountType,
    a.last4 AS last4,
    t.posted_on AS postedOn,
    t.description AS description,
    t.payee AS payee,
    t.category AS category,
    t.amount_cents AS amountCents,
    t.status AS status,
    t.reference AS reference
  FROM transactions AS t
  JOIN accounts AS a ON a.id = t.account_id
  WHERE (
      ? = ''
      OR t.payee LIKE ? ESCAPE '\\'
      OR t.description LIKE ? ESCAPE '\\'
      OR IFNULL(t.reference, '') LIKE ? ESCAPE '\\'
      OR t.category LIKE ? ESCAPE '\\'
    )
    AND (? IS NULL OR t.account_id = ?)
    AND (? IS NULL OR t.status = ?)
    AND (? IS NULL OR t.category = ?)
    AND (? IS NULL OR t.posted_on >= ?)
    AND (? IS NULL OR t.posted_on <= ?)
    AND (
      ? IS NULL
      OR (? = 'inflow' AND t.amount_cents > 0)
      OR (? = 'outflow' AND t.amount_cents < 0)
    )
  ORDER BY t.posted_on DESC, t.id DESC
`

export function searchTransactions(params: URLSearchParams): ApiResult<{
  transactions: Row[]
  matched: number
  total: number
}> {
  const parsed = parseTransactionQuery(params)
  if (!parsed.ok) return fail(400, parsed.message)
  const query = parsed.query
  const like = likePattern(query.text)
  return withDatabase((db) => {
    const transactions = db.prepare(SEARCH_SQL).all(
      query.text,
      like,
      like,
      like,
      like,
      query.accountId,
      query.accountId,
      query.status,
      query.status,
      query.category,
      query.category,
      query.from,
      query.from,
      query.to,
      query.to,
      query.direction,
      query.direction,
      query.direction,
    )
    const totalRow = db.prepare(`SELECT COUNT(*) AS total FROM transactions`).get()
    const total = Number(totalRow?.total ?? 0)
    return ok({ transactions, matched: transactions.length, total })
  })
}

export function listFilters(): ApiResult<{ accounts: Row[]; categories: string[] }> {
  return withDatabase((db) => {
    const accounts = db
      .prepare(
        `SELECT id, name, account_type AS accountType, last4
         FROM accounts
         ORDER BY id`,
      )
      .all()
    const categories = db
      .prepare(`SELECT DISTINCT category FROM transactions ORDER BY category`)
      .all()
      .map((row) => text(row, 'category'))
    return ok({ accounts, categories })
  })
}

export function listWires(): ApiResult<{ wires: ReturnType<typeof mapWire>[]; accounts: ReturnType<typeof mapFundingAccount>[] }> {
  return withDatabase((db) => ok({ wires: loadWires(db), accounts: loadFundingAccounts(db) }))
}

export function createWire(body: unknown): ApiResult<{ wire: ReturnType<typeof mapWire> }> {
  const parsed = parseWireDraft(body)
  if (!parsed.ok) return fail(400, parsed.message)
  return withDatabase((db) =>
    write(db, () => {
      const blocked = fundingBlock(db, parsed.value.fromAccountId)
      if (blocked) return fail(409, blocked)
      const now = nowIso()
      const inserted = db
        .prepare(
          `INSERT INTO wire_requests (
             from_account_id, beneficiary_name, beneficiary_bank,
             beneficiary_account_last4, beneficiary_routing_last4,
             amount_cents, currency, memo, status, requested_by, requested_at, decided_at
           ) VALUES (?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, NULL)`,
        )
        .run(
          parsed.value.fromAccountId,
          parsed.value.beneficiaryName,
          parsed.value.beneficiaryBank,
          parsed.value.beneficiaryAccountLast4,
          parsed.value.beneficiaryRoutingLast4,
          parsed.value.amountCents,
          parsed.value.memo,
          parsed.value.submit ? 'pending_approval' : 'draft',
          parsed.value.requestedBy,
          now,
        )
      const wire = loadWire(db, Number(inserted.lastInsertRowid))
      if (!wire) return fail(500, 'The wire was saved but could not be read back.')
      return ok({ wire }, 201)
    }),
  )
}

export function actOnWire(id: number, body: unknown): ApiResult<unknown> {
  return actOnPayment('wire', id, body)
}

export function listChecks(): ApiResult<{ checks: ReturnType<typeof mapCheck>[]; accounts: ReturnType<typeof mapFundingAccount>[] }> {
  return withDatabase((db) => ok({ checks: loadChecks(db), accounts: loadFundingAccounts(db) }))
}

export function createCheck(body: unknown): ApiResult<{ check: ReturnType<typeof mapCheck> }> {
  const parsed = parseCheckDraft(body)
  if (!parsed.ok) return fail(400, parsed.message)
  return withDatabase((db) =>
    write(db, () => {
      const blocked = fundingBlock(db, parsed.value.fromAccountId)
      if (blocked) return fail(409, blocked)
      const inserted = db
        .prepare(
          `INSERT INTO check_requests (
             from_account_id, payee_name, payee_address, amount_cents, currency, memo,
             status, requested_by, requested_at, decided_at
           ) VALUES (?, ?, ?, ?, 'USD', ?, ?, ?, ?, NULL)`,
        )
        .run(
          parsed.value.fromAccountId,
          parsed.value.payeeName,
          parsed.value.payeeAddress,
          parsed.value.amountCents,
          parsed.value.memo,
          parsed.value.submit ? 'pending_approval' : 'draft',
          parsed.value.requestedBy,
          nowIso(),
        )
      const check = loadCheck(db, Number(inserted.lastInsertRowid))
      if (!check) return fail(500, 'The check was saved but could not be read back.')
      return ok({ check }, 201)
    }),
  )
}

export function actOnCheck(id: number, body: unknown): ApiResult<unknown> {
  return actOnPayment('check', id, body)
}

export function listAdminAccounts(): ApiResult<{ accounts: ReturnType<typeof mapAdminAccount>[] }> {
  return withDatabase((db) =>
    ok({
      accounts: db
        .prepare(
          `SELECT id, name, account_type AS accountType, institution, last4,
                  state, flagged, flag_reason AS flagReason
           FROM accounts
           ORDER BY id`,
        )
        .all()
        .map(mapAdminAccount),
    }),
  )
}

export function setAccountFlag(id: number, body: unknown): ApiResult<{ account: ReturnType<typeof mapAdminAccount> }> {
  const parsed = parseFlag(body)
  if (!parsed.ok) return fail(400, parsed.message)
  return withDatabase((db) =>
    write(db, () => {
      const existing = loadAdminAccount(db, id)
      if (!existing) return fail(404, 'Account not found.')
      db.prepare(`UPDATE accounts SET flagged = ?, flag_reason = ? WHERE id = ?`).run(
        parsed.value.flagged ? 1 : 0,
        parsed.value.flagged ? parsed.value.reason : null,
        id,
      )
      const account = loadAdminAccount(db, id)
      if (!account) return fail(404, 'Account not found.')
      return ok({ account })
    }),
  )
}

export function setAccountState(
  id: number,
  body: unknown,
): ApiResult<{ account: ReturnType<typeof mapAdminAccount> }> {
  const parsed = parseState(body)
  if (!parsed.ok) return fail(400, parsed.message)
  return withDatabase((db) =>
    write(db, () => {
      const existing = loadAdminAccount(db, id)
      if (!existing) return fail(404, 'Account not found.')
      db.prepare(`UPDATE accounts SET state = ? WHERE id = ?`).run(parsed.value, id)
      const account = loadAdminAccount(db, id)
      if (!account) return fail(404, 'Account not found.')
      return ok({ account })
    }),
  )
}

function actOnPayment(kind: PaymentKind, id: number, body: unknown): ApiResult<unknown> {
  const action = parseAction(body)
  if (!action.ok) return fail(400, action.message)
  const table = kind === 'wire' ? 'wire_requests' : 'check_requests'
  return withDatabase((db) =>
    write(db, (): ApiResult<unknown> => {
      const current = kind === 'wire' ? loadWire(db, id) : loadCheck(db, id)
      if (!current) return fail(404, `${kind === 'wire' ? 'Wire' : 'Check'} request not found.`)
      const next = nextStatus(current.status, action.value)
      if (!next) return fail(409, `Cannot ${action.value} a ${labelStatus(current.status)} ${kind}.`)
      if (movesMoney(action.value) && current.fromAccountState !== 'active') {
        return fail(
          409,
          `${current.fromAccountName} is ${current.fromAccountState}. Change it in Admin before moving money.`,
        )
      }
      let providerReference: string | null = null
      if (next === 'sent') {
        const submitted = submitPayment(paymentInstruction(current, originLast4(db, current.fromAccountId)))
        if (!submitted.ok) return fail(400, submitted.errors.map((error) => error.message).join(' '))
        providerReference = submitted.acceptance.reference
      }
      db.prepare(`UPDATE ${table} SET status = ?, decided_at = ?, provider_reference = ? WHERE id = ?`).run(
        next,
        decidedAtFor(current.decidedAt, next),
        providerReference,
        id,
      )
      if (next === 'sent' && providerReference) postToLedger(db, kind, current, providerReference)
      if (kind === 'wire') {
        const updated = loadWire(db, id)
        if (!updated) return fail(404, 'Wire request not found.')
        return ok({ wire: updated })
      }
      const updated = loadCheck(db, id)
      if (!updated) return fail(404, 'Check request not found.')
      return ok({ check: updated })
    }),
  )
}

function postToLedger(
  db: DatabaseSync,
  kind: PaymentKind,
  payment: { id: number; fromAccountId: number; amountCents: number; counterparty: string },
  providerReference: string,
): void {
  const reference = `${kind === 'wire' ? 'WIRE' : 'CHK'}-${payment.id}`
  const description = `${kind === 'wire' ? 'WIRE' : 'CHECK'} ${payment.counterparty} · ${providerReference}`
  db.prepare(
    `INSERT INTO transactions (
       account_id, posted_on, description, payee, category, amount_cents, status, reference
     ) VALUES (?, ?, ?, ?, ?, ?, 'posted', ?)`,
  ).run(
    payment.fromAccountId,
    todayIso(),
    description,
    payment.counterparty,
    kind === 'wire' ? 'Wire' : 'Check',
    -payment.amountCents,
    reference,
  )
}

function originLast4(db: DatabaseSync, accountId: number): string {
  const row = db.prepare(`SELECT last4 FROM accounts WHERE id = ?`).get(accountId)
  return row && typeof row.last4 === 'string' ? row.last4 : ''
}

function paymentInstruction(
  payment: ReturnType<typeof mapWire> | ReturnType<typeof mapCheck>,
  origin: string,
) {
  const shared = {
    localId: payment.id,
    amountCents: payment.amountCents,
    currency: 'USD' as const,
    originLast4: origin,
    memo: payment.memo,
  }
  if (payment.kind === 'wire') {
    return {
      ...shared,
      kind: 'wire' as const,
      beneficiaryName: payment.beneficiaryName,
      beneficiaryBank: payment.beneficiaryBank,
      beneficiaryAccountLast4: payment.beneficiaryAccountLast4,
      beneficiaryRoutingLast4: payment.beneficiaryRoutingLast4,
    }
  }
  return {
    ...shared,
    kind: 'check' as const,
    payeeName: payment.payeeName,
    payeeAddress: payment.payeeAddress,
  }
}

function nextStatus(current: PaymentStatus, action: PaymentAction): PaymentStatus | null {
  switch (current) {
    case 'draft':
      if (action === 'submit') return 'pending_approval'
      if (action === 'cancel') return 'cancelled'
      return null
    case 'pending_approval':
      if (action === 'approve') return 'approved'
      if (action === 'reject') return 'rejected'
      if (action === 'cancel') return 'cancelled'
      return null
    case 'approved':
      if (action === 'send') return 'sent'
      if (action === 'cancel') return 'cancelled'
      return null
    case 'sent':
    case 'rejected':
    case 'cancelled':
      return null
  }
}

function movesMoney(action: PaymentAction): boolean {
  return action === 'submit' || action === 'approve' || action === 'send'
}

function decidedAtFor(current: string | null, next: PaymentStatus): string | null {
  if (next === 'approved' || next === 'rejected') return nowIso()
  if (next === 'sent') return current ?? nowIso()
  return current
}

function fundingBlock(db: DatabaseSync, accountId: number): string | null {
  const row = db
    .prepare(
      `SELECT name, account_type AS accountType, state
       FROM accounts WHERE id = ?`,
    )
    .get(accountId)
  if (!row) return 'Choose an account that exists.'
  const accountType = text(row, 'accountType')
  const state = text(row, 'state')
  const name = text(row, 'name')
  if (accountType === 'credit') return 'Wires and checks can only be drawn on checking or savings accounts.'
  if (state !== 'active') return `${name} is ${state}. Change it in Admin before moving money.`
  return null
}

function loadWires(db: DatabaseSync): ReturnType<typeof mapWire>[] {
  return db
    .prepare(
      `SELECT w.id AS id, w.from_account_id AS fromAccountId, a.name AS fromAccountName,
              a.state AS fromAccountState, a.flagged AS fromAccountFlagged,
              w.beneficiary_name AS beneficiaryName, w.beneficiary_bank AS beneficiaryBank,
              w.beneficiary_account_last4 AS beneficiaryAccountLast4,
              w.beneficiary_routing_last4 AS beneficiaryRoutingLast4,
              w.amount_cents AS amountCents, w.memo AS memo, w.status AS status,
              w.provider_reference AS providerReference,
              w.requested_by AS requestedBy, w.requested_at AS requestedAt, w.decided_at AS decidedAt
       FROM wire_requests AS w
       JOIN accounts AS a ON a.id = w.from_account_id
       ORDER BY w.requested_at DESC, w.id DESC`,
    )
    .all()
    .map(mapWire)
}

function loadWire(db: DatabaseSync, id: number): ReturnType<typeof mapWire> | null {
  const row = db
    .prepare(
      `SELECT w.id AS id, w.from_account_id AS fromAccountId, a.name AS fromAccountName,
              a.state AS fromAccountState, a.flagged AS fromAccountFlagged,
              w.beneficiary_name AS beneficiaryName, w.beneficiary_bank AS beneficiaryBank,
              w.beneficiary_account_last4 AS beneficiaryAccountLast4,
              w.beneficiary_routing_last4 AS beneficiaryRoutingLast4,
              w.amount_cents AS amountCents, w.memo AS memo, w.status AS status,
              w.provider_reference AS providerReference,
              w.requested_by AS requestedBy, w.requested_at AS requestedAt, w.decided_at AS decidedAt
       FROM wire_requests AS w
       JOIN accounts AS a ON a.id = w.from_account_id
       WHERE w.id = ?`,
    )
    .get(id)
  return row ? mapWire(row) : null
}

function loadChecks(db: DatabaseSync): ReturnType<typeof mapCheck>[] {
  return db
    .prepare(
      `SELECT c.id AS id, c.from_account_id AS fromAccountId, a.name AS fromAccountName,
              a.state AS fromAccountState, a.flagged AS fromAccountFlagged,
              c.payee_name AS payeeName, c.payee_address AS payeeAddress,
              c.amount_cents AS amountCents, c.memo AS memo, c.status AS status,
              c.provider_reference AS providerReference,
              c.requested_by AS requestedBy, c.requested_at AS requestedAt, c.decided_at AS decidedAt
       FROM check_requests AS c
       JOIN accounts AS a ON a.id = c.from_account_id
       ORDER BY c.requested_at DESC, c.id DESC`,
    )
    .all()
    .map(mapCheck)
}

function loadCheck(db: DatabaseSync, id: number): ReturnType<typeof mapCheck> | null {
  const row = db
    .prepare(
      `SELECT c.id AS id, c.from_account_id AS fromAccountId, a.name AS fromAccountName,
              a.state AS fromAccountState, a.flagged AS fromAccountFlagged,
              c.payee_name AS payeeName, c.payee_address AS payeeAddress,
              c.amount_cents AS amountCents, c.memo AS memo, c.status AS status,
              c.provider_reference AS providerReference,
              c.requested_by AS requestedBy, c.requested_at AS requestedAt, c.decided_at AS decidedAt
       FROM check_requests AS c
       JOIN accounts AS a ON a.id = c.from_account_id
       WHERE c.id = ?`,
    )
    .get(id)
  return row ? mapCheck(row) : null
}

function loadFundingAccounts(db: DatabaseSync): ReturnType<typeof mapFundingAccount>[] {
  return db
    .prepare(
      `SELECT id, name, account_type AS accountType, last4, state
       FROM accounts
       WHERE account_type IN ('checking', 'savings')
       ORDER BY id`,
    )
    .all()
    .map(mapFundingAccount)
}

function loadAdminAccount(db: DatabaseSync, id: number): ReturnType<typeof mapAdminAccount> | null {
  const row = db
    .prepare(
      `SELECT id, name, account_type AS accountType, institution, last4,
              state, flagged, flag_reason AS flagReason
       FROM accounts WHERE id = ?`,
    )
    .get(id)
  return row ? mapAdminAccount(row) : null
}

function mapWire(row: Row) {
  const base = mapPaymentBase(row)
  return {
    ...base,
    kind: 'wire' as const,
    beneficiaryName: text(row, 'beneficiaryName'),
    beneficiaryBank: text(row, 'beneficiaryBank'),
    beneficiaryAccountLast4: text(row, 'beneficiaryAccountLast4'),
    beneficiaryRoutingLast4: text(row, 'beneficiaryRoutingLast4'),
    counterparty: text(row, 'beneficiaryName'),
  }
}

function mapCheck(row: Row) {
  const base = mapPaymentBase(row)
  return {
    ...base,
    kind: 'check' as const,
    payeeName: text(row, 'payeeName'),
    payeeAddress: text(row, 'payeeAddress'),
    counterparty: text(row, 'payeeName'),
  }
}

function mapPaymentBase(row: Row) {
  return {
    id: integer(row, 'id'),
    fromAccountId: integer(row, 'fromAccountId'),
    fromAccountName: text(row, 'fromAccountName'),
    fromAccountState: accountState(row, 'fromAccountState'),
    fromAccountFlagged: integer(row, 'fromAccountFlagged') === 1,
    amountCents: integer(row, 'amountCents'),
    memo: nullableText(row, 'memo'),
    status: paymentStatus(row, 'status'),
    providerReference: nullableText(row, 'providerReference'),
    requestedBy: text(row, 'requestedBy'),
    requestedAt: text(row, 'requestedAt'),
    decidedAt: nullableText(row, 'decidedAt'),
  }
}

function mapFundingAccount(row: Row) {
  return {
    id: integer(row, 'id'),
    name: text(row, 'name'),
    accountType: accountType(row, 'accountType'),
    last4: text(row, 'last4'),
    state: accountState(row, 'state'),
  }
}

function mapAdminAccount(row: Row) {
  const flagged = integer(row, 'flagged') === 1
  return {
    id: integer(row, 'id'),
    name: text(row, 'name'),
    accountType: accountType(row, 'accountType'),
    institution: text(row, 'institution'),
    last4: text(row, 'last4'),
    state: accountState(row, 'state'),
    flagged,
    flagReason: flagged ? text(row, 'flagReason') : null,
  }
}

function parseTransactionQuery(params: URLSearchParams): { ok: true; query: TransactionQuery } | { ok: false; message: string } {
  const textValue = params.get('q')?.trim() ?? ''
  const accountId = parseOptionalId(params.get('accountId'))
  if (accountId === 'invalid') return { ok: false, message: 'accountId must be a positive integer.' }
  const status = parseOptionalTxnStatus(params.get('status'))
  if (status === 'invalid') return { ok: false, message: 'status must be posted or pending.' }
  const direction = parseOptionalDirection(params.get('direction'))
  if (direction === 'invalid') return { ok: false, message: 'direction must be inflow or outflow.' }
  const from = parseOptionalDate(params.get('from'))
  if (from === 'invalid') return { ok: false, message: 'from must be a YYYY-MM-DD date.' }
  const to = parseOptionalDate(params.get('to'))
  if (to === 'invalid') return { ok: false, message: 'to must be a YYYY-MM-DD date.' }
  const category = params.get('category')?.trim() ?? ''
  return {
    ok: true,
    query: {
      text: textValue,
      accountId,
      status,
      category: category === '' ? null : category,
      from,
      to,
      direction,
    },
  }
}

type WireDraft = {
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

function parseWireDraft(body: unknown): { ok: true; value: WireDraft } | { ok: false; message: string } {
  if (!isRecord(body)) return { ok: false, message: 'Wire body must be an object.' }
  const shared = parsePaymentDraft(body)
  if (!shared.ok) return shared
  const beneficiaryName = requiredText(body, 'beneficiaryName', 'Beneficiary name')
  if (!beneficiaryName.ok) return beneficiaryName
  const beneficiaryBank = requiredText(body, 'beneficiaryBank', 'Beneficiary bank')
  if (!beneficiaryBank.ok) return beneficiaryBank
  const accountLast4 = last4Field(body.beneficiaryAccountLast4, 'Beneficiary account')
  if (!accountLast4.ok) return accountLast4
  const routingLast4 = last4Field(body.beneficiaryRoutingLast4, 'Routing number')
  if (!routingLast4.ok) return routingLast4
  return {
    ok: true,
    value: {
      ...shared.value,
      beneficiaryName: beneficiaryName.value,
      beneficiaryBank: beneficiaryBank.value,
      beneficiaryAccountLast4: accountLast4.value,
      beneficiaryRoutingLast4: routingLast4.value,
    },
  }
}

function parseCheckDraft(body: unknown): { ok: true; value: {
  fromAccountId: number
  payeeName: string
  payeeAddress: string
  amountCents: number
  memo: string | null
  requestedBy: string
  submit: boolean
} } | { ok: false; message: string } {
  if (!isRecord(body)) return { ok: false, message: 'Check body must be an object.' }
  const shared = parsePaymentDraft(body)
  if (!shared.ok) return shared
  const payeeName = requiredText(body, 'payeeName', 'Payee name')
  if (!payeeName.ok) return payeeName
  const payeeAddress = requiredText(body, 'payeeAddress', 'Payee address')
  if (!payeeAddress.ok) return payeeAddress
  return { ok: true, value: { ...shared.value, payeeName: payeeName.value, payeeAddress: payeeAddress.value } }
}

function parsePaymentDraft(body: Record<string, unknown>): { ok: true; value: {
  fromAccountId: number
  amountCents: number
  memo: string | null
  requestedBy: string
  submit: boolean
} } | { ok: false; message: string } {
  const fromAccountId = parseOptionalId(typeof body.fromAccountId === 'number' ? String(body.fromAccountId) : null)
  if (fromAccountId === 'invalid' || fromAccountId === null) {
    return { ok: false, message: 'fromAccountId must be a positive integer.' }
  }
  if (typeof body.amountCents !== 'number' || !Number.isInteger(body.amountCents) || body.amountCents <= 0) {
    return { ok: false, message: 'amountCents must be a positive integer.' }
  }
  if (body.amountCents > 100_000_000) return { ok: false, message: 'amountCents cannot exceed $1,000,000.00.' }
  const requestedBy = requiredText(body, 'requestedBy', 'Requested by')
  if (!requestedBy.ok) return requestedBy
  let memo: string | null = null
  if (body.memo !== undefined && body.memo !== null) {
    if (typeof body.memo !== 'string') return { ok: false, message: 'Memo must be text.' }
    const trimmed = body.memo.trim()
    if (trimmed.length > 200) return { ok: false, message: 'Memo must be 200 characters or fewer.' }
    memo = trimmed === '' ? null : trimmed
  }
  if (typeof body.submit !== 'boolean') return { ok: false, message: 'submit must be true or false.' }
  return {
    ok: true,
    value: { fromAccountId, amountCents: body.amountCents, memo, requestedBy: requestedBy.value, submit: body.submit },
  }
}

function parseAction(body: unknown): { ok: true; value: PaymentAction } | { ok: false; message: string } {
  if (!isRecord(body) || typeof body.type !== 'string' || !PAYMENT_ACTIONS.has(body.type as PaymentAction)) {
    return { ok: false, message: 'Action type must be submit, approve, reject, send, or cancel.' }
  }
  return { ok: true, value: body.type as PaymentAction }
}

function parseFlag(body: unknown): { ok: true; value: { flagged: true; reason: string } | { flagged: false } } | { ok: false; message: string } {
  if (!isRecord(body) || typeof body.flagged !== 'boolean') {
    return { ok: false, message: 'flagged must be true or false.' }
  }
  if (!body.flagged) return { ok: true, value: { flagged: false } }
  if (typeof body.reason !== 'string' || body.reason.trim() === '') {
    return { ok: false, message: 'A flagged account needs a reason.' }
  }
  if (body.reason.trim().length > 240) return { ok: false, message: 'Flag reason must be 240 characters or fewer.' }
  return { ok: true, value: { flagged: true, reason: body.reason.trim() } }
}

function parseState(body: unknown): { ok: true; value: AccountState } | { ok: false; message: string } {
  if (!isRecord(body) || typeof body.state !== 'string' || !ACCOUNT_STATES.has(body.state as AccountState)) {
    return { ok: false, message: 'state must be active, frozen, or closed.' }
  }
  return { ok: true, value: body.state as AccountState }
}

function requiredText(
  body: Record<string, unknown>,
  key: string,
  label: string,
): { ok: true; value: string } | { ok: false; message: string } {
  const value = body[key]
  if (typeof value !== 'string' || value.trim() === '') return { ok: false, message: `${label} is required.` }
  if (value.trim().length > 160) return { ok: false, message: `${label} must be 160 characters or fewer.` }
  return { ok: true, value: value.trim() }
}

function last4Field(
  value: unknown,
  label: string,
): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof value !== 'string' || !LAST4.test(value)) {
    return { ok: false, message: `${label} must be the last 4 digits.` }
  }
  return { ok: true, value }
}

function parseOptionalId(value: string | null): number | null | 'invalid' {
  if (value === null || value === '') return null
  if (!/^[1-9]\d*$/.test(value)) return 'invalid'
  return Number(value)
}

function parseOptionalTxnStatus(value: string | null): TxnStatus | null | 'invalid' {
  if (value === null || value === '') return null
  if (value === 'posted' || value === 'pending') return value
  return 'invalid'
}

function parseOptionalDirection(value: string | null): Direction | null | 'invalid' {
  if (value === null || value === '') return null
  if (value === 'inflow' || value === 'outflow') return value
  return 'invalid'
}

function parseOptionalDate(value: string | null): string | null | 'invalid' {
  if (value === null || value === '') return null
  if (!ISO_DATE.test(value)) return 'invalid'
  return value
}

function likePattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`
}

function withDatabase<T>(read: (db: DatabaseSync) => T): T {
  const dbPath = join(process.cwd(), 'data', 'finboard.sqlite')
  if (!existsSync(dbPath)) throw new LedgerMissingError('Ledger file is missing. Run npm run db:seed.')
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA foreign_keys = ON;')
  try {
    return read(db)
  } finally {
    db.close()
  }
}

function write<T>(db: DatabaseSync, run: () => ApiResult<T>): ApiResult<T> {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = run()
    db.exec(result.ok ? 'COMMIT' : 'ROLLBACK')
    return result
  } catch (error) {
    try {
      db.exec('ROLLBACK')
    } catch {
      // The original error is the one to surface.
    }
    throw error
  }
}

function ok<T>(body: T, status = 200): ApiResult<T> {
  return { ok: true, status, body }
}

function fail(status: number, error: string): ApiResult<never> {
  return { ok: false, status, error }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(row: Row, key: string): string {
  const value = row[key]
  if (typeof value !== 'string') throw new Error(`Expected text for ${key}.`)
  return value
}

function nullableText(row: Row, key: string): string | null {
  const value = row[key]
  if (value === null) return null
  if (typeof value !== 'string') throw new Error(`Expected text for ${key}.`)
  return value
}

function integer(row: Row, key: string): number {
  const value = row[key]
  if (typeof value === 'bigint') return Number(value)
  if (typeof value !== 'number' || !Number.isInteger(value)) throw new Error(`Expected integer for ${key}.`)
  return value
}

function accountState(row: Row, key: string): AccountState {
  const value = text(row, key)
  if (value === 'active' || value === 'frozen' || value === 'closed') return value
  throw new Error(`Unexpected account state ${value}.`)
}

function accountType(row: Row, key: string): AccountType {
  const value = text(row, key)
  if (value === 'checking' || value === 'savings' || value === 'credit') return value
  throw new Error(`Unexpected account type ${value}.`)
}

function paymentStatus(row: Row, key: string): PaymentStatus {
  const value = text(row, key)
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
  throw new Error(`Unexpected payment status ${value}.`)
}

function labelStatus(status: PaymentStatus): string {
  switch (status) {
    case 'draft':
      return 'draft'
    case 'pending_approval':
      return 'pending approval'
    case 'approved':
      return 'approved'
    case 'sent':
      return 'sent'
    case 'rejected':
      return 'rejected'
    case 'cancelled':
      return 'cancelled'
  }
}

function nowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

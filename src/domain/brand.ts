type Brand<TValue, TName extends string> = TValue & { readonly __brand: TName }

/** Integer cents. Sign is carried by {@link CashFlow}, not by this value, once parsed. */
export type Cents = Brand<number, 'Cents'>

export type AccountId = Brand<number, 'AccountId'>

export type TransactionId = Brand<number, 'TransactionId'>

/** Calendar date `YYYY-MM-DD`, validated as a real day. */
export type IsoDate = Brand<string, 'IsoDate'>

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

export function parseCents(value: unknown): Cents | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  return value as Cents
}

export function parseAccountId(value: unknown): AccountId | null {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  if (!Number.isInteger(numeric) || numeric <= 0) return null
  return numeric as AccountId
}

export function parseTransactionId(value: unknown): TransactionId | null {
  const numeric = typeof value === 'number' ? value : Number.NaN
  if (!Number.isInteger(numeric) || numeric <= 0) return null
  return numeric as TransactionId
}

export function parseIsoDate(value: unknown): IsoDate | null {
  if (typeof value !== 'string') return null
  const match = ISO_DATE.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return value as IsoDate
}

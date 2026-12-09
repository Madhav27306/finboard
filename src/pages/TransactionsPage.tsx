import { Placeholder } from '../components/Placeholder.tsx'

export function TransactionsPage() {
  return (
    <>
      <p className="lede">
        Client receipts, rent, payroll funding, and card charges from October through
        December 2026 will be listed in this register.
      </p>
      <Placeholder
        title="Transaction register"
        points={[
          'Date, payee, and category',
          'Account and signed amount',
          'Pending and posted status',
        ]}
      >
        <p>
          Sample activity is stored in the local ledger created by{' '}
          <code>npm run db:seed</code>. A later phase will read that file into this
          register.
        </p>
      </Placeholder>
    </>
  )
}

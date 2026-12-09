import { Placeholder } from '../components/Placeholder.tsx'

export function AccountsPage() {
  return (
    <>
      <p className="lede">
        Operating, payroll, tax reserve, and the studio card will be listed here with
        the institution, last four digits, and a balance rolled up from the ledger.
      </p>
      <Placeholder
        title="Account list"
        points={[
          'Account name and type',
          'Institution and last four digits',
          'Balance from posted activity',
        ]}
      >
        <p>
          The four Fieldnote Studio accounts are defined in <code>db/accounts.sql</code>{' '}
          and loaded by the seed script. A later phase will show their balances here.
        </p>
      </Placeholder>
    </>
  )
}

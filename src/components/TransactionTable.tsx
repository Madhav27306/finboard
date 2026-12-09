import { formatCashFlow, formatIsoDate, transactionDate, type LedgerTransaction } from '../domain/ledger.ts'

type TransactionTableProps = {
  transactions: readonly LedgerTransaction[]
  refreshing: boolean
}

export function TransactionTable({ transactions, refreshing }: TransactionTableProps) {
  return (
    <div className={refreshing ? 'table-wrap is-refreshing' : 'table-wrap'}>
      <table className="register">
        <caption className="sr-only">Transactions matching the current filters</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Payee</th>
            <th scope="col">Category</th>
            <th scope="col">Account</th>
            <th scope="col" className="num">
              Amount
            </th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((transaction) => (
            <tr key={transaction.id}>
              <td data-label="Date">{formatIsoDate(transactionDate(transaction))}</td>
              <td data-label="Payee">
                <span className="payee">{transaction.payee}</span>
                <span className="payee-detail">{transaction.description}</span>
                {transaction.reference ? <span className="payee-detail">{transaction.reference}</span> : null}
              </td>
              <td data-label="Category">{transaction.category}</td>
              <td data-label="Account">
                {transaction.account.name}
                <span className="payee-detail">{transaction.account.last4}</span>
              </td>
              <td data-label="Amount" className={`num flow-${transaction.flow.direction}`}>
                {formatCashFlow(transaction.flow)}
              </td>
              <td data-label="Status">
                <StatusPill transaction={transaction} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function StatusPill({ transaction }: { transaction: LedgerTransaction }) {
  switch (transaction.status) {
    case 'posted':
      return <span className="pill pill-posted">Posted</span>
    case 'pending':
      return <span className="pill pill-pending">Pending</span>
  }
}

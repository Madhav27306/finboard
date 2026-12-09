import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'
import { AppShell } from './layout/AppShell.tsx'
import { AccountsPage } from './pages/AccountsPage.tsx'
import { TransactionsPage } from './pages/TransactionsPage.tsx'

const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/transactions" replace /> },
      {
        path: 'transactions',
        element: <TransactionsPage />,
        handle: { eyebrow: 'Ledger', title: 'Transactions' },
      },
      {
        path: 'accounts',
        element: <AccountsPage />,
        handle: { eyebrow: 'Balances', title: 'Accounts' },
      },
      { path: '*', element: <Navigate to="/transactions" replace /> },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}

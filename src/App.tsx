import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'
import { AppShell } from './layout/AppShell.tsx'
import { AccountsPage } from './pages/AccountsPage.tsx'
import { AdminPage } from './pages/AdminPage.tsx'
import { PaymentsPage } from './pages/PaymentsPage.tsx'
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
        path: 'payments',
        element: <PaymentsPage />,
        handle: { eyebrow: 'Money movement', title: 'Payments' },
      },
      {
        path: 'admin',
        element: <AdminPage />,
        handle: { eyebrow: 'Controls', title: 'Admin' },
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

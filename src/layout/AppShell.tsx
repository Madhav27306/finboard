import { useEffect } from 'react'
import { Link, NavLink, Outlet, useMatches } from 'react-router'

type RouteHandle = {
  eyebrow: string
  title: string
}

const links = [
  { to: '/transactions', label: 'Transactions' },
  { to: '/payments', label: 'Payments' },
  { to: '/admin', label: 'Admin' },
  { to: '/accounts', label: 'Accounts' },
]

function currentHandle(matches: ReturnType<typeof useMatches>): RouteHandle {
  for (let index = matches.length - 1; index >= 0; index -= 1) {
    const handle = matches[index]?.handle
    if (handle && typeof handle === 'object' && 'title' in handle && 'eyebrow' in handle) {
      return handle as RouteHandle
    }
  }
  return { eyebrow: 'FinBoard', title: 'FinBoard' }
}

export function AppShell() {
  const handle = currentHandle(useMatches())

  useEffect(() => {
    document.title = `${handle.title} · FinBoard`
  }, [handle.title])

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link className="brand" to="/transactions">
          <span className="mark" aria-hidden="true">
            F
          </span>
          <span>
            <strong>FinBoard</strong>
            <span className="brand-sub">Fieldnote Studio</span>
          </span>
        </Link>
        <nav className="nav" aria-label="Primary">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to}>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <p className="aside-foot">
          Local SQLite ledger for the sample books. Refresh it with npm run db:seed.
        </p>
      </aside>
      <main className="main">
        <header className="page-header">
          <p className="eyebrow">{handle.eyebrow}</p>
          <h1>{handle.title}</h1>
        </header>
        <Outlet />
      </main>
    </div>
  )
}

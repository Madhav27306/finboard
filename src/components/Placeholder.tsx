import type { ReactNode } from 'react'

type PlaceholderProps = {
  title: string
  children: ReactNode
  points: string[]
}

export function Placeholder({ title, children, points }: PlaceholderProps) {
  return (
    <section className="placeholder" aria-label={title}>
      <p className="kicker">Phase 1 placeholder</p>
      <h2>{title}</h2>
      <div className="placeholder-copy">{children}</div>
      <ul className="soon">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <div className="ledger-rules" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
    </section>
  )
}

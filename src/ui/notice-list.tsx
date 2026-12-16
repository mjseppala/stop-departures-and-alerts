import type { NoticeView } from '../adapters/contracts/view-models'

/** Notices as text: React escapes whatever an operator typed (TM-I-02). Severity in words, never colour alone. */
export function NoticeList({ notices, level = 2 }: { notices: NoticeView[]; level?: 2 | 3 }) {
  const Heading = level === 3 ? 'h3' : 'h2'
  return (
    <ul className="plain-list notices">
      {notices.map((n) => (
        <li key={n.id} className={`notice notice-${n.severity.toLowerCase()}`}>
          <Heading className="notice-title">
            <span className="visually-hidden">{n.severityText}: </span>
            {n.headline}
          </Heading>
          <p className="muted">
            {n.severityText} · Line{n.lines.length > 1 ? 's' : ''} {n.lines.join(', ')} · <time dateTime={n.startsAt}>{n.startsAtText}</time> to <time dateTime={n.endsAt}>{n.endsAtText}</time>
          </p>
          {n.description && <p>{n.description}</p>}
        </li>
      ))}
    </ul>
  )
}

import { sections } from '../content/portfolio'

/** Side progress: one dot per terrace/section; click to jump. */
export default function ProgressNav({ active, go }: { active: number; go: (id: string) => void }) {
  return (
    <nav className="progress" aria-label="Sections">
      <ol>
        {sections.map((s, i) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={i === active ? 'true' : undefined}
              onClick={(e) => {
                e.preventDefault()
                go(s.id)
              }}
            >
              <span className="dot" aria-hidden="true" />
              <span className="label">{s.label}</span>
            </a>
          </li>
        ))}
      </ol>
      <div className="progress-terrace" aria-hidden="true">
        {String(active).padStart(2, '0')}/{String(sections.length - 1).padStart(2, '0')}
      </div>
    </nav>
  )
}

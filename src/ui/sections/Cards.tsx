import { motion, useReducedMotionConfig } from 'framer-motion'
import type { Entry } from '../../content/portfolio'
import { ArrowIcon, ExternalIcon } from '../Icons'
import { useTilt } from '../../lib/useTilt'
import { CountUp } from '../motion'

/** Glass card that opens the detail drawer. The title button covers the card; links stay clickable. */
export function EntryCard({
  e,
  onOpen,
  variant,
  index = 0,
}: {
  e: Entry
  onOpen: (e: Entry, from: HTMLElement) => void
  variant: 'hackathon' | 'project'
  index?: number
}) {
  const tilt = useTilt(5)
  const reduced = useReducedMotionConfig()
  return (
    <motion.article
      className={`card interactive ${variant === 'project' ? 'tile' : ''}`}
      {...tilt}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 50, scale: 0.94 }}
      whileInView={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
      viewport={{ amount: 0.25 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: index * 0.09 }}
    >
      <div className="entry-head">
        <h3>
          <button type="button" className="card-open" aria-haspopup="dialog" onClick={(ev) => onOpen(e, ev.currentTarget)}>
            {e.title}
          </button>
        </h3>
        {e.date && <span className="meta">{e.date}</span>}
      </div>
      {e.subtitle && <p className="muted small" style={{ margin: '4px 0 0' }}>{e.subtitle}</p>}
      {variant === 'project' && e.summary && <p className="summary">{e.summary}</p>}
      {e.metrics && (
        <dl className="metrics">
          {e.metrics.map((m) => (
            <div className="metric" key={m.label}>
              <dt className="l">{m.label}</dt>
              <dd className="v">
                <CountUp value={m.value} decimals={m.decimals} prefix={m.prefix} suffix={m.suffix} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      <ul className="bullets">
        {e.bullets.slice(0, 3).map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
      <div className="card-foot">
        <span className="more" aria-hidden="true">
          Details <ArrowIcon size={14} />
        </span>
        {e.links && (
          <ul className="chips">
            {e.links.map((l) => (
              <li key={l.href}>
                <a className="chip" href={l.href} target="_blank" rel="noopener noreferrer">
                  {l.label} <ExternalIcon size={13} />
                  <span className="sr-only"> for {e.title} (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </motion.article>
  )
}

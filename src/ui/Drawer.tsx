import { useEffect, useRef } from 'react'
import type { Entry } from '../content/portfolio'
import { CloseIcon, ExternalIcon } from './Icons'

/**
 * Detail drawer built on the native <dialog>: modal focus trap, Esc to close,
 * and focus returns to the card that opened it.
 */
export default function Drawer({ entry, onClose }: { entry: Entry | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (entry && !d.open) {
      d.showModal()
      document.documentElement.style.overflow = 'hidden'
    } else if (!entry && d.open) {
      d.close()
    }
  }, [entry])

  useEffect(() => {
    const d = ref.current
    if (!d) return
    const handleClose = () => {
      document.documentElement.style.overflow = ''
      onClose()
    }
    d.addEventListener('close', handleClose)
    return () => d.removeEventListener('close', handleClose)
  }, [onClose])

  const titleId = entry ? `drawer-${entry.id}` : undefined
  const details = entry?.details ?? entry?.bullets ?? []

  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-labelledby={titleId}
      onClick={(e) => {
        // Click on the backdrop (outside the body) closes.
        if (e.target === e.currentTarget) ref.current?.close()
      }}
    >
      {entry && (
        <div className="drawer-body">
          <div className="drawer-top">
            <div>
              {entry.subtitle && <p className="kicker" style={{ marginBottom: 8 }}>{entry.subtitle}</p>}
              <h2 id={titleId}>{entry.title}</h2>
              {entry.date && <p className="meta">{entry.date}</p>}
            </div>
            <button type="button" className="close" onClick={() => ref.current?.close()} aria-label="Close details">
              <CloseIcon />
            </button>
          </div>
          {entry.summary && <p className="muted">{entry.summary}</p>}
          {entry.metrics && (
            <dl className="metrics">
              {entry.metrics.map((m) => (
                <div className="metric" key={m.label}>
                  <dt className="l">{m.label}</dt>
                  <dd className="v">
                    {m.prefix}
                    {m.value.toLocaleString('en-US', { minimumFractionDigits: m.decimals ?? 0, maximumFractionDigits: m.decimals ?? 0 })}
                    {m.suffix}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <h3>Details</h3>
          <ul className="bullets">
            {details.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          {entry.stack && (
            <>
              <h3>Stack</h3>
              <ul className="chips">
                {entry.stack.map((s) => (
                  <li className="chip" key={s}>
                    {s}
                  </li>
                ))}
              </ul>
            </>
          )}
          {entry.links && (
            <>
              <h3>Links</h3>
              <div className="contact-links" style={{ justifyContent: 'flex-start' }}>
                {entry.links.map((l) => (
                  <a key={l.href} className="btn primary" href={l.href} target="_blank" rel="noopener noreferrer">
                    {l.label} <ExternalIcon size={15} />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </dialog>
  )
}

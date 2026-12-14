import { useLayoutEffect, useRef, useState } from 'react'

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#'
const STAGGER = 40 // ms between neighbouring tiles settling
const SPIN = 520 // ms every tile spends flipping before its stagger
const FLAP = 55 // ms per flap

type Props = {
  label: string
  rows: string[]
  compact: string[]
  reduced: boolean
  /** Delay before the board starts flipping, ms. */
  delay?: number
  /** Called once every tile has settled (straight away with reduced motion). */
  onSettled?: () => void
}

/**
 * Split-flap "departures board". Real text for assistive tech (the board's
 * accessible name); the flipping is decoration driven by one rAF loop that
 * writes straight into the tile nodes (no React state per frame).
 */
export default function SplitFlap({ label, rows, compact, reduced, delay = 300, onSettled }: Props) {
  const settledCb = useRef(onSettled)
  useLayoutEffect(() => {
    settledCb.current = onSettled
  }, [onSettled])
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 640px)').matches)
  const lines = narrow ? compact : rows
  const tiles = useRef<HTMLSpanElement[]>([])

  useLayoutEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)')
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  useLayoutEffect(() => {
    const els = tiles.current.slice(0, lines.join('').length)
    const finals = lines.join('').split('')
    if (reduced) {
      els.forEach((el, i) => (el.textContent = finals[i]))
      settledCb.current?.()
      return
    }
    // Settle order runs along row 1, then row 2, as one cascade.
    const settleAt = finals.map((_, i) => delay + SPIN + i * STAGGER)
    const lastFlip = finals.map(() => -1)
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const t = now - t0
      let busy = false
      for (let i = 0; i < els.length; i++) {
        const el = els[i]
        if (finals[i] === ' ') continue
        if (t < delay) continue
        if (t >= settleAt[i]) {
          if (el.textContent !== finals[i]) {
            el.textContent = finals[i]
            el.dataset.flip = el.dataset.flip === 'a' ? 'b' : 'a'
          }
          continue
        }
        busy = true
        const step = Math.floor((t - delay) / FLAP)
        if (step !== lastFlip[i]) {
          lastFlip[i] = step
          el.textContent = GLYPHS[(Math.random() * GLYPHS.length) | 0]
          el.dataset.flip = el.dataset.flip === 'a' ? 'b' : 'a'
        }
      }
      if (busy || t < delay) raf = requestAnimationFrame(tick)
      else settledCb.current?.()
    }
    els.forEach((el) => (el.textContent = ''))
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [lines, reduced, delay])

  return (
    <div className="board" role="img" aria-label={label}>
      <p className="board-label" aria-hidden="true">
        <span className="board-dot" />
        Now boarding
      </p>
      {lines.map((line, r) => (
        <div className="board-row" key={`${narrow}-${r}`} aria-hidden="true">
          {line.split('').map((ch, c) => {
            const i = lines.slice(0, r).join('').length + c
            return (
              <span
                key={i}
                className={ch === ' ' ? 'flap gap' : 'flap'}
                ref={(el) => {
                  if (el) tiles.current[i] = el
                }}
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}

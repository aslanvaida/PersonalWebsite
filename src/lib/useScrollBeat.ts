import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * Maps page scroll to a continuous "beat": b = i when section i's centre is at
 * the viewport centre, linear in between. Calls onBeat on every scroll/resize
 * (no React re-render) and returns the active section index as state.
 */
export function useScrollBeat(ids: readonly string[], onBeat: (b: number) => void) {
  const [active, setActive] = useState(0)
  const cb = useRef(onBeat)
  useLayoutEffect(() => {
    cb.current = onBeat
  }, [onBeat])

  useEffect(() => {
    let centres: number[] = []
    let raf = 0
    const measure = () => {
      centres = ids.map((id) => {
        const el = document.getElementById(id)
        if (!el) return 0
        const r = el.getBoundingClientRect()
        return r.top + window.scrollY + r.height / 2
      })
    }
    const compute = () => {
      raf = 0
      const v = window.scrollY + window.innerHeight / 2
      let b = 0
      if (v <= centres[0]) b = 0
      else if (v >= centres[centres.length - 1]) b = centres.length - 1
      else {
        for (let i = 0; i < centres.length - 1; i++) {
          if (v < centres[i + 1]) {
            b = i + (v - centres[i]) / Math.max(1, centres[i + 1] - centres[i])
            break
          }
        }
      }
      // At the very bottom of the page, always land on the last beat.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) b = centres.length - 1
      cb.current(b)
      setActive(Math.round(b))
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(compute)
    }
    const onResize = () => {
      measure()
      onScroll()
    }
    measure()
    compute()
    const ro = new ResizeObserver(onResize)
    ro.observe(document.body)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      ro.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [ids])

  return active
}

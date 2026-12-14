import { motion, useInView, useReducedMotionConfig, type Variants } from 'framer-motion'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'

const ease = [0.22, 1, 0.36, 1] as const

/** Panel entrance: slides up and scales in; children stagger. Fades back out when it leaves. */
export function Reveal({
  children,
  className,
  delay = 0,
  as = 'div',
}: {
  children: ReactNode
  className?: string
  delay?: number
  as?: 'div' | 'article' | 'header'
}) {
  const reduced = useReducedMotionConfig()
  const variants: Variants = reduced
    ? { hidden: { opacity: 0 }, show: { opacity: 1, transition: { duration: 0.4, delay } } }
    : {
        hidden: { opacity: 0, y: 42, scale: 0.97, filter: 'blur(3px)' },
        show: {
          opacity: 1,
          y: 0,
          scale: 1,
          filter: 'blur(0px)',
          transition: { duration: 0.9, ease, delay, staggerChildren: 0.07, delayChildren: delay + 0.12 },
        },
      }
  const M = motion[as]
  return (
    <M className={className} variants={variants} initial="hidden" whileInView="show" viewport={{ amount: 0.18, margin: '0px 0px -8% 0px' }}>
      {children}
    </M>
  )
}

/** A child line that staggers in under its parent Reveal. */
export function Item({ children, className, as = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'p' | 'li' | 'h2' | 'h3' | 'ul' }) {
  const reduced = useReducedMotionConfig()
  const variants: Variants = reduced
    ? { hidden: { opacity: 0 }, show: { opacity: 1 } }
    : { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.7, ease } } }
  const M = motion[as]
  return (
    <M className={className} variants={variants}>
      {children}
    </M>
  )
}

/** Number that counts up the first time it scrolls into view. Renders the final value until then. */
export function CountUp({ value, decimals = 0, prefix = '', suffix = '' }: { value: number; decimals?: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.6 })
  const reduced = useReducedMotionConfig()
  const [shown, setShown] = useState(value)
  useEffect(() => {
    if (!inView || reduced) return
    let raf = 0
    const start = performance.now()
    const dur = 1500
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur)
      setShown(value * (1 - Math.pow(1 - t, 3)))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [inView, reduced, value])
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  return (
    <span ref={ref}>
      <span aria-hidden="true">
        {prefix}
        {fmt(shown)}
        {suffix}
      </span>
      <span className="sr-only">
        {prefix}
        {fmt(value)}
        {suffix}
      </span>
    </span>
  )
}

/** Small parallax tilt that follows the pointer over a card. */
export function useTilt(max = 5) {
  const reduced = useReducedMotionConfig()
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (reduced || e.pointerType !== 'mouse') return
    const el = e.currentTarget
    const r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    el.style.setProperty('--ry', `${(x * max).toFixed(2)}deg`)
    el.style.setProperty('--rx', `${(-y * max).toFixed(2)}deg`)
  }
  const onPointerLeave = (e: PointerEvent<HTMLElement>) => {
    e.currentTarget.style.setProperty('--rx', '0deg')
    e.currentTarget.style.setProperty('--ry', '0deg')
  }
  return { onPointerMove, onPointerLeave }
}

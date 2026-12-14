import { motion, useInView, useReducedMotionConfig, type Variants } from 'framer-motion'
import { useEffect, useRef, type ReactNode } from 'react'

const ease = [0.22, 1, 0.36, 1] as const

/**
 * Panel entrance: slides up and scales in; children stagger. The animated
 * element is a plain wrapper: the frosted glass (backdrop-filter) sits on the
 * inner element, which never animates itself.
 */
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
        hidden: { opacity: 0, y: 42, scale: 0.97 },
        show: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.9, ease, delay, staggerChildren: 0.07, delayChildren: delay + 0.12 },
        },
      }
  const M = motion[as]
  return (
    <M className={`reveal ${className ?? ''}`.trim()} variants={variants} initial="hidden" whileInView="show" viewport={{ amount: 0.18, margin: '0px 0px -8% 0px' }}>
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
  const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  const out = useRef<HTMLSpanElement>(null)
  // Counts by writing textContent directly: no React re-render per frame.
  useEffect(() => {
    if (!inView || reduced) return
    let raf = 0
    const start = performance.now()
    const dur = 1500
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur)
      if (out.current) out.current.textContent = prefix + fmt(value * (1 - Math.pow(1 - t, 3))) + suffix
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reduced, value])
  return (
    <span ref={ref}>
      <span aria-hidden="true" ref={out}>
        {prefix + fmt(value) + suffix}
      </span>
      <span className="sr-only">
        {prefix}
        {fmt(value)}
        {suffix}
      </span>
    </span>
  )
}

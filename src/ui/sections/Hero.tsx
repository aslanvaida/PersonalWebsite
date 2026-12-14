import { motion, useReducedMotionConfig } from 'framer-motion'
import { useEffect, useState } from 'react'
import { profile } from '../../content/portfolio'
import { ArrowDownIcon, ArrowIcon, PinIcon } from '../Icons'
import SplitFlap from '../SplitFlap'

/**
 * Hero. The name "condenses" like droplets: each letter falls in from a blur.
 * It stays real text (one h1, read as a whole by screen readers).
 */
export default function Hero({ go }: { go: (id: string) => void }) {
  const reduced = useReducedMotionConfig()
  const words = profile.name.split(' ')
  let n = 0
  // Location caption: fades in after the board settles, out once the visitor scrolls on.
  const [settled, setSettled] = useState(false)
  const [away, setAway] = useState(false)
  useEffect(() => {
    const on = () => setAway(window.scrollY > window.innerHeight * 0.3)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return (
    <section id="hero" className="hero" aria-labelledby="hero-title">
      <div className="hero-inner">
        <SplitFlap
          label={profile.board.label}
          rows={profile.board.rows}
          compact={profile.board.compact}
          reduced={!!reduced}
          onSettled={() => setSettled(true)}
        />
        <h1 id="hero-title" aria-label={profile.name}>
          {words.map((w, wi) => (
            <span className="word" key={wi} aria-hidden="true">
              {[...w].map((c) => {
                const i = n++
                return (
                  <motion.span
                    key={i}
                    className="ch"
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: -46, filter: 'blur(10px)', scaleY: 1.6 }}
                    animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)', scaleY: 1 }}
                    transition={{ duration: reduced ? 0.4 : 1.1, delay: 0.35 + i * 0.045, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {c}
                  </motion.span>
                )
              })}
              {wi < words.length - 1 ? ' ' : null}
            </span>
          ))}
        </h1>
        <motion.p
          className="role"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: reduced ? 0.2 : 1.2, duration: 0.8 }}
        >
          {profile.role}
        </motion.p>
        <motion.div
          className="ctas"
          initial={{ opacity: 0, y: reduced ? 0 : 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduced ? 0.4 : 1.7, duration: 0.9 }}
        >
          <a className="btn primary" href="#research" onClick={(e) => (e.preventDefault(), go('research'))}>
            Read the paper <ArrowIcon size={16} />
          </a>
          <a className="btn" href="#projects" onClick={(e) => (e.preventDefault(), go('projects'))}>
            See projects
          </a>
          <a className="btn" href="#contact" onClick={(e) => (e.preventDefault(), go('contact'))}>
            Contact
          </a>
        </motion.div>
        <motion.a
          className="invite"
          href="#about"
          onClick={(e) => (e.preventDefault(), go('about'))}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: reduced ? 0.5 : 2.0, duration: 0.9 }}
        >
          {profile.invite}
          <ArrowDownIcon size={18} className="arrow" aria-hidden="true" />
        </motion.a>
      </div>
      <div className={`location${away ? ' away' : ''}`}>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: settled ? 1 : 0 }}
          transition={{ delay: settled && !reduced ? 1.5 : 0, duration: reduced ? 0.3 : 1.2 }}
        >
          <PinIcon size={13} />
          <span className="loc-text">
            <span>{profile.sceneCredit.place}</span>
            <span>{profile.sceneCredit.coords}</span>
          </span>
        </motion.p>
      </div>
    </section>
  )
}

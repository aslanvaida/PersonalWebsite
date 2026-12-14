import { useInView, useReducedMotionConfig } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { publication } from '../../content/portfolio'
import { Item, Reveal } from '../motion'

// A smooth 8×8 "image" quantised into a small codebook of teal tokens.
const CODEBOOK = ['#0d3f4a', '#13606b', '#1d8590', '#33a9ad', '#62c9c2', '#a6e4dc']
const clean = Array.from({ length: 64 }, (_, i) => {
  const x = (i % 8) - 3.5
  const y = Math.floor(i / 8) - 3.5
  const v = Math.exp(-(x * x + y * y) / 14) + 0.25 * Math.sin(x * 0.9) * Math.cos(y * 0.7)
  return Math.max(0, Math.min(CODEBOOK.length - 1, Math.round(v * (CODEBOOK.length - 1))))
})
const rand = (s: number) => {
  const x = Math.sin(s * 127.1) * 43758.5453
  return x - Math.floor(x)
}

/** Clean vs adversarially perturbed tokens: same image, a few codes flip. */
function TokenFigure() {
  const reduced = useReducedMotionConfig()
  const [seed, setSeed] = useState(1)
  const ref = useRef<HTMLElement>(null)
  const inView = useInView(ref)
  useEffect(() => {
    if (reduced || !inView) return
    const id = window.setInterval(() => setSeed((s) => s + 1), 1400)
    return () => window.clearInterval(id)
  }, [reduced, inView])
  const flipped = clean.map((c, i) => (rand(i * 13.7 + seed * 0.37) > 0.8 ? (c + 2 + Math.floor(rand(i + seed) * 3)) % CODEBOOK.length : -1))
  return (
    <figure ref={ref} style={{ margin: 0 }}>
      <div className="tokens" aria-hidden="true">
        <div>
          <div className="token-grid">
            {clean.map((c, i) => (
              <span key={i} style={{ background: CODEBOOK[c] }} />
            ))}
          </div>
          <div className="token-caption">Clean tokens</div>
        </div>
        <div className="arrow">
          +δ
          <br />→
        </div>
        <div>
          <div className="token-grid">
            {clean.map((c, i) =>
              flipped[i] >= 0 ? (
                <span key={i} style={{ background: CODEBOOK[flipped[i]], boxShadow: 'inset 0 0 0 1.5px #ff7aa2', transition: 'background .3s' }} />
              ) : (
                <span key={i} style={{ background: CODEBOOK[c] }} />
              ),
            )}
          </div>
          <div className="token-caption">Perturbed tokens</div>
        </div>
      </div>
      <figcaption className="figure-note">
        Illustration: an imperceptible change to the input image flips some of the discrete codes a tokenizer produces, and a
        model reading those codes can see findings that aren’t there.
      </figcaption>
    </figure>
  )
}

export default function Research() {
  return (
    <section id="research" className="beat right" aria-labelledby="research-title">
      <div className="inner">
        <Reveal className="panel wide">
          <Item as="p" className="kicker">
            <span className="idx">02</span> Research · Publication
          </Item>
          <Item className="badge-row">
            <span className="chip accent">{publication.venue}</span>
            <span className="chip">{publication.format}</span>
            <span className="chip">{publication.date}</span>
            <span className="chip">{publication.role}</span>
          </Item>
          <Item as="h2">
            <span id="research-title" className="paper-title" style={{ display: 'block' }}>
              {publication.title}
            </span>
          </Item>
          <Item as="ul" className="bullets">
            {publication.bullets.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </Item>
          <Item>
            <p className="meta" style={{ margin: '16px 0 0' }}>
              {publication.tokenizers.length} tokenizers × {publication.modalities.length} modalities
            </p>
            <ul className="chips" style={{ marginTop: 8 }} aria-label="Tokenizers and modalities evaluated">
              {publication.tokenizers.map((t) => (
                <li className="chip" key={t}>
                  {t}
                </li>
              ))}
              {publication.modalities.map((m) => (
                <li className="chip accent" key={m}>
                  {m}
                </li>
              ))}
            </ul>
          </Item>
          <Item>
            <TokenFigure />
          </Item>
        </Reveal>
      </div>
    </section>
  )
}

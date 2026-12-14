import { useRef, useState } from 'react'
import { profile } from '../../content/portfolio'
import { asset, HAS_RESUME } from '../../lib/asset'
import { CheckIcon, CopyIcon, DownloadIcon, GitHubIcon, LinkedInIcon, MailIcon } from '../Icons'
import { Item, Reveal } from '../motion'

type CopyState = { address: string; ok: boolean } | null

export default function Contact() {
  const [copied, setCopied] = useState<CopyState>(null)
  const timer = useRef(0)
  const copy = async (address: string) => {
    let ok = true
    try {
      await navigator.clipboard.writeText(address)
    } catch {
      // Some in-app browsers deny the async clipboard; fall back to a selection copy.
      const ta = document.createElement('textarea')
      ta.value = address
      ta.setAttribute('readonly', '')
      ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
      document.body.appendChild(ta)
      ta.select()
      try {
        ok = document.execCommand('copy')
      } catch {
        ok = false
      }
      ta.remove()
    }
    setCopied({ address, ok })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(null), 2400)
  }
  return (
    <section id="contact" className="beat center contact" aria-labelledby="contact-title" style={{ minHeight: '120svh' }}>
      <div className="inner">
        <Reveal className="panel">
          <Item as="p" className="kicker">
            <span className="idx">07</span> Contact
          </Item>
          <Item as="h2">
            <span id="contact-title">Let’s <em>build</em> something.</span>
          </Item>
          <Item as="p" className="muted">
            Open to research collaborations and internships in ML, AI safety and systems engineering.
          </Item>
          <Item as="ul" className="emails">
            {profile.emails.map(({ label, address }) => {
              const done = copied?.address === address && copied.ok
              return (
                <li className="email-row" key={address}>
                  <span className="who">
                    <span className="label">{label}</span>
                    <a className="email" href={`mailto:${address}`}>
                      {address}
                    </a>
                  </span>
                  <span className="actions">
                    <button type="button" className="btn" onClick={() => copy(address)} aria-label={`Copy ${label} email address`}>
                      {done ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
                      {done ? 'Copied' : 'Copy'}
                    </button>
                    <a className="btn" href={`mailto:${address}`} aria-label={`Write to ${label} email address`}>
                      <MailIcon size={16} /> Email
                    </a>
                  </span>
                </li>
              )
            })}
          </Item>
          <p className="copy-status" role="status" aria-live="polite">
            {copied
              ? copied.ok
                ? `${copied.address} copied to clipboard.`
                : 'Couldn’t copy. Select the address instead.'
              : ''}
          </p>
          <Item className="contact-links">
            <a className="btn" href={profile.links.linkedin} target="_blank" rel="noopener noreferrer">
              <LinkedInIcon size={17} /> LinkedIn
            </a>
            <a className="btn" href={profile.links.github} target="_blank" rel="noopener noreferrer">
              <GitHubIcon size={17} /> GitHub
            </a>
            {HAS_RESUME && (
              <a className="btn primary" href={asset(profile.resume)} download>
                <DownloadIcon size={17} /> Download résumé
              </a>
            )}
          </Item>
        </Reveal>
      </div>
    </section>
  )
}

import { useState } from 'react'
import { profile } from '../../content/portfolio'
import { asset } from '../../lib/asset'
import { CheckIcon, CopyIcon, DownloadIcon, GitHubIcon, LinkedInIcon } from '../Icons'
import { Item, Reveal } from '../motion'

export default function Contact() {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(profile.email)
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
    window.setTimeout(() => setCopied('idle'), 2400)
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
          <Item className="email-row">
            <a className="email" href={`mailto:${profile.email}`}>
              {profile.email}
            </a>
            <button type="button" className="btn" onClick={copy} aria-label="Copy email address">
              {copied === 'ok' ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
              {copied === 'ok' ? 'Copied' : 'Copy'}
            </button>
          </Item>
          <p className="copy-status" role="status" aria-live="polite">
            {copied === 'ok' ? 'Email address copied to clipboard.' : copied === 'fail' ? 'Couldn’t copy. Select the address instead.' : ''}
          </p>
          <Item className="contact-links">
            <a className="btn" href={profile.links.linkedin} target="_blank" rel="noopener noreferrer">
              <LinkedInIcon size={17} /> LinkedIn
            </a>
            <a className="btn" href={profile.links.github} target="_blank" rel="noopener noreferrer">
              <GitHubIcon size={17} /> GitHub
            </a>
            <a className="btn primary" href={asset(profile.resume)} download>
              <DownloadIcon size={17} /> Download résumé
            </a>
          </Item>
        </Reveal>
      </div>
    </section>
  )
}

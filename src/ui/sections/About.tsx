import { education, profile } from '../../content/portfolio'
import { asset, HAS_RESUME } from '../../lib/asset'
import { DownloadIcon, GitHubIcon, LinkedInIcon, MailIcon } from '../Icons'
import { Item, Reveal } from '../motion'

export default function About() {
  return (
    <section id="about" className="beat left" aria-labelledby="about-title">
      <div className="inner">
        <Reveal className="panel">
          <Item as="p" className="kicker">
            <span className="idx">01</span> About
          </Item>
          <Item as="h2">
            <span id="about-title">Research that <em>breaks</em> things. Engineering that ships.</span>
          </Item>
          {profile.bio.map((p, i) => (
            <Item as="p" className="muted" key={i}>
              {p}
            </Item>
          ))}
          <Item>
            <ul className="chips" aria-label="Focus areas">
              {profile.focus.map((f) => (
                <li className="chip" key={f}>
                  {f}
                </li>
              ))}
            </ul>
          </Item>
          <Item className="edu">
            <h3>{education.school}</h3>
            <p className="muted small" style={{ margin: '4px 0 0' }}>
              {education.degree}
              <br />
              {education.minor}
            </p>
            <p className="meta" style={{ margin: '6px 0 0' }}>
              {education.date}
            </p>
            <details>
              <summary>Relevant modules</summary>
              <ul className="chips">
                {education.modules.map((m) => (
                  <li className="chip" key={m}>
                    {m}
                  </li>
                ))}
              </ul>
            </details>
          </Item>
          <Item>
            <ul className="chips" aria-label="Quick links" style={{ marginTop: 18 }}>
              <li>
                <a className="chip" href={`mailto:${profile.emails[0].address}`}>
                  <MailIcon size={15} /> Email
                </a>
              </li>
              <li>
                <a className="chip" href={profile.links.linkedin} target="_blank" rel="noopener noreferrer">
                  <LinkedInIcon size={15} /> LinkedIn
                </a>
              </li>
              <li>
                <a className="chip" href={profile.links.github} target="_blank" rel="noopener noreferrer">
                  <GitHubIcon size={15} /> GitHub
                </a>
              </li>
              {HAS_RESUME && (
                <li>
                  <a className="chip accent" href={asset(profile.resume)} download>
                    <DownloadIcon size={15} /> Résumé
                  </a>
                </li>
              )}
            </ul>
          </Item>
        </Reveal>
      </div>
    </section>
  )
}

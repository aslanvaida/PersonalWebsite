import { experience, type Entry } from '../../content/portfolio'
import { ExternalIcon } from '../Icons'
import { Item, Reveal } from '../motion'

function EntryBlock({ e }: { e: Entry }) {
  return (
    <div className="entry">
      <div className="entry-head">
        <h3>{e.title}</h3>
        {e.date && <span className="meta">{e.date}</span>}
      </div>
      {e.subtitle && <p className="sub-title">{e.subtitle}</p>}
      <ul className="bullets">
        {e.bullets.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
      {e.links && (
        <ul className="chips links">
          {e.links.map((l) => (
            <li key={l.href}>
              <a className="chip" href={l.href} target="_blank" rel="noopener noreferrer">
                {l.label} <ExternalIcon size={13} />
                <span className="sr-only"> for {e.title} (opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function Experience() {
  return (
    <section id="experience" className="beat left" aria-labelledby="experience-title">
      <div className="inner">
        <Reveal className="panel wide">
          <Item as="p" className="kicker">
            <span className="idx">03</span> Experience
          </Item>
          <Item as="h2">
            <span id="experience-title">Where I’ve <em>worked</em></span>
          </Item>
          <ol className="timeline">
            {experience.map((g, gi) => (
              <Item as="li" key={gi}>
                {g.group ? (
                  <>
                    <div className="group-label">{g.group}</div>
                    <div className="sub">
                      {g.entries.map((e) => (
                        <EntryBlock e={e} key={e.id} />
                      ))}
                    </div>
                  </>
                ) : (
                  g.entries.map((e) => <EntryBlock e={e} key={e.id} />)
                )}
              </Item>
            ))}
          </ol>
        </Reveal>
      </div>
    </section>
  )
}

import { leadership, skills } from '../../content/portfolio'
import { Item, Reveal } from '../motion'

export default function Leadership() {
  return (
    <section id="leadership" className="beat left" aria-labelledby="leadership-title">
      <div className="inner">
        <Reveal className="panel wide">
          <Item as="p" className="kicker">
            <span className="idx">06</span> Leadership & skills
          </Item>
          <Item as="h2">
            <span id="leadership-title"><em>Beyond</em> the code</span>
          </Item>
          <Item className="lead-grid">
            {leadership.map((l) => (
              <article className="card" key={l.id}>
                <h3>{l.title}</h3>
                {l.subtitle && <p>{l.subtitle}</p>}
                {l.bullets.map((b) => (
                  <p key={b}>{b}</p>
                ))}
                {l.date && (
                  <p className="meta" style={{ marginTop: 8 }}>
                    {l.date}
                  </p>
                )}
              </article>
            ))}
          </Item>
          <div className="skills">
            {skills.map((g) => (
              <Item key={g.group}>
                <h3>{g.group}</h3>
                <ul className="chips">
                  {g.items.map((s) => (
                    <li className="chip" key={s}>
                      {s}
                    </li>
                  ))}
                </ul>
              </Item>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  )
}

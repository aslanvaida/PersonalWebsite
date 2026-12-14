import { projects, type Entry } from '../../content/portfolio'
import { Item, Reveal } from '../motion'
import { EntryCard } from './Cards'

/** Tiles float in two columns either side of the falls while the camera orbits. */
export default function Projects({ onOpen }: { onOpen: (e: Entry, from: HTMLElement) => void }) {
  return (
    <section id="projects" className="beat center" aria-labelledby="projects-title" style={{ minHeight: '170svh' }}>
      <div className="inner">
        <div className="projects-wrap">
          <Reveal className="projects-head">
            <div className="panel-lite">
              <Item as="p" className="kicker">
                <span className="idx">05</span> Projects
              </Item>
              <Item as="h2">
                <span id="projects-title">Things I’ve <em>built</em></span>
              </Item>
              <Item as="p" className="muted small">
                Select a project for the full stack and details.
              </Item>
            </div>
          </Reveal>
          <div className="tiles">
            {projects.map((p, i) => (
              <EntryCard key={p.id} e={p} onOpen={onOpen} variant="project" index={i} />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

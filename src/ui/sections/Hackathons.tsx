import { hackathons, type Entry } from '../../content/portfolio'
import { Item, Reveal } from '../motion'
import { EntryCard } from './Cards'

export default function Hackathons({ onOpen }: { onOpen: (e: Entry, from: HTMLElement) => void }) {
  return (
    <section id="hackathons" className="beat right" aria-labelledby="hackathons-title">
      <div className="inner" style={{ flexDirection: 'column', alignItems: 'flex-end' }}>
        <Reveal className="panel hack-head">
          <Item as="p" className="kicker">
            <span className="idx">04</span> Hackathons
          </Item>
          <Item as="h2">
            <span id="hackathons-title" style={{ marginBottom: 0 }}>
              Built in a <em>weekend</em>, measured properly
            </span>
          </Item>
        </Reveal>
        <div className="hack-grid">
          {hackathons.map((h, i) => (
            <EntryCard key={h.id} e={h} onOpen={onOpen} variant="hackathon" index={i} />
          ))}
        </div>
      </div>
    </section>
  )
}

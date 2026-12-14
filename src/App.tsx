import { profile, sections } from './content/portfolio'

export default function App() {
  return (
    <main>
      <h1>{profile.name}</h1>
      <p>{profile.tagline}</p>
      <ul>
        {sections.map((s) => (
          <li key={s.id}>{s.label}</li>
        ))}
      </ul>
    </main>
  )
}

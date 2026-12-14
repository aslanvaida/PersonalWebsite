import { profile } from './content/portfolio'
import SceneCanvas from './ui/SceneCanvas'

export default function App() {
  return (
    <>
      <SceneCanvas reducedMotion={false} />
      <main style={{ position: 'relative', padding: 40 }}>
        <h1>{profile.name}</h1>
      </main>
    </>
  )
}

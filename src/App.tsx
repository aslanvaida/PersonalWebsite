import { useCallback, useRef } from 'react'
import { sections } from './content/portfolio'
import { useScrollBeat } from './lib/useScrollBeat'
import type { VortexScene } from './scene/VortexScene'
import SceneCanvas from './ui/SceneCanvas'

const ids = sections.map((s) => s.id)

export default function App() {
  const scene = useRef<VortexScene | null>(null)
  const onBeat = useCallback((b: number) => {
    scene.current?.setBeat(b)
    scene.current?.setNightTarget(Math.min(1, Math.max(0, (b - 6.35) / 0.6)))
  }, [])
  useScrollBeat(ids, onBeat)
  return (
    <>
      <SceneCanvas reducedMotion={false} onScene={(s) => (scene.current = s)} />
      <main style={{ position: 'relative' }}>
        {sections.map((s) => (
          <section key={s.id} id={s.id} style={{ minHeight: '130svh', padding: 40 }}>
            <h2>{s.label}</h2>
          </section>
        ))}
      </main>
    </>
  )
}

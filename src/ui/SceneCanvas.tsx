import { useEffect, useRef, useState } from 'react'
import type { VortexScene } from '../scene/VortexScene'
import { detectQuality } from '../scene/quality'
import { DEBUG_TOOLS, debugParam } from '../lib/debug'

type Props = {
  reducedMotion: boolean
  onScene?: (scene: VortexScene | null) => void
  onFail?: () => void
}

/** Fixed full-viewport canvas. The Three.js scene is code-split and loaded lazily. */
export default function SceneCanvas({ reducedMotion, onScene, onFail }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<VortexScene | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    const canvas = canvasRef.current
    if (!canvas) return
    // Start once the page is idle so the first paint and input stay snappy.
    const idle = (cb: () => void) => {
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(cb, { timeout: 1200 })
      else setTimeout(cb, 300)
    }
    new Promise<void>((res) => idle(res))
      .then(() => import('../scene/VortexScene'))
      .then(({ VortexScene }) => {
        if (cancelled) return
        const quality = detectQuality()
        // Low tiers and phones drop backdrop blur for an opaque tint.
        document.documentElement.classList.toggle('no-blur', quality.tier <= 1 || quality.mobile)
        const scene = new VortexScene(canvas, {
          quality,
          reducedMotion,
          onReady: () => setReady(true),
        })
        sceneRef.current = scene
        if (DEBUG_TOOLS && (import.meta.env.DEV || debugParam('perf') !== null)) (window as unknown as { __scene?: VortexScene }).__scene = scene
        onScene?.(scene)
      })
      .catch((err) => {
        console.warn('WebGL scene unavailable, using static background.', err)
        onFail?.()
      })
    return () => {
      cancelled = true
      sceneRef.current?.dispose()
      sceneRef.current = null
      onScene?.(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    sceneRef.current?.setReducedMotion(reducedMotion)
  }, [reducedMotion])

  return <canvas ref={canvasRef} className={`scene-canvas${ready ? ' is-ready' : ''}`} aria-hidden="true" tabIndex={-1} />
}

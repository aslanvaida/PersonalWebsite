import type * as THREE from 'three'

/**
 * Dev / `?perf` frame-time overlay: FPS, average and worst frame time over a
 * rolling window, draw calls, triangles and DPR. Also exposes the raw frame
 * times on `window.__perf` so scripted scroll runs can be measured.
 */
export class PerfOverlay {
  private el: HTMLDivElement
  private times: number[] = []
  private last = 0

  constructor() {
    this.el = document.createElement('div')
    this.el.setAttribute('aria-hidden', 'true')
    Object.assign(this.el.style, {
      position: 'fixed',
      left: '8px',
      bottom: '8px',
      zIndex: '9999',
      font: '11px/1.35 ui-monospace, monospace',
      color: '#e8fff8',
      background: 'rgba(0,0,0,0.72)',
      padding: '6px 8px',
      borderRadius: '6px',
      pointerEvents: 'none',
      whiteSpace: 'pre',
    })
    document.body.appendChild(this.el)
    ;(window as unknown as { __perf?: number[] }).__perf = this.times
  }

  /** Call once per frame with the real (unscaled) frame delta in seconds. */
  tick(dt: number, renderer: THREE.WebGLRenderer, dpr: number) {
    this.times.push(dt * 1000)
    if (this.times.length > 2400) this.times.splice(0, this.times.length - 2400)
    const now = performance.now()
    if (now - this.last < 500) return
    this.last = now
    const win = this.times.slice(-120)
    const avg = win.reduce((a, b) => a + b, 0) / win.length
    const worst = Math.max(...win)
    const info = renderer.info.render
    this.el.textContent =
      `${(1000 / avg).toFixed(1)} fps  avg ${avg.toFixed(1)}ms  worst ${worst.toFixed(1)}ms\n` +
      `calls ${info.calls}  tris ${(info.triangles / 1000).toFixed(0)}k  dpr ${dpr.toFixed(2)}`
  }

  dispose() {
    this.el.remove()
  }
}

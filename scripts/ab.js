/**
 * A/B helper for startup changes (production preview with VITE_DEBUG_TOOLS=1, ?perf):
 * waits for the scene, records the first 150 frame times after it appears,
 * then the GPU cost per frame at a pinned DPR for the hero and projects views.
 */
export async function ab() {
  const canvas = () => document.querySelector('canvas.is-ready')
  const t0 = performance.now()
  while (!canvas() && performance.now() - t0 < 15000) await new Promise((r) => setTimeout(r, 20))
  const readyMs = Math.round(performance.now())
  while ((window.__perf || []).length < 150) await new Promise((r) => setTimeout(r, 50))
  const ft = window.__perf.slice(0, 150)
  const s = window.__scene
  const dprAfter = s.dpr
  s.stop()
  s.dpr = 1.5
  s.resize()
  s.setShed(0)
  const gpu = []
  for (const b of [0, 5]) {
    s.beat = s.beatGoal = b
    s.rig.update(b, s.time, false)
    s.bench(30)
    gpu.push(+s.bench(150).toFixed(2))
  }
  s.start()
  return {
    readyMs,
    first150: { max: Math.round(Math.max(...ft)), over25: ft.filter((t) => t > 25).length, mean: +(ft.reduce((a, b) => a + b, 0) / ft.length).toFixed(1) },
    dprAfter,
    gpuHeroProjects: gpu,
  }
}

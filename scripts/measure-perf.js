/**
 * Frame-time measurement used for reference/perf-notes.md. On the production
 * preview with ?perf, in the console:
 *   const p = await import('/scripts/measure-perf.js')   // dev server only
 * or paste the body. Returns fps / p95 / max / frames over 25 ms per section
 * and for two full scroll passes, plus GPU ms from __scene.bench.
 */
export async function measure() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const stats = (a) => {
    a = a.slice(5)
    const s = [...a].sort((x, y) => x - y)
    const avg = a.reduce((p, c) => p + c, 0) / a.length
    return { fps: +(1000 / avg).toFixed(1), p95: +s[Math.floor(s.length * 0.95)].toFixed(1), max: +s[s.length - 1].toFixed(1), over25: a.filter((x) => x > 25).length }
  }
  const at = async (id) => {
    const el = document.getElementById(id)
    window.scrollTo({ top: id === 'hero' ? 0 : el.offsetTop + el.offsetHeight / 2 - innerHeight / 2, behavior: 'instant' })
    await sleep(4000)
    window.__perf.length = 0
    await sleep(3000)
    const r = stats(window.__perf)
    r.dpr = window.__scene.dpr
    r.gpuMs = +window.__scene.bench(40).toFixed(2)
    return r
  }
  const out = { w: innerWidth, h: innerHeight }
  out.hero = await at('hero')
  out.projects = await at('projects')
  out.contact = await at('contact')
  for (let pass = 0; pass < 2; pass++) {
    window.scrollTo({ top: 0, behavior: 'instant' })
    await sleep(2500)
    window.__perf.length = 0
    const H = document.documentElement.scrollHeight - innerHeight
    const t0 = performance.now()
    await new Promise((res) => {
      const step = () => {
        const t = (performance.now() - t0) / 10000
        if (t >= 1) return res()
        window.scrollTo(0, H * t)
        requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    })
    out['scroll' + pass] = { ...stats(window.__perf), dpr: window.__scene.dpr }
  }
  return out
}

/**
 * Measures what the 3D scene actually renders behind the UI, for the
 * contrast check (scripts/contrast.mjs). Run in the browser on the dev
 * server with ?perf (which exposes window.__scene):
 *
 *   const m = await import('/scripts/measure-backdrops.js')
 *   await m.panels()      // darkest / brightest 24px blocks behind each section's panels
 *   await m.heroText()    // worst contrast of the hero text over scene + scrim
 *
 * Toggle the night light-show in the header and run again for night values.
 * Copy the extremes into BACKDROPS in scripts/contrast.mjs.
 */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const lin = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
const parse = (s) => {
  const m = s.match(/[\d.]+/g).map(Number)
  return s.startsWith('color(') ? [m[0] * 255, m[1] * 255, m[2] * 255, m[3] ?? 1] : [m[0], m[1], m[2], m[3] ?? 1]
}

async function frame() {
  const W = innerWidth
  const H = innerHeight
  const img = new Image()
  img.src = window.__scene.capture(W, H)
  await img.decode()
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, W, H)
  return ctx
}

function goTo(id) {
  const el = document.getElementById(id)
  const top = id === 'hero' ? 0 : el.offsetTop + el.offsetHeight / 2 - innerHeight / 2
  window.scrollTo({ top, behavior: 'instant' })
  return el
}

export async function panels(ids = ['hero', 'about', 'research', 'experience', 'hackathons', 'projects', 'leadership', 'contact']) {
  const out = {}
  for (const id of ids) {
    const el = goTo(id)
    await sleep(3500)
    const ctx = await frame()
    const rects = [...el.querySelectorAll('.panel,.panel-lite,.card,.hero-inner')]
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.bottom > 0 && r.top < innerHeight && r.width > 0)
    let lo = { L: 2, c: null }
    let hi = { L: -1, c: null }
    for (const r of rects) {
      const x0 = Math.max(0, Math.floor(r.left))
      const y0 = Math.max(0, Math.floor(r.top))
      const w = Math.min(innerWidth, Math.floor(r.right)) - x0
      const h = Math.min(innerHeight, Math.floor(r.bottom)) - y0
      if (w < 24 || h < 24) continue
      const d = ctx.getImageData(x0, y0, w, h).data
      // 24px block averages stand in for the 12px backdrop blur.
      for (let by = 0; by + 24 <= h; by += 12)
        for (let bx = 0; bx + 24 <= w; bx += 12) {
          let R = 0, G = 0, B = 0, n = 0
          for (let y = by; y < by + 24; y += 3)
            for (let x = bx; x < bx + 24; x += 3) {
              const i = (y * w + x) * 4
              R += d[i]; G += d[i + 1]; B += d[i + 2]; n++
            }
          const c = [Math.round(R / n), Math.round(G / n), Math.round(B / n)]
          const L = lum(c)
          if (L < lo.L) lo = { L, c }
          if (L > hi.L) hi = { L, c }
        }
    }
    out[id] = { night: +getComputedStyle(document.documentElement).getPropertyValue('--n'), dark: lo.c, bright: hi.c }
  }
  return out
}

/** Worst contrast of each hero text line over the rendered scene plus the radial scrim. */
export async function heroText() {
  goTo('hero')
  await sleep(2500)
  const ctx = await frame()
  const inner = document.querySelector('.hero-inner')
  const ib = inner.getBoundingClientRect()
  const bs = getComputedStyle(inner, '::before')
  const sb = { x: ib.left + parseFloat(bs.left), y: ib.top + parseFloat(bs.top), w: parseFloat(bs.width), h: parseFloat(bs.height) }
  const scrim = parse(bs.backgroundImage.match(/color\([^)]*\)|rgba?\([^)]*\)/)[0])
  const SOLID = 0.74 // matches the gradient stop in styles.css
  const out = {}
  for (const sel of ['.hero h1', '.hero .role', '.hero .tagline']) {
    const el = document.querySelector(sel)
    const range = document.createRange()
    range.selectNodeContents(el)
    let worst = 99
    for (const node of el.querySelectorAll('*').length ? [el, ...el.querySelectorAll('*')] : [el]) {
      const col = parse(getComputedStyle(node).color)
      const rg = document.createRange()
      rg.selectNodeContents(node)
      for (const r of rg.getClientRects()) {
        const x0 = Math.floor(r.left), y0 = Math.floor(r.top), w = Math.floor(r.width), h = Math.floor(r.height)
        if (w < 4 || h < 4) continue
        const d = ctx.getImageData(x0, y0, w, h).data
        for (let by = 0; by < h; by += 6)
          for (let bx = 0; bx < w; bx += 6) {
            let R = 0, G = 0, B = 0, n = 0
            for (let y = by; y < Math.min(h, by + 12); y += 2)
              for (let x = bx; x < Math.min(w, bx + 12); x += 2) {
                const i = (y * w + x) * 4
                R += d[i]; G += d[i + 1]; B += d[i + 2]; n++
              }
            const dx = (x0 + bx + 6 - (sb.x + sb.w / 2)) / (sb.w / 2)
            const dy = (y0 + by + 6 - (sb.y + sb.h / 2)) / (sb.h / 2)
            const dist = Math.hypot(dx, dy)
            const a = scrim[3] * (dist <= SOLID ? 1 : dist >= 1 ? 0 : 1 - (dist - SOLID) / (1 - SOLID))
            const bg = [0, 1, 2].map((k) => [R, G, B][k] / n * (1 - a) + scrim[k] * a)
            worst = Math.min(worst, ratio(col, bg))
          }
      }
    }
    const cs = getComputedStyle(el)
    out[sel] = { worst: +worst.toFixed(2), size: cs.fontSize, weight: cs.fontWeight }
  }
  return out
}

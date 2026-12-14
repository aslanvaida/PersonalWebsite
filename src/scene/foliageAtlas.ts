import * as THREE from 'three'

/**
 * Leaf atlas, drawn once on a canvas at startup (no downloaded textures).
 * Four 512px tiles, luminance in RGB and coverage in alpha:
 *   0 broadleaf cluster   1 palm / fern frond
 *   2 conifer branch      3 hanging vine
 */
export function createFoliageAtlas(size = 1024) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const T = size / 2
  let seed = 1234
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const grey = (l: number) => {
    const v = Math.round(THREE.MathUtils.clamp(l, 0, 1) * 255)
    return `rgb(${v},${v},${v})`
  }
  /** Leaf from (x, y) pointing along canvas direction (dx, dy). */
  const leaf = (x: number, y: number, len: number, wid: number, dx: number, dy: number, l: number) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.atan2(-dx, dy))
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(wid, len * 0.45, 0, len)
    ctx.quadraticCurveTo(-wid, len * 0.45, 0, 0)
    ctx.fillStyle = grey(l)
    ctx.fill()
    // Midrib: slightly darker.
    ctx.strokeStyle = grey(l * 0.78)
    ctx.lineWidth = Math.max(1, wid * 0.12)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, len * 0.92)
    ctx.stroke()
    ctx.restore()
  }

  // ---- Tile 0: broadleaf cluster (dense, roughly round; darker inside).
  {
    const cx = T * 0.5
    const cy = T * 0.5
    for (let i = 0; i < 760; i++) {
      const a = rnd() * Math.PI * 2
      const d = Math.sqrt(rnd()) * T * 0.4
      const x = cx + Math.cos(a) * d
      const y = cy + Math.sin(a) * d
      const l = 0.5 + 0.5 * (d / (T * 0.4)) * rnd() + 0.15 * rnd()
      const b = a + (rnd() - 0.5) * 1.4
      leaf(x, y, T * (0.04 + rnd() * 0.035), T * (0.016 + rnd() * 0.012), Math.cos(b), Math.sin(b), l)
    }
  }

  // ---- Tile 1: frond (rib up the middle, leaflets swept toward the tip).
  {
    const ox = T
    const n = 46
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < n; i++) {
        const t = i / n
        const y = T * (0.97 - t * 0.93)
        const x = ox + T * 0.5 + Math.sin(t * 2.2) * T * 0.03
        const len = T * (0.42 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08)) + 0.04)
        const th = 0.6 + t * 0.3
        leaf(x, y, len, T * 0.014, side * Math.cos(th), -Math.sin(th), 0.65 + rnd() * 0.35)
      }
    }
    ctx.strokeStyle = grey(0.5)
    ctx.lineWidth = T * 0.012
    ctx.beginPath()
    ctx.moveTo(ox + T * 0.5, T * 0.99)
    for (let t = 0; t <= 1; t += 0.05) ctx.lineTo(ox + T * 0.5 + Math.sin(t * 2.2) * T * 0.03, T * (0.97 - t * 0.95))
    ctx.stroke()
  }

  // ---- Tile 2: conifer branch (dense short needles along a drooping rib).
  {
    const oy = T
    for (let i = 0; i < 900; i++) {
      const t = rnd()
      const x = T * (0.5 + (rnd() - 0.5) * 0.08 * (1 - t))
      const y = oy + T * (0.98 - t * 0.94)
      const w = T * 0.42 * (1 - t * 0.75)
      const side = rnd() < 0.5 ? -1 : 1
      ctx.strokeStyle = grey(0.5 + rnd() * 0.5)
      ctx.lineWidth = 2.2
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + side * w * (0.3 + rnd() * 0.7), y - T * 0.06 * rnd())
      ctx.stroke()
    }
  }

  // ---- Tile 3: hanging vine (stem with small alternating leaves).
  {
    const ox = T
    const oy = T
    for (let s = 0; s < 3; s++) {
      const bx = ox + T * (0.3 + s * 0.2)
      ctx.strokeStyle = grey(0.45)
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(bx, oy)
      for (let t = 0; t <= 1; t += 0.05) ctx.lineTo(bx + Math.sin(t * 7 + s) * T * 0.03, oy + t * T)
      ctx.stroke()
      for (let t = 0.02; t < 0.98; t += 0.035) {
        const x = bx + Math.sin(t * 7 + s) * T * 0.03
        const side = Math.round(t * 28) % 2 ? 1 : -1
        const ph = 0.2 + rnd() * 0.5
        leaf(x, oy + t * T, T * (0.05 + rnd() * 0.03), T * 0.03, side * Math.cos(ph), Math.sin(ph), 0.6 + rnd() * 0.4)
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.NoColorSpace
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

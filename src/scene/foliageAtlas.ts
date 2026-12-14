import * as THREE from 'three'

/**
 * Leaf atlas, drawn once on a canvas at startup (no downloaded textures).
 * 2048² in four 1024² tiles:
 *   0 broadleaf twig spray (three leaf shapes)   1 palm / fern frond
 *   2 conifer branch                             3 hanging vine
 * Channels: R = shading (midrib, veins, edges), G = per-leaf variation
 * (0..1, drives hue / brightness shifts in the shader), B = leaf-edge rim,
 * A = coverage. A second, lower-resolution texture holds a tangent-space
 * normal map derived from the leaf relief.
 */
export function createFoliageAtlas(size = 2048, anisotropy = 4) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const T = size / 2
  let seed = 1234
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const rgb = (r: number, g: number, b: number) => {
    const c = (v: number) => Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255)
    return `rgb(${c(r)},${c(g)},${c(b)})`
  }

  type Shape = 'ovate' | 'lance' | 'round'
  /** Leaf from (x, y) pointing along canvas direction (dx, dy). l = shading, v = variation. */
  const leaf = (x: number, y: number, len: number, wid: number, dx: number, dy: number, l: number, v: number, shape: Shape = 'ovate') => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.atan2(-dx, dy))
    const path = new Path2D()
    path.moveTo(0, 0)
    if (shape === 'lance') {
      path.bezierCurveTo(wid * 0.9, len * 0.2, wid * 0.7, len * 0.7, 0, len)
      path.bezierCurveTo(-wid * 0.7, len * 0.7, -wid * 0.9, len * 0.2, 0, 0)
    } else if (shape === 'round') {
      path.bezierCurveTo(wid * 1.25, len * 0.05, wid * 1.2, len * 0.85, 0, len)
      path.bezierCurveTo(-wid * 1.2, len * 0.85, -wid * 1.25, len * 0.05, 0, 0)
    } else {
      path.bezierCurveTo(wid * 1.1, len * 0.15, wid * 0.95, len * 0.75, 0, len)
      path.bezierCurveTo(-wid * 0.95, len * 0.75, -wid * 1.1, len * 0.15, 0, 0)
    }
    // Leaf body: lighter toward one side (fake curl), rim channel at the edge.
    const grad = ctx.createLinearGradient(-wid, 0, wid, 0)
    grad.addColorStop(0, rgb(l * 0.78, v, 0))
    grad.addColorStop(0.5, rgb(l, v, 0))
    grad.addColorStop(1, rgb(l * 0.9, v, 0))
    ctx.fillStyle = grad
    ctx.fill(path)
    ctx.lineWidth = Math.max(1.2, wid * 0.16)
    ctx.strokeStyle = rgb(l * 0.95, v, 1)
    ctx.stroke(path)
    // Midrib and a few side veins, darker.
    ctx.strokeStyle = rgb(l * 0.62, v, 0)
    ctx.lineWidth = Math.max(1, wid * 0.11)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, len * 0.94)
    ctx.stroke()
    ctx.lineWidth = Math.max(0.8, wid * 0.05)
    for (let k = 1; k < 5; k++) {
      const t = k / 5
      ctx.beginPath()
      ctx.moveTo(0, len * t * 0.9)
      ctx.lineTo(wid * 0.75, len * (t * 0.9 + 0.12))
      ctx.moveTo(0, len * t * 0.9)
      ctx.lineTo(-wid * 0.75, len * (t * 0.9 + 0.12))
      ctx.stroke()
    }
    ctx.restore()
  }
  const twig = (pts: [number, number][], w: number) => {
    ctx.strokeStyle = rgb(0.32, 0.5, 0)
    ctx.lineCap = 'round'
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(pts[0][0], pts[0][1])
    for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1])
    ctx.stroke()
  }

  // ---- Tile 0: twig spray. A forked twig from the bottom centre with
  // leaves of three shapes; gaps between leaves let the canopy read as
  // clusters rather than a solid blob.
  {
    const shapes: Shape[] = ['ovate', 'lance', 'round']
    const bx = T * 0.5
    const by = T * 0.98
    const branches = 5
    for (let b = 0; b < branches; b++) {
      const ang = -Math.PI / 2 + (b / (branches - 1) - 0.5) * 1.7 + (rnd() - 0.5) * 0.2
      const L = T * (0.55 + rnd() * 0.3)
      const pts: [number, number][] = []
      for (let k = 0; k <= 8; k++) {
        const t = k / 8
        const bend = Math.sin(t * 2) * 0.12 * (b - 2)
        pts.push([bx + Math.cos(ang + bend) * L * t, by + Math.sin(ang + bend) * L * t])
      }
      twig(pts, T * 0.011 * (1.2 - 0.1 * b))
      const shape = shapes[b % 3]
      const n = 9 + Math.floor(rnd() * 4)
      for (let i = 0; i < n; i++) {
        const t = 0.25 + (i / n) * 0.75
        const k = Math.min(7, Math.floor(t * 8))
        const f = t * 8 - k
        const x = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * f
        const y = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * f
        const side = i % 2 ? 1 : -1
        const da = ang + side * (0.75 + rnd() * 0.45)
        const len = T * (shape === 'lance' ? 0.16 : 0.12) * (0.75 + rnd() * 0.45) * (1.1 - 0.3 * t)
        const wid = len * (shape === 'lance' ? 0.2 : shape === 'round' ? 0.42 : 0.32)
        leaf(x, y, len, wid, Math.cos(da), Math.sin(da), 0.62 + rnd() * 0.38, rnd(), shape)
      }
      // Terminal leaf.
      const e = pts[8]
      leaf(e[0], e[1], T * 0.13, T * 0.04, Math.cos(ang), Math.sin(ang), 0.8 + rnd() * 0.2, rnd(), shape)
    }
  }

  // ---- Tile 1: frond (rib up the middle, leaflets swept toward the tip).
  {
    const ox = T
    const n = 52
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < n; i++) {
        const t = i / n
        const y = T * (0.97 - t * 0.93)
        const x = ox + T * 0.5 + Math.sin(t * 2.2) * T * 0.03
        const len = T * (0.42 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08)) + 0.04)
        const th = 0.6 + t * 0.3
        leaf(x, y, len, T * 0.012, side * Math.cos(th), -Math.sin(th), 0.65 + rnd() * 0.35, rnd(), 'lance')
      }
    }
    ctx.strokeStyle = rgb(0.45, 0.5, 0)
    ctx.lineWidth = T * 0.01
    ctx.beginPath()
    ctx.moveTo(ox + T * 0.5, T * 0.99)
    for (let t = 0; t <= 1; t += 0.05) ctx.lineTo(ox + T * 0.5 + Math.sin(t * 2.2) * T * 0.03, T * (0.97 - t * 0.95))
    ctx.stroke()
  }

  // ---- Tile 2: conifer branch (dense short needles along a drooping rib).
  {
    const oy = T
    for (let i = 0; i < 2200; i++) {
      const t = rnd()
      const x = T * (0.5 + (rnd() - 0.5) * 0.08 * (1 - t))
      const y = oy + T * (0.98 - t * 0.94)
      const w = T * 0.42 * (1 - t * 0.75)
      const side = rnd() < 0.5 ? -1 : 1
      ctx.strokeStyle = rgb(0.5 + rnd() * 0.5, rnd(), 0)
      ctx.lineWidth = 2.6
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
      ctx.strokeStyle = rgb(0.4, 0.5, 0)
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(bx, oy)
      for (let t = 0; t <= 1; t += 0.05) ctx.lineTo(bx + Math.sin(t * 7 + s) * T * 0.03, oy + t * T)
      ctx.stroke()
      for (let t = 0.02; t < 0.98; t += 0.03) {
        const x = bx + Math.sin(t * 7 + s) * T * 0.03
        const side = Math.round(t * 33) % 2 ? 1 : -1
        const ph = 0.2 + rnd() * 0.5
        leaf(x, oy + t * T, T * (0.05 + rnd() * 0.03), T * 0.022, side * Math.cos(ph), Math.sin(ph), 0.6 + rnd() * 0.4, rnd(), 'round')
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.NoColorSpace
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.anisotropy = anisotropy
  tex.needsUpdate = true

  const normal = normalFromAtlas(canvas, 1024)
  normal.anisotropy = anisotropy
  return { atlas: tex, normal }
}

/** Tangent-space normal map from the atlas relief (coverage × shading), Sobel on a downsampled copy. */
function normalFromAtlas(src: HTMLCanvasElement, size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(src, 0, 0, size, size)
  const img = x.getImageData(0, 0, size, size)
  const d = img.data
  const h = new Float32Array(size * size)
  for (let i = 0; i < size * size; i++) h[i] = (d[i * 4 + 3] / 255) * (0.35 + 0.65 * (d[i * 4] / 255))
  const out = x.createImageData(size, size)
  const o = out.data
  const H = (px: number, py: number) => h[Math.min(size - 1, Math.max(0, py)) * size + Math.min(size - 1, Math.max(0, px))]
  const k = 2.2
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const dx = H(px + 1, py - 1) + 2 * H(px + 1, py) + H(px + 1, py + 1) - H(px - 1, py - 1) - 2 * H(px - 1, py) - H(px - 1, py + 1)
      const dy = H(px - 1, py + 1) + 2 * H(px, py + 1) + H(px + 1, py + 1) - H(px - 1, py - 1) - 2 * H(px, py - 1) - H(px + 1, py - 1)
      let nx = -dx * k
      let ny = dy * k
      const l = Math.hypot(nx, ny, 1)
      nx /= l
      ny /= l
      const i = (py * size + px) * 4
      o[i] = (nx * 0.5 + 0.5) * 255
      o[i + 1] = (ny * 0.5 + 0.5) * 255
      o[i + 2] = (1 / l) * 255
      o[i + 3] = 255
    }
  x.putImageData(out, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.NoColorSpace
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}

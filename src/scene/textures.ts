import * as THREE from 'three'

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Tileable water-streak texture, generated once at startup. Each channel is
 * an independent layer of vertical strands (high frequency across, low
 * frequency down), so the waterfall shader replaces three simplex-noise
 * evaluations per pixel with two texture fetches.
 *
 *   R: fine strands   G: medium strands   B: broad sheets   A: droplet speckle
 */
export function createStreakTexture(size = 256) {
  const rand = mulberry32(7)
  const data = new Uint8Array(size * size * 4)
  // Periodic value noise on a coarse lattice, smooth-interpolated with wrap.
  const layer = (cols: number, rows: number) => {
    const g = new Float32Array(cols * rows).map(() => rand())
    const at = (i: number, j: number) => g[((j + rows) % rows) * cols + ((i + cols) % cols)]
    const s = (t: number) => t * t * (3 - 2 * t)
    return (x: number, y: number) => {
      const fx = (x / size) * cols
      const fy = (y / size) * rows
      const i = Math.floor(fx)
      const j = Math.floor(fy)
      const tx = s(fx - i)
      const ty = s(fy - j)
      const a = at(i, j) + (at(i + 1, j) - at(i, j)) * tx
      const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * tx
      return a + (b - a) * ty
    }
  }
  const fine = layer(128, 6)
  const fine2 = layer(96, 4)
  const mid = layer(40, 4)
  const broad = layer(12, 2)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      data[i] = Math.min(255, (fine(x, y) * 0.65 + fine2(x, y) * 0.35) * 255)
      data[i + 1] = mid(x, y) * 255
      data[i + 2] = broad(x, y) * 255
      data[i + 3] = rand() > 0.985 ? 255 : 0
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 16 // three clamps to the GPU maximum
  tex.needsUpdate = true
  return tex
}

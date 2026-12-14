import * as THREE from 'three'
import { groundY } from './Forest'
import { VIADUCT_LINE } from './layout'
import { WORLD } from './shared'

/**
 * People-mover viaduct and a three-car train, all generic (no logos or text).
 *
 * Train: bevelled silver-white clearcoat bodies with rounded noses, a dark
 * wraparound windscreen, swept LED headlight strips and red tail-lights, a
 * dark window band with a warm interior and seat/passenger silhouettes, panel
 * seams, two outlined bi-parting doors per side, a teal stripe, roof pods,
 * gangway bellows and bogies. Body detail lives in one painted texture atlas
 * (upper half: end cars, lower half: middle car), so every car shares a
 * single material.
 *
 * Viaduct: concrete box-beam guideway with upstands and steel guide rails,
 * weathered by drip streaks, on tapered round pillars with cap blocks.
 */

const L_END = 13 // end-car length, nose included (m)
const L_MID = 12
const GAP = 0.7
const NOSE = 3.4 // nose taper length
const HW = 1.4 // body half-width
const H = 2.95 // body height
const R_BOT = 0.32
const R_TOP = 0.72
const FLOOR = 0.42 // body underside above the running surface
const WIN = [1.5, 2.5] // window band, heights on the body
const STRIPE = [1.24, 1.38]

const PERIOD = 25
// Phase so the train is crossing the hero frame a few seconds after load.
const PHASE = 5.5

type P = { z: number; y: number; s: number }

/** Cross-section, closed loop from the bottom centre round the right side, over the roof and back. */
function baseProfile(): P[] {
  const pts: { z: number; y: number }[] = []
  const arc = (cz: number, cy: number, r: number, a0: number, a1: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n
      pts.push({ z: cz + Math.cos(a) * r, y: cy + Math.sin(a) * r })
    }
  }
  pts.push({ z: 0, y: 0 })
  arc(HW - R_BOT, R_BOT, R_BOT, -Math.PI / 2, 0, 5)
  // Side walls carry a few rings so the band edges shade cleanly.
  for (const y of [0.9, WIN[0], WIN[1]]) pts.push({ z: HW, y })
  arc(HW - R_TOP, H - R_TOP, R_TOP, 0, Math.PI / 2, 8)
  pts.push({ z: 0, y: H })
  arc(-HW + R_TOP, H - R_TOP, R_TOP, Math.PI / 2, Math.PI, 8)
  for (const y of [WIN[1], WIN[0], 0.9]) pts.push({ z: -HW, y })
  arc(-HW + R_BOT, R_BOT, R_BOT, Math.PI, (Math.PI * 3) / 2, 5)
  pts.push({ z: 0, y: 0 })
  // Arc-length parameter s in [0, 1].
  const out: P[] = []
  let acc = 0
  pts.forEach((p, i) => {
    if (i) acc += Math.hypot(p.z - pts[i - 1].z, p.y - pts[i - 1].y)
    out.push({ ...p, s: acc })
  })
  out.forEach((p) => (p.s /= acc))
  return out
}

const PROFILE = baseProfile()

/** Arc parameter s where the given side (+1 right, -1 left) of the section reaches height y. */
function sAt(side: number, y: number) {
  for (let i = 1; i < PROFILE.length; i++) {
    const a = PROFILE[i - 1]
    const b = PROFILE[i]
    if (a.z * side < HW * 0.4 || b.z * side < HW * 0.4) continue
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return a.s + ((b.s - a.s) * (y - a.y)) / (b.y - a.y)
  }
  return 0
}

/** Point on the profile at arc parameter s. */
function profileAt(s: number) {
  for (let i = 1; i < PROFILE.length; i++) {
    const a = PROFILE[i - 1]
    const b = PROFILE[i]
    if (s <= b.s) {
      const t = (s - a.s) / Math.max(b.s - a.s, 1e-6)
      return { z: a.z + (b.z - a.z) * t, y: a.y + (b.y - a.y) * t }
    }
  }
  return PROFILE[PROFILE.length - 1]
}

/** Nose shaping: the floor stays flat, the roof slopes down and the sides draw in. */
function noseScale(k: number) {
  const sw = Math.max(0.55, Math.sqrt(Math.max(0, 1 - Math.pow(k, 2.6))))
  const sh = Math.max(0.36, Math.sqrt(Math.max(0, 1 - Math.pow(k, 1.5))))
  return { sw, sh }
}

const NOSE_FLOOR = 0.4
const NOSE_YC = 0.75 // centre the front dome closes toward

/** Surface point of a car of length len (nose at x = len when nose is true). */
function surface(x: number, s: number, len: number, nose: boolean, grow = 0) {
  const p = profileAt(s)
  let z = p.z
  let y = p.y
  if (nose && x > len - NOSE) {
    const k = (x - (len - NOSE)) / NOSE
    const { sw, sh } = noseScale(k)
    z *= sw
    if (y > NOSE_FLOOR) y = NOSE_FLOOR + (y - NOSE_FLOOR) * sh
  }
  if (grow) {
    const cy = H / 2
    z *= 1 + grow
    y = cy + (y - cy) * (1 + grow)
  }
  return new THREE.Vector3(x, y, z)
}

/** Body: profile rings along x, closed with a crisp flat end cap and the nose tip. */
function bodyGeometry(len: number, nose: boolean, vOffset: number) {
  // Rings: [x, front-dome shrink]. The nose tapers over NOSE metres, then a
  // short dome closes the front smoothly instead of a flat fan.
  const xs: [number, number][] = [[0, 1], [nose ? len - NOSE : len, 1]]
  if (nose) {
    for (let i = 1; i <= 16; i++) xs.push([len - NOSE + NOSE * Math.sin(((i / 16) * Math.PI) / 2), 1])
    xs.push([len, 0.999])
    for (let j = 1; j <= 4; j++) {
      const a = ((j / 4) * Math.PI) / 2
      xs.push([len + 0.16 * Math.sin(a), Math.max(0.02, Math.cos(a))])
    }
  }
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const n = PROFILE.length
  const centre = surface(len, 0, len, nose)
  centre.y = NOSE_YC
  for (const [x, f] of xs) {
    for (const p of PROFILE) {
      const v = surface(Math.min(x, len), p.s, len, nose)
      if (f < 1) {
        v.y = centre.y + (v.y - centre.y) * f
        v.z *= f
        v.x = x
      }
      pos.push(v.x, v.y, v.z)
      uv.push(Math.min(x, len) / len, vOffset + p.s * 0.5)
    }
  }
  // The front dome is its own block of vertices (its first ring repeats the
  // last nose ring) so the front panel meets the nose at a crisp edge.
  const domeStart = nose ? xs.findIndex(([, f]) => f < 1) : -1
  for (let r = 0; r < xs.length - 1; r++) {
    if (r === domeStart - 1) continue
    for (let k = 0; k < n - 1; k++) {
      const a = r * n + k
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1)
    }
  }
  const cap = (ringStart: number, x: number, flip: boolean) => {
    const c = pos.length / 3
    let cy = 0
    for (let k = 0; k < n; k++) cy += pos[(ringStart + k) * 3 + 1]
    pos.push(x, cy / n, 0)
    uv.push(x / len, vOffset + 0.25)
    const first = pos.length / 3
    for (let k = 0; k < n; k++) {
      const i = (ringStart + k) * 3
      pos.push(pos[i], pos[i + 1], pos[i + 2])
      uv.push(x / len, vOffset + 0.25)
    }
    for (let k = 0; k < n - 1; k++) {
      if (flip) idx.push(c, first + k + 1, first + k)
      else idx.push(c, first + k, first + k + 1)
    }
  }
  cap(0, 0, false)
  const last = (xs.length - 1) * n
  if (!nose) cap(last, len, true)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Thin ribbon on the nose surface along x at arc parameter s (lamps). */
function lampGeometry(len: number, x0: number, x1: number, side: number, y: number, halfS: number) {
  const s = sAt(side, y)
  const pos: number[] = []
  const idx: number[] = []
  const steps = 10
  for (let i = 0; i <= steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps
    for (const ds of [-halfS, halfS]) {
      const v = surface(x, s + ds, len, true, 0.012)
      pos.push(v.x, v.y, v.z)
    }
  }
  for (let i = 0; i < steps; i++) {
    const a = i * 2
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Body texture atlas: albedo and interior glow. */
function paintBody(anisotropy: number) {
  const W = 2048
  const Hc = 2048
  const map = document.createElement('canvas')
  map.width = W
  map.height = Hc
  const glow = document.createElement('canvas')
  glow.width = 1024
  glow.height = 1024
  const c = map.getContext('2d')!
  const e = glow.getContext('2d')!
  c.fillStyle = '#dadfe2'
  c.fillRect(0, 0, W, Hc)
  e.fillStyle = '#000'
  e.fillRect(0, 0, 1024, 1024)
  const es = 1024 / W

  let seed = 3
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

  const paint = (nose: boolean, half: number) => {
    const len = nose ? L_END : L_MID
    const px = (x: number) => (x / len) * W
    const py = (s: number) => (half + s * 0.5) * Hc
    const end = nose ? len - NOSE + 0.15 : len - 0.45
    const doors = nose ? [3.4, 7.6] : [3.0, 9.0]
    for (const side of [1, -1]) {
      const sy = (y: number) => py(sAt(side, y))
      const band = (y0: number, y1: number, x0: number, x1: number, col: string) => {
        const a = sy(y0)
        const b = sy(y1)
        c.fillStyle = col
        c.fillRect(px(x0), Math.min(a, b), px(x1) - px(x0), Math.abs(b - a))
      }
      // Skirt below the floor line, a touch darker.
      band(0.02, 0.42, 0, len, '#b9c0c4')
      // Teal stripe under the windows.
      band(STRIPE[0], STRIPE[1], 0.3, nose ? len - NOSE + 0.6 : len - 0.3, '#0f766e')
      // Window band and the lit interior behind it.
      band(WIN[0], WIN[1], 0.45, end, '#2b3338')
      const w0 = sy(WIN[0])
      const w1 = sy(WIN[1])
      const top = Math.min(w0, w1)
      const hgt = Math.abs(w1 - w0)
      const g = e.createLinearGradient(0, top * es, 0, (top + hgt) * es)
      // Ceiling light strip at the top of the window, warmer and dimmer below.
      const roofFirst = w1 < w0
      g.addColorStop(0, roofFirst ? '#ffdca6' : '#5c3e1f')
      g.addColorStop(0.18, '#9c7444')
      g.addColorStop(1, roofFirst ? '#5c3e1f' : '#ffdca6')
      e.fillStyle = g
      e.fillRect(px(0.45) * es, top * es, (px(end) - px(0.45)) * es, hgt * es)
      // Seat backs and passengers as silhouettes against the light.
      const yOf = (y: number) => sy(y)
      for (let x = 0.9; x < end - 0.4; x += 0.55 + rnd() * 0.35) {
        if (doors.some((d) => Math.abs(x - d) < 0.9)) continue
        const seatTop = yOf(1.82)
        const seatBot = yOf(WIN[0])
        e.fillStyle = '#1a1410'
        e.fillRect(px(x) * es, Math.min(seatTop, seatBot) * es, px(0.32) * es, Math.abs(seatBot - seatTop) * es)
        c.fillStyle = '#262e33'
        c.fillRect(px(x), Math.min(seatTop, seatBot), px(0.32), Math.abs(seatBot - seatTop))
        if (rnd() < 0.45) {
          // Passenger: head and shoulders.
          const hx = px(x + 0.16)
          const hy = yOf(2.12)
          const sh = yOf(1.95)
          for (const [ctx, sc, col] of [
            [e, es, '#120d0a'],
            [c, 1, '#1f2529'],
          ] as const) {
            ctx.fillStyle = col
            ctx.beginPath()
            ctx.ellipse(hx * sc, hy * sc, px(0.09) * sc, Math.abs(yOf(2.22) - yOf(2.12)) * sc, 0, 0, Math.PI * 2)
            ctx.fill()
            ctx.beginPath()
            ctx.roundRect((hx - px(0.18)) * sc, Math.min(sh, yOf(WIN[0])) * sc, px(0.36) * sc, Math.abs(yOf(WIN[0]) - sh) * sc, px(0.08) * sc)
            ctx.fill()
          }
        }
      }
      // Standing passengers by the doors.
      for (const d of doors) {
        if (rnd() < 0.5) continue
        const hx = px(d + (rnd() - 0.5) * 0.8)
        e.fillStyle = '#120d0a'
        e.beginPath()
        e.ellipse(hx * es, yOf(2.38) * es, px(0.11) * es, Math.abs(yOf(2.5) - yOf(2.38)) * es, 0, 0, Math.PI * 2)
        e.fill()
        e.fillRect((hx - px(0.2)) * es, Math.min(yOf(2.25), yOf(WIN[0])) * es, px(0.4) * es, Math.abs(yOf(WIN[0]) - yOf(2.25)) * es)
      }
      // Window mullions.
      for (let x = 2.0; x < end - 0.6; x += 2.1) {
        if (doors.some((d) => Math.abs(x - d) < 1.0)) continue
        band(WIN[0], WIN[1], x - 0.05, x + 0.05, '#3a454b')
        e.fillStyle = '#000'
        e.fillRect(px(x - 0.05) * es, top * es, px(0.1) * es, hgt * es)
      }
      // Doors: outline, bi-parting centre seam, door glass in the band.
      for (const d of doors) {
        const x0 = px(d - 0.72)
        const x1 = px(d + 0.72)
        const a = sy(0.18)
        const b = sy(2.68)
        c.strokeStyle = '#7a8489'
        c.lineWidth = 3
        c.strokeRect(x0, Math.min(a, b), x1 - x0, Math.abs(b - a))
        c.strokeStyle = '#8d969b'
        c.lineWidth = 2
        c.beginPath()
        c.moveTo(px(d), Math.min(a, b))
        c.lineTo(px(d), Math.max(a, b))
        c.stroke()
        // Door glass runs a little lower than the fixed windows.
        band(1.15, WIN[1], d - 0.6, d - 0.06, '#2b3338')
        band(1.15, WIN[1], d + 0.06, d + 0.6, '#2b3338')
      }
      // Panel seams.
      c.strokeStyle = 'rgba(120, 130, 136, 0.55)'
      c.lineWidth = 2
      for (let x = 1.2; x < end; x += 2.6) {
        if (doors.some((d) => Math.abs(x - d) < 1.0)) continue
        c.beginPath()
        c.moveTo(px(x), sy(0.42))
        c.lineTo(px(x), sy(WIN[0]))
        c.moveTo(px(x), sy(WIN[1]))
        c.lineTo(px(x), sy(2.75))
        c.stroke()
      }
      for (const y of [0.42, 2.75]) {
        c.beginPath()
        c.moveTo(0, sy(y))
        c.lineTo(px(end), sy(y))
        c.stroke()
      }
    }
    // Roof: faint longitudinal seams.
    c.strokeStyle = 'rgba(150, 158, 162, 0.5)'
    c.lineWidth = 2
    for (const s of [0.47, 0.53]) {
      c.beginPath()
      c.moveTo(0, py(s))
      c.lineTo(W, py(s))
      c.stroke()
    }
    if (nose) {
      // Wraparound windscreen: from window height on one side, over the
      // front, to the other side; a soft sky reflection across its top.
      const x0 = px(len - NOSE + 0.2)
      const x1 = px(len - 0.42)
      const s0 = py(sAt(1, WIN[0] - 0.12))
      const s1 = py(sAt(-1, WIN[0] - 0.12))
      const g = c.createLinearGradient(x0, 0, x1, 0)
      g.addColorStop(0, '#2b3338')
      g.addColorStop(0.5, '#222a2f')
      g.addColorStop(1, '#3b474d')
      c.fillStyle = g
      c.beginPath()
      c.roundRect(x0, s0, x1 - x0, s1 - s0, 28)
      c.fill()
      // Thin bright trim around the glass.
      c.strokeStyle = '#eef1f2'
      c.lineWidth = 4
      c.stroke()
      // A little light inside the cab.
      e.fillStyle = '#20160b'
      e.fillRect(x0 * es, s0 * es, (x1 - x0) * es, (s1 - s0) * es)
    }
  }
  paint(true, 0.5)
  paint(false, 0)

  const mk = (cv: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(cv)
    t.flipY = false
    t.anisotropy = anisotropy
    t.generateMipmaps = true
    t.minFilter = THREE.LinearMipmapLinearFilter
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  return { map: mk(map, true), glow: mk(glow, true) }
}

/** Weathered concrete: mottled grey with drip streaks running down from the top edge. */
function paintConcrete(anisotropy: number) {
  const S = 512
  const cv = document.createElement('canvas')
  cv.width = S
  cv.height = S
  const c = cv.getContext('2d')!
  c.fillStyle = '#cbc9c2'
  c.fillRect(0, 0, S, S)
  let seed = 9
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 900; i++) {
    const r = 4 + rnd() * 26
    c.fillStyle = `rgba(${rnd() < 0.5 ? '90,88,82' : '235,233,226'},${0.03 + rnd() * 0.04})`
    c.beginPath()
    c.arc(rnd() * S, rnd() * S, r, 0, Math.PI * 2)
    c.fill()
  }
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S
    const len = S * (0.2 + rnd() * 0.7)
    const g = c.createLinearGradient(0, 0, 0, len)
    const a = 0.05 + rnd() * 0.09
    g.addColorStop(0, `rgba(70,68,62,${a})`)
    g.addColorStop(1, 'rgba(70,68,62,0)')
    c.fillStyle = g
    c.fillRect(x, 0, 1 + rnd() * 5, len)
  }
  // Form-panel joints.
  c.fillStyle = 'rgba(80,78,72,0.18)'
  c.fillRect(0, 0, 2, S)
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = anisotropy
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Straight sweep of a closed 2D profile (z, y) along +x from 0 to len, u/v in metres. */
function sweepStraight(profile: [number, number][], len: number, uScale: number, vScale: number) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  // Duplicate corner vertices so every face shades flat with crisp bevels.
  let acc = 0
  for (let i = 0; i < profile.length; i++) {
    const [z0, y0] = profile[i]
    const [z1, y1] = profile[(i + 1) % profile.length]
    const seg = Math.hypot(z1 - z0, y1 - y0)
    const base = pos.length / 3
    for (const x of [0, len]) {
      pos.push(x, y0, z0, x, y1, z1)
      uv.push(x / uScale, acc / vScale, x / uScale, (acc + seg) / vScale)
    }
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
    acc += seg
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function createTrain(envMap: THREE.Texture, anisotropy: number) {
  const group = new THREE.Group()
  const disposables: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x)

  const dir = VIADUCT_LINE.b.clone().sub(VIADUCT_LINE.a)
  const len = dir.length()
  dir.normalize()
  const yaw = Math.atan2(-dir.z, dir.x)

  // ---- Guideway --------------------------------------------------------------
  const concreteTex = keep(paintConcrete(anisotropy))
  const concrete = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', map: concreteTex, roughness: 0.85, envMap, envMapIntensity: 0.6, side: THREE.DoubleSide }))
  const steel = keep(new THREE.MeshStandardMaterial({ color: '#9aa3a8', metalness: 0.85, roughness: 0.35, envMap, envMapIntensity: 1.0 }))

  // Box beam with bevelled edges and upstands either side of the running
  // surface (y = 0); profile goes round counter-clockwise seen from +x.
  const b = 0.07
  const beamProfile: [number, number][] = [
    [-1.4 + b, -1.5],
    [1.4 - b, -1.5],
    [1.4, -1.5 + b],
    [1.4, 0.42 - b],
    [1.4 - b, 0.42],
    [1.22 + b, 0.42],
    [1.22, 0.42 - b],
    [1.22, 0],
    [-1.22, 0],
    [-1.22, 0.42 - b],
    [-1.22 - b, 0.42],
    [-1.4 + b, 0.42],
    [-1.4, 0.42 - b],
    [-1.4, -1.5 + b],
  ]
  const beamGeo = keep(sweepStraight(beamProfile, len, 6, 2.4))
  const guide = new THREE.Group()
  guide.position.copy(VIADUCT_LINE.a)
  guide.rotation.y = yaw
  guide.add(new THREE.Mesh(beamGeo, concrete))
  const railGeo = keep(new THREE.BoxGeometry(len, 0.12, 0.07))
  railGeo.translate(len / 2, 0.26, 0)
  const rails = keep(new THREE.InstancedMesh(railGeo, steel, 2))
  rails.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 1.18))
  rails.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, 0, -1.18))
  guide.add(rails)
  group.add(guide)

  const pillarSpots: THREE.Vector3[] = []
  const DECK = 1.5 + 0.7 // beam depth + cap block
  for (let d = 6; d < len - 4; d += 11) {
    const p = VIADUCT_LINE.a.clone().addScaledVector(dir, d)
    const r = Math.hypot(p.x, p.z)
    const g = groundY(r)
    if (VIADUCT_LINE.a.y - DECK - g > 0.8 && r < WORLD.domeR - 6) pillarSpots.push(new THREE.Vector3(p.x, g, p.z))
  }
  const pillarGeo = keep(new THREE.CylinderGeometry(0.42, 0.62, 1, 20, 1, true))
  pillarGeo.translate(0, 0.5, 0)
  const pillars = keep(new THREE.InstancedMesh(pillarGeo, concrete, pillarSpots.length))
  const capGeo = keep(new THREE.BoxGeometry(1.5, 0.7, 2.4))
  capGeo.translate(0, -1.5 - 0.35, 0)
  const caps = keep(new THREE.InstancedMesh(capGeo, concrete, pillarSpots.length))
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
  pillarSpots.forEach((p, i) => {
    pillars.setMatrixAt(i, m.compose(p, q, new THREE.Vector3(1, VIADUCT_LINE.a.y - DECK - p.y + 0.05, 1)))
    caps.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, VIADUCT_LINE.a.y, p.z), q, new THREE.Vector3(1, 1, 1)))
  })
  group.add(pillars, caps)

  // ---- Train -------------------------------------------------------------------
  const tex = paintBody(anisotropy)
  keep(tex.map)
  keep(tex.glow)
  const bodyMat = keep(
    new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: tex.map,
      metalness: 0.25,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMap,
      envMapIntensity: 1.25,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: tex.glow,
      emissiveIntensity: 0.11,
    }),
  )
  const trimMat = keep(new THREE.MeshPhysicalMaterial({ color: '#cdd2d5', metalness: 0.3, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1, envMap, envMapIntensity: 1.1 }))
  const darkMat = keep(new THREE.MeshStandardMaterial({ color: '#26292c', roughness: 0.75, envMap, envMapIntensity: 0.4 }))
  const headMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.25, 2.3), side: THREE.DoubleSide }))
  const tailMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.06, 0.05), side: THREE.DoubleSide }))

  const endGeo = keep(bodyGeometry(L_END, true, 0.5))
  const midGeo = keep(bodyGeometry(L_MID, false, 0))
  const lampGeos = [1, -1].map((side) => keep(lampGeometry(L_END, L_END - 1.55, L_END - 0.32, side, 0.98, 0.009)))

  // Roof pods (two per car) and bogies (two per car), merged per car type.
  const podGeo = keep(new THREE.CapsuleGeometry(0.42, 1.5, 4, 12))
  podGeo.rotateZ(Math.PI / 2)
  podGeo.scale(1, 0.42, 1.25)
  const bogieGeo = keep(new THREE.BoxGeometry(2.0, 0.42, 1.9))

  const train = new THREE.Group()
  train.rotation.y = yaw
  const cars: THREE.Group[] = []
  const NOSE_X = 6.5 // lead nose tip, train-local
  const starts = [NOSE_X - L_END, NOSE_X - L_END - GAP - L_MID, NOSE_X - 2 * L_END - 2 * GAP - L_MID]
  const lens = [L_END, L_MID, L_END]
  let tris = 0
  const count = (g: THREE.BufferGeometry, n = 1) => (tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3 * n)
  for (let i = 0; i < 3; i++) {
    const car = new THREE.Group()
    const L = lens[i]
    const body = new THREE.Mesh(i === 1 ? midGeo : endGeo, bodyMat)
    count(body.geometry)
    // Tail car: the same end-car body turned round.
    if (i === 2) {
      body.rotation.y = Math.PI
      body.position.x = L
    }
    car.add(body)
    for (const f of [0.3, 0.68]) {
      const pod = new THREE.Mesh(podGeo, trimMat)
      pod.position.set(L * (i === 2 ? 1 - f : f), H + 0.02, 0)
      car.add(pod)
      count(podGeo)
    }
    if (i !== 1) {
      const lampMat = i === 0 ? headMat : tailMat
      for (const g of lampGeos) {
        const lamp = new THREE.Mesh(g, lampMat)
        if (i === 2) {
          lamp.rotation.y = Math.PI
          lamp.position.x = L
        }
        car.add(lamp)
        count(g)
      }
    }
    car.position.set(starts[i], FLOOR, 0)
    train.add(car)
    cars.push(car)
    // Bogies sit back from the nose taper so they never show through it.
    const at = i === 1 ? [2.0, L - 2.0] : i === 0 ? [2.0, L - NOSE - 0.9] : [NOSE + 0.9, L - 2.0]
    for (const x of at) {
      const bogie = new THREE.Mesh(bogieGeo, darkMat)
      bogie.position.set(starts[i] + x, 0.22, 0)
      train.add(bogie)
      count(bogieGeo)
    }
  }
  // Gangway bellows: ribbed rubber sleeves between cars.
  const bellowsGeo = (() => {
    const pos: number[] = []
    const idx: number[] = []
    const ribs = 8
    const n = PROFILE.length
    for (let r = 0; r <= ribs; r++) {
      const x = (r / ribs) * (GAP + 0.3) - 0.15
      const sc = r % 2 ? 0.86 : 0.9
      for (const p of PROFILE) pos.push(x, H * 0.5 + (p.y - H * 0.5) * sc * 0.92, p.z * sc)
    }
    for (let r = 0; r < ribs; r++)
      for (let k = 0; k < n - 1; k++) {
        const a = r * n + k
        idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  })()
  keep(bellowsGeo)
  for (const x of [starts[0], starts[1]]) {
    const bel = new THREE.Mesh(bellowsGeo, darkMat)
    bel.position.set(x - GAP, FLOOR, 0)
    train.add(bel)
    count(bellowsGeo)
  }

  // Night light trails on the beam: a pool from the headlights ahead and a
  // faint red wash behind. Vertex colours fade to black (additive = nothing).
  const trailGeo = (length: number, color: THREE.Color, ahead: boolean) => {
    const g = new THREE.PlaneGeometry(length, 2.1, 12, 1)
    g.rotateX(-Math.PI / 2)
    const p = g.getAttribute('position')
    const col: number[] = []
    for (let i = 0; i < p.count; i++) {
      const t = (p.getX(i) + length / 2) / length // 0 near end .. 1 far end
      const k = ahead ? Math.pow(1 - t, 2.2) : Math.pow(t, 2.2)
      const edge = 1 - Math.pow(Math.abs(p.getZ(i)) / 1.05, 4)
      col.push(color.r * k * edge, color.g * k * edge, color.b * k * edge)
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.translate(ahead ? length / 2 : -length / 2, 0.03, 0)
    return g
  }
  const trailMat = keep(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, toneMapped: false }))
  const headTrail = new THREE.Mesh(keep(trailGeo(16, new THREE.Color(1.0, 0.95, 0.85), true)), trailMat)
  headTrail.position.x = NOSE_X + 0.2
  const tailTrail = new THREE.Mesh(keep(trailGeo(11, new THREE.Color(1.0, 0.08, 0.05), false)), trailMat)
  tailTrail.position.x = starts[2] - 0.2
  headTrail.renderOrder = tailTrail.renderOrder = 3
  train.add(headTrail, tailTrail)
  count(headTrail.geometry)
  count(tailTrail.geometry)
  group.add(train)

  const trainLen = NOSE_X - starts[2] + 2
  const tmp = new THREE.Vector3()
  return {
    group,
    triangles: Math.round(tris),
    update(time: number, night: number) {
      // Loop: enter from the near wall, exit into the far wall. Speed eases
      // up out of the near wall and eases off toward the far one.
      const f = ((time + PHASE) % PERIOD) / PERIOD
      const g = THREE.MathUtils.lerp(f, 0.5 - 0.5 * Math.cos(Math.PI * f), 0.55)
      const d = THREE.MathUtils.lerp(-6, len + trainLen + 6, g)
      tmp.copy(VIADUCT_LINE.a).addScaledVector(dir, d)
      train.position.set(tmp.x, VIADUCT_LINE.a.y, tmp.z)
      // Gentle sway: each car rolls a fraction of a degree, out of step.
      cars.forEach((car, i) => {
        car.rotation.x = Math.sin(time * 1.7 + i * 1.3) * 0.006 + Math.sin(time * 0.6 + i) * 0.003
      })
      bodyMat.emissiveIntensity = 0.11 + night * 1.25
      headMat.color.setScalar(1.6 + night * 2.4)
      tailMat.color.setRGB(1.2 + night * 1.6, 0.05, 0.04)
      trailMat.opacity = night * 0.55
    },
    dispose() {
      disposables.forEach((x) => x.dispose())
    },
  }
}

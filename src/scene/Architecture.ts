import * as THREE from 'three'
import { groundY } from './Forest'
import { VIADUCT_LINE } from './layout'
import { WORLD } from './shared'

/**
 * Built elements from the reference view, all generic (no logos or text):
 *  - a pale concrete viaduct on thin round pillars with a silver three-car
 *    train gliding across every ~25 s, in and out of the perimeter wall;
 *  - a multi-storey building with white floor slabs and balconies, partly
 *    hidden behind the trees on the right;
 *  - a curved bridge with green-tinted glass sides at the upper left, where
 *    the roof meets the canopy.
 */

const VIADUCT = VIADUCT_LINE

/** Bridge: arc around the falls at radius r and height y between two angles (degrees). */
export const BRIDGE = { r: 62, y: 34, a0: 181, a1: 209 }

/** Building: a curved facade segment on the perimeter. */
export const BUILDING = { r: 104, a0: -76, a1: -57, base: 19.5, floors: 8, storey: 3.5 }

/** Extruded cross-section swept along an arc (radius r, angles a0..a1 rad). */
function sweepArc(section: [number, number][], r: number, a0: number, a1: number, y: (t: number) => number, steps = 48) {
  const pos: number[] = []
  const idx: number[] = []
  const n = section.length
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const a = a0 + (a1 - a0) * t
    const c = Math.cos(a)
    const s = Math.sin(a)
    for (const [dr, dy] of section) pos.push(c * (r + dr), y(t) + dy, s * (r + dr))
  }
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < n; k++) {
      const a = i * n + k
      const b = i * n + ((k + 1) % n)
      idx.push(a, b, a + n, b, b + n, a + n)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function createArchitecture(envMap: THREE.Texture) {
  const group = new THREE.Group()
  const disposables: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x)

  const concrete = keep(new THREE.MeshStandardMaterial({ color: '#c9c7c0', roughness: 0.82, envMap, envMapIntensity: 0.6 }))

  // ---- Viaduct -------------------------------------------------------------
  const dir = VIADUCT.b.clone().sub(VIADUCT.a)
  const len = dir.length()
  dir.normalize()
  const yaw = Math.atan2(-dir.z, dir.x)
  const beamGeo = keep(new THREE.BoxGeometry(len, 1.1, 2.6))
  const beam = new THREE.Mesh(beamGeo, concrete)
  beam.position.copy(VIADUCT.a).addScaledVector(dir, len / 2)
  beam.position.y -= 0.55
  beam.rotation.y = yaw
  group.add(beam)

  const pillarSpots: THREE.Vector3[] = []
  for (let d = 6; d < len - 4; d += 11) {
    const p = VIADUCT.a.clone().addScaledVector(dir, d)
    const r = Math.hypot(p.x, p.z)
    const g = groundY(r)
    if (VIADUCT.a.y - 1.1 - g > 0.8 && r < WORLD.domeR - 6) pillarSpots.push(new THREE.Vector3(p.x, g, p.z))
  }
  const pillarGeo = keep(new THREE.CylinderGeometry(0.42, 0.5, 1, 12))
  pillarGeo.translate(0, 0.5, 0)
  const pillars = keep(new THREE.InstancedMesh(pillarGeo, concrete, pillarSpots.length))
  const m = new THREE.Matrix4()
  pillarSpots.forEach((p, i) => pillars.setMatrixAt(i, m.makeScale(1, VIADUCT.a.y - 1.1 - p.y, 1).setPosition(p)))
  group.add(pillars)

  // ---- Train -----------------------------------------------------------------
  const bodyMat = keep(new THREE.MeshStandardMaterial({ color: '#dadfe2', metalness: 0.65, roughness: 0.28, envMap, envMapIntensity: 1.2 }))
  const glassMat = keep(
    new THREE.MeshStandardMaterial({ color: '#2b3338', metalness: 0.4, roughness: 0.12, envMap, envMapIntensity: 1.4, emissive: new THREE.Color('#ffcf8a'), emissiveIntensity: 0 }),
  )
  const carLen = 13
  const bodyGeo = keep(new THREE.CapsuleGeometry(1.45, carLen - 2.9, 6, 16))
  bodyGeo.rotateZ(Math.PI / 2)
  bodyGeo.scale(1, 1.08, 1)
  const bandGeo = keep(new THREE.CapsuleGeometry(1.47, carLen - 2.9, 4, 16))
  bandGeo.rotateZ(Math.PI / 2)
  bandGeo.scale(1.0, 0.3, 1)
  const train = new THREE.Group()
  const cars = 3
  for (let i = 0; i < cars; i++) {
    const body = new THREE.Mesh(bodyGeo, bodyMat)
    const band = new THREE.Mesh(bandGeo, glassMat)
    body.position.x = band.position.x = -i * (carLen + 0.5)
    body.position.y = 1.55
    band.position.y = 1.95
    train.add(body, band)
  }
  train.rotation.y = yaw
  group.add(train)
  const trainLen = cars * (carLen + 0.5)
  const PERIOD = 25
  // Phase so the train is crossing the hero frame a few seconds after load.
  const PHASE = 5.5

  // ---- Building ----------------------------------------------------------------
  const B = BUILDING
  const a0 = THREE.MathUtils.degToRad(B.a0)
  const a1 = THREE.MathUtils.degToRad(B.a1)
  const top = B.base + B.floors * B.storey
  const glazingGeo = keep(new THREE.CylinderGeometry(B.r - 2.2, B.r - 2.2, top - B.base, 48, 1, true, Math.PI / 2 - a1, a1 - a0))
  glazingGeo.translate(0, (top + B.base) / 2, 0)
  const glazingMat = keep(
    new THREE.MeshStandardMaterial({ color: '#46565b', metalness: 0.35, roughness: 0.2, envMap, envMapIntensity: 0.8, side: THREE.DoubleSide, emissive: new THREE.Color('#ffc27a'), emissiveIntensity: 0 }),
  )
  group.add(new THREE.Mesh(glazingGeo, glazingMat))
  const slabMat = keep(new THREE.MeshStandardMaterial({ color: '#f4f5f2', roughness: 0.6, envMap, envMapIntensity: 0.9, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.3 }))
  const slabs: THREE.BufferGeometry[] = []
  for (let f = 0; f <= B.floors; f++) {
    const y = B.base + f * B.storey
    slabs.push(sweepArc([[-2.6, 0], [1.4, 0], [1.4, -1.0], [-2.6, -1.0]], B.r, a0, a1, () => y, 40))
  }
  const slabGeo = keep(mergeAll(slabs))
  group.add(new THREE.Mesh(slabGeo, slabMat))
  const railGeo = keep(
    mergeAll(Array.from({ length: B.floors }, (_, f) => sweepArc([[1.33, 0], [1.38, 0], [1.38, 1.05], [1.33, 1.05]], B.r, a0, a1, () => B.base + (f + 1) * B.storey, 40))),
  )
  const railMat = keep(new THREE.MeshStandardMaterial({ color: '#e9f2f0', transparent: true, opacity: 0.45, roughness: 0.15, depthWrite: false }))
  group.add(new THREE.Mesh(railGeo, railMat))

  // ---- Bridge -------------------------------------------------------------------
  const C = BRIDGE
  const b0 = THREE.MathUtils.degToRad(C.a0)
  const b1 = THREE.MathUtils.degToRad(C.a1)
  const arch = (t: number) => C.y + 1.6 * Math.sin(Math.PI * t)
  const deckGeo = keep(sweepArc([[-2.1, 0], [2.1, 0], [1.8, -1.1], [-1.8, -1.1]], C.r, b0, b1, arch, 60))
  const deckMat = keep(new THREE.MeshStandardMaterial({ color: '#eef0ea', roughness: 0.6, envMap, envMapIntensity: 0.8 }))
  group.add(new THREE.Mesh(deckGeo, deckMat))
  const sideGeo = keep(
    mergeAll([
      sweepArc([[-2.05, 0], [-2.0, 0], [-2.0, 1.6], [-2.05, 1.6]], C.r, b0, b1, arch, 60),
      sweepArc([[2.0, 0], [2.05, 0], [2.05, 1.6], [2.0, 1.6]], C.r, b0, b1, arch, 60),
    ]),
  )
  const sideMat = keep(new THREE.MeshStandardMaterial({ color: '#5fae7e', transparent: true, opacity: 0.62, roughness: 0.1, metalness: 0.2, envMap, depthWrite: false, side: THREE.DoubleSide }))
  const sides = new THREE.Mesh(sideGeo, sideMat)
  sides.renderOrder = 2
  group.add(sides)

  const tmp = new THREE.Vector3()
  return {
    group,
    update(time: number, night: number) {
      // Loop: enter from the near wall, exit into the far wall.
      const f = ((time + PHASE) % PERIOD) / PERIOD
      const d = THREE.MathUtils.lerp(-6, len + trainLen + 6, f)
      tmp.copy(VIADUCT.a).addScaledVector(dir, d)
      train.position.set(tmp.x, VIADUCT.a.y, tmp.z)
      glassMat.emissiveIntensity = night * 0.9
      glazingMat.emissiveIntensity = night * 0.55
    },
    dispose() {
      disposables.forEach((d) => d.dispose())
    },
  }
}

function mergeAll(geos: THREE.BufferGeometry[]) {
  let count = 0
  let icount = 0
  for (const g of geos) {
    count += g.getAttribute('position').count
    icount += g.getIndex()!.count
  }
  const pos = new Float32Array(count * 3)
  const nor = new Float32Array(count * 3)
  const idx = new Uint32Array(icount)
  let o = 0
  let io = 0
  for (const g of geos) {
    const p = g.getAttribute('position')
    const n = g.getAttribute('normal')
    pos.set(p.array as Float32Array, o * 3)
    nor.set(n.array as Float32Array, o * 3)
    const ix = g.getIndex()!.array
    for (let i = 0; i < ix.length; i++) idx[io + i] = ix[i] + o
    o += p.count
    io += ix.length
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  return out
}

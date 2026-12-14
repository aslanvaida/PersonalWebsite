import * as THREE from 'three'
import { createTrain } from './Train'

/**
 * Built elements from the reference view, all generic (no logos or text):
 *  - the people-mover viaduct and its three-car train (Train.ts);
 *  - a multi-storey building with white floor slabs and balconies, partly
 *    hidden behind the trees on the right;
 *  - a curved bridge with green-tinted glass sides at the upper left, where
 *    the roof meets the canopy.
 */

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

export function createArchitecture(envMap: THREE.Texture, anisotropy = 8) {
  const group = new THREE.Group()
  const disposables: { dispose(): void }[] = []
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x)


  // ---- Viaduct and train (see Train.ts) ----------------------------------------
  const train = createTrain(envMap, anisotropy)
  group.add(train.group)
  disposables.push(train)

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

  return {
    group,
    trainTriangles: train.triangles,
    update(time: number, night: number) {
      train.update(time, night)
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

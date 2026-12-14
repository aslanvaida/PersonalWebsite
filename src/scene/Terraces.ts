import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roofHeight } from './Oculus'
import { WORLD, type SharedUniforms } from './shared'

/** Terraced forest rings around the vortex. Content beats anchor to these. */
export const TERRACES = [
  { inner: 17.6, outer: 23, y: 3.4 },
  { inner: 23.6, outer: 29.5, y: 6.6 },
  { inner: 30, outer: 36, y: 10 },
  { inner: 36.6, outer: 43, y: 13.8 },
  { inner: 43.6, outer: 50.5, y: 17.8 },
  { inner: 51, outer: 58.5, y: 22 },
  { inner: 59, outer: 67, y: 26.5 },
] as const

const PLAZA = { inner: WORLD.basinR + 0.8, outer: 17, y: 0.6 }

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Adds gentle wind sway to an instanced standard material. */
function addWind(mat: THREE.MeshStandardMaterial, u: SharedUniforms, amount: number) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = u.uTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        {
          vec3 ip = vec3(instanceMatrix[3]);
          float h = max(position.y, 0.0);
          float ph = ip.x * 0.21 + ip.z * 0.17;
          transformed.x += sin(uTime * 1.25 + ph) * ${amount.toFixed(3)} * h * h;
          transformed.z += cos(uTime * 1.05 + ph * 1.3) * ${(amount * 0.8).toFixed(3)} * h * h;
        }`,
      )
  }
}

export function createTerraces(
  u: SharedUniforms,
  envMap: THREE.Texture,
  counts: { bushes: number; trees: number },
  /** Camera flight samples; foliage near (and below) them is skipped. */
  clear: THREE.Vector3[] = [],
) {
  const group = new THREE.Group()
  const rand = mulberry32(20261214)

  // ---- Stepped terrain: one lathe, flat-shaded, vertex-coloured. ----
  const prof: THREE.Vector2[] = [new THREE.Vector2(PLAZA.inner, PLAZA.y - 0.6), new THREE.Vector2(PLAZA.inner, PLAZA.y), new THREE.Vector2(PLAZA.outer, PLAZA.y)]
  let prevY = PLAZA.y
  for (const t of TERRACES) {
    prof.push(new THREE.Vector2(t.inner - 0.3, prevY))
    prof.push(new THREE.Vector2(t.inner, t.y))
    prof.push(new THREE.Vector2(t.inner + 0.25, t.y + 0.15))
    prof.push(new THREE.Vector2(t.outer, t.y))
    prevY = t.y
  }
  prof.push(new THREE.Vector2(WORLD.domeR - 4, prevY + 2))
  prof.push(new THREE.Vector2(WORLD.domeR + 0.5, roofHeight(WORLD.domeR) - 0.5))
  // Reversed so the faces (and normals) point up into the valley.
  const terrainIndexed = new THREE.LatheGeometry(prof.reverse(), 160)
  const terrain = terrainIndexed.toNonIndexed()
  terrainIndexed.dispose()
  terrain.computeVertexNormals()
  {
    const pos = terrain.getAttribute('position')
    const nor = terrain.getAttribute('normal')
    const colors = new Float32Array(pos.count * 3)
    const moss = new THREE.Color('#3f6b3a')
    const moss2 = new THREE.Color('#5b8a45')
    const stone = new THREE.Color('#5d6b63')
    const plaza = new THREE.Color('#b9b2a2')
    const c = new THREE.Color()
    for (let i = 0; i < pos.count; i += 3) {
      // One colour per triangle keeps the faceted low-poly look.
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      const r = Math.hypot(x, z)
      const ny = nor.getY(i)
      const noise = Math.sin(x * 0.7) * Math.cos(z * 0.6) * 0.5 + 0.5
      if (r < PLAZA.outer + 0.1 && y < PLAZA.y + 0.1) c.copy(plaza)
      else if (ny > 0.8) c.copy(moss).lerp(moss2, noise * 0.8)
      else c.copy(stone).lerp(moss, 0.3 + noise * 0.3)
      for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3)
    }
    terrain.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  }
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true, envMap, envMapIntensity: 0.5 })
  group.add(new THREE.Mesh(terrain, terrainMat))

  // ---- Walkways: a pale path ring on every terrace, merged into one mesh. ----
  const rings: THREE.BufferGeometry[] = []
  const lamps: THREE.Vector3[] = []
  const path = (inner: number, y: number) => {
    const g = new THREE.RingGeometry(inner + 0.55, inner + 1.65, 160, 1)
    g.rotateX(-Math.PI / 2)
    g.translate(0, y + 0.06, 0)
    rings.push(g)
    const n = Math.floor((Math.PI * 2 * (inner + 1.9)) / 7)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.05
      lamps.push(new THREE.Vector3(Math.cos(a) * (inner + 1.9), y + 0.55, Math.sin(a) * (inner + 1.9)))
    }
  }
  for (const t of TERRACES) path(t.inner, t.y)
  const pathGeo = mergeGeometries(rings)!
  rings.forEach((g) => g.dispose())
  const pathMat = new THREE.MeshStandardMaterial({ color: '#cfc5ae', roughness: 0.85, envMap, envMapIntensity: 0.4 })
  group.add(new THREE.Mesh(pathGeo, pathMat))

  // Amber walkway lamps (glow at night).
  const lampGeo = new THREE.SphereGeometry(0.16, 8, 6)
  const lampMat = new THREE.MeshStandardMaterial({ color: '#3a2a14', emissive: new THREE.Color('#ffb45a'), emissiveIntensity: 0.2 })
  const lampMesh = new THREE.InstancedMesh(lampGeo, lampMat, lamps.length)
  const m = new THREE.Matrix4()
  lamps.forEach((p, i) => lampMesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)))
  group.add(lampMesh)

  // ---- Foliage: instanced low-poly bushes and trees with wind sway. ----
  const area = TERRACES.map((t) => t.outer * t.outer - (t.inner + 2) * (t.inner + 2))
  const totalArea = area.reduce((s, v) => s + v, 0)
  const sample = (n: number) => {
    const out: { r: number; a: number; y: number }[] = []
    TERRACES.forEach((t, i) => {
      const k = Math.round((n * area[i]) / totalArea)
      for (let j = 0; j < k; j++) {
        const r = Math.sqrt(THREE.MathUtils.lerp((t.inner + 2.1) ** 2, (t.outer - 0.4) ** 2, rand()))
        const a = rand() * Math.PI * 2
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        if (clear.some((c) => c.y < t.y + 11 && (c.x - x) ** 2 + (c.z - z) ** 2 < 90)) continue
        out.push({ r, a, y: t.y })
      }
    })
    return out
  }

  const bushBase = new THREE.IcosahedronGeometry(1, 0)
  bushBase.scale(1, 0.72, 1)
  bushBase.translate(0, 0.45, 0)
  const bushGeo = bushBase.toNonIndexed()
  bushBase.dispose()
  bushGeo.computeVertexNormals()
  const bushMat = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true, envMap, envMapIntensity: 0.6 })
  addWind(bushMat, u, 0.03)
  const bushes = sample(counts.bushes)
  const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, bushes.length)
  const greens = ['#4e8a3e', '#62a047', '#3d7a3a', '#79a84e', '#2f6b45'].map((h) => new THREE.Color(h))
  const q = new THREE.Quaternion()
  const s = new THREE.Vector3()
  const p = new THREE.Vector3()
  const col = new THREE.Color()
  bushes.forEach((b, i) => {
    const sc = 0.5 + rand() * 0.9
    p.set(Math.cos(b.a) * b.r, b.y, Math.sin(b.a) * b.r)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28)
    s.set(sc * (0.8 + rand() * 0.5), sc, sc * (0.8 + rand() * 0.5))
    bushMesh.setMatrixAt(i, m.compose(p, q, s))
    bushMesh.setColorAt(i, col.copy(greens[Math.floor(rand() * greens.length)]).offsetHSL(0, 0, (rand() - 0.5) * 0.08))
  })
  group.add(bushMesh)

  const trunk = new THREE.CylinderGeometry(0.1, 0.16, 1.6, 6)
  trunk.translate(0, 0.8, 0)
  const canopy = new THREE.IcosahedronGeometry(1, 0)
  canopy.scale(1, 1.35, 1)
  canopy.translate(0, 2.3, 0)
  const paint = (g: THREE.BufferGeometry, c: THREE.Color) => {
    const n = g.getAttribute('position').count
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    return g
  }
  const treeMerged = mergeGeometries([paint(trunk.toNonIndexed(), new THREE.Color('#3b2c22')), paint(canopy.toNonIndexed(), new THREE.Color('#ffffff'))])!
  trunk.dispose()
  canopy.dispose()
  treeMerged.computeVertexNormals()
  const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true, envMap, envMapIntensity: 0.6 })
  addWind(treeMat, u, 0.006)
  const trees = sample(counts.trees)
  const treeMesh = new THREE.InstancedMesh(treeMerged, treeMat, trees.length)
  trees.forEach((t, i) => {
    const sc = 0.9 + rand() * 1.1
    p.set(Math.cos(t.a) * t.r, t.y, Math.sin(t.a) * t.r)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28)
    s.set(sc, sc * (0.9 + rand() * 0.6), sc)
    treeMesh.setMatrixAt(i, m.compose(p, q, s))
    treeMesh.setColorAt(i, col.copy(greens[Math.floor(rand() * greens.length)]).offsetHSL(0.01 * (rand() - 0.5), 0.05, (rand() - 0.5) * 0.1))
  })
  group.add(treeMesh)

  const bushTotal = bushes.length
  const treeTotal = trees.length
  return {
    group,
    /** Instances are placed in random order, so a prefix thins foliage evenly. */
    setDensity(f: number) {
      bushMesh.count = Math.floor(bushTotal * f)
      treeMesh.count = Math.floor(treeTotal * Math.max(f, 0.6))
    },
    update(night: number) {
      lampMat.emissiveIntensity = THREE.MathUtils.lerp(0.25, 3.2, night)
    },
    dispose() {
      terrain.dispose()
      terrainMat.dispose()
      pathGeo.dispose()
      pathMat.dispose()
      lampGeo.dispose()
      lampMat.dispose()
      bushGeo.dispose()
      bushMat.dispose()
      treeMerged.dispose()
      treeMat.dispose()
      bushMesh.dispose()
      treeMesh.dispose()
      lampMesh.dispose()
    },
  }
}

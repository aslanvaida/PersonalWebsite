import * as THREE from 'three'
import { WORLD } from './shared'

/** Height of the toroidal glass roof: dips to the oculus, crowns, then falls to the rim. */
export function roofHeight(r: number) {
  const t = THREE.MathUtils.clamp((r - WORLD.oculusR) / (WORLD.domeR - WORLD.oculusR), 0, 1)
  return WORLD.oculusY + 12.5 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.85) - 7 * t
}

/**
 * Oculus ring, shallow glass roof and its triangulated steel lattice.
 * 3 draw calls: ring, glass shell, merged lattice lines.
 */
export function createOculus(envMap: THREE.Texture, rings: number) {
  const group = new THREE.Group()
  const segs = 72

  // Triangulated shell: rings × segments, every other row offset half a cell
  // so the triangles form the diamond lattice of a gridshell roof.
  const positions: number[] = []
  const radii: number[] = []
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    const r = WORLD.oculusR + 0.4 + (WORLD.domeR - WORLD.oculusR) * Math.pow(t, 1.15)
    radii.push(r)
    const off = (i % 2) * 0.5
    for (let j = 0; j < segs; j++) {
      const a = ((j + off) / segs) * Math.PI * 2
      positions.push(Math.cos(a) * r, roofHeight(r), Math.sin(a) * r)
    }
  }
  const idx = (i: number, j: number) => i * segs + (((j % segs) + segs) % segs)
  const tris: number[] = []
  const lines: number[] = []
  for (let i = 0; i < rings; i++) {
    const odd = i % 2 === 1
    for (let j = 0; j < segs; j++) {
      const a = idx(i, j)
      const b = idx(i, j + 1)
      const c = idx(i + 1, j)
      const d = idx(i + 1, j + 1)
      if (odd) {
        tris.push(a, d, c, a, b, d)
        lines.push(a, b, a, d, a, c)
      } else {
        tris.push(a, b, c, b, d, c)
        lines.push(a, b, a, c, b, c)
      }
    }
  }
  for (let j = 0; j < segs; j++) lines.push(idx(rings, j), idx(rings, j + 1))

  const shellGeo = new THREE.BufferGeometry()
  shellGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  shellGeo.setIndex(tris)
  shellGeo.computeVertexNormals()

  const glass = new THREE.MeshStandardMaterial({
    color: '#d8eef2',
    metalness: 0.85,
    roughness: 0.28,
    envMap,
    envMapIntensity: 1.4,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const shell = new THREE.Mesh(shellGeo, glass)
  shell.renderOrder = 2
  group.add(shell)

  const latticeGeo = new THREE.BufferGeometry()
  latticeGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  latticeGeo.setIndex(lines)
  const latticeMat = new THREE.LineBasicMaterial({ color: '#16343a', transparent: true, opacity: 0.42, depthWrite: false })
  const lattice = new THREE.LineSegments(latticeGeo, latticeMat)
  lattice.renderOrder = 3
  group.add(lattice)

  // The oculus: polished steel torus the water pours through.
  const ringGeo = new THREE.TorusGeometry(WORLD.oculusR, 0.55, 20, 96)
  ringGeo.rotateX(Math.PI / 2)
  const ringMat = new THREE.MeshStandardMaterial({ color: '#9fb5b8', metalness: 0.85, roughness: 0.28, envMap, envMapIntensity: 1.6 })
  const ring = new THREE.Mesh(ringGeo, ringMat)
  ring.position.y = WORLD.oculusY
  group.add(ring)

  return {
    group,
    update(night: number) {
      // Lattice reads as dark steel by day, a faint silhouette against the night sky.
      latticeMat.opacity = THREE.MathUtils.lerp(0.42, 0.55, night)
      latticeMat.color.setRGB(
        THREE.MathUtils.lerp(0.086, 0.16, night),
        THREE.MathUtils.lerp(0.2, 0.26, night),
        THREE.MathUtils.lerp(0.227, 0.36, night),
      )
      glass.opacity = THREE.MathUtils.lerp(0.12, 0.07, night)
    },
    dispose() {
      shellGeo.dispose()
      latticeGeo.dispose()
      ringGeo.dispose()
      glass.dispose()
      latticeMat.dispose()
      ringMat.dispose()
    },
  }
}

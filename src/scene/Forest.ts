import * as THREE from 'three'
import type { FoliageTextures } from './foliageAtlas'
import { SIGHTLINES, VIADUCT_LINE } from './layout'
import { roofHeight } from './Roof'
import { GLSL_COMMON, WORLD, type SharedUniforms } from './shared'

/**
 * Terraced rainforest valley: stepped rings rising gently from the basin
 * walkway to a green perimeter wall that meets the roof. The camera beats
 * fly over these terraces.
 */
export const TERRACES = [
  { inner: 19, outer: 28, y: 1.6 },
  { inner: 28.6, outer: 38, y: 3.4 },
  { inner: 38.6, outer: 48, y: 5.4 },
  { inner: 48.6, outer: 58, y: 7.6 },
  { inner: 58.6, outer: 69, y: 10 },
  { inner: 69.6, outer: 80, y: 12.6 },
  { inner: 80.6, outer: 92, y: 15.4 },
  { inner: 92.6, outer: 106, y: 18.4 },
] as const

const WALL_FOOT = { r: 112, y: 21 }

/** Ground height at radius r (walkway, terrace tops, perimeter slope). */
export function groundY(r: number) {
  if (r < TERRACES[0].inner) return 0.6
  let y: number = TERRACES[0].y
  for (const t of TERRACES) if (r >= t.inner) y = t.y
  if (r > 106) y = THREE.MathUtils.lerp(18.4, WALL_FOOT.y, THREE.MathUtils.clamp((r - 106) / (WALL_FOOT.r - 106), 0, 1))
  return y
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Shared foliage lighting: hemisphere sky/bounce, wrapped warm key, back-lit translucency, AO, haze, night show light. */
const FOLIAGE_LIGHT = /* glsl */ `
uniform vec3 uKeyCol;
uniform vec3 uSkyCol;
uniform vec3 uBounceCol;
uniform float uKeyI;
uniform float uSkyI;
uniform float uBounceI;
vec3 lightFoliage(vec3 albedo, vec3 N, vec3 world, float ao, float trans){
  vec3 V = normalize(cameraPosition - world);
  float ndl = dot(N, uSunDir);
  float wrap = max((ndl + 0.4) / 1.4, 0.0);
  vec3 sky = uSkyCol * uSkyI * (0.32 + 0.5 * max(N.y, 0.0));
  vec3 bounce = uBounceCol * uBounceI * (0.2 + 0.8 * max(-N.y, 0.0));
  vec3 key = uKeyCol * uKeyI * 1.25 * wrap * wrap;
  // Light through the leaves when looking toward the sun: yellow-green glow.
  float back = pow(max(dot(-V, uSunDir), 0.0), 3.0) * trans;
  vec3 col = albedo * (sky + bounce + key) * ao;
  col += albedo * vec3(1.2, 1.3, 0.55) * back * uKeyI * 0.55 * ao;
  // Night: the falls light the nearby canopy in the show colour.
  if (uNight > 0.001) {
    float rr = length(world.xz);
    vec3 toAxis = normalize(vec3(-world.x, 0.0, -world.z));
    float face = 0.35 + 0.65 * max(dot(N, toAxis), 0.0);
    col += albedo * showColor(world.y * 0.4 + rr * 0.05) * uNight * 2.6 * exp(-rr / 30.0) * face;
  }
  return col;
}
`

const lime = new THREE.Color('#a7c957')

function foliageMaterial(u: SharedUniforms, atlas: THREE.Texture, normal: THREE.Texture, a2c: boolean) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    alphaToCoverage: a2c,
    uniforms: { ...u, uAtlas: { value: atlas }, uNormal: { value: normal }, uLime: { value: lime } },
    defines: a2c ? { A2C: 1 } : {},
    vertexShader: /* glsl */ `
      ${GLSL_COMMON}
      attribute vec4 aLeaf; // tile (-1 = bark), ao, sway weight, translucency
      attribute float aRand; // per card, 0..1
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vWorld;
      varying vec3 vCol;
      varying vec3 vLeaf;
      void main(){
        vec3 p = position;
        vec3 ip = vec3(instanceMatrix[3]);
        float ph = ip.x * 0.13 + ip.z * 0.11;
        float sw = aLeaf.z;
        // Gentle per-instance wind, plus a faster flutter on the leaf tips.
        p.x += (sin(uTime * 0.9 + ph + p.y * 0.25) * 0.09 + sin(uTime * 3.1 + ph * 3.0 + p.z) * 0.02) * sw;
        p.z += (cos(uTime * 0.75 + ph * 1.3 + p.x * 0.2) * 0.07) * sw;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vWorld = w.xyz;
        // Distant crowns drop up to 45% of their leaf cards (they sit in the
        // haze, and it saves most of the overdraw). Whole cards collapse, so
        // the cut is clean.
        float dI = distance(cameraPosition, (modelMatrix * vec4(ip, 1.0)).xyz);
        float thin = smoothstep(55.0, 110.0, dI) * 0.45;
        if (aLeaf.x > -0.5 && aRand < thin) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        float tile = aLeaf.x;
        vec2 off = vec2(mod(tile, 2.0) * 0.5, (1.0 - floor(tile / 2.0)) * 0.5);
        // Bark keeps raw uv (around, along in metres) for its procedural texture.
        vUv = tile < -0.5 ? uv : off + (uv * 0.98 + 0.01) * 0.5;
        vCol = instanceColor;
        vLeaf = aLeaf.xyw;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      ${FOLIAGE_LIGHT}
      uniform sampler2D uAtlas;
      uniform sampler2D uNormal;
      uniform vec3 uLime;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vWorld;
      varying vec3 vCol;
      varying vec3 vLeaf;
      void main(){
        vec3 albedo;
        float trans = vLeaf.z;
        vec3 N = normalize(vN);
        float edgeLight = 0.0;
        if (vLeaf.x < -0.5) {
          // Bark: seamless vertical furrows plus fine grain (u wraps around the limb).
          float a = vUv.x * 6.2831853;
          vec3 q = vec3(cos(a) * 1.3, sin(a) * 1.3, vUv.y * 0.9);
          float furrow = snoise(q * vec3(2.2, 2.2, 0.55)) * 0.5 + 0.5;
          float grain = snoise(q * 7.0) * 0.5 + 0.5;
          float b = smoothstep(0.25, 0.8, furrow) * 0.75 + grain * 0.25;
          albedo = mix(vec3(0.07, 0.06, 0.05), vec3(0.27, 0.23, 0.18), b);
          // Furrow relief: tilt the normal sideways with the furrow pattern.
          vec3 side = cross(N, vec3(0.0, 1.0, 0.0));
          N = normalize(N + (furrow - 0.5) * 0.35 * side / max(length(side), 1e-3));
          trans = 0.0;
          gl_FragColor.a = 1.0;
        } else {
          vec4 t = texture2D(uAtlas, vUv);
          // Sharpened alpha: crisp, stable edges at every mip level.
          float a = (t.a - 0.45) / max(fwidth(t.a), 1e-4) + 0.5;
          #ifdef A2C
            // No discard: coverage alone drops the empty samples, which keeps
            // early depth testing available for the dense, overlapping cards.
            gl_FragColor.a = clamp(a, 0.0, 1.0);
          #else
            if (a < 0.5) discard;
          #endif
          albedo = vCol * (0.36 + 0.64 * t.r);
          // Per-leaf variation (atlas G): brightness, plus a few yellower and
          // a few bluer leaves in every cluster.
          float v = t.g;
          albedo *= 0.8 + 0.4 * v;
          albedo = mix(albedo, albedo * vec3(1.2, 1.08, 0.55), smoothstep(0.78, 1.0, v) * 0.6);
          albedo = mix(albedo, albedo * vec3(0.85, 0.98, 1.05), smoothstep(0.22, 0.0, v) * 0.5);
          // Sunlit tops lean lime / yellow-green.
          float top = smoothstep(0.35, 0.95, vN.y);
          albedo = mix(albedo, uLime * (0.6 + 0.4 * t.r), top * 0.12 * (1.0 - uNight));
          // Leaf relief from the normal map, in a screen-derivative tangent
          // frame. Skipped in the distance, where it is sub-pixel anyway.
          float near = 1.0 - smoothstep(60.0, 85.0, distance(cameraPosition, vWorld));
          vec3 dpx = dFdx(vWorld);
          vec3 dpy = dFdy(vWorld);
          vec2 dux = dFdx(vUv);
          vec2 duy = dFdy(vUv);
          vec3 Tn = dpx * duy.y - dpy * dux.y;
          vec3 Bn = dpy * dux.x - dpx * duy.x;
          float inv = inversesqrt(max(max(dot(Tn, Tn), dot(Bn, Bn)), 1e-12));
          if (near > 0.0) {
            vec3 nm = texture2D(uNormal, vUv).xyz * 2.0 - 1.0;
            N = normalize(N + (Tn * nm.x + Bn * nm.y) * inv * 0.55 * near);
          }
          edgeLight = t.b;
        }
        vec3 col = lightFoliage(albedo, N, vWorld, vLeaf.y, trans);
        // Crown silhouettes facing the sun glow yellow-green where light
        // comes through the outer leaves; leaf rims catch a little more.
        vec3 V = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - abs(dot(normalize(vN), V)), 2.0);
        float sunSide = max(dot(normalize(vN), uSunDir), 0.0);
        col += albedo * vec3(1.3, 1.25, 0.45) * uKeyI * (rim * sunSide * 0.55 + edgeLight * 0.12) * vLeaf.y * (1.0 - uNight);
        col = applyHaze(col, vWorld);
        #ifdef A2C
          gl_FragColor = vec4(col, gl_FragColor.a);
        #else
          gl_FragColor = vec4(col, 1.0);
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}

// ---------------------------------------------------------------------------
// Geometry builder: cards, strips and bark, all in one attribute layout.

class Builder {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  leaf: number[] = []
  rnd: number[] = []
  idx: number[] = []
  private seed = 7
  private r = 0
  private next() {
    this.seed = (this.seed * 16807) % 2147483647
    this.r = this.seed / 2147483647
  }

  private v(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, leaf: [number, number, number, number]) {
    this.pos.push(p.x, p.y, p.z)
    this.nor.push(n.x, n.y, n.z)
    this.uv.push(u, v)
    this.leaf.push(...leaf)
    this.rnd.push(this.r)
    return this.pos.length / 3 - 1
  }

  /** Quad from base point along `along` (length) and across `across` (width); normal from `nFrom`. */
  card(
    base: THREE.Vector3,
    along: THREE.Vector3,
    across: THREE.Vector3,
    nFrom: (p: THREE.Vector3) => THREE.Vector3,
    tile: number,
    ao: number,
    sway: (p: THREE.Vector3) => number,
    trans: number,
    centred = false,
  ) {
    const o = centred ? base.clone().addScaledVector(along, -0.5) : base
    const corners = [
      o.clone().addScaledVector(across, -0.5),
      o.clone().addScaledVector(across, 0.5),
      o.clone().add(along).addScaledVector(across, -0.5),
      o.clone().add(along).addScaledVector(across, 0.5),
    ]
    const uvs = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]
    this.next()
    const ids = corners.map((c, i) => this.v(c, nFrom(c), uvs[i][0], uvs[i][1], [tile, ao, sway(c), trans]))
    this.idx.push(ids[0], ids[1], ids[2], ids[1], ids[3], ids[2])
  }

  /** Curved strip through `pts`, `width` across at each point (tapered by `taper`). */
  strip(pts: THREE.Vector3[], across: THREE.Vector3, width: number, nFrom: (p: THREE.Vector3) => THREE.Vector3, tile: number, ao: number, sway: (p: THREE.Vector3) => number, trans: number, flipV = false) {
    const start = this.pos.length / 3
    this.next()
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1)
      const w = width * (1 - 0.55 * t)
      const a = p.clone().addScaledVector(across, -w / 2)
      const b = p.clone().addScaledVector(across, w / 2)
      const v = flipV ? 1 - t : t
      this.v(a, nFrom(p), 0, v, [tile, ao, sway(p), trans])
      this.v(b, nFrom(p), 1, v, [tile, ao, sway(p), trans])
    })
    for (let i = 0; i < pts.length - 1; i++) {
      const a = start + i * 2
      this.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }

  /** Straight tapered bark cylinder. */
  trunk(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, sides = 8) {
    this.limb([from, to], r0, r1, sides)
  }

  /** Tapered bark tube along a polyline (radius r0 → r1); uv = (around, metres along). */
  limb(pts: THREE.Vector3[], r0: number, r1: number, sides = 8, ao: [number, number] = [0.55, 1]) {
    const start = this.pos.length / 3
    let along = 0
    let ref = new THREE.Vector3(1, 0, 0)
    pts.forEach((p, k) => {
      const t = k / (pts.length - 1)
      if (k > 0) along += p.distanceTo(pts[k - 1])
      const dir = (k < pts.length - 1 ? pts[k + 1].clone().sub(p) : p.clone().sub(pts[k - 1])).normalize()
      if (Math.abs(dir.dot(ref)) > 0.95) ref = new THREE.Vector3(0, 0, 1)
      const side = new THREE.Vector3().crossVectors(dir, ref).normalize()
      const up = new THREE.Vector3().crossVectors(side, dir).normalize()
      ref = up
      const r = THREE.MathUtils.lerp(r0, r1, t)
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2
        const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
        this.v(p.clone().addScaledVector(n, r), n, i / sides, along, [-1, THREE.MathUtils.lerp(ao[0], ao[1], t), t * 0.3, 0])
      }
    })
    const ring = sides + 1
    for (let k = 0; k < pts.length - 1; k++)
      for (let i = 0; i < sides; i++) {
        const a = start + k * ring + i
        this.idx.push(a, a + 1, a + ring, a + 1, a + ring + 1, a + ring)
      }
  }

  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(this.leaf, 4))
    g.setAttribute('aRand', new THREE.Float32BufferAttribute(this.rnd, 1))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}

const UP = new THREE.Vector3(0, 1, 0)

/**
 * Leaf cluster: twig-spray cards (atlas tile 0, base at the twig) radiating
 * from a branch tip. Lighting normals blend the crown's outward direction
 * with the cluster's, so a crown shades as one mass with clumpy relief; AO
 * darkens cards deep inside and under the crown.
 */
function cluster(
  b: Builder,
  rand: () => number,
  c: THREE.Vector3,
  R: number,
  cards: number,
  size: number,
  crown: { c: THREE.Vector3; r: number; h: number },
  swayBase: number,
) {
  const nFrom = (p: THREE.Vector3) =>
    p.clone().sub(crown.c).normalize().multiplyScalar(0.65).add(p.clone().sub(c).normalize().multiplyScalar(0.35)).add(new THREE.Vector3(0, 0.2, 0)).normalize()
  for (let i = 0; i < cards; i++) {
    const dir = new THREE.Vector3(rand() * 2 - 1, rand() * 1.6 - 0.5, rand() * 2 - 1).normalize()
    const base = c.clone().addScaledVector(dir, R * (0.15 + 0.35 * rand()))
    const s = size * (0.75 + rand() * 0.5)
    const along = dir.clone().multiplyScalar(s)
    const across = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5)).normalize().multiplyScalar(s)
    const tip = base.clone().add(along)
    // Crevices: cards near the crown axis and low in the crown are dark.
    const radial = Math.min(1, Math.hypot(tip.x - crown.c.x, tip.z - crown.c.z) / crown.r)
    const height = THREE.MathUtils.clamp((tip.y - (crown.c.y - crown.h)) / (2 * crown.h), 0, 1)
    const facing = Math.max(0, dir.dot(c.clone().sub(crown.c).normalize()))
    const ao = 0.14 + 0.86 * Math.pow(THREE.MathUtils.clamp(0.2 + 0.5 * radial + 0.45 * height, 0, 1), 1.6) * (0.65 + 0.35 * facing)
    b.card(base, along, across, nFrom, 0, ao, (q) => swayBase * Math.max(0, q.y) * 0.1, 0.9)
  }
}

function broadleafGeometry(seed: number) {
  const rand = mulberry32(seed)
  const b = new Builder()
  // Trunk with a slight lean and bend.
  const lean = new THREE.Vector3(rand() - 0.5, 0, rand() - 0.5).multiplyScalar(0.6)
  const trunkPts = [0, 1.5, 3, 4.5, 5.8].map((y, k) => new THREE.Vector3(lean.x * (k / 4) ** 1.5, y - 0.5, lean.z * (k / 4) ** 1.5))
  b.limb(trunkPts, 0.36, 0.18, 9, [0.35, 0.7])
  const crown = { c: new THREE.Vector3(lean.x, 7.4, lean.z), r: 3.6, h: 2.6 }
  // Branches fan out and up from the upper trunk; clusters at the tips and
  // part-way along leave gaps so the crown reads as clumps, not a blob.
  const limbs = 7
  for (let k = 0; k < limbs; k++) {
    const a = (k / limbs) * Math.PI * 2 + rand() * 0.6
    const y0 = 3.6 + rand() * 1.8
    const start = trunkPts[2].clone().lerp(trunkPts[4], (y0 - 2.5) / 3.3)
    start.y = y0
    const reach = 2.3 + rand() * 1.3
    const rise = 2.0 + rand() * 2.4
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
    const pts = [0, 0.35, 0.7, 1].map((t) =>
      start.clone().addScaledVector(out, reach * t).add(new THREE.Vector3(0, rise * Math.sin(t * Math.PI * 0.6), 0)),
    )
    b.limb(pts, 0.15, 0.04, 6, [0.4, 0.8])
    cluster(b, rand, pts[3], 1.4, 26, 1.45, crown, 1)
    cluster(b, rand, pts[2].clone().add(new THREE.Vector3(0, 0.4, 0)), 1.1, 14, 1.25, crown, 0.8)
    cluster(b, rand, pts[1].clone().lerp(crown.c, 0.5).add(new THREE.Vector3(0, 0.8, 0)), 1.0, 8, 1.2, crown, 0.6)
  }
  // Crown top.
  cluster(b, rand, crown.c.clone().add(new THREE.Vector3(0, 1.6, 0)), 1.5, 30, 1.45, crown, 1)
  return b.build()
}

function shrubGeometry(seed: number) {
  const rand = mulberry32(seed)
  const b = new Builder()
  const crown = { c: new THREE.Vector3(0, 0.9, 0), r: 1.6, h: 1 }
  cluster(b, rand, new THREE.Vector3(0, 0.6, 0), 0.9, 16, 1.0, crown, 0.6)
  cluster(b, rand, new THREE.Vector3(0.9, 0.5, 0.4), 0.7, 10, 0.85, crown, 0.6)
  cluster(b, rand, new THREE.Vector3(-0.7, 0.45, -0.5), 0.7, 8, 0.85, crown, 0.6)
  return b.build()
}

function coniferGeometry(seed: number) {
  const rand = mulberry32(seed)
  const b = new Builder()
  const H = 13
  b.trunk(new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(0, H, 0), 0.32, 0.05, 8)
  // Layered, drooping skirts of narrow needle sprays, densest low down.
  const tiers = 13
  for (let k = 0; k < tiers; k++) {
    const t = k / tiers
    const y = 2.0 + t * (H - 2.4)
    const R = 3.4 * Math.pow(1 - t, 0.9) + 0.35
    const n = Math.max(5, Math.round(13 - t * 7))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k * 0.9 + rand() * 0.35
      const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
      const L = R * (0.85 + rand() * 0.3)
      const along = out.clone().multiplyScalar(L).add(new THREE.Vector3(0, -L * (0.35 + rand() * 0.2), 0))
      const across = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(L * 0.42)
      const nFrom = () => out.clone().multiplyScalar(0.7).add(UP).normalize()
      b.card(new THREE.Vector3(0, y, 0), along, across, nFrom, 2, 0.35 + 0.65 * Math.min(1, t + 0.25), (q) => Math.hypot(q.x, q.z) * 0.12, 0.45)
    }
  }
  return b.build()
}

function palmGeometry(seed: number, trunkH: number, frondL: number, fronds: number) {
  const rand = mulberry32(seed)
  const b = new Builder()
  const top = new THREE.Vector3(0.5, trunkH, 0.2)
  b.limb([0, 0.3, 0.55, 0.8, 1].map((t) => new THREE.Vector3(top.x * t * t, -0.5 + (trunkH + 0.5) * t, top.z * t * t)), 0.27, 0.16, 8)
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rand() * 0.3
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
    const lift = 0.55 + rand() * 0.5
    const L = frondL * (0.8 + rand() * 0.35)
    const pts: THREE.Vector3[] = []
    for (let k = 0; k <= 6; k++) {
      const t = k / 6
      pts.push(top.clone().addScaledVector(out, L * t).add(new THREE.Vector3(0, L * (lift * t - 0.95 * t * t), 0)))
    }
    const across = new THREE.Vector3(-out.z, 0, out.x)
    const nFrom = (p: THREE.Vector3) => p.clone().sub(top).setY(0).normalize().multiplyScalar(0.5).add(UP).normalize()
    b.strip(pts, across, frondL * 0.42, nFrom, 1, 0.85, (p) => p.distanceTo(top) * 0.09, 0.8)
  }
  return b.build()
}

function vineGeometry() {
  const b = new Builder()
  // A hanging card, pivot at the top, 1 m wide and 1 m long (scaled per instance).
  const pts = [0, 0.5, 1].map((t) => new THREE.Vector3(0, -t, 0))
  b.strip(pts, new THREE.Vector3(1, 0, 0), 1, () => new THREE.Vector3(0, 0.3, 1).normalize(), 3, 0.7, (p) => -p.y * 0.25, 0.6, true)
  return b.build()
}

// ---------------------------------------------------------------------------

export type ForestCounts = { broadleaf: number; shrubs: number; conifers: number; palms: number; ferns: number; vines: number }

/**
 * Builds the forest in slices: the generator yields between plant layers so the
 * caller can hand the main thread back (see VortexScene.build). The order and
 * the random sequence are fixed, so the result is the same however it is driven.
 */
export function* buildForest(
  u: SharedUniforms,
  counts: ForestCounts,
  opts: { a2c: boolean; textures: FoliageTextures },
  /** Camera flight samples; [0] is the hero pose. Foliage near the path is skipped. */
  path: THREE.Vector3[],
) {
  const group = new THREE.Group()
  const rand = mulberry32(20261214)
  const { atlas, normal } = opts.textures
  const mat = foliageMaterial(u, atlas, normal, opts.a2c)

  // ---- Terrain ----------------------------------------------------------
  const prof: THREE.Vector2[] = [new THREE.Vector2(WORLD.basinR + 5.2, 0.6 - 0.4), new THREE.Vector2(WORLD.basinR + 5.2, 0.6)]
  let prevY = 0.6
  for (const t of TERRACES) {
    prof.push(new THREE.Vector2(t.inner - 0.35, prevY))
    prof.push(new THREE.Vector2(t.inner, t.y))
    prof.push(new THREE.Vector2(t.outer, t.y + 0.1))
    prevY = t.y
  }
  prof.push(new THREE.Vector2(WALL_FOOT.r, WALL_FOOT.y))
  prof.push(new THREE.Vector2(WORLD.domeR - 4, (WALL_FOOT.y + roofHeight(WORLD.domeR)) / 2))
  prof.push(new THREE.Vector2(WORLD.domeR + 3, roofHeight(WORLD.domeR) + 1))
  const terrainGeo = new THREE.LatheGeometry(prof.reverse(), 220)
  const terrainMat = new THREE.ShaderMaterial({
    uniforms: { ...u },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vN;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      ${FOLIAGE_LIGHT}
      varying vec3 vWorld;
      varying vec3 vN;
      void main(){
        vec3 N = normalize(vN);
        // Forest floor on the terrace tops; living green walls on the risers
        // and the perimeter.
        float n1 = snoise(vWorld * 0.35) * 0.5 + 0.5;
        float n2 = snoise(vWorld * 1.7) * 0.5 + 0.5;
        float wall = 1.0 - smoothstep(0.55, 0.8, N.y);
        vec3 floorCol = mix(vec3(0.016, 0.06, 0.022), vec3(0.04, 0.11, 0.035), n1);
        vec3 wallCol = mix(vec3(0.025, 0.09, 0.03), vec3(0.08, 0.2, 0.05), n1 * 0.7 + n2 * 0.3);
        wallCol *= 0.7 + 0.5 * smoothstep(0.45, 0.8, n2);
        vec3 albedo = mix(floorCol, wallCol, wall);
        vec3 col = lightFoliage(albedo, N, vWorld, mix(0.6, 0.9, wall), 0.3);
        col = applyHaze(col, vWorld);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  group.add(new THREE.Mesh(terrainGeo, terrainMat))

  // Amber walkway lamps along each terrace edge (glow at night).
  const lamps: THREE.Vector3[] = []
  for (const t of TERRACES) {
    const r = t.inner + 1.2
    const n = Math.floor((Math.PI * 2 * r) / 9)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.05
      lamps.push(new THREE.Vector3(Math.cos(a) * r, t.y + 0.5, Math.sin(a) * r))
    }
  }
  const lampGeo = new THREE.SphereGeometry(0.16, 8, 6)
  const lampMat = new THREE.MeshStandardMaterial({ color: '#3a2a14', emissive: new THREE.Color('#ffb45a'), emissiveIntensity: 0.2 })
  const lampMesh = new THREE.InstancedMesh(lampGeo, lampMat, lamps.length)
  const m = new THREE.Matrix4()
  lamps.forEach((p, i) => lampMesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)))
  group.add(lampMesh)
  yield

  // ---- Placement ----------------------------------------------------------
  const hero = path[0] ?? new THREE.Vector3(0, 24, 83)
  const fwd = new THREE.Vector3(-hero.x, 0, -hero.z).normalize()
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x)

  /**
   * The hero view looks out over the canopy (as in the reference photo): in
   * the central cone in front of the hero camera, plants must stay below the
   * sightline down to the basin. The sides stay dense and frame the shot.
   */
  const heroBlocks = (p: THREE.Vector3, top: number) => {
    const vx = p.x - hero.x
    const vz = p.z - hero.z
    const d = Math.hypot(vx, vz)
    if (d > 80) return false
    if (d < 6) return true
    // Close to the camera nothing rises past the lower half of the frame.
    if (d < 32 && top > hero.y - 5 - d * 0.12) return true
    const ang = Math.acos(THREE.MathUtils.clamp((vx * fwd.x + vz * fwd.z) / d, -1, 1))
    // Keep sightlines open to the building and the bridge behind the trees.
    for (const w of SIGHTLINES) {
      const tx = w.target.x - hero.x
      const tz = w.target.z - hero.z
      const D = Math.hypot(tx, tz)
      const dev = Math.acos(THREE.MathUtils.clamp((vx * tx + vz * tz) / (d * D), -1, 1))
      if (d < D && dev < THREE.MathUtils.degToRad(w.halfAngle)) {
        if (top > hero.y + (w.target.y - hero.y) * (d / D) - 1) return true
      }
    }
    if (ang > THREE.MathUtils.degToRad(36)) return false
    const slope = ang < THREE.MathUtils.degToRad(13) ? 0.24 : 0.12
    return top > hero.y - 3 - d * slope
  }

  /** Keeps the canopy under the viaduct below the deck so the train stays visible. */
  const viaductBlocks = (p: THREE.Vector3, top: number, radius: number) => {
    const { a, b } = VIADUCT_LINE
    const abx = b.x - a.x
    const abz = b.z - a.z
    const t = THREE.MathUtils.clamp(((p.x - a.x) * abx + (p.z - a.z) * abz) / (abx * abx + abz * abz), 0, 1)
    const d = Math.hypot(a.x + abx * t - p.x, a.z + abz * t - p.z)
    return d < radius + 5 && top > a.y - 3
  }

  /** True if a plant of this footprint and height would sit in the camera's way. */
  const blocks = (x: number, z: number, y: number, radius: number, height: number) =>
    path.some((c) => c.y < y + height + 2.5 && (c.x - x) ** 2 + (c.z - z) ** 2 < (radius + 3.5) ** 2)

  const area = TERRACES.map((t) => t.outer * t.outer - t.inner * t.inner)
  const totalArea = area.reduce((s, v) => s + v, 0)
  const scatter = (n: number, radius: number, height: number, rMin = 0) => {
    const out: THREE.Vector3[] = []
    TERRACES.forEach((t, i) => {
      if (t.outer < rMin) return
      const k = Math.round((n * area[i]) / totalArea)
      for (let j = 0; j < k; j++) {
        const r = Math.sqrt(THREE.MathUtils.lerp(Math.max(t.inner + 0.6, rMin) ** 2, (t.outer + 0.3) ** 2, rand()))
        const a = rand() * Math.PI * 2
        const x = Math.cos(a) * r
        const z = Math.sin(a) * r
        if (blocks(x, z, t.y, radius, height)) continue
        out.push(new THREE.Vector3(x, t.y, z))
      }
    })
    return out
  }
  /** Foreground plants framing the hero view: offsets in the hero camera's frame. */
  const foreground = (n: number, d: [number, number], side: [number, number], radius: number, height: number) => {
    const out: THREE.Vector3[] = []
    for (let i = 0; i < n * 4 && out.length < n; i++) {
      const p = hero
        .clone()
        .addScaledVector(fwd, THREE.MathUtils.lerp(d[0], d[1], rand()))
        .addScaledVector(right, THREE.MathUtils.lerp(side[0], side[1], rand()))
      const r = Math.hypot(p.x, p.z)
      p.y = groundY(r)
      if (blocks(p.x, p.z, p.y, radius, height)) continue
      out.push(p)
    }
    return out
  }

  // Greens, per instance: sunlit lime, mid greens, deep / shadowed emerald, blue-green firs.
  const sunlit = ['#a7c957', '#8db33a'].map((c) => new THREE.Color(c))
  const mids = ['#4f8a3c', '#3e7b35', '#447f3a'].map((c) => new THREE.Color(c))
  const deeps = ['#1f4d2b', '#163a22', '#244f2c', '#2f5d4a'].map((c) => new THREE.Color(c))
  const firs = ['#2f5d4a', '#29524a', '#3a6a52'].map((c) => new THREE.Color(c))
  const pick = (arr: THREE.Color[]) => arr[Math.floor(rand() * arr.length)].clone()
  const greenMix = () => {
    const x = rand()
    const c = x < 0.08 ? pick(sunlit) : x < 0.42 ? pick(mids) : pick(deeps)
    return c.offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.04)
  }

  const meshes: { mesh: THREE.InstancedMesh; total: number; min: number }[] = []
  const geos: THREE.BufferGeometry[] = []
  const q = new THREE.Quaternion()
  const sc = new THREE.Vector3()
  const plant = (
    geo: THREE.BufferGeometry,
    height: number,
    spots: THREE.Vector3[],
    scale: [number, number],
    colour: () => THREE.Color,
    min = 0.5,
    lean = 0,
    framing: THREE.Vector3[] = [],
    giants = false,
  ) => {
    geos.push(geo)
    const scales = new Map<THREE.Vector3, number>()
    spots = spots.filter((p) => {
      let s = THREE.MathUtils.lerp(scale[0], scale[1], rand())
      // Emergent giants along the sides of the hero frame, rising toward the roof.
      if (giants && rand() < 0.45 && !heroBlocks(p, p.y)) {
        const vx = p.x - hero.x
        const vz = p.z - hero.z
        const ang = Math.acos(THREE.MathUtils.clamp((vx * fwd.x + vz * fwd.z) / Math.hypot(vx, vz), -1, 1))
        if (ang > THREE.MathUtils.degToRad(20)) s *= 1.45
      }
      scales.set(p, s)
      return !heroBlocks(p, p.y + height * s) && !viaductBlocks(p, p.y + height * s, 4 * s) && !blocks(p.x, p.z, p.y, 3 * s, height * s)
    })
    for (const p of framing) scales.set(p, THREE.MathUtils.lerp(scale[0], scale[1], rand()))
    spots.push(...framing)
    // Near-to-far from the hero camera: the GPU's early depth test then
    // rejects most hidden leaves in the opening view. Thinning (a prefix of
    // InstancedMesh.count) drops the farthest, haziest plants first.
    spots.sort((p, q) => p.distanceToSquared(hero) - q.distanceToSquared(hero))
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, spots.length))
    mesh.count = spots.length
    spots.forEach((p, i) => {
      const s = scales.get(p) ?? 1
      q.setFromEuler(new THREE.Euler((rand() - 0.5) * lean, rand() * Math.PI * 2, (rand() - 0.5) * lean))
      sc.set(s * (0.9 + rand() * 0.2), s * (0.85 + rand() * 0.3), s * (0.9 + rand() * 0.2))
      mesh.setMatrixAt(i, m.compose(p, q, sc))
      mesh.setColorAt(i, colour())
    })
    if (!spots.length) mesh.setColorAt(0, new THREE.Color())
    mesh.instanceMatrix.needsUpdate = true
    mesh.frustumCulled = false
    group.add(mesh)
    meshes.push({ mesh, total: spots.length, min })
    return mesh
  }

  // Broadleaf canopy trees: the bulk of the forest.
  const broadleafSpots = scatter(counts.broadleaf, 6, 20)
  // Big, emergent canopy trees: at this scale the valley walls rise around
  // the falls as in the reference, while the hero sightline stays open.
  plant(broadleafGeometry(1), 10.5, broadleafSpots.filter((_, i) => i % 2 === 0), [1.2, 2.5], greenMix, 0.6, 0, [], true)
  yield
  plant(broadleafGeometry(2), 10.5, broadleafSpots.filter((_, i) => i % 2 === 1), [1.0, 2.1], greenMix, 0.6, 0, [], true)
  yield
  // Dense shrub layer so no bare ground shows between the trees.
  plant(shrubGeometry(3), 2, scatter(counts.shrubs, 1.6, 2), [0.8, 1.9], greenMix, 0.35)
  yield
  // Conifers, plus the tall firs at the lower right of the hero frame.
  plant(
    coniferGeometry(4),
    13,
    scatter(counts.conifers, 3.6, 14, 40),
    [1.1, 1.9],
    () => pick(firs).offsetHSL(0, 0, (rand() - 0.5) * 0.05),
    0.7,
    0,
    foreground(4, [15, 27], [9, 16], 3.6, 15),
  )
  yield
  // Palms (lower-left foreground of the hero frame, and scattered) and tree ferns.
  plant(
    palmGeometry(5, 7.5, 4.6, 16),
    9,
    scatter(counts.palms, 4, 9),
    [0.85, 1.3],
    () => pick([...mids, ...deeps]).offsetHSL(0, 0, (rand() - 0.5) * 0.05),
    0.6,
    0.25,
    foreground(4, [12, 22], [-19, -12], 4, 9),
  )
  yield
  plant(palmGeometry(6, 2.6, 2.8, 13), 3.5, scatter(counts.ferns, 2.5, 4), [0.8, 1.25], () => pick(deeps), 0.4, 0.2)
  yield

  // Hanging vines over the terrace edges and down the perimeter wall.
  const vineSpots: THREE.Vector3[] = []
  const vineScale: number[] = []
  TERRACES.forEach((t, i) => {
    if (i === 0) return
    const n = Math.round(((Math.PI * 2 * t.inner) / 3.2) * (counts.vines / 700))
    for (let k = 0; k < n; k++) {
      const a = rand() * Math.PI * 2
      const r = t.inner + 0.05
      vineSpots.push(new THREE.Vector3(Math.cos(a) * r, t.y + 0.2, Math.sin(a) * r))
      vineScale.push(t.y - TERRACES[i - 1].y + 0.6)
    }
  })
  const wallN = Math.round(counts.vines * 0.6)
  for (let k = 0; k < wallN; k++) {
    const a = rand() * Math.PI * 2
    const r = WORLD.domeR - 2.5
    vineSpots.push(new THREE.Vector3(Math.cos(a) * r, roofHeight(WORLD.domeR) - 2 - rand() * 4, Math.sin(a) * r))
    vineScale.push(6 + rand() * 12)
  }
  const vineGeo = vineGeometry()
  geos.push(vineGeo)
  const vines = new THREE.InstancedMesh(vineGeo, mat, vineSpots.length)
  vineSpots.forEach((p, i) => {
    // Face the vine card toward the valley centre.
    const yaw = Math.atan2(-p.x, -p.z)
    q.setFromEuler(new THREE.Euler(0, yaw, 0))
    sc.set(1.2 + rand() * 1.2, vineScale[i] * (0.7 + rand() * 0.5), 1)
    vines.setMatrixAt(i, m.compose(p, q, sc))
    vines.setColorAt(i, pick(rand() < 0.5 ? mids : deeps))
  })
  vines.frustumCulled = false
  group.add(vines)
  meshes.push({ mesh: vines, total: vineSpots.length, min: 0.5 })

  return {
    group,
    /** Thin the foliage (adaptive quality): instances are in random order. */
    setDensity(f: number) {
      for (const { mesh, total, min } of meshes) mesh.count = Math.floor(total * Math.max(f, min, 0.75))
    },
    update(night: number) {
      lampMat.emissiveIntensity = THREE.MathUtils.lerp(0.25, 3.2, night)
    },
    instances() {
      return meshes.reduce((s, x) => s + x.mesh.count, 0)
    },
    dispose() {
      terrainGeo.dispose()
      terrainMat.dispose()
      lampGeo.dispose()
      lampMat.dispose()
      lampMesh.dispose()
      geos.forEach((g) => g.dispose())
      meshes.forEach(({ mesh }) => mesh.dispose())
      mat.dispose()
      atlas.dispose()
      normal.dispose()
    },
  }
}

export type Forest = ReturnType<typeof buildForest> extends Generator<unknown, infer R> ? R : never

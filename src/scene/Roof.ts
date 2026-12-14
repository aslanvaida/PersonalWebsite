import * as THREE from 'three'
import { GLSL_COMMON, WORLD, type SharedUniforms } from './shared'

const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Height of the glass roof at radius r: a near-vertical throat at the oculus
 * that flares like a trumpet bell into a broad, shallow dome, which falls
 * again toward the perimeter where it meets the forest wall.
 */
export function roofHeight(r: number) {
  const s = Math.max(0, r - WORLD.oculusR)
  return (
    WORLD.oculusY +
    2.0 * (1 - Math.exp(-s / 0.7)) +
    14 * (1 - Math.exp(-s / 9)) -
    9 * Math.pow(smooth(62, WORLD.domeR, r), 1.6)
  )
}

/** Diamonds around the roof; cells stay square in (angle × ∫ds/r) space. */
const CELLS = 44

/**
 * The glass gridshell: one lathe mesh whose shader draws the steel lattice
 * (two crossing spirals plus rings, anti-aliased with fwidth) over bright,
 * high-key glazing, plus the dark oculus rim band. 2 draw calls.
 */
export function createRoof(u: SharedUniforms, envMap: THREE.Texture, quality: { segments: number; rings: number }) {
  const group = new THREE.Group()

  // ---- Profile, sampled denser near the throat where the roof curves hardest.
  const prof: { r: number; y: number }[] = []
  const n = quality.rings
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const r = WORLD.oculusR + (WORLD.domeR + 2 - WORLD.oculusR) * Math.pow(t, 2.1)
    prof.push({ r, y: roofHeight(r) })
  }
  // Conformal "w" coordinate along the profile: ∫ ds / r, scaled so that a
  // cell is as tall as it is wide.
  const w: number[] = [0]
  for (let i = 1; i <= n; i++) {
    const a = prof[i - 1]
    const b = prof[i]
    const ds = Math.hypot(b.r - a.r, b.y - a.y)
    w.push(w[i - 1] + (ds / ((a.r + b.r) / 2)) * (CELLS / (Math.PI * 2)))
  }

  const segs = quality.segments
  const pos = new Float32Array((n + 1) * (segs + 1) * 3)
  const nor = new Float32Array((n + 1) * (segs + 1) * 3)
  const grid = new Float32Array((n + 1) * (segs + 1) * 2)
  for (let i = 0; i <= n; i++) {
    const { r, y } = prof[i]
    // Profile tangent → normal pointing down/inward (toward the viewer below).
    const a = prof[Math.max(0, i - 1)]
    const b = prof[Math.min(n, i + 1)]
    const tr = b.r - a.r
    const ty = b.y - a.y
    const len = Math.hypot(tr, ty) || 1
    const nr = ty / len
    const ny = -tr / len
    for (let j = 0; j <= segs; j++) {
      const k = i * (segs + 1) + j
      const ang = (j / segs) * Math.PI * 2
      const c = Math.cos(ang)
      const s = Math.sin(ang)
      pos.set([c * r, y, s * r], k * 3)
      nor.set([c * nr, ny, s * nr], k * 3)
      grid.set([j / segs, w[i]], k * 2)
    }
  }
  const index: number[] = []
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * (segs + 1) + j
      const b = a + 1
      const c = a + segs + 1
      const d = c + 1
      index.push(a, c, b, b, c, d)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  geo.setAttribute('aGrid', new THREE.BufferAttribute(grid, 2))
  geo.setIndex(index)

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...u, uCells: { value: CELLS } },
    vertexShader: /* glsl */ `
      attribute vec2 aGrid;
      varying vec2 vGrid;
      varying vec3 vWorld;
      varying vec3 vN;
      void main(){
        vGrid = aGrid;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform float uCells;
      varying vec2 vGrid;
      varying vec3 vWorld;
      varying vec3 vN;

      // Box-filtered line coverage ("pristine grid"): the line is never drawn
      // thinner than one pixel; below that its intensity falls off instead,
      // so the lattice stays crisp and doesn't crawl while the camera moves.
      float lineMask(float x, float halfWidth){
        float w = max(length(vec2(dFdx(x), dFdy(x))), 1e-5);
        float hwDraw = max(halfWidth, w * 0.5);
        float d = abs(fract(x + 0.5) - 0.5);
        float cov = clamp((min(d + w * 0.5, hwDraw) - max(d - w * 0.5, -hwDraw)) / w, 0.0, 1.0);
        return cov * (halfWidth / hwDraw);
      }

      void main(){
        float r = length(vWorld.xz);
        vec2 g = vec2(vGrid.x * uCells, vGrid.y);
        float a = g.x + g.y;
        float b = g.x - g.y;

        // Steel members: two crossing spirals and the rings through their
        // nodes. Width is a fraction of the cell, so members thicken toward
        // the wide outer cells as on the real gridshell.
        float hw = 0.042;
        float la = lineMask(a, hw);
        float lb = lineMask(b, hw);
        float lr = lineMask(g.y, hw * 0.8);
        float members = max(max(la, lb), lr);
        // Thin shadowed edge so white members read against white glass.
        float edge = max(max(lineMask(a, hw * 2.6), lineMask(b, hw * 2.6)), lineMask(g.y, hw * 2.2)) - members;
        // Once cells shrink to a few pixels, fade to their average instead of shimmering.
        float cellPx = 1.0 / max(fwidth(a), 1e-4);
        float detail = smoothstep(2.0, 6.0, cellPx);
        members = mix(0.2, members, detail);
        edge = mix(0.16, edge, detail);

        // Glazing: blue-grey down in the funnel, near-white toward the edges,
        // with per-pane variation and a few panes catching a reflection.
        vec2 cell = floor(vec2(a, b));
        float h = hash12(cell);
        vec2 f = fract(vec2(a, b));
        float outer = smoothstep(10.0, 80.0, r);
        // Glazing: light sky blue, bluer and greyer down in the funnel,
        // near-white toward the outer edges; per-pane variation and a few
        // panes catching a reflection.
        vec3 glass = mix(vec3(0.16, 0.36, 0.42), vec3(0.48, 0.74, 0.88), outer);
        glass *= 1.0 + (h - 0.5) * 0.1;
        float refl = step(0.84, h) * smoothstep(0.15, 0.95, f.x * 0.6 + f.y * 0.4);
        glass += refl * vec3(0.12, 0.13, 0.13) * (0.4 + outer);
        vec3 V = normalize(cameraPosition - vWorld);
        float glare = pow(max(dot(-V, uSunDir), 0.0), 10.0);
        glass += glare * vec3(0.35, 0.33, 0.28);

        // White steel, lit from above and by the bright sky between members.
        vec3 steel = vec3(0.957, 0.965, 0.961) * mix(0.95, 1.25, outer);
        vec3 shade = vec3(0.05, 0.12, 0.12);
        vec3 day = mix(glass, shade, clamp(edge, 0.0, 1.0) * 0.85);
        day = mix(day, steel, members);

        // Night: dark glazing, faint members catching the light-show.
        vec3 sc = showColor(vWorld.y + r * 0.2);
        vec3 nightGlass = vec3(0.012, 0.03, 0.045) + sc * 0.02;
        vec3 nightSteel = mix(vec3(0.10, 0.16, 0.20), sc * 0.7, 0.35 + 0.4 * (1.0 - outer));
        vec3 night = mix(nightGlass, nightSteel, members);

        vec3 col = mix(day, night, uNight);
        // The roof is lit from behind by the sky: much less haze than the forest.
        float d = length(vWorld - cameraPosition);
        col = mix(col, uFogColor, (1.0 - exp(-pow(uFogDensity * d * 0.45, 2.0))));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const roof = new THREE.Mesh(geo, mat)
  roof.frustumCulled = false
  group.add(roof)

  // ---- Oculus rim: a crisp dark band where the water leaves the roof.
  const bandGeo = new THREE.CylinderGeometry(WORLD.oculusR + 0.25, WORLD.oculusR + 0.25, 2.4, 128, 1, true)
  bandGeo.translate(0, WORLD.oculusY - 0.6, 0)
  const lipGeo = new THREE.TorusGeometry(WORLD.oculusR + 0.25, 0.32, 12, 128)
  lipGeo.rotateX(Math.PI / 2)
  lipGeo.translate(0, WORLD.oculusY - 1.8, 0)
  const bandMat = new THREE.MeshStandardMaterial({
    color: '#3a4649',
    metalness: 0.7,
    roughness: 0.35,
    envMap,
    envMapIntensity: 0.9,
    side: THREE.DoubleSide,
  })
  const band = new THREE.Mesh(bandGeo, bandMat)
  const lip = new THREE.Mesh(lipGeo, bandMat)
  group.add(band, lip)

  return {
    group,
    update(night: number) {
      bandMat.envMapIntensity = THREE.MathUtils.lerp(0.9, 0.25, night)
    },
    dispose() {
      geo.dispose()
      mat.dispose()
      bandGeo.dispose()
      lipGeo.dispose()
      bandMat.dispose()
    },
  }
}

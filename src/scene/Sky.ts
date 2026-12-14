import * as THREE from 'three'
import { GLSL_COMMON, type SharedUniforms } from './shared'

/** Day / night palette used by the sky, fog and lights. */
export const PALETTE = {
  /** Interior haze: pale blue-green air. */
  dayHaze: new THREE.Color('#cfe3da'),
  dayHorizon: new THREE.Color('#e4f1f2'),
  dayZenith: new THREE.Color('#f4fafc'),
  nightHaze: new THREE.Color('#06202b'),
  nightHorizon: new THREE.Color('#06202b'),
  nightZenith: new THREE.Color('#020810'),
}

/**
 * Procedural environment map (no texture fetches): an overcast sky gradient
 * with a bright oculus spot, prefiltered with PMREM so glass and metal pick
 * up soft architectural highlights.
 */
export function createEnvironment(renderer: THREE.WebGLRenderer) {
  const w = 256
  const h = 128
  const data = new Uint8Array(w * h * 4)
  // High-key overcast through glass above, green bounce from the forest below.
  const top = new THREE.Color('#ffffff')
  const mid = new THREE.Color('#d4e8e6')
  const ground = new THREE.Color('#4d7a45')
  const c = new THREE.Color()
  for (let y = 0; y < h; y++) {
    const v = 1 - y / (h - 1) // 1 = up
    for (let x = 0; x < w; x++) {
      if (v > 0.5) c.copy(mid).lerp(top, Math.pow((v - 0.5) * 2, 0.7))
      else c.copy(ground).lerp(mid, Math.pow(v * 2, 2.2))
      // Oculus hotspot straight up and a soft band of glazing light.
      const spot = Math.pow(Math.max(0, (v - 0.86) / 0.14), 3)
      const band = Math.exp(-Math.pow((v - 0.68) * 14, 2)) * (0.5 + 0.5 * Math.sin((x / w) * Math.PI * 24))
      c.r = Math.min(1, c.r + spot * 0.6 + band * 0.12)
      c.g = Math.min(1, c.g + spot * 0.6 + band * 0.12)
      c.b = Math.min(1, c.b + spot * 0.6 + band * 0.12)
      const i = (y * w + x) * 4
      data[i] = c.r * 255
      data[i + 1] = c.g * 255
      data[i + 2] = c.b * 255
      data[i + 3] = 255
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromEquirectangular(tex)
  tex.dispose()
  pmrem.dispose()
  return target
}

/** Gradient sky sphere with oculus glow; one draw call, no fog. */
export function createSky(u: SharedUniforms) {
  const geo = new THREE.SphereGeometry(420, 32, 16)
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      ...u,
      uDayH: { value: PALETTE.dayHorizon },
      uDayZ: { value: PALETTE.dayZenith },
      uNightH: { value: PALETTE.nightHorizon },
      uNightZ: { value: PALETTE.nightZenith },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform vec3 uDayH; uniform vec3 uDayZ; uniform vec3 uNightH; uniform vec3 uNightZ;
      varying vec3 vDir;
      void main(){
        float up = clamp(vDir.y, -1.0, 1.0);
        float t = smoothstep(-0.1, 0.9, up);
        vec3 day = mix(uDayH, uDayZ, t);
        vec3 night = mix(uNightH, uNightZ, t);
        // Sky glow pouring in through the oculus.
        float glow = pow(max(up, 0.0), 22.0);
        day += vec3(1.0, 0.99, 0.95) * glow * 1.6;
        night += mix(vec3(0.25, 0.32, 0.75), showColor(30.0), 0.35) * glow * 0.9;
        // Faint stars at night.
        vec2 sp = floor(vDir.xz / max(vDir.y, 0.05) * 90.0);
        float star = step(0.9965, hash12(sp)) * smoothstep(0.15, 0.5, up);
        night += star * 0.55;
        vec3 col = mix(day, night, uNight);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  // Drawn after the opaque scene at the far plane, so the depth test skips
  // every pixel the roof and forest already cover (the sky only shows
  // through the oculus).
  mesh.renderOrder = 1
  return mesh
}

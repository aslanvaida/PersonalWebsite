import * as THREE from 'three'
import { GLSL_COMMON, MAX_SPLASH, WORLD, type SharedUniforms } from './shared'
import { SHEET_RADIUS_GLSL } from './Waterfall'

/**
 * GPU particle system: every particle's motion is an analytic function of
 * time and a per-particle seed, evaluated in the vertex shader. No CPU
 * updates and no buffer uploads after creation.
 *
 * Types: 0 falling droplets/streaks, 1 impact spray, 2 mist, 3 click splash.
 */
export function createParticles(u: SharedUniforms, count: number) {
  // Fewer, larger mist sprites; most of the budget goes to droplets.
  const mix = [0.7, 0.225, 0.025, 0.05]
  const seeds = new Float32Array(count * 4)
  const types = new Float32Array(count)
  const positions = new Float32Array(count * 3) // unused; required by Points
  let k = 0
  for (let t = 0; t < 4; t++) {
    const n = t === 3 ? count - k : Math.round(count * mix[t])
    for (let i = 0; i < n && k < count; i++, k++) types[k] = t
  }
  // Shuffle so any prefix keeps the same mix: the adaptive quality scaler
  // lowers the particle count with setDrawRange.
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = types[i]
    types[i] = types[j]
    types[j] = tmp
  }
  for (let i = 0; i < count * 4; i++) seeds[i] = Math.random()
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4))
  geo.setAttribute('aType', new THREE.BufferAttribute(types, 1))
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 20, 0), 60)

  const mat = new THREE.ShaderMaterial({
    // More particles = more overdraw; keep total brightness roughly constant across tiers.
    uniforms: { ...u, uAlphaScale: { value: THREE.MathUtils.clamp(Math.sqrt(30_000 / count), 0.5, 1.15) } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      ${GLSL_COMMON}
      ${SHEET_RADIUS_GLSL}
      uniform float uViewportH;
      uniform float uPixelRatio;
      uniform float uAlphaScale;
      attribute vec4 aSeed;
      attribute float aType;
      varying float vAlpha;
      varying float vStretch;
      varying vec3 vColor;
      const float H = ${WORLD.fallTop.toFixed(1)};
      const float G = 9.8;
      void main(){
        vec3 p;
        float size;
        float alpha;
        float stretch = 1.0;
        float ang = aSeed.x * 6.28318;
        vec3 dayCol = vec3(0.93, 0.98, 1.0);

        if (aType < 0.5) {
          // Droplets and streaks riding the falling sheet.
          float f = fract(aSeed.z + uTime * (0.15 + 0.07 * aSeed.w));
          float y = H - H * pow(f, 1.4);
          // Droplets peel off the sides as they fall.
          float r = sheetR(y) + (aSeed.y - 0.35) * (0.3 + 2.2 * f * f);
          ang += (aSeed.w - 0.5) * 0.15 * f;
          p = vec3(cos(ang) * r, y, sin(ang) * r);
          size = 0.06 + 0.06 * aSeed.y;
          // Streak length tracks fall speed (about one frame of travel), so
          // fast droplets blur instead of strobing between frames.
          stretch = 3.0 + 7.0 * f;
          alpha = 0.3 * smoothstep(0.0, 0.06, f) * smoothstep(1.0, 0.9, f);
        } else if (aType < 1.5) {
          // Spray thrown out where the column hits the basin.
          float life = fract(aSeed.z + uTime * (0.5 + 0.35 * aSeed.w));
          float tt = life * 1.3;
          float sp = 1.5 + 5.5 * aSeed.y * aSeed.y;
          float up = 1.5 + 6.0 * aSeed.w;
          vec3 dir = vec3(cos(ang), 0.0, sin(ang));
          p = dir * (4.6 + sp * tt) + vec3(0.0, 0.2 + up * tt - 0.5 * G * tt * tt, 0.0);
          // Grow and fade in at respawn, fade out before landing, so the
          // wrap-around of the stateless lifetime is invisible.
          float born = smoothstep(0.0, 0.12, life);
          size = (0.06 + 0.09 * aSeed.y) * (0.4 + 0.6 * born);
          stretch = 1.4;
          alpha = 0.45 * born * (1.0 - life) * smoothstep(0.0, 0.25, p.y);
        } else if (aType < 2.5) {
          // Billowing mist cloud that hides the impact: wider than the
          // column, densest low down, drifting sideways over the basin.
          float life = fract(aSeed.z + uTime * 0.045 * (0.5 + aSeed.w));
          float spread = aSeed.y * aSeed.y;
          float r = 3.5 + 8.0 * spread + life * 3.0;
          float a2 = ang + uTime * 0.05 * (0.3 + aSeed.w);
          float rise = life * (3.0 + 9.0 * aSeed.w * aSeed.w);
          p = vec3(cos(a2) * r + life * 2.5, 0.4 + rise, sin(a2) * r);
          size = 3.2 + 4.2 * aSeed.w + life * 2.0;
          alpha = 0.042 * sin(life * 3.14159) * (1.0 - 0.6 * spread);
          dayCol = vec3(1.0);
        } else {
          // Click / tap splash bursts.
          int slot = int(mod(floor(aSeed.z * 997.0), ${MAX_SPLASH.toFixed(1)}));
          vec4 s = uSplash[slot];
          float age = uTime - s.w;
          float live = step(0.0, age) * step(age, 1.7);
          vec3 dir = normalize(vec3(cos(ang), 0.5 + 1.6 * aSeed.y, sin(ang)));
          float sp = 3.5 + 7.5 * aSeed.w;
          p = s.xyz + dir * sp * age + vec3(0.0, -0.5 * G * age * age, 0.0);
          size = (0.08 + 0.12 * aSeed.y) * live;
          stretch = 1.3;
          alpha = 0.9 * (1.0 - age / 1.7) * live * step(-0.3, p.y);
        }

        float isMist = step(1.5, aType) * step(aType, 2.5);
        p += pointerPush(p, mix(2.6, 4.5, isMist), mix(1.8, 3.0, isMist));

        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float px = size * uViewportH * projectionMatrix[1][1] * 0.5 / max(-mv.z, 0.1);
        float isDrop = step(aType, 0.5);
        float maxPx = mix(mix(16.0, 40.0, isDrop), 110.0, isMist) * uPixelRatio;
        gl_PointSize = clamp(px * stretch, 0.0, maxPx);
        // Sub-pixel points fade instead of shimmering.
        alpha *= clamp(px * stretch, 0.0, 1.0);
        vStretch = stretch;
        vAlpha = alpha * mix(uAlphaScale, 1.0, step(2.5, aType));
        vec3 night = showColor(p.y + aSeed.x * 6.0) * mix(0.95, 0.6, isMist);
        vColor = mix(dayCol * 0.98, night, uNight);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vStretch;
      varying vec3 vColor;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        c.x *= vStretch;
        float m = smoothstep(0.5, 0.0, length(c));
        float a = vAlpha * m;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vColor, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })

  const points = new THREE.Points(geo, mat)
  points.renderOrder = 6
  return {
    object: points,
    /** Draw only the first fraction of the particles (adaptive quality). */
    setFraction(f: number) {
      geo.setDrawRange(0, Math.max(1, Math.floor(count * f)))
    },
    dispose() {
      geo.dispose()
      mat.dispose()
    },
  }
}

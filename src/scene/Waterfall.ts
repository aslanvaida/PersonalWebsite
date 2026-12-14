import * as THREE from 'three'
import { GLSL_COMMON, WORLD, type SharedUniforms } from './shared'
import { createStreakTexture } from './textures'

/**
 * Radius of the falling column at height y: flared where it leaves the
 * oculus, slightly narrower mid-fall, spreading into the mist at the bottom.
 */
export const SHEET_RADIUS_GLSL = /* glsl */ `
float sheetR(float y){
  float top = smoothstep(33.0, ${WORLD.fallTop.toFixed(1)}, y);
  float mid = 1.0 - abs(clamp((y - 26.0) / 14.0, -1.0, 1.0));
  float low = smoothstep(30.0, 4.0, y);
  float bot = smoothstep(7.0, 0.0, y);
  return 4.5 + 0.9 * top * top - 0.3 * mid + 0.9 * low + 1.6 * bot * bot;
}
`

/**
 * The sheet of falling water: two nested open lathes with a scrolling,
 * noise-distorted shader. The vertex shader bends the sheet away from the
 * pointer; the fragment shader handles day water, the night light-show and
 * the research-beat "token" glitch.
 */
export function createWaterfall(u: SharedUniforms, segments: [number, number]) {
  const [radial, height] = segments
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= height; i++) {
    const y = -0.4 + (WORLD.fallTop + 0.6) * (i / height)
    pts.push(new THREE.Vector2(1, y)) // radius applied in shader
  }
  const geo = new THREE.LatheGeometry(pts, radial)

  const vertexShader = /* glsl */ `
    ${GLSL_COMMON}
    ${SHEET_RADIUS_GLSL}
    uniform float uLayer;
    varying vec3 vWorld;
    varying vec3 vNormalW;
    varying float vAng;
    void main(){
      vec3 p = position;
      float ang = atan(p.z, p.x);
      vec3 radial = vec3(cos(ang), 0.0, sin(ang));
      float r = sheetR(p.y) * (1.0 - uLayer * 0.14);
      // Organic wobble: the column breathes and ripples as it falls.
      float w = snoise(vec3(radial.x * 1.6, p.y * 0.07 + uTime * (0.55 + uLayer * 0.2), radial.z * 1.6));
      r += w * 0.22 * (1.0 - smoothstep(30.0, 41.0, p.y) * 0.7);
      vec3 world = (modelMatrix * vec4(radial * r + vec3(0.0, p.y, 0.0), 1.0)).xyz;
      world += pointerPush(world, 3.4, 2.6);
      vWorld = world;
      vNormalW = radial;
      vAng = uv.x * 6.28318;
      gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    }
  `

  const fragmentShader = /* glsl */ `
    ${GLSL_COMMON}
    uniform float uLayer;
    uniform sampler2D uStreak;
    uniform vec3 uCore;
    uniform vec3 uEdge;
    uniform vec3 uThin;
    varying vec3 vWorld;
    varying vec3 vNormalW;
    varying float vAng;
    void main(){
      float y = vWorld.y;
      vec2 q = vec2(vAng, y);

      // Adversarial "token" glitch: snap the water into a grid of discrete
      // cells, some of which flip to a perturbed token.
      vec2 cell = vec2(6.28318 / 40.0, 1.35);
      vec2 cid = floor(q / cell);
      float flip = step(0.82, hash12(cid + floor(uTime * 6.0)));
      q = mix(q, (cid + 0.5) * cell, uGlitch * 0.85);

      float fall = uTime * (1.0 + uLayer * 0.25);
      // Streaks: two fetches from a pre-baked strand texture scrolling down.
      float u = q.x / 6.28318 + uLayer * 0.37;
      vec4 s1 = texture2D(uStreak, vec2(u * 3.0, q.y * 0.018 + fall * 0.16));
      vec4 s2 = texture2D(uStreak, vec2(u * 5.0 + 0.5, q.y * 0.034 + fall * 0.42));
      // Fine vertical strands as a scrolling normal map: the across-sheet
      // slope of a fast, high-frequency strand layer bends the normal.
      float e = 0.004;
      vec2 fq = vec2(u * 13.0 + 0.21, q.y * 0.075 + fall * 0.95);
      float fa = texture2D(uStreak, fq + vec2(e, 0.0)).r;
      float fb = texture2D(uStreak, fq - vec2(e, 0.0)).r;
      float fine = (fa + fb) * 0.5;
      float streak = smoothstep(0.22, 0.86, s1.b * 0.3 + s1.g * 0.3 + s2.r * 0.55 + fine * 0.18);

      vec3 V = normalize(cameraPosition - vWorld);
      vec3 radialN = normalize(vNormalW);
      vec3 tangent = vec3(-sin(vAng), 0.0, cos(vAng));
      vec3 N = normalize(radialN + tangent * (fa - fb) * 9.0);
      float facing = abs(dot(V, radialN));
      float fres = pow(1.0 - facing, 2.2);
      float glint = pow(max(dot(reflect(-V, N), uSunDir), 0.0), 40.0);

      // Translucent silvery-white with a pale aqua tint: the core is dense,
      // the silhouette edges thin out so the trees behind show through, but
      // the outline of the column stays well defined.
      float body = smoothstep(0.06, 0.55, facing);
      // Streak texture modulates alpha only where the sheet faces the
      // camera. At grazing angles the texture is heavily minified and
      // scrolls ~12 m/s, which made a choppy diamond fringe on the outline.
      float streakA = mix(0.72, 0.5 + 0.5 * streak, smoothstep(0.2, 0.65, facing));
      float alpha = mix(0.12, 0.85, body) * streakA * (1.0 - uLayer * 0.3);
      alpha *= smoothstep(${(WORLD.fallTop + 0.2).toFixed(1)}, ${(WORLD.fallTop - 1.2).toFixed(1)}, y);
      // Lower fifth breaks up into the mist cloud (particles take over).
      alpha *= smoothstep(2.0, 11.0, y + streak * 4.0 * smoothstep(0.2, 0.65, facing));

      vec3 day = mix(uThin, uEdge, smoothstep(0.1, 0.7, body));
      day = mix(day, uCore, smoothstep(0.35, 0.95, streak) * body);
      // Only the brightest strands rise above the bloom threshold.
      day *= 1.0 + 0.9 * pow(streak, 3.0) * body;
      day += fres * 0.06;
      // Strand relief: light catches the ridges, the grooves fall darker.
      day *= 0.92 + 0.16 * max(dot(N, normalize(uSunDir + V)), 0.0);
      day += glint * 0.35 * body;
      day = applyHaze(day, vWorld);

      vec3 sc = showColor(y + vAng * 3.0);
      float bands = 0.5 + 0.5 * sin(y * 0.5 + uTime * 2.0);                // bands rolling down
      float spiral = smoothstep(0.55, 1.0, sin(vAng * 5.0 + y * 0.28 - uTime * 1.1));
      vec3 night = sc * (0.25 + 0.95 * streak) * (0.45 + 0.85 * bands) + showColor(y * 2.0 + 40.0) * spiral * 0.45;
      vec3 col = mix(day, night * 1.05, uNight);
      alpha = mix(alpha, clamp(alpha * 1.1 + 0.04, 0.0, 1.0), uNight);

      // Token grid + perturbed cells during the glitch.
      vec2 g = fract(vec2(vAng, y) / cell);
      float grid = step(0.94, max(g.x, g.y));
      vec3 tokenCol = mix(vec3(0.35, 0.95, 1.0), vec3(1.0, 0.42, 0.62), flip);
      col = mix(col, mix(col, tokenCol, 0.55 * (0.4 + flip)), uGlitch);
      col += grid * uGlitch * vec3(0.6, 0.95, 1.0) * 0.6;
      alpha = mix(alpha, max(alpha, 0.45 + grid * 0.4), uGlitch);

      gl_FragColor = vec4(col, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `

  const streakTex = createStreakTexture()
  // The camera never enters the column, so the outer layer only needs its
  // front faces and the inner layer its far wall: half the fill of DoubleSide.
  const makeLayer = (layer: number) =>
    new THREE.ShaderMaterial({
      uniforms: {
        ...u,
        uLayer: { value: layer },
        uStreak: { value: streakTex },
        uCore: { value: new THREE.Color('#e8f4f4') },
        uEdge: { value: new THREE.Color('#bfe3e3') },
        uThin: { value: new THREE.Color('#9ed6d2') },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      side: layer === 0 ? THREE.FrontSide : THREE.BackSide,
    })

  const outerMat = makeLayer(0)
  const innerMat = makeLayer(1)
  const outer = new THREE.Mesh(geo, outerMat)
  const inner = new THREE.Mesh(geo, innerMat)
  outer.frustumCulled = inner.frustumCulled = false
  inner.renderOrder = 4
  outer.renderOrder = 5
  // Night glow: an additive halo shell around the falls (stands in for bloom).
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { ...u },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      ${GLSL_COMMON}
      ${SHEET_RADIUS_GLSL}
      varying vec3 vWorld; varying vec3 vN;
      void main(){
        float ang = atan(position.z, position.x);
        vec3 radial = vec3(cos(ang), 0.0, sin(ang));
        vec3 world = (modelMatrix * vec4(radial * (sheetR(position.y) * 1.9 + 1.2) + vec3(0.0, position.y, 0.0), 1.0)).xyz;
        vWorld = world; vN = radial;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec3 vWorld; varying vec3 vN;
      void main(){
        vec3 V = normalize(cameraPosition - vWorld);
        float facing = abs(dot(V, vN));
        float g = pow(facing, 4.0) * uNight;
        float y = vWorld.y;
        g *= smoothstep(-0.5, 3.0, y) * smoothstep(${(WORLD.fallTop + 1).toFixed(1)}, ${(WORLD.fallTop - 6).toFixed(1)}, y);
        float bands = 0.75 + 0.25 * sin(y * 0.5 + uTime * 2.0);
        gl_FragColor = vec4(showColor(y) * g * 0.14 * bands, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const glow = new THREE.Mesh(geo, glowMat)
  glow.frustumCulled = false
  glow.renderOrder = 7

  const group = new THREE.Group()
  group.add(inner, outer, glow)

  return {
    group,
    setGlowVisible(v: boolean) {
      glow.visible = v
    },
    dispose() {
      geo.dispose()
      outerMat.dispose()
      innerMat.dispose()
      glowMat.dispose()
      streakTex.dispose()
    },
  }
}

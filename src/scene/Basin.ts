import * as THREE from 'three'
import { GLSL_COMMON, MAX_SPLASH, WORLD, type SharedUniforms } from './shared'

/**
 * Basin: churning water disc (swirl, foam ring, caustics, click ripples) and
 * a polished acrylic rim. 2 draw calls.
 */
export function createBasin(u: SharedUniforms) {
  const group = new THREE.Group()

  const waterGeo = new THREE.CircleGeometry(WORLD.basinR + 0.2, 96)
  waterGeo.rotateX(-Math.PI / 2)
  const waterMat = new THREE.ShaderMaterial({
    uniforms: { ...u, uWaterA: { value: new THREE.Color('#a8dcdc') }, uWaterB: { value: new THREE.Color('#cdedeb') } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform vec3 uWaterA;
      uniform vec3 uWaterB;
      varying vec3 vWorld;
      float caustic(vec2 p, float t){
        float v = 0.0;
        for (int i = 0; i < 3; i++) {
          p += vec2(sin(p.y * 1.25 + t * 0.8), cos(p.x * 1.1 - t * 0.7)) * 0.65;
          v += abs(sin(p.x + p.y));
        }
        return pow(1.0 - v / 3.0, 4.0) * 3.0;
      }
      void main(){
        vec2 p = vWorld.xz;
        float r = length(p);
        // Vortex: inner water rotates faster.
        float rot = uTime * (0.9 / (0.6 + r * 0.22));
        vec2 q = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * p;
        float n = snoise(vec3(q * 0.32, uTime * 0.22)) * 0.6 + snoise(vec3(q * 1.1, uTime * 0.45)) * 0.4;
        float impact = smoothstep(7.0, 3.6, r);
        float foam = impact * smoothstep(0.2, 0.9, n * 0.5 + 0.5 + impact * 0.35);
        float c = caustic(q * 0.55, uTime * 0.9) * smoothstep(${WORLD.basinR.toFixed(1)}, 5.0, r);

        float rip = 0.0;
        for (int i = 0; i < ${MAX_SPLASH}; i++) {
          vec4 s = uSplash[i];
          float age = uTime - s.w;
          if (age > 0.0 && age < 3.2 && s.y < 3.0) {
            float d = length(p - s.xz);
            float ring = d - age * 4.2;
            rip += (exp(-ring * ring * 2.5) + 0.5 * exp(-pow(ring + 1.4, 2.0) * 3.0)) * (1.0 - age / 3.2);
          }
        }

        // Pale aqua water, churning; white foam rings spread from the impact.
        vec3 water = mix(uWaterA, uWaterB, clamp(smoothstep(5.0, 13.0, r) * 0.7 + n * 0.25, 0.0, 1.0));
        float rings = smoothstep(0.55, 1.0, sin(r * 1.5 - uTime * 2.4 + n * 1.8)) * smoothstep(12.5, 4.5, r);

        // Gentle ripples: two travelling wave sets and the impact rings give
        // a surface normal; it reflects the bright roof and the green walls.
        float k1 = r * 2.6 - uTime * 3.0;
        vec2 dir = p / max(r, 1e-3);
        vec2 slope = dir * cos(k1) * 0.05 * smoothstep(13.0, 4.0, r);
        vec2 w2 = vec2(0.82, 0.57);
        slope += w2 * cos(dot(q, w2) * 3.1 + uTime * 1.7) * 0.025;
        slope += vec2(-0.57, 0.82) * cos(dot(q, vec2(-0.57, 0.82)) * 4.3 - uTime * 2.1) * 0.018;
        slope += dir * rip * 0.25;
        vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 R = reflect(-V, N);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        // Reflected environment: roof glazing overhead, greenery near the horizon.
        vec3 env = mix(vec3(0.10, 0.22, 0.12), vec3(0.78, 0.88, 0.93), smoothstep(0.05, 0.55, R.y));
        // Broad, capped glint: a pow-180 highlight on rippling normals made
        // single-pixel sparkles that flickered under bloom.
        float glint = min(pow(max(dot(R, uSunDir), 0.0), 60.0) * 0.6, 0.5);
        vec3 dayCol = water * 0.8 + c * vec3(0.05, 0.08, 0.08) + vec3(1.0) * (foam * 0.6 + rings * 0.22) + rip * 0.5;
        dayCol = mix(dayCol, env, fres * (1.0 - foam)) + glint * (1.0 - foam);
        vec3 deep = vec3(0.015, 0.06, 0.11);
        vec3 col = mix(dayCol, deep + c * vec3(0.09, 0.17, 0.17) + foam * 0.5 + rip * 0.55, uNight);
        col = mix(col, col + showColor(r * 3.0) * (0.3 * foam + 0.2 * c + 0.6 * rip + 0.06), uNight);
        float a = 0.96 * smoothstep(${(WORLD.basinR + 0.2).toFixed(1)}, ${(WORLD.basinR - 0.4).toFixed(1)}, r);
        col = applyHaze(col, vWorld);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const water = new THREE.Mesh(waterGeo, waterMat)
  water.position.y = 0.05
  water.renderOrder = 1
  group.add(water)

  // Rim: rounded-rectangle profile (flat top, generous bevels) turned around
  // the basin, in glossy white acrylic.
  const rimGeo = new THREE.LatheGeometry(roundedProfile(WORLD.basinR - 0.15, WORLD.basinR + 0.85, -0.45, 0.5, 0.2), 192)
  const rimMat = new THREE.ShaderMaterial({
    uniforms: { ...u },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vW;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec3 vN; varying vec3 vW;
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        float f = pow(1.0 - abs(dot(V, vN)), 2.0);
        // Smooth glossy rim: catches a highlight along its top edge.
        float top = smoothstep(0.55, 0.95, vN.y);
        vec3 day = vec3(0.86, 0.92, 0.93) * (0.9 + 0.5 * top) + f * 0.25;
        vec3 col = mix(day, showColor(atan(vW.z, vW.x) * 4.0), uNight * 0.8);
        col = applyHaze(col, vW);
        gl_FragColor = vec4(col, mix(0.85, 0.35, uNight) + f * 0.15);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const rim = new THREE.Mesh(rimGeo, rimMat)
  rim.position.y = 0.45
  // Fixed order for the transparent basin layers: water, rim, glass.
  rim.renderOrder = 2
  group.add(rim)

  // ---- Viewing walkway, low glass balustrade and a few tiny visitors.
  const walkGeo = new THREE.LatheGeometry(roundedProfile(WORLD.basinR + 0.9, WORLD.basinR + 5.2, 0.2, 0.62, 0.06, 3), 192)
  const walkMat = new THREE.MeshStandardMaterial({ color: '#d9d4c7', roughness: 0.6, envMapIntensity: 0.6 })
  const walk = new THREE.Mesh(walkGeo, walkMat)
  group.add(walk)

  const railR = WORLD.basinR + 1.15
  const glassGeo = new THREE.CylinderGeometry(railR, railR, 1.05, 128, 1, true)
  glassGeo.translate(0, 0.62 + 0.52, 0)
  // Glass: faint tint face-on, mirror-like at grazing angles (fresnel on
  // the alpha), reflecting the scene's environment map.
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#d8efeb',
    roughness: 0.04,
    metalness: 0.0,
    envMapIntensity: 2.2,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  glassMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float fresnelA = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 4.0);
       diffuseColor.a = mix(diffuseColor.a, 0.85, fresnelA);
       #include <opaque_fragment>`,
    )
  }
  const balustrade = new THREE.Mesh(glassGeo, glassMat)
  balustrade.renderOrder = 3
  // Round stainless handrail and base shoe, with slim posts between panes.
  const railGeo = new THREE.TorusGeometry(railR, 0.055, 12, 256)
  railGeo.rotateX(Math.PI / 2)
  railGeo.translate(0, 0.62 + 1.1, 0)
  const shoeGeo = new THREE.LatheGeometry(roundedProfile(railR - 0.07, railR + 0.07, 0.62, 0.74, 0.03, 2), 192)
  const railMat = new THREE.MeshStandardMaterial({ color: '#e8ecea', metalness: 0.85, roughness: 0.22, envMapIntensity: 1.3 })
  const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.05, 10)
  postGeo.translate(0, 0.62 + 0.55, 0)
  const posts = Math.round((Math.PI * 2 * railR) / 2.4)
  const postMesh = new THREE.InstancedMesh(postGeo, railMat, posts)
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * Math.PI * 2
    postMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(Math.cos(a) * railR, 0, Math.sin(a) * railR))
  }
  group.add(balustrade, new THREE.Mesh(railGeo, railMat), new THREE.Mesh(shoeGeo, railMat), postMesh)

  const people = 46
  const personGeo = new THREE.CapsuleGeometry(0.2, 1.15, 3, 10)
  personGeo.translate(0, 0.62 + 0.78, 0)
  const personMat = new THREE.MeshStandardMaterial({ roughness: 0.9 })
  const crowd = new THREE.InstancedMesh(personGeo, personMat, people)
  const m = new THREE.Matrix4()
  const tones = ['#2b3036', '#3a3f45', '#5b5f63', '#7d7468', '#a7a39b', '#41566b'].map((c) => new THREE.Color(c))
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < people; i++) {
    // Clustered along the rail, as visitors gather to watch.
    const a = (i / people) * Math.PI * 2 + rnd() * 0.25
    const r = railR + 0.5 + rnd() * rnd() * 3.2
    const sc = 0.85 + rnd() * 0.25
    m.makeScale(sc, sc, sc).setPosition(Math.cos(a) * r, 0, Math.sin(a) * r)
    crowd.setMatrixAt(i, m)
    crowd.setColorAt(i, tones[Math.floor(rnd() * tones.length)])
  }
  group.add(crowd)

  return {
    group,
    water,
    dispose() {
      waterGeo.dispose()
      waterMat.dispose()
      rimGeo.dispose()
      rimMat.dispose()
      walkGeo.dispose()
      walkMat.dispose()
      glassGeo.dispose()
      glassMat.dispose()
      railGeo.dispose()
      shoeGeo.dispose()
      postGeo.dispose()
      postMesh.dispose()
      railMat.dispose()
      personGeo.dispose()
      personMat.dispose()
      crowd.dispose()
    },
  }
}

/**
 * Closed rounded-rectangle profile for LatheGeometry: inner radius r0, outer
 * r1, from y0 to y1, with corner radius c (top corners rounded; the bottom
 * ones too when it shows).
 */
function roundedProfile(r0: number, r1: number, y0: number, y1: number, c: number, steps = 5) {
  const pts: THREE.Vector2[] = []
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps
      pts.push(new THREE.Vector2(cx + Math.cos(a) * c, cy + Math.sin(a) * c))
    }
  }
  // Lathe expects the profile ordered so faces point outward: walk from the
  // outer bottom up over the top to the inner bottom.
  arc(r1 - c, y0 + c, -Math.PI / 2, 0)
  arc(r1 - c, y1 - c, 0, Math.PI / 2)
  arc(r0 + c, y1 - c, Math.PI / 2, Math.PI)
  arc(r0 + c, y0 + c, Math.PI, (Math.PI * 3) / 2)
  pts.push(pts[0].clone())
  return pts.reverse()
}

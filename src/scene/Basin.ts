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
    uniforms: { ...u },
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

        vec3 deep = mix(vec3(0.06, 0.34, 0.39), vec3(0.015, 0.06, 0.11), uNight);
        vec3 col = deep + c * vec3(0.22, 0.42, 0.42) * (1.0 - uNight * 0.6) + foam * 0.7 + rip * 0.55;
        col = mix(col, col + showColor(r * 3.0) * (0.3 * foam + 0.2 * c + 0.6 * rip + 0.06), uNight);
        float a = 0.94 * smoothstep(${(WORLD.basinR + 0.2).toFixed(1)}, ${(WORLD.basinR - 0.4).toFixed(1)}, r);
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

  // Acrylic rim: fresnel-lit glassy torus.
  const rimGeo = new THREE.TorusGeometry(WORLD.basinR + 0.35, 0.5, 16, 128)
  rimGeo.rotateX(Math.PI / 2)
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
        vec3 col = mix(vec3(0.8, 0.95, 0.97), showColor(atan(vW.z, vW.x) * 4.0), uNight * 0.8);
        gl_FragColor = vec4(col, 0.18 + f * 0.6);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  const rim = new THREE.Mesh(rimGeo, rimMat)
  rim.position.y = 0.45
  group.add(rim)

  return {
    group,
    water,
    dispose() {
      waterGeo.dispose()
      waterMat.dispose()
      rimGeo.dispose()
      rimMat.dispose()
    },
  }
}

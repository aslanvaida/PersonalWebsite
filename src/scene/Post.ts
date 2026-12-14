import * as THREE from 'three'

const FULLSCREEN_VS = /* glsl */ `
  varying vec2 vUv;
  void main(){
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

/**
 * Minimal post chain (one scene render + three cheap full-screen passes):
 *   scene → HDR target (MSAA) → bright pass at half resolution →
 *   separable blur at half resolution → composite (bloom, ACES, a gentle
 *   lift of the shadows, vignette, fine grain, sRGB) to the screen.
 *
 * Everything before the composite stays linear, so the tone curve and the
 * grade are applied exactly once.
 */
export class Post {
  private scene: THREE.WebGLRenderTarget
  private half: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]
  private quad: THREE.Mesh
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private bright: THREE.ShaderMaterial
  private blur: THREE.ShaderMaterial
  private composite: THREE.ShaderMaterial
  bloom = true

  constructor(samples: number) {
    const opts = { type: THREE.HalfFloatType, depthBuffer: false } as const
    this.scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples })
    this.half = [new THREE.WebGLRenderTarget(1, 1, opts), new THREE.WebGLRenderTarget(1, 1, opts)]
    const tri = new THREE.BufferGeometry()
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.quad = new THREE.Mesh(tri)
    this.quad.frustumCulled = false

    this.bright = new THREE.ShaderMaterial({
      uniforms: { tScene: { value: null }, uThreshold: { value: 1.5 }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: FULLSCREEN_VS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform float uThreshold;
        uniform vec2 uTexel;
        varying vec2 vUv;
        void main(){
          // 4-tap downsample with Karis weights (1 / (1 + luma)): an isolated
          // bright pixel can't dominate its block, which removes the
          // shimmering 'fireflies' on the splash.
          vec3 t0 = texture2D(tScene, vUv + uTexel * vec2(-0.5, -0.5)).rgb;
          vec3 t1 = texture2D(tScene, vUv + uTexel * vec2( 0.5, -0.5)).rgb;
          vec3 t2 = texture2D(tScene, vUv + uTexel * vec2(-0.5,  0.5)).rgb;
          vec3 t3 = texture2D(tScene, vUv + uTexel * vec2( 0.5,  0.5)).rgb;
          vec3 Lw = vec3(0.2126, 0.7152, 0.0722);
          float w0 = 1.0 / (1.0 + dot(t0, Lw)), w1 = 1.0 / (1.0 + dot(t1, Lw));
          float w2 = 1.0 / (1.0 + dot(t2, Lw)), w3 = 1.0 / (1.0 + dot(t3, Lw));
          vec3 c = (t0 * w0 + t1 * w1 + t2 * w2 + t3 * w3) / (w0 + w1 + w2 + w3);
          // Clamp too: a few very bright pixels otherwise still flicker.
          c = min(c, vec3(4.0));
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float k = smoothstep(uThreshold, uThreshold * 1.6, l);
          gl_FragColor = vec4(c * k, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    })
    this.blur = new THREE.ShaderMaterial({
      uniforms: { tInput: { value: null }, uDir: { value: new THREE.Vector2() } },
      vertexShader: FULLSCREEN_VS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tInput;
        uniform vec2 uDir;
        varying vec2 vUv;
        void main(){
          // 9-tap Gaussian using linear filtering (5 fetches).
          vec3 c = texture2D(tInput, vUv).rgb * 0.2270270270;
          c += texture2D(tInput, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
          c += texture2D(tInput, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
          c += texture2D(tInput, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
          c += texture2D(tInput, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
          gl_FragColor = vec4(c, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    })
    this.composite = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uBloom: { value: 0.32 },
        uExposure: { value: 1.0 },
        uTime: { value: 0 },
        uRes: { value: new THREE.Vector2(1, 1) },
        uNight: { value: 0 },
        uSharpen: { value: 0.25 },
      },
      vertexShader: FULLSCREEN_VS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform sampler2D tBloom;
        uniform float uBloom;
        uniform float uExposure;
        uniform float uTime;
        uniform vec2 uRes;
        uniform float uNight;
        uniform float uSharpen;
        varying vec2 vUv;

        // Contrast-adaptive sharpening (after AMD FidelityFX CAS): a 5-tap
        // cross whose negative lobe shrinks where local contrast is already
        // high, so edges crisp up without halos. Amplitude is judged on
        // tone-compressed values so bright HDR highlights don't dominate.
        vec3 sharpened(vec2 uv){
          vec2 px = 1.0 / uRes;
          vec3 a = texture2D(tScene, uv + vec2(0.0, -px.y)).rgb;
          vec3 b = texture2D(tScene, uv + vec2(-px.x, 0.0)).rgb;
          vec3 c = texture2D(tScene, uv).rgb;
          vec3 d = texture2D(tScene, uv + vec2(px.x, 0.0)).rgb;
          vec3 e = texture2D(tScene, uv + vec2(0.0, px.y)).rgb;
          vec3 ta = a / (1.0 + a), tb = b / (1.0 + b), tc = c / (1.0 + c), td = d / (1.0 + d), te = e / (1.0 + e);
          vec3 mn = min(min(min(ta, tb), min(tc, td)), te);
          vec3 mx = max(max(max(ta, tb), max(tc, td)), te);
          vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-4), 0.0, 1.0));
          vec3 w = -amp * mix(0.125, 0.2, uSharpen);
          return max((c + w * (a + b + d + e)) / (1.0 + 4.0 * w), 0.0);
        }

        // ACES filmic fit (same curve as three.js ACESFilmicToneMapping).
        vec3 postRRTFit(vec3 v){
          vec3 a = v * (v + 0.0245786) - 0.000090537;
          vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
          return a / b;
        }
        vec3 aces(vec3 color){
          const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
          const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
          color = IN * (color / 0.6);
          color = postRRTFit(color);
          return clamp(OUT * color, 0.0, 1.0);
        }
        vec3 srgb(vec3 c){
          return mix(pow(c, vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
        }
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

        void main(){
          vec3 c = uSharpen > 0.0 ? sharpened(vUv) : texture2D(tScene, vUv).rgb;
          c += texture2D(tBloom, vUv).rgb * uBloom;
          c = aces(c * uExposure);
          // Grade: slightly lifted shadows, gentle saturation in daylight.
          c = c * 0.985 + 0.012 * (1.0 - uNight);
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, mix(1.14, 1.0, uNight));
          // Soft vignette and fine film grain (in display space).
          vec2 q = vUv - 0.5;
          c *= 1.0 - 0.22 * smoothstep(0.35, 0.85, length(q * vec2(uRes.x / uRes.y, 1.0)) * 0.95);
          c = srgb(clamp(c, 0.0, 1.0));
          c += (hash(vUv * uRes + fract(uTime) * 61.0) - 0.5) * 0.014;
          gl_FragColor = vec4(c, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    })
  }

  setSize(w: number, h: number) {
    this.scene.setSize(w, h)
    const hw = Math.max(1, Math.round(w / 2))
    const hh = Math.max(1, Math.round(h / 2))
    this.half[0].setSize(hw, hh)
    this.half[1].setSize(hw, hh)
    this.bright.uniforms.uTexel.value.set(1 / w, 1 / h)
    this.composite.uniforms.uRes.value.set(w, h)
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, exposure: number, time: number, night: number) {
    renderer.setRenderTarget(this.scene)
    renderer.render(scene, camera)

    const [a, b] = this.half
    if (this.bloom) {
      this.pass(renderer, this.bright, a, { tScene: this.scene.texture })
      this.blur.uniforms.uDir.value.set(1 / a.width, 0)
      this.pass(renderer, this.blur, b, { tInput: a.texture })
      this.blur.uniforms.uDir.value.set(0, 1 / a.height)
      this.pass(renderer, this.blur, a, { tInput: b.texture })
    }
    const u = this.composite.uniforms
    u.tScene.value = this.scene.texture
    u.tBloom.value = a.texture
    u.uBloom.value = this.bloom ? THREE.MathUtils.lerp(0.32, 0.6, night) : 0
    u.uExposure.value = exposure
    u.uTime.value = time
    u.uNight.value = night
    this.pass(renderer, this.composite, null, {})
  }

  private pass(renderer: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null, uniforms: Record<string, unknown>) {
    for (const k in uniforms) mat.uniforms[k].value = uniforms[k]
    this.quad.material = mat
    renderer.setRenderTarget(target)
    renderer.render(this.quad, this.cam)
  }

  dispose() {
    this.scene.dispose()
    this.half.forEach((t) => t.dispose())
    this.quad.geometry.dispose()
    this.bright.dispose()
    this.blur.dispose()
    this.composite.dispose()
  }
}

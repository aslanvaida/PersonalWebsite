import * as THREE from 'three'
import { setPaletteNight } from '../lib/palette'
import { createBasin } from './Basin'
import { CameraRig, flightPath } from './CameraRig'
import { createArchitecture } from './Architecture'
import { buildForest, type Forest } from './Forest'
import { loadFoliageAtlas } from './foliageAtlas'
import { createLightShow } from './LightShow'
import { Post } from './Post'
import { FOREST_BASE } from './quality'
import { createRoof } from './Roof'
import { createParticles } from './Particles'
import type { Quality } from './quality'
import { createSharedUniforms, MAX_SPLASH, WORLD } from './shared'
import { createEnvironment, createSky } from './Sky'
import { createWaterfall } from './Waterfall'
import { PerfOverlay } from './PerfOverlay'
import { DEBUG_TOOLS, debugParam } from '../lib/debug'

/** Resolves in the browser's next idle period (setTimeout fallback, e.g. Safari). */
const idle = () =>
  new Promise<void>((resolve) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 150 })
    else setTimeout(resolve, 16)
  })

export type SceneOptions = {
  quality: Quality
  reducedMotion: boolean
  /** Called once the whole scene is built and its first frame drawn (fades the canvas in). */
  onReady?: () => void
}

/**
 * Owns the renderer, the scene graph and the render loop. React talks to it
 * through a handful of imperative methods; it never re-renders React.
 */
export class VortexScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private u = createSharedUniforms()
  private rig: CameraRig
  /** performance.now() of the previous frame (THREE.Clock is deprecated). */
  private lastFrame = 0
  private smoothDt = 1 / 60
  private raf = 0
  private running = false
  private disposed = false
  private time = 0
  private quality: Quality
  private reducedMotion: boolean
  private onReady?: () => void
  private readyFired = false

  // Scroll beat: goal from the page, actual eased in the loop.
  private beatGoal = 0
  private beat = 0

  // Day / night
  private nightGoal = 1
  private showPeak = 0
  private peak = 0
  private night = 1
  private glitch = 0

  // Pointer
  private ndc = new THREE.Vector2(9, 9)
  private pointerActive = false
  private lastPointerWorld = new THREE.Vector3()
  private pointerVel = new THREE.Vector3()
  private push = 0
  private raycaster = new THREE.Raycaster()
  private splashSlot = 0

  // Adaptive resolution
  private dpr: number
  private frameTimes: number[] = []
  private upgrades = 0
  private lastAdjust = 0

  private parts: { dispose(): void }[] = []
  // Built in stages after construction (see build()); the render loop only
  // starts once every stage is in, so these are set before any frame runs.
  private built = false
  private roof!: ReturnType<typeof createRoof>
  private forest!: Forest
  private arch!: ReturnType<typeof createArchitecture>
  private post: Post | null = null
  private particles!: ReturnType<typeof createParticles>
  /** 0 = full quality for the detected tier; each step sheds load. */
  private shed = 0

  private lights: ReturnType<typeof createLightShow> | null = null
  private envTarget: THREE.WebGLRenderTarget | null = null
  private basinWater!: THREE.Mesh

  private canvas: HTMLCanvasElement
  private perf: PerfOverlay | null = null

  constructor(canvas: HTMLCanvasElement, opts: SceneOptions) {
    this.canvas = canvas
    this.quality = opts.quality
    this.reducedMotion = opts.reducedMotion
    this.onReady = opts.onReady

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      // With the post chain, MSAA lives on its HDR target instead.
      antialias: !this.quality.post && this.quality.tier >= 2,
      powerPreference: 'high-performance',
      stencil: false,
      alpha: false,
    })
    this.dpr = Math.min(window.devicePixelRatio || 1, this.quality.dprCap)
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.18
    this.renderer.outputColorSpace = THREE.SRGBColorSpace

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 900)
    this.rig = new CameraRig(this.camera)

    // 2x MSAA: 4x cost ~2.5 ms more per frame on this scene, which forced DPR
    // down to 1.25; 2x samples at a higher DPR is the sharper trade.
    const msaa = Number(debugParam('msaa')) || 2
    if (this.quality.post) this.post = new Post(msaa)

    if (DEBUG_TOOLS && debugParam('perf') !== null) this.perf = new PerfOverlay()
    this.resize()
    window.addEventListener('resize', this.resize)
    document.addEventListener('visibilitychange', this.onVisibility)
    void this.build()
  }

  /**
   * Builds the scene in stages, handing the main thread back between them
   * (idle callbacks; the forest also yields every ~8 ms), so the page stays
   * responsive while the 3D loads. Each stage compiles its shaders
   * (KHR_parallel_shader_compile where available) and uploads its buffers
   * with an off-screen frame. The canvas stays transparent until the last
   * stage is in, then fades in once, so nothing pops in.
   * Order: sky, roof and lights, then the falls, basin, forest, train/building.
   */
  private async build() {
    const aniso = this.renderer.capabilities.getMaxAnisotropy()
    // The leaf atlas draws in a worker while the first stages build here.
    const atlas = loadFoliageAtlas(2048, aniso)
    const alive = () => !this.disposed

    const stage = async (add: () => THREE.Object3D[]) => {
      await idle()
      if (!alive()) return false
      const objects = add()
      for (const o of objects) {
        await this.renderer.compileAsync(o, this.camera, this.scene).catch(() => undefined)
        if (!alive()) return false
      }
      await idle()
      if (!alive()) return false
      // Uploads this stage's geometry and textures now rather than in the first visible frame.
      this.lights?.render()
      return true
    }

    const ok1 = await stage(() => {
      this.envTarget = createEnvironment(this.renderer)
      const env = this.envTarget.texture
      this.scene.environment = env
      const sky = createSky(this.u)
      this.scene.add(sky)
      this.parts.push({ dispose: () => (sky.geometry.dispose(), (sky.material as THREE.Material).dispose()) })
      this.roof = createRoof(this.u, env, this.quality.roof)
      this.scene.add(this.roof.group)
      this.parts.push(this.roof)
      // Lights first: they decide every standard material's shader variant.
      this.lights = createLightShow(this.renderer, this.scene, this.camera, this.u, this.post)
      this.rig.update(this.beat, 0, this.reducedMotion)
      return [sky, this.roof.group]
    })
    if (!ok1) return

    const ok2 = await stage(() => {
      const falls = createWaterfall(this.u, this.quality.sheetSegments)
      // Additive night halo stands in for bloom where there is no post chain.
      falls.setGlowVisible(!this.quality.post && this.quality.tier >= 1)
      this.scene.add(falls.group)
      this.parts.push(falls)
      const particles = createParticles(this.u, this.quality.particles)
      this.particles = particles
      this.scene.add(particles.object)
      this.parts.push(particles)
      return [falls.group, particles.object]
    })
    if (!ok2) return

    const ok3 = await stage(() => {
      const basin = createBasin(this.u)
      this.basinWater = basin.water
      this.scene.add(basin.group)
      this.parts.push(basin)
      return [basin.group]
    })
    if (!ok3) return

    const textures = await atlas
    if (!alive()) return (textures.atlas.dispose(), textures.normal.dispose())
    const ok4 = await stage(() => [])
    if (!ok4) return
    {
      const f = this.quality.forest
      const counts = Object.fromEntries(Object.entries(FOREST_BASE).map(([k, v]) => [k, Math.round(v * f)])) as typeof FOREST_BASE
      const gen = buildForest(this.u, counts, { a2c: !!this.post, textures }, flightPath())
      let slice = performance.now()
      let step = gen.next()
      while (!step.done) {
        if (performance.now() - slice > 8) {
          await idle()
          if (!alive()) return (textures.atlas.dispose(), textures.normal.dispose())
          slice = performance.now()
        }
        step = gen.next()
      }
      this.forest = step.value
    }
    this.parts.push(this.forest)
    const ok5 = await stage(() => {
      this.scene.add(this.forest.group)
      return [this.forest.group]
    })
    if (!ok5) return

    const ok6 = await stage(() => {
      this.arch = createArchitecture(this.envTarget!.texture, aniso)
      this.scene.add(this.arch.group)
      this.parts.push(this.arch)
      return [this.arch.group]
    })
    if (!ok6) return

    // Last hidden stage: compile anything outside the stage groups, then draw one
    // frame with frustum culling off so geometry and textures that are off-screen
    // in the hero view are uploaded now, not on the first scroll.
    await idle()
    if (!alive()) return
    await this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined)
    await idle()
    if (!alive()) return
    const culled: THREE.Object3D[] = []
    this.scene.traverse((o) => {
      if (o.frustumCulled) {
        culled.push(o)
        o.frustumCulled = false
      }
    })
    this.lights?.render()
    for (const o of culled) o.frustumCulled = true

    this.built = true
    this.rig.update(this.beat, 0, this.reducedMotion)
    if (!document.hidden) this.start()
  }

  // ---------- public API ----------

  /** Continuous section beat (0 = hero … 7 = contact) from the page scroll. */
  setBeat(b: number) {
    this.beatGoal = b
  }

  /** Jump without easing (initial load, reduced motion). */
  snapBeat(b: number) {
    this.beatGoal = this.beat = b
  }

  /** Light-show intensity peak (0..1), e.g. on the way to Contact. */
  setShowPeak(v: number) {
    this.showPeak = THREE.MathUtils.clamp(v, 0, 1)
  }

  /** Jump straight to a night value (initial load: no fade from the default). */
  snapNight(v: number) {
    this.night = this.nightGoal = THREE.MathUtils.clamp(v, 0, 1)
    this.u.uNight.value = this.night
    setPaletteNight(this.night)
  }

  setNightTarget(v: number) {
    this.nightGoal = THREE.MathUtils.clamp(v, 0, 1)
  }

  setReducedMotion(v: boolean) {
    this.reducedMotion = v
  }

  pointerMove(clientX: number, clientY: number) {
    const r = this.canvas.getBoundingClientRect()
    this.ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1)
    this.pointerActive = true
  }

  pointerLeave() {
    this.pointerActive = false
  }

  /** Splash where the pointer ray meets the basin, otherwise on the falls. */
  /** Splashes the water under the pointer; returns whether it splashed. */
  splashAt(clientX: number, clientY: number): boolean {
    if (!this.built) return false
    this.pointerMove(clientX, clientY)
    this.raycaster.setFromCamera(this.ndc, this.camera)
    const hits = this.raycaster.intersectObject(this.basinWater, false)
    let pos: THREE.Vector3
    if (hits.length) pos = hits[0].point.clone().setY(0.3)
    else {
      // Closest point on the falls axis to the ray, pushed out to the sheet surface.
      const ray = this.raycaster.ray
      const axisPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        new THREE.Vector3(ray.direction.x, 0, ray.direction.z).normalize().negate(),
        new THREE.Vector3(0, 0, 0),
      )
      const p = new THREE.Vector3()
      if (!ray.intersectPlane(axisPlane, p)) return false
      p.y = THREE.MathUtils.clamp(p.y, 1, WORLD.fallTop - 2)
      const horiz = new THREE.Vector3(p.x, 0, p.z)
      if (horiz.length() > 4.2) horiz.setLength(4.2)
      pos = new THREE.Vector3(horiz.x, p.y, horiz.z)
    }
    const s = this.u.uSplash.value[this.splashSlot]
    s.set(pos.x, pos.y, pos.z, this.time)
    this.splashSlot = (this.splashSlot + 1) % MAX_SPLASH
    this.push = Math.min(1, this.push + 0.6)
    return true
  }

  /** Renders one frame at a fixed size and returns it as a PNG data URL (OG image capture). */
  capture(width: number, height: number): string {
    const prev = new THREE.Vector2()
    this.renderer.getSize(prev)
    const prevDpr = this.renderer.getPixelRatio()
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    this.post?.setSize(width, height)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.u.uViewportH.value = height
    this.lights!.render()
    const url = this.renderer.domElement.toDataURL('image/png')
    this.renderer.setPixelRatio(prevDpr)
    this.resize()
    return url
  }

  /**
   * Perf tooling: renders n frames back to back, forcing the GPU to finish
   * each one, and returns the mean cost in ms. Unlike rAF intervals this is
   * not capped by vsync, so it shows the real headroom.
   */
  bench(n = 60): number {
    const gl = this.renderer.getContext()
    const px = new Uint8Array(4)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    const t0 = performance.now()
    for (let i = 0; i < n; i++) {
      this.time += 1 / 60
      this.u.uTime.value = this.time
      this.lights!.render()
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
    }
    return (performance.now() - t0) / n
  }

  dispose() {
    this.disposed = true
    this.stop()
    window.removeEventListener('resize', this.resize)
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.parts.forEach((p) => p.dispose())
    this.lights?.dispose()
    this.post?.dispose()
    this.perf?.dispose()
    this.envTarget?.dispose()
    this.renderer.dispose()
  }

  // ---------- internals ----------

  private start() {
    if (this.running || this.disposed || !this.built) return
    this.running = true
    this.lastFrame = performance.now()
    this.raf = requestAnimationFrame(this.frame)
  }

  private stop() {
    this.running = false
    cancelAnimationFrame(this.raf)
  }

  private onVisibility = () => {
    if (document.hidden) this.stop()
    else this.start()
  }

  private resize = () => {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.setSize(w, h, false)
    this.post?.setSize(Math.round(w * this.dpr), Math.round(h * this.dpr))
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.rig.setAspect(w / h)
    this.u.uViewportH.value = h * this.dpr
    this.u.uPixelRatio.value = this.dpr
  }

  /**
   * Adaptive quality, in the spirit of drei's PerformanceMonitor + AdaptiveDpr:
   * every 60 frames, if the average is under 57 fps or more than 3 frames
   * missed a vsync, first lower
   * DPR in 0.25 steps (down to 1.25), then shed load (particles, foliage, glow).
   * Fast frames slowly restore DPR, then load. Frames while the tab was
   * throttled are ignored.
   */
  private adapt(dt: number) {
    if (dt >= 0.1) return
    this.frameTimes.push(dt)
    if (this.frameTimes.length < 60) return
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length
    // Missed vsyncs show up as a few long frames, not a slow average.
    const slow = this.frameTimes.filter((t) => t > 0.0205).length
    this.frameTimes.length = 0
    if (this.time - this.lastAdjust < 1.5) return
    const cap = Math.min(window.devicePixelRatio || 1, this.quality.dprCap)
    // Never below 1.25 on screens that have it: under that the scene goes soft.
    const floor = Math.min(1.25, cap)
    if (avg > 1 / 57 || slow > 3) {
      this.lastAdjust = this.time
      if (this.dpr > floor) {
        this.dpr = Math.max(floor, this.dpr - 0.25)
        this.resize()
      } else if (this.shed < 3) this.setShed(this.shed + 1)
    } else if (avg < 1 / 59 && slow === 0 && this.upgrades < 4 && this.time - this.lastAdjust > 4) {
      this.lastAdjust = this.time
      if (this.shed > 0) this.setShed(this.shed - 1)
      else if (this.dpr < cap) {
        this.dpr = Math.min(cap, this.dpr + 0.25)
        this.resize()
      }
      this.upgrades++
    }
  }

  private setShed(level: number) {
    this.shed = level
    this.particles.setFraction([1, 0.65, 0.45, 0.3][level])
    this.forest.setDensity([1, 0.8, 0.6, 0.45][level])
    if (this.post) this.post.bloom = this.quality.bloom && level < 2
  }

  private updatePointer(dt: number) {
    if (this.pointerActive) {
      this.raycaster.setFromCamera(this.ndc, this.camera)
      const { origin, direction } = this.raycaster.ray
      this.u.uRayO.value.copy(origin)
      this.u.uRayD.value.copy(direction)
      // A point on the ray at the falls' depth tracks pointer velocity for the wake.
      const depth = origin.distanceTo(new THREE.Vector3(0, origin.y, 0))
      const p = origin.clone().addScaledVector(direction, depth)
      if (dt > 0) {
        const v = p.clone().sub(this.lastPointerWorld).divideScalar(dt)
        if (v.length() < 400) this.pointerVel.lerp(v, 0.25)
      }
      this.lastPointerWorld.copy(p)
      const speed = this.pointerVel.length()
      this.push = Math.min(1, Math.max(this.push, 0.35) + speed * dt * 0.08)
    }
    // Wake: push decays smoothly after the pointer stops or leaves.
    this.push *= Math.exp(-dt * (this.pointerActive ? 1.2 : 2.5))
    this.pointerVel.multiplyScalar(Math.exp(-dt * 3))
    this.u.uPush.value = this.push
    this.u.uPointerVel.value.copy(this.pointerVel)
  }

  private frame = () => {
    if (!this.running) return
    this.raf = requestAnimationFrame(this.frame)
    const now = performance.now()
    const rawDt = Math.min((now - this.lastFrame) / 1000, 0.1)
    this.lastFrame = now
    // Animation clock: rAF deltas jitter by a few ms even at a steady 60 Hz,
    // which made the fast-moving water and droplets judder. Every shader
    // animation reads uTime, so smoothing dt here smooths all of them. Real
    // hitches (> 2x the average) pass through so time doesn't fall behind.
    this.smoothDt += (rawDt - this.smoothDt) * 0.1
    const animDt = rawDt > this.smoothDt * 2 ? rawDt : this.smoothDt
    const timeScale = this.reducedMotion ? 0.3 : 1
    const dt = animDt * timeScale
    this.time += dt
    this.u.uTime.value = this.time

    // Frame-rate-independent damping of the scroll beat. lambda ≈ 9.05 is the
    // skill's "0.14 per 60 Hz frame"; camera position and look-at both come
    // from this one smoothed value, so they never fight.
    this.beat = THREE.MathUtils.damp(this.beat, this.beatGoal, 9.05, rawDt)
    if (Math.abs(this.beatGoal - this.beat) < 0.00015) this.beat = this.beatGoal

    this.night += (this.nightGoal - this.night) * (1 - Math.exp(-rawDt * 1.6))
    this.u.uNight.value = this.night
    setPaletteNight(this.night)

    // Research beat (2) briefly perturbs the water like an adversarial attack.
    const g = this.reducedMotion ? 0 : Math.max(0, 1 - Math.abs(this.beat - 2) / 0.35)
    const flicker = 0.75 + 0.25 * Math.sin(this.time * 23) * Math.sin(this.time * 7.1)
    this.glitch += (g * flicker - this.glitch) * (1 - Math.exp(-rawDt * 10))
    this.u.uGlitch.value = this.glitch

    this.rig.update(this.beat, this.time, this.reducedMotion)
    this.updatePointer(rawDt)
    this.peak += (this.showPeak - this.peak) * (1 - Math.exp(-rawDt * 1.2))
    const lights = this.lights!
    lights.update(this.night, rawDt, this.peak)
    this.roof.update(this.night)
    this.forest.update(this.night)
    this.arch.update(this.time, this.night)

    lights.render()
    this.adapt(rawDt)
    this.perf?.tick(rawDt, this.renderer, this.dpr)

    if (!this.readyFired) {
      this.readyFired = true
      this.onReady?.()
    }
  }
}

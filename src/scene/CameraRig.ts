import * as THREE from 'three'
import { DEBUG_TOOLS } from '../lib/debug'
import { WORLD } from './shared'

/**
 * Scroll choreography. One keyframe per content section; the page reports a
 * continuous beat b (b = i when section i is centred in the viewport) and the
 * rig eases between keyframes in cylindrical coordinates around the falls,
 * so every transition is part of one rising spiral.
 */
type Key = {
  /** Camera angle around the falls, degrees. */
  ang: number
  /** Distance from the falls axis. */
  r: number
  /** Camera height. */
  y: number
  /** Look target: offset from the axis toward the camera (negative = across), and height. */
  lookR: number
  lookY: number
  fov: number
  /** Optional sideways shift of the look target (positive = to the camera's right). */
  lookT?: number
}

const KEYS: Key[] = [
  // 0 Hero: the reference view. Elevated, a few storeys above the upper
  // terraces and set back, looking level across at the falls.
  { ang: 90, r: 83, y: 24, lookR: 0, lookY: 28.4, fov: 50, lookT: -9 },
  // 1 About: the same composition, drifted round and slightly higher.
  { ang: 72, r: 86, y: 27, lookR: 0, lookY: 28, fov: 52, lookT: -6 },
  // 2 Research: close in, inside the mist.
  { ang: 22, r: 15, y: 6.5, lookR: 0, lookY: 10, fov: 52 },
  // 3 Experience: the first terraces.
  { ang: -40, r: 27, y: 9.6, lookR: 0, lookY: 13, fov: 48 },
  // 4 Hackathons: rise to the next terrace.
  { ang: -100, r: 40, y: 17.5, lookR: 0, lookY: 18, fov: 48 },
  // 5 Projects: mid-height; a full orbit plays while this section scrolls past.
  { ang: -160, r: 31, y: 21, lookR: 0, lookY: 19, fov: 50 },
  // 6 Leadership & skills: high terrace, looking across the dome.
  { ang: -220, r: 54, y: 31, lookR: -34, lookY: 36, fov: 50 },
  // 7 Contact: at the oculus, looking down the falls as the light-show starts.
  { ang: -275, r: 7.5, y: 53, lookR: 0, lookY: 0, fov: 56 },
]

export const BEAT_COUNT = KEYS.length

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const smoothstep = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const lerp = THREE.MathUtils.lerp

/** Camera positions sampled along the whole flight, used to keep foliage out of the way. */
export function flightPath(step = 0.04): THREE.Vector3[] {
  const rig = new CameraRig(new THREE.PerspectiveCamera())
  const out: THREE.Vector3[] = []
  for (let b = 0; b <= KEYS.length - 1 + 1e-6; b += step) out.push(rig.pose(b).pos.clone())
  return out
}

export class CameraRig {
  private camera: THREE.PerspectiveCamera
  private aspect = 1
  private pos = new THREE.Vector3()
  private look = new THREE.Vector3()

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera
  }

  setAspect(aspect: number) {
    this.aspect = aspect
  }

  /** Pose at a beat, without drift. */
  pose(b: number) {
    const bb = THREE.MathUtils.clamp(b, 0, KEYS.length - 1)
    const i = Math.min(Math.floor(bb), KEYS.length - 2)
    // Dwell near each keyframe so the camera settles while its panel is read.
    const t = easeInOutCubic(THREE.MathUtils.clamp((bb - i - 0.12) / 0.76, 0, 1))
    const a = KEYS[i]
    const c = KEYS[i + 1]
    // Full 360° orbit while the Projects section (5) is centred.
    const orbit = -360 * smoothstep(4.55, 5.85, bb)
    const ang = THREE.MathUtils.degToRad(lerp(a.ang, c.ang, t) + orbit)
    const r = lerp(a.r, c.r, t)
    const y = lerp(a.y, c.y, t)
    const lookR = lerp(a.lookR, c.lookR, t)
    const lookY = lerp(a.lookY, c.lookY, t)
    const fov = lerp(a.fov, c.fov, t)
    const lookT = lerp(a.lookT ?? 0, c.lookT ?? 0, t)
    this.pos.set(Math.cos(ang) * r, y, Math.sin(ang) * r)
    // Tangent pointing to the camera's right when it faces the axis.
    this.look.set(Math.cos(ang) * lookR + Math.sin(ang) * lookT, lookY, Math.sin(ang) * lookR - Math.cos(ang) * lookT)
    return { pos: this.pos, look: this.look, fov }
  }

  update(beat: number, time: number, reduced: boolean) {
    if (DEBUG_TOOLS) {
      const o = (window as unknown as { __cam?: number[] }).__cam
      if (o) {
        this.camera.position.set(o[0], o[1], o[2])
        this.camera.lookAt(o[3], o[4], o[5])
        return
      }
    }
    // Reduced motion: a near-still wide view instead of the camera flight.
    const { pos, look, fov } = this.pose(reduced ? 1 : beat)
    const sway = reduced ? 0.04 : 0.12
    this.camera.position.set(
      pos.x + Math.sin(time * 0.6) * sway,
      pos.y + Math.sin(time * 0.43) * sway * 0.8,
      pos.z + Math.cos(time * 0.5) * sway,
    )
    // Keep the camera inside the dome.
    const rr = Math.hypot(this.camera.position.x, this.camera.position.z)
    if (rr > WORLD.domeR - 8) {
      const k = (WORLD.domeR - 8) / rr
      this.camera.position.x *= k
      this.camera.position.z *= k
    }
    this.camera.lookAt(look)

    // Portrait screens: widen the vertical FOV so the falls and terraces still fit.
    let f = fov
    if (this.aspect < 1) {
      const h = THREE.MathUtils.degToRad(fov) / 2
      f = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(h) * Math.min(1.55, 0.95 / this.aspect)))
      f = Math.min(f, 82)
    }
    if (Math.abs(this.camera.fov - f) > 0.01) {
      this.camera.fov = f
      this.camera.updateProjectionMatrix()
    }
  }
}

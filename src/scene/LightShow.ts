import * as THREE from 'three'
import { PALETTE } from './Sky'
import type { SharedUniforms } from './shared'

const SHOW = [new THREE.Color(0.22, 0.92, 1.0), new THREE.Color(0.55, 0.42, 1.0), new THREE.Color(1.0, 0.42, 0.72), new THREE.Color(1.0, 0.7, 0.32)]
const showTmp = new THREE.Color()
/** CPU twin of the GLSL showColor(), for the coloured point light. */
function showColorAt(hue: number) {
  const h = (((hue % 1) + 1) % 1) * 4
  const i = Math.floor(h)
  let f = h - i
  f = f * f * (3 - 2 * f)
  return showTmp.copy(SHOW[i % 4]).lerp(SHOW[(i + 1) % 4], f)
}

/**
 * Lighting rig and the night light-show: day/night blend of lights and fog,
 * the slowly cycling show colour.
 *
 * Glow is faked with additive halo geometry (see Waterfall) rather than a
 * bloom post-pass: rendering to an offscreen target changes how the
 * translucent water blends and washed the scene out, and the halo costs
 * one draw call instead of a full-screen blur chain.
 */
export function createLightShow(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  u: SharedUniforms,
) {
  const hemi = new THREE.HemisphereLight('#e6f4f2', '#2b4a30', 0.95)
  const sun = new THREE.DirectionalLight('#fff4e0', 1.7)
  sun.position.set(18, 90, 12)
  const showLight = new THREE.PointLight('#66e0ff', 0, 0, 1.6)
  showLight.position.set(0, 8, 0)
  scene.add(hemi, sun, showLight)

  const fog = new THREE.FogExp2(PALETTE.dayHorizon.clone(), 0.0085)
  scene.fog = fog

  const tmp = new THREE.Color()

  return {
    update(night: number, dt: number) {
      // Hue only advances while the show is visible, so day stays calm.
      u.uHue.value = (u.uHue.value + dt * 0.03 * Math.max(night, 0.15)) % 1
      hemi.intensity = THREE.MathUtils.lerp(0.95, 0.22, night)
      hemi.color.copy(tmp.set('#e6f4f2').lerp(new THREE.Color('#4a6c9a'), night))
      sun.intensity = THREE.MathUtils.lerp(1.7, 0.12, night)
      showLight.intensity = THREE.MathUtils.lerp(0, 220, night)
      showLight.color.copy(showColorAt(u.uHue.value + 0.08))
      fog.color.copy(PALETTE.dayHorizon).lerp(PALETTE.nightHorizon, night)
      fog.density = THREE.MathUtils.lerp(0.0085, 0.011, night)
      renderer.toneMappingExposure = THREE.MathUtils.lerp(1.18, 1.05, night)
    },
    render() {
      renderer.render(scene, camera)
    },
    dispose() {
      scene.remove(hemi, sun, showLight)
    },
  }
}

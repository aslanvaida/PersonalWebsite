import * as THREE from 'three'
import { PALETTE } from './Sky'
import type { SharedUniforms } from './shared'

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
  const hsl = { h: 0, s: 0, l: 0 }

  return {
    update(night: number, dt: number) {
      // Hue only advances while the show is visible, so day stays calm.
      u.uHue.value = (u.uHue.value + dt * 0.022 * Math.max(night, 0.15)) % 1
      hemi.intensity = THREE.MathUtils.lerp(0.95, 0.22, night)
      hemi.color.copy(tmp.set('#e6f4f2').lerp(new THREE.Color('#4a6c9a'), night))
      sun.intensity = THREE.MathUtils.lerp(1.7, 0.12, night)
      showLight.intensity = THREE.MathUtils.lerp(0, 220, night)
      tmp.setHSL(u.uHue.value, 0.6, 0.6)
      tmp.getHSL(hsl)
      showLight.color.setHSL(hsl.h, 0.6, 0.62)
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

import * as THREE from 'three'
import type { Post } from './Post'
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

/** Daylight values (key / sky fill / green bounce) and their night counterparts. */
const DAY = { key: 1.7, sky: 0.8, bounce: 0.3, exposure: 1.05 }
const NIGHT = { key: 0.04, sky: 0.12, bounce: 0.05, exposure: 1.0 }

/**
 * Lighting rig and the night light-show: bright, diffuse midday light through
 * the glass (warm key from high above, cool sky fill, green bounce from the
 * forest), pale blue-green haze, and the day → night blend with the slowly
 * cycling show colour. The same values drive three.js lights (for standard
 * materials) and the shared uniforms (for the custom foliage / water shaders).
 */
export function createLightShow(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  u: SharedUniforms,
  post: Post | null,
) {
  const hemi = new THREE.HemisphereLight('#dcefff', '#9cc48a', 1.1)
  const sun = new THREE.DirectionalLight('#fff8ec', 1.9)
  sun.position.copy(u.uSunDir.value).multiplyScalar(100)
  const showLight = new THREE.PointLight('#66e0ff', 0, 0, 1.6)
  showLight.position.set(0, 8, 0)
  scene.add(hemi, sun, showLight)

  const fog = new THREE.FogExp2(PALETTE.dayHaze.clone(), u.uFogDensity.value)
  scene.fog = fog

  const nightSky = new THREE.Color('#4a6c9a')
  const daySky = new THREE.Color('#dcefff')
  let exposure = DAY.exposure

  return {
    update(night: number, dt: number, peak = 0) {
      const L = THREE.MathUtils.lerp
      // Hue only advances while the show is visible, so day stays calm.
      // The Contact peak cycles colours faster and lights the show brighter.
      u.uHue.value = (u.uHue.value + dt * 0.03 * Math.max(night, 0.15) * (1 + 1.5 * peak)) % 1
      hemi.intensity = L(1.1, 0.2, night)
      hemi.color.copy(daySky).lerp(nightSky, night)
      sun.intensity = L(1.9, 0.08, night)
      showLight.intensity = L(0, 220, night) * (1 + 0.7 * peak)
      showLight.color.copy(showColorAt(u.uHue.value + 0.08))
      u.uKeyI.value = L(DAY.key, NIGHT.key, night)
      u.uSkyI.value = L(DAY.sky, NIGHT.sky, night)
      u.uBounceI.value = L(DAY.bounce, NIGHT.bounce, night)
      u.uSkyCol.value.copy(daySky).lerp(nightSky, night)
      fog.color.copy(PALETTE.dayHaze).lerp(PALETTE.nightHaze, night)
      u.uFogColor.value.copy(fog.color)
      fog.density = u.uFogDensity.value = L(0.0014, 0.008, night)
      exposure = L(DAY.exposure, NIGHT.exposure, night) * (1 + 0.12 * peak * night)
      renderer.toneMappingExposure = exposure
    },
    render() {
      if (post) post.render(renderer, scene, camera, exposure, u.uTime.value, u.uNight.value)
      else renderer.render(scene, camera)
    },
    dispose() {
      scene.remove(hemi, sun, showLight)
    },
  }
}

import * as THREE from 'three'

/** Placeholder rig: fixed hero pose at the basin looking up the falls. */
export class CameraRig {
  private camera: THREE.PerspectiveCamera
  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera
  }

  setAspect(aspect: number) { void aspect }

  update(beat: number, time: number, reduced: boolean) {
    void beat; void reduced
    const o = (window as unknown as { __cam?: number[] }).__cam
    if (o) {
      this.camera.position.set(o[0], o[1], o[2])
      this.camera.lookAt(o[3], o[4], o[5])
      return
    }
    this.camera.position.set(Math.sin(time * 0.1) * 0.3, 2.4, 11)
    this.camera.lookAt(0, 30, 0)
  }
}

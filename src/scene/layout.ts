import * as THREE from 'three'

/**
 * Plan positions shared by the forest (to keep foliage clear) and the
 * architecture (to build on). The viaduct is a straight chord: it comes out
 * of the left perimeter wall, passes 42 m from the falls on the far-left
 * side (in the hero view it angles toward the waterfall) and disappears into
 * the far wall behind it. Its closest approach stays outside the Projects
 * orbit, and the camera flight clears the train roof by about 6 m.
 */
export const VIADUCT_LINE = {
  a: new THREE.Vector3(-77.2, 17, 89.3),
  b: new THREE.Vector3(-1.7, 17, -118),
}

/**
 * Hero-view sightlines kept clear of tall foliage: plants between the hero
 * camera and these points stay below the line of sight to them.
 */
export const SIGHTLINES = [
  // Building: the upper floors show above the trees, right of the falls.
  { target: new THREE.Vector3(104 * Math.cos(-1.16), 27, 104 * Math.sin(-1.16)), halfAngle: 6 },
  // Bridge: upper left, where the roof meets the canopy.
  { target: new THREE.Vector3(62 * Math.cos(3.4), 33, 62 * Math.sin(3.4)), halfAngle: 11 },
]

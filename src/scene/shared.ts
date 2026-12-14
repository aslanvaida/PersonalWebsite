import * as THREE from 'three'

/**
 * World layout (metres-ish). The waterfall falls along the +Y axis from the
 * oculus (a vertical glass throat at the bottom of the funnel roof) into the
 * basin. Proportions follow the reference photo: a tall column about half the
 * oculus width, a wide toroidal roof, and a forest valley that rises gently to
 * a green perimeter wall.
 */
export const WORLD = {
  fallTop: 40.6,
  oculusY: 41,
  oculusR: 8.5,
  basinR: 13.5,
  domeR: 120,
} as const

export const MAX_SPLASH = 8

/** Uniforms shared by every custom shader in the scene. */
export function createSharedUniforms() {
  return {
    uTime: { value: 0 },
    /** 0 = daylight, 1 = full night light-show. */
    uNight: { value: 0 },
    /** Slowly cycling hue for the light-show, 0..1. */
    uHue: { value: 0 },
    /** Research beat: adversarial "token" perturbation of the water, 0..1. */
    uGlitch: { value: 0 },
    /** Pointer ray in world space. */
    uRayO: { value: new THREE.Vector3(0, -999, 0) },
    uRayD: { value: new THREE.Vector3(0, 1, 0) },
    /** Pointer push strength 0..1 (rises with movement, decays = wake). */
    uPush: { value: 0 },
    uPointerVel: { value: new THREE.Vector3() },
    /** xyz = splash position, w = start time. */
    uSplash: { value: Array.from({ length: MAX_SPLASH }, () => new THREE.Vector4(0, -999, 0, -999)) },
    uViewportH: { value: 800 },
    uPixelRatio: { value: 1 },
    /** Atmospheric haze shared by every custom shader (mirrors scene.fog). */
    uFogColor: { value: new THREE.Color('#cfe3da') },
    uFogDensity: { value: 0.0055 },
    /** Direction towards the key light (high, slightly to the side). */
    uSunDir: { value: new THREE.Vector3(0.25, 1, 0.18).normalize() },
    /** Foliage / terrain lighting (mirrors the scene's hemisphere + key lights). */
    uKeyCol: { value: new THREE.Color('#fff8ec') },
    uSkyCol: { value: new THREE.Color('#dcefff') },
    uBounceCol: { value: new THREE.Color('#9cc48a') },
    uKeyI: { value: 1.6 },
    uSkyI: { value: 1.0 },
    uBounceI: { value: 0.35 },
  }
}

export type SharedUniforms = ReturnType<typeof createSharedUniforms>

/** GLSL shared by every custom shader: uniforms, simplex noise, light-show palette, pointer push. */
export const GLSL_COMMON = /* glsl */ `
uniform float uTime;
uniform float uNight;
uniform float uHue;
uniform float uGlitch;
uniform float uPush;
uniform vec3 uRayO;
uniform vec3 uRayD;
uniform vec3 uPointerVel;
uniform vec4 uSplash[${MAX_SPLASH}];
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uSunDir;

// Exponential-squared haze toward the pale blue-green interior air.
vec3 applyHaze(vec3 col, vec3 world){
  float d = length(world - cameraPosition);
  float f = 1.0 - exp(-pow(uFogDensity * d, 2.0));
  return mix(col, uFogColor, clamp(f, 0.0, 1.0));
}

vec3 mod289(vec3 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x){ return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}

vec3 hsv2rgb(vec3 c){
  vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

// Light-show palette: a slow cycle through teal → violet → pink → amber that
// also drifts with height, so colours roll down the falls.
vec3 showColor(float y){
  float h = fract(uHue + y * 0.008) * 4.0;
  vec3 c0 = vec3(0.22, 0.92, 1.0);
  vec3 c1 = vec3(0.55, 0.42, 1.0);
  vec3 c2 = vec3(1.0, 0.42, 0.72);
  vec3 c3 = vec3(1.0, 0.70, 0.32);
  float f = fract(h);
  f = f * f * (3.0 - 2.0 * f);
  vec3 a = h < 1.0 ? c0 : h < 2.0 ? c1 : h < 3.0 ? c2 : c3;
  vec3 b = h < 1.0 ? c1 : h < 2.0 ? c2 : h < 3.0 ? c3 : c0;
  return mix(a, b, f);
}

float hash12(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// Pushes a world-space point away from the pointer ray, plus a wake along
// the pointer's velocity.
vec3 pointerPush(vec3 p, float radius, float strength){
  vec3 d = p - uRayO;
  float t = dot(d, uRayD);
  vec3 off = p - (uRayO + uRayD * t);
  float dist = length(off);
  float f = exp(-(dist * dist) / (radius * radius)) * uPush * step(0.0, t);
  return (off / max(dist, 1e-3)) * f * strength + uPointerVel * f * 0.04;
}
`

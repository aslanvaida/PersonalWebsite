import { debugParam } from '../lib/debug'
/**
 * Device / GPU tier detection. Decides particle counts, DPR cap and effects
 * before the scene is built; the render loop then fine-tunes DPR at runtime.
 */

export type Tier = 0 | 1 | 2 | 3

export type Quality = {
  tier: Tier
  mobile: boolean
  particles: number
  dprCap: number
  /** Post chain (HDR target, MSAA, grade, vignette, grain) with half-res bloom. */
  post: boolean
  /** Bloom (or, without post, the additive night glow halo). */
  bloom: boolean
  /** Forest density multiplier (1 = full). */
  forest: number
  sheetSegments: [radial: number, height: number]
  roof: { segments: number; rings: number }
}

/** Plant counts at forest = 1. */
export const FOREST_BASE = { broadleaf: 1100, shrubs: 3200, conifers: 170, palms: 130, ferns: 260, vines: 700 }

const PRESETS: Record<Tier, Omit<Quality, 'tier' | 'mobile'>> = {
  // DPR caps: 1.75 on desktop, 1.5 on phones (applied in detectQuality). The
  // adaptive scaler in the render loop moves between 1 and the cap.
  0: { particles: 8_000, dprCap: 1, post: false, bloom: false, forest: 0.3, sheetSegments: [48, 60], roof: { segments: 160, rings: 70 } },
  1: { particles: 18_000, dprCap: 1.5, post: false, bloom: false, forest: 0.5, sheetSegments: [72, 100], roof: { segments: 200, rings: 90 } },
  2: { particles: 40_000, dprCap: 1.75, post: true, bloom: true, forest: 0.75, sheetSegments: [96, 140], roof: { segments: 256, rings: 110 } },
  3: { particles: 44_000, dprCap: 1.75, post: true, bloom: true, forest: 1, sheetSegments: [128, 180], roof: { segments: 320, rings: 130 } },
}

/**
 * One throwaway WebGL context answers both "is WebGL available?" and "which
 * GPU?". Creating contexts is slow (tens of ms on phones), so it's done once
 * and the context released straight away.
 */
let probe: { available: boolean; renderer: string } | null = null
function probeGL() {
  if (probe) return probe
  probe = { available: false, renderer: '' }
  try {
    const c = document.createElement('canvas')
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info')
      const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
      probe = { available: true, renderer: String(name ?? '') }
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  } catch {
    // No WebGL: the static background is used.
  }
  return probe
}

export function webglAvailable(): boolean {
  return probeGL().available
}

/**
 * Software rasterisers (SwiftShader, llvmpipe…) can't run the scene at a usable
 * frame rate and would block the main thread; those devices get the static
 * fallback instead.
 */
export function isSoftwareRenderer(): boolean {
  return /swiftshader|llvmpipe|softpipe|software|microsoft basic/i.test(gpuRenderer())
}

function gpuRenderer(): string {
  return probeGL().renderer
}

export function detectQuality(): Quality {
  const ua = navigator.userAgent
  const mobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (navigator.maxTouchPoints > 1 && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900)
  const gpu = gpuRenderer().toLowerCase()
  const cores = navigator.hardwareConcurrency || 4
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8

  let tier: Tier = 2
  if (/swiftshader|llvmpipe|software|microsoft basic/.test(gpu)) tier = 0
  else if (/intel.*(hd|uhd) graphics [2-6]\d{2}\b|mali-[gt]?[1-7]\d\b|adreno \(tm\) [1-5]\d{2}|powervr/.test(gpu)) tier = 1
  else if (/apple m\d|apple gpu|rtx|radeon pro|rx [5-9]\d{3}|geforce gtx 1[0-9]{3}|arc a/.test(gpu)) tier = 3

  if (mobile) tier = (Math.min(tier, /apple gpu|adreno \(tm\) [7-9]\d{2}|mali-g7\d|immortalis/.test(gpu) ? 2 : 1)) as Tier
  if (memory <= 2 || cores <= 2) tier = Math.min(tier, 0) as Tier
  else if (memory < 4 || cores < 4) tier = Math.min(tier, 1) as Tier

  const q: Quality = { tier, mobile, ...PRESETS[tier] }
  // Phones get fewer particles than desktops of the same tier: smaller screen,
  // tighter thermal budget.
  if (mobile) {
    q.particles = Math.round(q.particles * 0.55)
    q.forest *= 0.7
    q.dprCap = Math.min(q.dprCap, 1.5)
  }
  const forced = debugParam('tier')
  if (forced && /^[0-3]$/.test(forced)) return { ...q, ...PRESETS[Number(forced) as Tier], tier: Number(forced) as Tier }
  return q
}

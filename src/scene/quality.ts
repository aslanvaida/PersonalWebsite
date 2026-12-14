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
  /** Additive night glow halo. */
  bloom: boolean
  bushes: number
  trees: number
  sheetSegments: [radial: number, height: number]
  domeRings: number
}

const PRESETS: Record<Tier, Omit<Quality, 'tier' | 'mobile'>> = {
  // DPR caps: 1.75 on desktop, 1.5 on phones (applied in detectQuality). The
  // adaptive scaler in the render loop moves between 1 and the cap.
  0: { particles: 8_000, dprCap: 1, bloom: false, bushes: 500, trees: 120, sheetSegments: [48, 60], domeRings: 10 },
  1: { particles: 18_000, dprCap: 1.5, bloom: false, bushes: 1000, trees: 220, sheetSegments: [72, 100], domeRings: 14 },
  2: { particles: 40_000, dprCap: 1.75, bloom: true, bushes: 1800, trees: 360, sheetSegments: [96, 140], domeRings: 18 },
  3: { particles: 60_000, dprCap: 1.75, bloom: true, bushes: 2600, trees: 480, sheetSegments: [128, 180], domeRings: 22 },
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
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
  try {
    const c = document.createElement('canvas')
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null
    if (!gl) return ''
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return String(name ?? '')
  } catch {
    return ''
  }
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
    q.dprCap = Math.min(q.dprCap, 1.5)
  }
  const forced = new URLSearchParams(location.search).get('tier')
  if (forced && /^[0-3]$/.test(forced)) return { ...q, ...PRESETS[Number(forced) as Tier], tier: Number(forced) as Tier }
  return q
}

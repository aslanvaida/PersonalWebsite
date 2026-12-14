/**
 * The UI palette fades between day and night with the scene lighting: every
 * colour token in styles.css is a day/night pair mixed by --n on <html>.
 * The render loop calls this with its smoothed night value each frame; it
 * only touches the DOM when the value has moved enough to be visible.
 */
let last = -1

/**
 * Backgrounds fade with --n; text colours use --nt, a steeper curve of the
 * same value, so text flips across mid-fade instead of passing through the
 * same grey as the panel behind it.
 */
export function setPaletteNight(n: number) {
  const v = Math.round(Math.min(1, Math.max(0, n)) * 200) / 200
  if (v === last) return
  last = v
  const x = Math.min(1, Math.max(0, (v - 0.4) / 0.2))
  const t = x * x * (3 - 2 * x)
  const root = document.documentElement.style
  root.setProperty('--n', String(v))
  root.setProperty('--nt', t.toFixed(3))
}

/** Visitor's day/night choice. Night is the default (and the fallback when storage is unavailable). */
const MODE_KEY = 'portfolio-mode'
export function readNightMode(): boolean {
  try {
    return localStorage.getItem(MODE_KEY) !== 'day'
  } catch {
    return true
  }
}
export function writeNightMode(night: boolean) {
  try {
    localStorage.setItem(MODE_KEY, night ? 'night' : 'day')
  } catch {
    // Private mode or storage disabled: the choice just isn't remembered.
  }
}

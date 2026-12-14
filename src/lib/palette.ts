/**
 * The UI palette fades between day and night with the scene lighting: every
 * colour token in styles.css is a day/night pair mixed by --n on <html>.
 * The render loop calls this with its smoothed night value each frame; it
 * only touches the DOM when the value has moved enough to be visible.
 */
let last = -1

export function setPaletteNight(n: number) {
  const v = Math.round(Math.min(1, Math.max(0, n)) * 200) / 200
  if (v === last) return
  last = v
  document.documentElement.style.setProperty('--n', String(v))
}

#!/usr/bin/env node
/**
 * WCAG AA contrast check for the day and night palettes (npm run contrast).
 *
 * Panels are translucent over a live 3D scene, so every text colour is checked
 * on each surface composited over the darkest and brightest scene colours
 * measured behind the UI (scripts/measure-backdrops.js). Keep the token values
 * below in step with :root in src/styles.css. Exits non-zero on any failure.
 */

// Measured on the production scene at 1440x900 (24px block averages behind
// every panel/card, all sections). Re-measure after changing the scene.
const BACKDROPS = {
  day: { dark: [25, 28, 25], bright: [230, 234, 234], heroDark: [44, 55, 48] },
  night: { dark: [0, 3, 3], bright: [231, 224, 234], heroDark: [0, 6, 11] },
}

const T = {
  day: {
    ink: '#0e2a24',
    ink2: '#3f5a52',
    accent: '#0f766e',
    accentHover: '#0b5e58',
    accentInk: '#0b5e58',
    accentInkHover: '#08443f',
    onAccent: '#ffffff',
    tagBg: [230, 242, 201, 1],
    tagInk: '#2f4a12',
    glass: [250, 253, 251, 0.78],
    glassStrong: [250, 253, 251, 0.94],
    fill: [255, 255, 255, 0.55],
    heroScrim: [247, 251, 250, 0.75],
  },
  night: {
    ink: '#f2fbf8',
    ink2: '#a9c9c3',
    accent: '#7fe3e0',
    accentHover: '#a8efec',
    accentInk: '#7fe3e0',
    accentInkHover: '#a8efec',
    onAccent: '#062026',
    tagBg: [127, 227, 224, 0.12],
    tagInk: '#d4f3ef',
    glass: [8, 24, 28, 0.74],
    glassStrong: [8, 24, 28, 0.86],
    fill: [0, 0, 0, 0.22],
    heroScrim: [8, 24, 28, 0.7],
  },
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const lin = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
const over = (top, under) => [0, 1, 2].map((k) => top[k] * top[3] + under[k] * (1 - top[3]))

let failures = 0
const rows = []
function check(mode, what, fg, bg, min = 4.5) {
  const r = ratio(typeof fg === 'string' ? hex(fg) : fg, bg)
  const ok = r >= min
  if (!ok) failures++
  rows.push(`${ok ? 'ok  ' : 'FAIL'} ${mode.padEnd(5)} ${r.toFixed(2).padStart(5)} (min ${min})  ${what}`)
}

for (const mode of ['day', 'night']) {
  const t = T[mode]
  const b = BACKDROPS[mode]
  for (const [scene, under] of [['dark scene', b.dark], ['bright scene', b.bright]]) {
    const surfaces = {
      'active panel (blurred)': over(t.glass, under),
      'card / inactive panel': over(t.glassStrong, under),
    }
    for (const [name, s] of Object.entries(surfaces)) {
      check(mode, `ink on ${name}, ${scene}`, t.ink, s)
      check(mode, `secondary on ${name}, ${scene}`, t.ink2, s)
      check(mode, `accent text on ${name}, ${scene}`, t.accentInk, s)
      check(mode, `accent text hover on ${name}, ${scene}`, t.accentInkHover, s)
      const filled = over(t.fill, s)
      check(mode, `secondary on inset fill on ${name}, ${scene}`, t.ink2, filled)
      check(mode, `ink on inset fill on ${name}, ${scene}`, t.ink, filled)
      check(mode, `tag text on tag, ${name}, ${scene}`, t.tagInk, over(t.tagBg, s))
    }
  }
  check(mode, 'button text on accent', t.onAccent, hex(t.accent))
  check(mode, 'button text on accent hover', t.onAccent, hex(t.accentHover))
  // Hero: name and invitation sit on the radial scrim; the role sits on its own pill.
  const heroBg = over(t.heroScrim, b.heroDark)
  check(mode, 'hero name on scrim, darkest hero backdrop', t.ink, heroBg)
  check(mode, 'hero invitation (accent italic) on scrim, darkest hero backdrop', t.accentInk, heroBg)
  check(mode, 'hero role on pill over scrim', t.accentInk, over(t.glassStrong, heroBg))
  // Location caption: secondary ink on its own glass chip over the raw scene
  // (no hero scrim down there); 75% opacity at night (70% dips under AA over the brightest show), full strength by day.
  for (const [scene, under] of [['dark scene', b.dark], ['bright scene', b.bright]]) {
    const chip = over(t.glassStrong, under)
    const a = mode === 'night' ? 0.75 : 1
    check(mode, `location caption on chip, ${scene}`, over([...hex(t.ink2), a], chip), chip)
  }
}

console.log(rows.join('\n'))
console.log(failures ? `\n${failures} pair(s) below WCAG AA` : '\nAll pairs meet WCAG AA (4.5:1 for text).')
process.exit(failures ? 1 : 0)

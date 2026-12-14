/**
 * Deterministic still for before/after comparisons of scene changes.
 * Dev server: `const m = await import('/scripts/still.js'); await m.still('name', beat)`
 * saves reference/compare/<name>.png (git-ignored). Stops the render loop,
 * pins time, night, light-show hue, quality level and pointer state, then renders one frame at 1280x800.
 */
export async function still(name, beat = 0, night = 1, t = 12.5) {
  const s = window.__scene
  s.stop()
  s.time = t
  s.u.uTime.value = t
  s.night = s.nightGoal = night
  s.u.uNight.value = night
  s.beat = s.beatGoal = beat
  s.u.uPush.value = 0
  s.u.uGlitch.value = 0
  s.u.uHue.value = 0.3
  s.setShed(0)
  s.rig.update(beat, t, false)
  s.lights.update(night, 0, 0)
  s.roof.update(night)
  s.forest.update(night)
  s.arch.update(t, night)
  const url = s.capture(1280, 800)
  const r = await fetch(`/__og-capture?name=${name}`, { method: 'POST', body: url })
  s.start()
  return r.status
}

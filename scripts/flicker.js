/**
 * Flicker check for the base of the falls (dev server, ?clean&perf).
 *
 *   const f = await import('/scripts/flicker.js')
 *   await f.record({ name: 'before-day', seconds: 5, cam: [6, 5, 22, 0, 1, 8], night: 0 })
 *
 * Grabs the canvas every animation frame for `seconds` while the scene runs
 * normally, cropped to `crop` (fractions of the canvas). Reports:
 *  - temporal: mean |I(t+1) - 2 I(t) + I(t-1)| in luma (0-255). Smooth motion
 *    keeps this low; flicker and popping (values that jump and come back)
 *    raise it;
 *  - pops: pixels per frame whose second difference exceeds 48;
 *  - worst: the highest per-frame pop count.
 * Saves frames 0..5 (consecutive) and one frame per second to
 * reference/compare/flicker-<name>-NN.png.
 */
export async function record({ name, seconds = 5, cam = null, night = null, crop = [0.3, 0.45, 0.7, 0.95], save = true }) {
  const s = window.__scene
  if (cam) window.__cam = cam
  if (night !== null) {
    s.nightGoal = night
    s.night = night
  }
  await new Promise((r) => setTimeout(r, 1500))
  const src = s.renderer.domElement
  const x0 = Math.round(src.width * crop[0])
  const y0 = Math.round(src.height * crop[1])
  const w = Math.round(src.width * (crop[2] - crop[0]))
  const h = Math.round(src.height * (crop[3] - crop[1]))
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  const frames = Math.round(seconds * 60)
  let a = null
  let b = null
  let sum = 0
  let n = 0
  let popsTotal = 0
  let worst = 0
  const saves = []
  const dts = []
  let last = performance.now()
  for (let f = 0; f < frames; f++) {
    await new Promise((r) => requestAnimationFrame(r))
    const now = performance.now()
    dts.push(now - last)
    last = now
    ctx.drawImage(src, x0, y0, w, h, 0, 0, w, h)
    const d = ctx.getImageData(0, 0, w, h).data
    const l = new Uint8Array(w * h)
    for (let i = 0, j = 0; j < l.length; i += 4, j++) l[j] = (d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19) >> 8
    if (a && b) {
      let e = 0
      let pops = 0
      for (let j = 0; j < l.length; j++) {
        const v = Math.abs(l[j] - 2 * b[j] + a[j])
        e += v
        if (v > 48) pops++
      }
      sum += e / l.length
      n++
      popsTotal += pops
      worst = Math.max(worst, pops)
    }
    a = b
    b = l
    if (save && (f < 6 || f % 60 === 0)) saves.push([f, cv.toDataURL('image/png')])
  }
  if (save)
    for (const [f, url] of saves) {
      await fetch(`/__og-capture?name=flicker-${name}-${String(f).padStart(3, '0')}`, { method: 'POST', body: url })
    }
  dts.sort((p, q) => p - q)
  return {
    name,
    temporal: +(sum / n).toFixed(3),
    popsPerFrame: +(popsTotal / n).toFixed(1),
    worst,
    px: w * h,
    dtP50: +dts[Math.floor(dts.length / 2)].toFixed(2),
    dtSpread: +(dts[Math.floor(dts.length * 0.95)] - dts[Math.floor(dts.length * 0.05)]).toFixed(2),
  }
}

/**
 * Deterministic variant: stops the loop and renders `frames` frames at a
 * fixed 1/60 s step, so timing jitter is excluded and only what the shaders
 * draw is measured. `hide` is a predicate over scene objects to hide first
 * (for isolating which layer flickers). Returns the same metrics.
 */
export function fixed({ frames = 120, crop = [0.1, 0.2, 0.9, 0.85], hide = null, dt = 1 / 60, dpr = null } = {}) {
  const s = window.__scene
  s.stop()
  if (dpr) {
    s.dpr = dpr
    s.resize()
  }
  const hidden = []
  if (hide)
    s.scene.traverse((o) => {
      if (o.visible && hide(o)) {
        o.visible = false
        hidden.push(o)
      }
    })
  const src = s.renderer.domElement
  const x0 = Math.round(src.width * crop[0])
  const y0 = Math.round(src.height * crop[1])
  const w = Math.round(src.width * (crop[2] - crop[0]))
  const h = Math.round(src.height * (crop[3] - crop[1]))
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  let a = null
  let b = null
  let sum = 0
  let n = 0
  let pops = 0
  for (let f = 0; f < frames; f++) {
    s.time += dt
    s.u.uTime.value = s.time
    s.rig.update(s.beat, s.time, false)
    s.lights.update(s.night, dt)
    s.roof.update(s.night)
    s.forest.update(s.night)
    s.arch.update(s.time, s.night)
    s.lights.render()
    ctx.drawImage(src, x0, y0, w, h, 0, 0, w, h)
    const d = ctx.getImageData(0, 0, w, h).data
    const l = new Uint8Array(w * h)
    for (let i = 0, j = 0; j < l.length; i += 4, j++) l[j] = (d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19) >> 8
    if (a && b) {
      let e = 0
      for (let j = 0; j < l.length; j++) {
        const v = Math.abs(l[j] - 2 * b[j] + a[j])
        e += v
        if (v > 48) pops++
      }
      sum += e / l.length
      n++
    }
    a = b
    b = l
  }
  hidden.forEach((o) => (o.visible = true))
  s.start()
  return { temporal: +(sum / n).toFixed(3), popsPerFrame: +(pops / n).toFixed(1) }
}

/** Renders `count` fixed-step frames of a crop, tiled 2 across at `zoom`x, and saves them as reference/compare/<name>.png. */
export async function strip({ name, count = 4, crop = [0.47, 0.62, 0.62, 0.9], zoom = 2, night = null } = {}) {
  const s = window.__scene
  s.stop()
  if (night !== null) s.night = s.nightGoal = s.u.uNight.value = night
  const src = s.renderer.domElement
  const x0 = Math.round(src.width * crop[0])
  const y0 = Math.round(src.height * crop[1])
  const w = Math.round(src.width * (crop[2] - crop[0]))
  const h = Math.round(src.height * (crop[3] - crop[1]))
  const cols = Math.min(count, 4)
  const cv = document.createElement('canvas')
  cv.width = w * zoom * cols
  cv.height = h * zoom * Math.ceil(count / cols)
  const ctx = cv.getContext('2d')
  ctx.imageSmoothingEnabled = false
  for (let f = 0; f < count; f++) {
    s.time += 1 / 60
    s.u.uTime.value = s.time
    s.lights.update(s.night, 1)
    s.roof.update(s.night)
    s.forest.update(s.night)
    s.rig.update(s.beat, s.time, false)
    s.lights.render()
    ctx.drawImage(src, x0, y0, w, h, (f % cols) * w * zoom, Math.floor(f / cols) * h * zoom, w * zoom, h * zoom)
  }
  s.start()
  await fetch(`/__og-capture?name=${name}`, { method: 'POST', body: cv.toDataURL('image/png') })
}

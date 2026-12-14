# Performance notes

Measured in the production build (`npm run build && npm run preview`, `?perf`),
Chromium in the Claude desktop browser pane on an Apple-silicon Mac,
viewport 1440×900, devicePixelRatio 2, quality tier 3. The display is 60 Hz.

- **fps / p95 / max**: requestAnimationFrame intervals over 3 s, parked on the section.
- **GPU ms**: `__scene.bench(40)` renders 40 frames back to back, forcing the GPU to finish each one with a 1-pixel `readPixels`. This shows the real frame cost, which vsync hides.
- **scroll**: a scripted, linear scroll from top to bottom over 10 s.

## Baseline (before)

| where    | fps  | p95 ms | max ms | frames > 25 ms | GPU ms/frame |
|----------|------|--------|--------|----------------|--------------|
| hero     | 60   | 17.4   | 18.8   | 0              | 15.6         |
| projects | 60   | 18.0   | 25.1   | 1              | 21.2         |
| contact  | 59   | 22.0   | 39.9   | 3              | 20.6         |
| scroll   | 58.4 | 20.6   | 96.6   | 7              | –            |

Per-object cost at projects (GPU ms saved by hiding it): particles 7.3,
waterfall sheets + halo 5.7, terraces 1.6, oculus/roof 0.9, sky 0.8, basin 0.3.

## After part 1 (same scene, same viewport)

| where    | fps | p95 ms | max ms | frames > 25 ms | GPU ms/frame | DPR  |
|----------|-----|--------|--------|----------------|--------------|------|
| hero     | 60  | 19.4   | 28.1   | 5 (first 3 s after load) | 9.9 | 1.75 |
| projects | 60  | 18.5   | 27.9   | 1              | 10.8         | 1.75 |
| contact  | 60  | 18.2   | 23.8   | 0              | 8.5          | 1.75 |
| scroll   | 60  | 18.1   | 29.6   | 5 (first pass only; 0 on repeat passes) | – | 1.75 |

What changed:

1. **React out of the frame path.** Scroll no longer schedules its own
   requestAnimationFrame; it hands the beat straight to the scene. `setState`
   on scroll now only fires when the active section or the day/night side
   changes. Count-ups write `textContent` instead of re-rendering per frame.
2. **One loop, one damped value.** The scene's loop is the only rAF. The beat
   is damped with `THREE.MathUtils.damp` (λ ≈ 9.05, the skill's 0.14 per
   60 Hz frame), and camera position and look-at both come from it.
3. **Backdrop blur.** Only the active section's panel blurs (12px), on a
   pseudo-element that never animates. Header, nav, scroll cue and tilt cards
   use an opaque tint. No blur on phones or GPU tiers 0–1. The panel reveal no
   longer animates `filter: blur()`.
4. **Overdraw.** Particles cut from 130k to 60k on the top tier (40k / 18k / 8k
   on lower tiers). Mist is fewer, larger sprites, and droplet sprites are
   capped at 18 px. Particle types are shuffled so the count can be lowered
   at runtime.
5. **Waterfall.** Three simplex-noise evaluations per pixel were replaced by
   two fetches from a strand texture baked once at startup. The two shells are
   single-sided (front / far wall) instead of DoubleSide.
6. **Adaptive quality.** DPR capped at 1.75 on desktop and 1.5 on phones. Every
   60 frames, slow averages first lower DPR (down to 1), then shed load:
   particles, foliage density, glow. Fast frames restore it.
7. **Hidden tab** stops the loop (unchanged). I tried halving the frame rate
   when the window was unfocused and idle, but in the desktop app that misfired:
   the throttled frames looked like GPU load to the adaptive scaler. Rendering
   only on demand isn't viable either, because the water never stops moving.
   Both were left out.

Draw calls: about 20 in total. No real-time shadows.

## After the scene rebuild (Part 2)

The rebuilt scene (lattice roof, instanced forest with alpha-to-coverage leaves,
viaduct and train, building, bridge, post chain with bloom/vignette/grain)
costs more per pixel than the Part 1 scene. First measurement on the
production build: hero 47 fps (GPU 19 ms at DPR 1.5). Fixes:

- Sky dome drawn after the opaque scene, so depth test rejects everything but
  the oculus (was a full-screen pass under the roof).
- Foliage instances sorted near-to-far from the hero camera so early-z
  rejects hidden leaves; no `discard` on the alpha-to-coverage path.
- Night show lighting in the foliage shader skipped by day.
- Mist sprites capped at 110 px.
- 2x instead of 4x MSAA on the HDR target (4x cost ~2.5 ms and forced DPR to 1.25).
- Adaptive scaler also reacts to missed vsyncs (>3 frames over 20.5 ms per 60),
  not only a slow average.

Production build, 1440x900, tier 3, settled DPR 1.5:

| where    | fps | p95 ms | max ms | frames >25 ms | GPU ms |
|----------|-----|--------|--------|---------------|--------|
| hero     | 60  | 18.6   | 28.4   | 4 (settling)  | 10.7   |
| projects | 60  | 17.5   | 28.6   | 1             | 10.6   |
| contact  | 60  | 17.5   | 17.8   | 0             | 13.9   |
| scroll 1 | 60  | 17.8   | 18.9   | 0             | –      |
| scroll 2 | 60  | 17.8   | 21.4   | 0             | –      |

Draw calls: 41 per frame including post passes (forest is 9 instanced meshes), ~0.73M triangles.

## Round 6: sharper scene and detailed train

Production build, 1440x900, tier 3, `scripts/measure-perf.js`.

Before (start of this round):

| where    | fps  | p95 ms | max ms | frames >25 ms | GPU ms | DPR  |
|----------|------|--------|--------|---------------|--------|------|
| hero     | 60   | 17.7   | 17.8   | 0             | 13.2   | 1.75 |
| projects | 60   | 17.6   | 18.1   | 0             | 12.6   | 1.75 |
| contact  | 60   | 18.1   | 18.6   | 0             | 12.8   | 1.75 |
| scroll 1 | 58.8 | 19.4   | 29.6   | 7             | –      | 1.75 |
| scroll 2 | 60   | 18.5   | 20.3   | 0             | –      | 1.5  |

After (branching foliage with a 2048 atlas and normal map, CAS sharpening,
reflective basin and glass, normal-mapped falls, new train and guideway):

| where    | fps | p95 ms | max ms | frames >25 ms        | GPU ms | DPR  |
|----------|-----|--------|--------|----------------------|--------|------|
| hero     | 60  | 17.7   | 29.1   | 2 (first secs after load) | 16.1 | 1.75 |
| projects | 60  | 17.6   | 17.8   | 0                    | 16.6   | 1.75 |
| contact  | 60  | 17.7   | 18.3   | 0                    | 15.7   | 1.75 |
| scroll 1 | 60  | 18.0   | 20.4   | 0                    | –      | 1.75 |
| scroll 2 | 60  | 18.2   | 20.3   | 0                    | –      | 1.75 |

A further 24 s idle on the hero after settling: 0 frames over 25 ms.

Decisions:
- MSAA stays at 2x. With 4x (`?msaa=4`) the scaler had to drop to DPR 1.25
  (hero 56.9 fps, 4 frames over 25 ms); 2x holds DPR 1.75, the sharper trade.
  CAS (strength 0.25) in the composite restores edge crispness.
- Adaptive DPR floor raised to 1.25; upgrades wait 4 s after a change so the
  scaler does not oscillate (the oscillation caused the old scroll hitches).
- Leaf normal mapping fades out beyond ~85 m and distant crowns drop up to 45%
  of their cards (whole cards collapse in the vertex shader), which pays for
  the denser near clusters. Mist particles 60k -> 44k on tier 3.
- Train: 6.1k triangles, 6 shared materials; closest camera pass 6.1 m.

## Round 7: flicker at the base of the falls

Measured with `scripts/flicker.js` `fixed()`: 120 frames at a fixed 1/60 s
step, DPR locked at 1.5, hero view, crop around the impact zone. "Pops" are
pixels per frame whose luma second difference (I(t+1) - 2I(t) + I(t-1))
exceeds 48, i.e. values that jump and come straight back.

| crop / mode   | before: mean | before: pops/frame | after: mean | after: pops/frame |
|---------------|--------------|--------------------|-------------|-------------------|
| base, day     | 4.44         | 2927               | 3.51        | 1375              |
| base, night   | 7.45         | 6630               | 5.53        | 3042              |
| wider, day    | 4.52         | 7176               | 3.80        | 4249              |
| wider, night  | 5.50         | 9782               | 4.18        | 4684              |

Four consecutive frames before/after (2x zoom, day and night) are in
`reference/compare/flicker/`. What remains is the intended downward motion of
the strands and the night colour bands.

Causes found (hiding layers one at a time: particles removed ~2/3 of pops):
- Impact spray respawned at full size and opacity; now grows and fades in.
- Droplets fell ~0.25 m per frame as short sprites capped at 16 px, so they
  strobed; they are now speed-length streaks (cap 40 px) at lower alpha.
- The streak texture modulated alpha at the column's grazing edges, where it
  is minified and scrolls ~12 m/s: a choppy diamond fringe. Modulation now
  fades out toward the silhouette.
- A pow-180 sun glint on the rippling basin made single-pixel sparkles that
  bloom turned into fireflies; the glint is broader and capped, the bloom
  downsample uses Karis weights, input is clamped at 4 and the threshold is
  1.5.
- The transparent basin rim had no renderOrder and could swap with the water;
  order is now water 1, rim 2, glass 3, falls 4/5, particles 6, glow 7.
- All water and particle animation reads one uTime; its dt is now smoothed
  (rAF jitter of a few ms made fast motion judder), hitches pass through.

After round 7 (night default, flicker fixes, soundscape), production build,
1440x900:

| where    | fps | p95 ms | max ms | frames >25 ms | GPU ms | DPR  |
|----------|-----|--------|--------|---------------|--------|------|
| hero     | 60  | 17.5   | 17.9   | 0             | 12.6   | 1.75 |
| projects | 60  | 17.4   | 17.8   | 0             | 13.6   | 1.75 |
| contact  | 60  | 17.4   | 17.9   | 0             | 15.7   | 1.75 |
| scroll 1 | 60  | 17.7   | 20.0   | 0             | –      | 1.75 |
| scroll 2 | 60  | 17.7   | 20.3   | 0             | –      | 1.75 |

## Round 8: startup (staged build)

Goal: keep the main thread free during load without changing the scene.

Changes: the scene builds in idle-time stages (sky/roof/lights → falls →
basin → forest → train/building), each compiling its programs with
`compileAsync` and uploading with an off-screen frame; the forest builder is a
generator that yields every ~8 ms (same random sequence, same trees); the leaf
atlas and normal map are drawn in a Web Worker on OffscreenCanvas; one
throwaway WebGL context instead of three for capability detection; a final
hidden frame with culling off uploads everything before the canvas fades in;
the sound engine and drawer load as separate chunks at idle; `m` components
with `LazyMotion` (main bundle 133 → 117 KB gzip); three.js in its own chunk.

Lighthouse on the live site, clean runs (nothing else using the GPU):

| run (two each) | performance | TBT | LCP |
|---|---|---|---|
| mobile, before | 87 / 90 | 490 / 420 ms | 1.1 / 0.9 s |
| mobile, after | 94 / 100 | 100 / 80 ms | 2.0 / 0.9 s |
| desktop, before | 98 / 99 | 120 / 60 ms | 0.3 / 0.3 s |
| desktop, after | 100 / 100 | 0 / 0 ms | 0.4 / 0.3 s |

Accessibility, best practices and SEO were 100 in all eight runs. The 2.0 s
mobile LCP was the first request after the deploy (cold CDN cache; FCP was
2.0 s too); the next run was 0.9 s.

Local production preview after the change: desktop 100 (TBT 0 ms, LCP 0.4 s);
mobile 90–100 (TBT 50–410 ms, LCP 0.9 s; the remaining long tasks are the
idle-time build slices, longest ~21 ms unthrottled).

Headless Chrome A/B against the previous build (`scripts/ab.js`, 1440x900,
DPR 1.75): the old build had a ~100 ms first visible frame (uploads); the new
one's first 150 frames are all under 19 ms. `scripts/measure-perf.js`: 60 fps
in hero, projects and contact, 0 frames over 25 ms in both scroll passes.

Visual check (`scripts/still.js`, pinned time/hue/quality): forest, roof,
train and building are pixel-identical before and after; the only differences
are in the water and particles, at the same level as two runs of the old code.

Note: measurements in a hidden or background browser tab are throttled and
are not comparable; earlier mobile 68 / desktop 66 scores came from a run where
another tab was rendering the scene at the same time.

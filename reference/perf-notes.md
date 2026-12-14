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

# Aslan Shaukat Vaida · portfolio

A single-page, scroll-driven portfolio. The background is a real-time WebGL scene inspired by an indoor rain vortex: a
40 m waterfall pouring through a glass oculus into a basin ringed by terraced forest. As you scroll, the camera spirals up
around the falls and each section appears as a glass panel at its own point on the path. The night light-show is the
default look (it peaks at the Contact section); the sun/moon toggle switches to daylight and the choice is remembered.

Everything in the scene is procedural (Three.js, no photos or downloaded models). All content is real DOM text.

## Quick start

Needs Node 20+.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ locally
npm run lint       # oxlint
```

## Editing content

All text lives in **`src/content/portfolio.ts`**. Nothing in `src/scene` needs to change when you update it.

- `profile`: name, role, hero invitation, split-flap board text, emails, links, bio, résumé file name.
- `publication`, `education`, `experience`, `hackathons`, `projects`, `leadership`, `skills`.
- Each project / hackathon is an `Entry`: `bullets` (2–3, shown on the card), `details` (shown in the drawer), `stack`,
  `metrics` (numbers that count up), `links`.
- Leave a field out rather than filling it with a placeholder. A missing `date` or `links` simply isn't shown.
- `sections` sets the order of the scroll beats and the side progress dots. If you add or remove a section, also update
  the keyframes in `src/scene/CameraRig.ts` (one per section).

The build also generates a plain-HTML `<noscript>` version of the whole page from this file (`build/plugins.ts`), so
visitors without JavaScript and simple crawlers still get every fact.

### Files you need to add

- **`public/resume.pdf`**: the résumé. The header, About and Contact buttons link to it.
- `public/og.jpg` is the social preview image (1200×630), rendered from the scene. Replace it if you like.

## Deploying

The output is a static site in `dist/`.

**Vercel**: import the repo. Framework preset "Vite", build `npm run build`, output `dist`. Nothing else is needed.

**GitHub Pages**: `.github/workflows/deploy.yml` builds and deploys on every push to `main`.

1. Push to a GitHub repo, then go to Settings → Pages → Source: "GitHub Actions".
2. The workflow sets `BASE_PATH=/<repo-name>/`. If the repo is named `<user>.github.io`, the site is served from the root
   automatically.

**Absolute social-preview URLs**: link previews (LinkedIn, Slack, X) need an absolute image URL. Set `SITE_URL` at build
time, for example `SITE_URL=https://aslanvaida.github.io npm run build`, or add it to the workflow's `env`. This also adds
`og:url` and a canonical link.

## How it's built

```
src/
  content/portfolio.ts   all content (typed)
  scene/                 Three.js scene, no React
    VortexScene.ts       renderer, the single render loop, pointer, splashes, adaptive quality
    CameraRig.ts         scroll keyframes, eased spiral flight, 360° projects orbit
    Roof.ts              lathe funnel roof, conformal diamond lattice shader, oculus rim
    Waterfall.ts         water column shader (streak texture, aqua edges)
    Particles.ts         GPU particles: droplets, spray, mist, click splashes
    Basin.ts             basin water with foam rings, walkway, glass balustrade, people
    Forest.ts            stepped terraces, green walls, instanced leaf-card plants with wind
    foliageAtlas.ts      procedural leaf atlas (broadleaf, frond, needles, vine)
    Architecture.ts      viaduct and looping train, white-slab building, green-glass bridge
    layout.ts            shared plan positions (viaduct line, kept-open sightlines)
    Post.ts              one post pass: half-res bloom, ACES, vignette, grain
    LightShow.ts         lights, fog, day ↔ night blend, light-show colour
    Sky.ts               procedural sky and PMREM environment map
    PerfOverlay.ts       ?perf frame-time overlay
    quality.ts           device / GPU tier detection
    shared.ts            shared uniforms and GLSL (noise, haze, palette, pointer push)
  ui/                    React overlay (sections, drawer, header, progress nav)
  lib/                   scroll → beat mapping, palette night value, soundscape, hooks
build/plugins.ts         noscript generator, dev-only capture endpoint
scripts/                 contrast check and backdrop measurement
reference/               reference photo, side-by-side comparisons, performance notes
```

- **Scroll**: native scrolling (no scroll-jacking). `useScrollBeat` turns scroll position into a continuous beat
  (beat *i* = section *i* centred), and the render loop eases toward it each frame.
- **Interaction**: moving the pointer pushes the particles and bends the water sheet, with a decaying wake. Clicking
  empty space throws a splash, with a ripple ring if it lands in the basin. The sun/moon button switches the light-show
  between night (the default) and day. The speaker button plays a quiet generative soundscape made with the Web Audio
  API (`src/lib/soundscape.ts`): a faint water hush, sparse kalimba plinks from a major pentatonic scale, a bubbly
  "bloop" when you click the water, a drop tick on project-card hover and a soft two-note chime per section (warmer and
  lower at night). Sound is off by default; the slider button next to it sets the volume. Interaction sounds are skipped
  with reduced motion.
- **Performance**: three.js is code-split and starts when the browser is idle. Shaders compile asynchronously. One
  render loop drives everything (no React state per frame). Particle motion runs entirely in the vertex shader.
  Foliage is instanced (about 40 draw calls per frame in all). The device-pixel ratio is capped (1.75 desktop, 1.5
  phones) and stepped down automatically if frames slow, then particles, foliage and bloom are shed. Rendering pauses
  while the tab is hidden. Numbers are in `reference/perf-notes.md`.
- **Device tiers** (`quality.ts`): 60k particles on strong desktop GPUs, 40k on mid-range, 18k and 8k below that.
  Tiers 0–1 skip the post pass. Software renderers (SwiftShader, llvmpipe) and browsers without WebGL get the static
  CSS background, with all content intact.
- **Accessibility**: semantic headings and landmarks, a skip link, keyboard-reachable cards, a native `<dialog>` drawer
  (focus trap, Esc to close, focus returned to the card), visible focus rings, and a live region for the copy-email
  button. With `prefers-reduced-motion`, the camera flight is replaced by a near-still wide view and panels simply fade.

### Testing switches

| URL parameter | Effect |
|---|---|
| `?tier=0` … `?tier=3` | Force a quality tier (also forces the 3D scene on) |
| `?webgl=0` | Show the no-WebGL fallback |
| `?motion=reduce` | Behave as if `prefers-reduced-motion` is set |
| `?perf` | Frame-time overlay (fps, worst frame, draw calls, DPR); exposes `window.__perf` and `window.__scene` |
| `?clean` | Hide the UI and show the scene only (for reference captures) |

### Colour and contrast

The UI has a day palette and a night palette. Each colour token in `:root` (`src/styles.css`) is a day/night pair
mixed by `--n`, which the render loop sets from the same night value that drives the scene lighting. Night is the
default (`--n: 1`); an inline script in `index.html` applies a saved daytime choice before first paint.

After changing a colour token, or after a scene change that makes the backdrop darker or brighter:

1. If the scene changed, re-measure the backdrop behind the panels. Run `npm run dev`, open `/?perf`, and in the
   console run `const m = await import('/scripts/measure-backdrops.js'); await m.panels()`. Toggle the night
   light-show and run it again. Copy the darkest and brightest values into `BACKDROPS` in `scripts/contrast.mjs`.
2. Copy any changed token values into `T` in `scripts/contrast.mjs`.
3. Run `npm run contrast`. It checks every text colour against every surface composited over the measured scene, in
   both modes, and fails below WCAG AA (4.5:1).

### Regenerating the OG image

With `npm run dev` running, the dev server accepts a PNG data URL at `POST /__og-capture` and writes it to
`public/og.png` (or to `reference/compare/<name>.png` with `?name=<name>`). In the browser console,
`window.__scene.capture(1200, 630)` renders the current view at that size (`window.__scene` is exposed in dev and
with `?perf`). The committed image was captured this way and converted to JPEG.

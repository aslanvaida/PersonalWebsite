# Aslan Shaukat Vaida · portfolio

**Live:** https://aslanvaida.vercel.app

![The night hero: the name over a 3D rain vortex at night](docs/hero-night.jpg)

A single-page, scroll-driven portfolio. The background is a real-time WebGL scene inspired by an indoor rain vortex: a
40 m waterfall pouring through a glass oculus into a basin ringed by terraced forest. As you scroll, the camera spirals up
around the falls and each section appears as a glass panel at its own point on the path. The night light-show is the
default look (it peaks at the Contact section); the sun/moon toggle switches to daylight and the choice is remembered.

Everything in the scene is procedural (Three.js, no photos or downloaded models). All content is real DOM text.

**Stack:** Three.js (custom GLSL shaders), React 19, TypeScript, Vite, Framer Motion, Web Audio. Hosted on Vercel.

## Quick start

Needs Node 26 (pinned in `package.json` `engines`).

```bash
npm ci
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ locally
npm run lint       # oxlint
npm run contrast   # WCAG AA check of every text colour, day and night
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

### Résumé and preview image

- **`public/resume.pdf`**: the résumé. The header, About and Contact download buttons only appear when this file exists
  at build time, so the site never shows a broken link. Add the PDF, commit, push, and the next deploy shows them.
- `public/og.jpg` is the social preview image (1200×630), rendered from the scene. Replace it if you like.

## Deploying

The site is deployed on Vercel from the `main` branch: every push to `main` deploys to production, and every other
branch or pull request gets a preview URL. `vercel.json` sets the build (`npm run build` → `dist`), long-lived caching
for hashed assets and fonts, and security headers.

**Absolute social-preview URLs**: link previews (LinkedIn, Slack, X) need absolute URLs. At build time, `og:image`,
`twitter:image`, `og:url` and the canonical link are rewritten to `PRODUCTION_URL` in `build/plugins.ts`
(https://aslanvaida.vercel.app). A `SITE_URL` environment variable overrides it.

**Custom domain**: in the Vercel project, Settings → Domains → Add, then add the DNS records it shows at your registrar.
Once the domain is active, change `PRODUCTION_URL` in `build/plugins.ts` (or set `SITE_URL` in Vercel's environment
variables) and redeploy, so link previews use the new domain.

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
    PerfOverlay.ts       ?perf frame-time overlay (debug builds only)
    quality.ts           device / GPU tier detection
    shared.ts            shared uniforms and GLSL (noise, haze, palette, pointer push)
  ui/                    React overlay (sections, drawer, header, progress nav)
  lib/                   scroll → beat mapping, palette night value, soundscape, hooks
build/plugins.ts         noscript generator, absolute social URLs, dev-only capture endpoint
scripts/                 contrast check; backdrop, frame-time, flicker and startup A/B measurement; deterministic stills
docs/                    performance notes, README screenshot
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
- **Startup**: the page (hero text, board, buttons) is plain DOM and renders before any 3D work. The scene is built in
  stages during idle time (`VortexScene.build`): sky, roof and lights, then the falls, basin, forest and the
  train/building, each compiling its shaders and uploading its buffers off-screen; the forest builder is a generator
  that yields every ~8 ms. The 2048² leaf atlas and its normal map are drawn in a Web Worker on OffscreenCanvas
  (`atlas.worker.ts`) and come back as ImageBitmaps. A last hidden frame with culling off uploads everything, so the
  first scroll doesn't hitch, and then the canvas fades in once. three.js has its own long-cached chunk; the sound
  engine and project drawer are separate chunks fetched at idle.
- **Performance**: three.js is code-split and starts when the browser is idle. Shaders compile asynchronously. One
  render loop drives everything (no React state per frame). Particle motion runs entirely in the vertex shader.
  Foliage is instanced (about 40 draw calls per frame in all). The device-pixel ratio is capped (1.75 desktop, 1.5
  phones) and stepped down automatically if frames slow, then particles, foliage and bloom are shed. Rendering pauses
  while the tab is hidden. Numbers are in `docs/perf-notes.md`.
- **Device tiers** (`quality.ts`): 60k particles on strong desktop GPUs, 40k on mid-range, 18k and 8k below that.
  Tiers 0–1 skip the post pass. Software renderers (SwiftShader, llvmpipe) and browsers without WebGL get the static
  CSS background, with all content intact.
- **Accessibility**: semantic headings and landmarks, a skip link, keyboard-reachable cards, a native `<dialog>` drawer
  (focus trap, Esc to close, focus returned to the card), visible focus rings, and a live region for the copy-email
  button. With `prefers-reduced-motion`, the camera flight is replaced by a near-still wide view and panels simply fade.

### Testing switches

The `?perf`, `?clean` and `?tier` switches only exist in `npm run dev`. The deployed site ignores them. To measure a
production build locally with them, build with `VITE_DEBUG_TOOLS=1 npm run build` (never on Vercel).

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
`public/og.png` (or to `reference/compare/<name>.png` with `?name=<name>`; `reference/` is git-ignored). In the browser console,
`window.__scene.capture(1200, 630)` renders the current view at that size (`window.__scene` is exposed in dev and
with `?perf`). The committed image was captured this way and converted to JPEG.

# Aslan Shaukat Vaida · portfolio

A single-page, scroll-driven portfolio. The background is a real-time WebGL scene inspired by an indoor rain vortex: a
40 m waterfall pouring through a glass oculus into a basin ringed by terraced forest. As you scroll, the camera spirals up
around the falls and each section appears as a glass panel at its own point on the path. At the Contact section the
night light-show starts.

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

- `profile`: name, tagline, email, links, bio, résumé file name.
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
    VortexScene.ts       renderer, render loop, pointer, splashes, adaptive resolution
    CameraRig.ts         scroll keyframes, eased spiral flight, 360° projects orbit
    Waterfall.ts         water sheet shader (+ night glow halo)
    Particles.ts         GPU particles: droplets, spray, mist, click splashes
    Basin.ts             churning water, caustics, ripples, acrylic rim
    Oculus.ts            oculus ring, glass roof, triangulated steel lattice
    Terraces.ts          stepped terraces, instanced foliage with wind sway, walkways, lamps
    LightShow.ts         lights, fog, day ↔ night blend, light-show colour
    Sky.ts               procedural sky and PMREM environment map
    quality.ts           device / GPU tier detection
    shared.ts            shared uniforms and GLSL (noise, palette, pointer push)
  ui/                    React overlay (sections, drawer, header, progress nav)
  lib/                   scroll → beat mapping, ambient sound, hooks
build/plugins.ts         noscript generator, dev-only OG capture endpoint
```

- **Scroll**: native scrolling (no scroll-jacking). `useScrollBeat` turns scroll position into a continuous beat
  (beat *i* = section *i* centred), and the render loop eases toward it each frame.
- **Interaction**: moving the pointer pushes the particles and bends the water sheet, with a decaying wake. Clicking
  empty space throws a splash, with a ripple ring if it lands in the basin. The sun/moon button switches the light-show
  on or off at any time. The speaker button plays rushing-water ambience generated with the Web Audio API. Sound is
  off by default.
- **Performance**: three.js is code-split and starts when the browser is idle. Shaders compile asynchronously. Particle
  motion runs entirely in the vertex shader. Foliage is instanced. The device-pixel ratio is capped per tier and
  stepped down automatically if frames slow. Rendering pauses while the tab is hidden.
- **Device tiers** (`quality.ts`): roughly 130k particles on strong desktop GPUs, 80k on mid-range, 36k on weak
  GPUs, about half that on phones. Software renderers (SwiftShader, llvmpipe) and browsers without WebGL get the static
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

### Regenerating the OG image

With `npm run dev` running, the dev server accepts a PNG data URL at `POST /__og-capture` and writes it to
`public/og.png`. In the browser console, `window.__scene.capture(1200, 630)` renders the current view at that size
(`window.__scene` is only exposed in dev). The committed image was captured this way and converted to JPEG.

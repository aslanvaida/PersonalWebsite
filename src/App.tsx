import { domAnimation, LazyMotion, MotionConfig } from 'framer-motion'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { profile, sections, type Entry } from './content/portfolio'
import { readVolume, writeVolume } from './lib/soundPrefs'
import type { Soundscape } from './lib/soundscape'
import { debugParam } from './lib/debug'
import { usePrefersReducedMotion } from './lib/usePrefersReducedMotion'
import { readNightMode, setPaletteNight, writeNightMode } from './lib/palette'
import { useScrollBeat } from './lib/useScrollBeat'
import { isSoftwareRenderer, webglAvailable } from './scene/quality'
import type { VortexScene } from './scene/VortexScene'
import Header from './ui/Header'
import ProgressNav from './ui/ProgressNav'
import About from './ui/sections/About'
import Contact from './ui/sections/Contact'
import Experience from './ui/sections/Experience'
import Hackathons from './ui/sections/Hackathons'
import Hero from './ui/sections/Hero'
import Leadership from './ui/sections/Leadership'
import Projects from './ui/sections/Projects'
import Research from './ui/sections/Research'

const SceneCanvas = lazy(() => import('./ui/SceneCanvas'))

const ids = sections.map((s) => s.id)
const YEAR = new Date().getFullYear()
/** Night is the main look; the light-show peaks on the way to Contact (beat 7). */
const showPeak = (b: number) => Math.min(1, Math.max(0, (b - 6.35) / 0.6))

/** Clicks on these never trigger a background splash. */
const INTERACTIVE = 'a, button, input, summary, details, dialog, .panel, .card, .panel-lite, .site-header, .progress'

const loadSound = () => import('./lib/soundscape')
const loadDrawer = () => import('./ui/Drawer')
const Drawer = lazy(loadDrawer)
const whenIdle = (cb: () => void) => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(cb, { timeout: 4000 })
  else setTimeout(cb, 2000)
}

export default function App() {
  const reducedMotion = usePrefersReducedMotion()
  const [webgl] = useState(() => {
    if (typeof window === 'undefined') return false
    const param = new URLSearchParams(location.search)
    if (param.get('webgl') === '0') return false
    if (!webglAvailable()) return false
    // ?tier=N forces the scene on (debug builds); otherwise skip software GPUs.
    return debugParam('tier') !== null || !isSoftwareRenderer()
  })
  const [sceneFailed, setSceneFailed] = useState(false)
  const scene = useRef<VortexScene | null>(null)
  const beatRef = useRef(0)
  const [night, setNight] = useState(readNightMode)
  const [sound, setSound] = useState(false)
  const [volume, setVolume] = useState(readVolume)
  const [drawer, setDrawer] = useState<Entry | null>(null)
  // The drawer's code loads on first use (or at idle, see below).
  const [drawerUsed, setDrawerUsed] = useState(false)
  const opener = useRef<HTMLElement | null>(null)

  const nightRef = useRef(night)
  useLayoutEffect(() => {
    nightRef.current = night
  }, [night])

  const applyNight = useCallback((b: number) => {
    const target = nightRef.current ? 1 : 0
    // Without the WebGL scene (unsupported, or before it loads) the palette
    // is set directly.
    if (scene.current) {
      scene.current.setNightTarget(target)
      scene.current.setShowPeak(showPeak(b))
    } else setPaletteNight(target)
  }, [])

  const onBeat = useCallback(
    (b: number) => {
      beatRef.current = b
      scene.current?.setBeat(b)
      applyNight(b)
    },
    [applyNight],
  )
  const active = useScrollBeat(ids, onBeat)

  useEffect(() => applyNight(beatRef.current), [night, applyNight])
  const toggleNight = useCallback(() => {
    setNight((n) => {
      writeNightMode(!n)
      return !n
    })
  }, [])

  // Only the active section's panel gets the frosted-glass blur (see styles.css).
  useEffect(() => {
    const el = document.getElementById(ids[active])
    el?.classList.add('is-active')
    return () => el?.classList.remove('is-active')
  }, [active])

  // Soundscape: off by default, built on the first click of the toggle. The
  // engine is its own chunk, fetched once the page is idle so it is already
  // here (synchronously) when the toggle is clicked: Safari only starts audio
  // inside the click itself.
  const audio = useRef<Soundscape | null>(null)
  const soundMod = useRef<typeof import('./lib/soundscape') | null>(null)
  useEffect(() => {
    whenIdle(() => {
      void loadSound().then((m) => (soundMod.current = m))
      void loadDrawer()
    })
  }, [])
  useEffect(() => {
    if (!sound && !audio.current) return
    const go = (m: typeof import('./lib/soundscape')) => {
      soundMod.current = m
      audio.current ??= new m.Soundscape()
      audio.current.setNight(nightRef.current)
      audio.current.setVolume(volume)
      void audio.current.setEnabled(sound)
    }
    if (soundMod.current) go(soundMod.current)
    else void loadSound().then(go)
    // Volume and night have their own effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sound])
  useEffect(() => {
    audio.current?.setVolume(volume)
    writeVolume(volume)
  }, [volume])
  useEffect(() => audio.current?.setNight(night), [night])
  useEffect(() => () => audio.current?.dispose(), [])

  // Interaction sounds (skipped with reduced motion): a soft chime on
  // arriving at a section, a tiny drop tick on project-card hover.
  const reducedRef = useRef(reducedMotion)
  useLayoutEffect(() => {
    reducedRef.current = reducedMotion
  }, [reducedMotion])
  const firstSection = useRef(true)
  useEffect(() => {
    if (firstSection.current) {
      firstSection.current = false
      return
    }
    if (!reducedRef.current) audio.current?.chime(active)
  }, [active])
  useEffect(() => {
    let last: Element | null = null
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const card = (e.target as Element | null)?.closest('#projects .card') ?? null
      if (card && card !== last && !reducedRef.current) audio.current?.tick()
      last = card
    }
    document.addEventListener('pointerover', over)
    return () => document.removeEventListener('pointerover', over)
  }, [])

  const onScene = useCallback(
    (s: VortexScene | null) => {
      scene.current = s
      if (s) {
        s.snapBeat(beatRef.current)
        s.snapNight(nightRef.current ? 1 : 0)
        applyNight(beatRef.current)
      }
    },
    [applyNight],
  )

  // Pointer moves the water; clicks / taps on empty space splash.
  useEffect(() => {
    const move = (e: PointerEvent) => scene.current?.pointerMove(e.clientX, e.clientY)
    const leave = () => scene.current?.pointerLeave()
    const click = (e: MouseEvent) => {
      const t = e.target as Element | null
      if (t?.closest(INTERACTIVE)) return
      if (scene.current?.splashAt(e.clientX, e.clientY) && !reducedRef.current) audio.current?.bloop()
    }
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    window.addEventListener('blur', leave)
    window.addEventListener('click', click)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
      window.removeEventListener('blur', leave)
      window.removeEventListener('click', click)
    }
  }, [])

  const go = useCallback(
    (id: string) => {
      const el = document.getElementById(id)
      if (!el) return
      const top = id === 'hero' ? 0 : el.offsetTop + el.offsetHeight / 2 - window.innerHeight / 2
      window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion ? 'auto' : 'smooth' })
      // Move focus for keyboard and screen-reader users without a second jump.
      const heading = el.querySelector<HTMLElement>('h1, h2')
      if (heading) {
        heading.setAttribute('tabindex', '-1')
        heading.focus({ preventScroll: true })
      }
    },
    [reducedMotion],
  )

  const openEntry = useCallback((e: Entry, from: HTMLElement) => {
    opener.current = from
    setDrawerUsed(true)
    setDrawer(e)
  }, [])
  const closeEntry = useCallback(() => {
    setDrawer(null)
    opener.current?.focus({ preventScroll: true })
  }, [])

  const show3d = webgl && !sceneFailed

  return (
    <MotionConfig reducedMotion={reducedMotion ? 'always' : 'never'}>
      {/* m.* components with only the DOM animation features: a smaller bundle than motion.* */}
      <LazyMotion features={domAnimation} strict>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <div className="backdrop" aria-hidden="true" />
      {show3d && (
        <Suspense fallback={null}>
          <SceneCanvas reducedMotion={reducedMotion} onScene={onScene} onFail={() => setSceneFailed(true)} />
        </Suspense>
      )}
      <div className="scrim" aria-hidden="true" />
      <Header
        night={night}
        onToggleNight={toggleNight}
        sound={sound}
        onToggleSound={() => setSound((s) => !s)}
        volume={volume}
        onVolume={setVolume}
        showSceneControls={show3d}
        go={go}
      />
      <ProgressNav active={active} go={go} />
      <main id="content">
        <Hero go={go} />
        <About />
        <Research />
        <Experience />
        <Hackathons onOpen={openEntry} />
        <Projects onOpen={openEntry} />
        <Leadership />
        <Contact />
      </main>
      <div className="outro" aria-hidden="true" />
      <footer className="site-footer">
        <p className="footer-emails">
          {profile.emails.map(({ label, address }) => (
            <span key={address}>
              {label}: <a href={`mailto:${address}`}>{address}</a>
            </span>
          ))}
        </p>
        <p>
          © {YEAR} {profile.name}. Built with React and Three.js.
        </p>
        <p>The background is a procedural recreation of the Rain Vortex at Jewel Changi Airport, Singapore. No photos, no downloaded models.</p>
      </footer>
      {drawerUsed && (
        <Suspense fallback={null}>
          <Drawer entry={drawer} onClose={closeEntry} />
        </Suspense>
      )}
      </LazyMotion>
    </MotionConfig>
  )
}

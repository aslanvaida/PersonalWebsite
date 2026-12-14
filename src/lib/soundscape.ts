/**
 * Gentle generative soundscape, synthesised with the Web Audio API (no audio
 * files). Off by default; the AudioContext is created on the first click of
 * the sound toggle.
 *
 *  - Hush: band-passed pink noise breathing on a slow LFO, far in the back.
 *  - Plinks: kalimba / music-box notes (a sine body plus a short decaying
 *    triangle and a faint inharmonic tine) picked from a major pentatonic
 *    scale every 1.5–4 s, like droplets turning into music.
 *  - Interactions: a bubbly "bloop" for clicks on the water, a tiny drop tick
 *    for project-card hovers, and a soft two-note chime on arriving at a new
 *    section (an original figure that walks through the scale).
 *  - Night: warmer, lower root and more reverb.
 *
 * Everything runs through one master gain (0.12–0.18 at the default volume)
 * that fades in over 2 s.
 */

const DAY_ROOT = 523.25 // C5
const NIGHT_ROOT = 349.23 // F4: warmer and lower
/** Major pentatonic in semitones. */
const PENTA = [0, 2, 4, 7, 9]
/** Two-note section chimes as scale steps (index into the pentatonic, may exceed one octave). */
const CHIMES: [number, number][] = [
  [2, 4], // Hero
  [3, 5], // About
  [4, 7], // Research
  [1, 4], // Experience
  [3, 6], // Hackathons
  [5, 7], // Projects
  [2, 5], // Leadership
  [4, 9], // Contact: the widest, a little lift at the end
]
/** Master gain at volume 1; the default volume of 0.5 gives 0.15. */
const MAX_GAIN = 0.3

const step = (root: number, s: number) => {
  const oct = Math.floor(s / PENTA.length)
  const deg = ((s % PENTA.length) + PENTA.length) % PENTA.length
  return root * Math.pow(2, oct + PENTA[deg] / 12)
}

export class Soundscape {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private dry: GainNode | null = null
  /** Reverb input (send). */
  private wet: AudioNode | null = null
  private wetGain: GainNode | null = null
  private on = false
  private volume = 0.5
  private night = true
  private timer = 0
  private lastNote = -1

  private build() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const master = ctx.createGain()
    master.gain.value = 0
    // Gentle bus compression keeps overlapping plinks from ever getting loud.
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -24
    comp.ratio.value = 3
    comp.attack.value = 0.01
    comp.release.value = 0.3
    master.connect(comp).connect(ctx.destination)

    // Reverb: generated stereo impulse, exponentially decaying noise.
    const verb = ctx.createConvolver()
    const len = Math.round(ctx.sampleRate * 3.2)
    const ir = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2)
    }
    verb.buffer = ir
    const dry = ctx.createGain()
    const wet = ctx.createGain()
    dry.gain.value = 0.85
    wet.gain.value = this.night ? 0.55 : 0.32
    dry.connect(master)
    verb.connect(wet).connect(master)

    // Hush: pink noise (Paul Kellet's filter) through a soft band-pass.
    const nlen = ctx.sampleRate * 6
    const nb = ctx.createBuffer(2, nlen, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = nb.getChannelData(ch)
      let b0 = 0
      let b1 = 0
      let b2 = 0
      for (let i = 0; i < nlen; i++) {
        const w = Math.random() * 2 - 1
        b0 = 0.99765 * b0 + w * 0.099046
        b1 = 0.963 * b1 + w * 0.2965164
        b2 = 0.57 * b2 + w * 1.0526913
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12
      }
    }
    const noise = ctx.createBufferSource()
    noise.buffer = nb
    noise.loop = true
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 850
    band.Q.value = 0.6
    const hushGain = ctx.createGain()
    hushGain.gain.value = 0.16
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.06
    const lfoDepth = ctx.createGain()
    lfoDepth.gain.value = 0.06
    lfo.connect(lfoDepth).connect(hushGain.gain)
    const lfo2 = ctx.createOscillator()
    lfo2.frequency.value = 0.023
    const lfo2Depth = ctx.createGain()
    lfo2Depth.gain.value = 300
    lfo2.connect(lfo2Depth).connect(band.frequency)
    noise.connect(band).connect(hushGain).connect(master)
    noise.start()
    lfo.start()
    lfo2.start()

    this.ctx = ctx
    this.master = master
    this.dry = dry
    this.wet = verb
    this.wetGain = wet
    document.addEventListener('visibilitychange', this.onVisibility)
  }

  private onVisibility = () => {
    if (!this.ctx) return
    if (document.hidden) void this.ctx.suspend()
    else if (this.on) void this.ctx.resume()
  }

  private target() {
    return MAX_GAIN * this.volume
  }

  async setEnabled(on: boolean) {
    this.on = on
    if (on && !this.ctx) this.build()
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    const t = ctx.currentTime
    master.gain.cancelScheduledValues(t)
    master.gain.setValueAtTime(master.gain.value, t)
    window.clearTimeout(this.timer)
    if (on) {
      await ctx.resume()
      master.gain.linearRampToValueAtTime(this.target(), ctx.currentTime + 2)
      this.timer = window.setTimeout(this.plinkLoop, 1200)
    } else {
      master.gain.linearRampToValueAtTime(0, t + 0.6)
      window.setTimeout(() => {
        if (!this.on) void ctx.suspend()
      }, 700)
    }
  }

  /** 0..1; 0.5 is the default (master gain 0.15). */
  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v))
    const ctx = this.ctx
    if (!ctx || !this.master || !this.on) return
    this.master.gain.setTargetAtTime(this.target(), ctx.currentTime, 0.08)
  }

  setNight(night: boolean) {
    this.night = night
    const ctx = this.ctx
    if (!ctx || !this.wetGain) return
    this.wetGain.gain.setTargetAtTime(night ? 0.55 : 0.32, ctx.currentTime, 0.8)
  }

  private get root() {
    return this.night ? NIGHT_ROOT : DAY_ROOT
  }

  /** One kalimba / music-box note into the dry + reverb buses. */
  private plink(freq: number, when: number, level = 1) {
    const ctx = this.ctx
    if (!ctx || !this.dry || !this.wet) return
    const out = ctx.createGain()
    out.gain.value = level * 0.42
    out.connect(this.dry)
    out.connect(this.wet)
    const pan = ctx.createStereoPanner()
    pan.pan.value = (Math.random() - 0.5) * 0.8
    pan.connect(out)

    const voice = (type: OscillatorType, f: number, peak: number, decay: number, detune: number) => {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = f
      o.detune.value = detune
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, when)
      g.gain.linearRampToValueAtTime(peak, when + 0.004)
      g.gain.exponentialRampToValueAtTime(0.0001, when + decay)
      o.connect(g).connect(pan)
      o.start(when)
      o.stop(when + decay + 0.05)
    }
    const decay = this.night ? 1.9 : 1.4
    voice('sine', freq, 0.6, decay, 3)
    voice('triangle', freq, 0.28, 0.16, -4)
    // Faint inharmonic tine partial, very short: the "pling" of a kalimba.
    voice('sine', freq * 5.4, 0.05, 0.06, 0)
    window.setTimeout(() => out.disconnect(), (when - ctx.currentTime + decay + 0.3) * 1000)
  }

  private plinkLoop = () => {
    if (!this.on || !this.ctx) return
    const ctx = this.ctx
    // Random walk over the scale so phrases feel melodic rather than random.
    let s = this.lastNote < 0 ? 2 + Math.floor(Math.random() * 4) : this.lastNote + Math.round((Math.random() - 0.5) * 4)
    s = Math.min(8, Math.max(0, s))
    this.lastNote = s
    const t = ctx.currentTime + 0.02
    this.plink(step(this.root, s), t, 0.8 + Math.random() * 0.2)
    // Sometimes a droplet pair: a quick grace note just above.
    if (Math.random() < 0.25) this.plink(step(this.root, s + 1 + Math.floor(Math.random() * 2)), t + 0.14 + Math.random() * 0.1, 0.55)
    this.timer = window.setTimeout(this.plinkLoop, 1500 + Math.random() * 2500)
  }

  /** Clicking the water: a quick bubbly upward sweep, with a smaller second bubble. */
  bloop() {
    const ctx = this.ctx
    if (!this.on || !ctx || !this.dry || !this.wet) return
    const bubble = (when: number, f0: number, f1: number, peak: number) => {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(f0, when)
      o.frequency.exponentialRampToValueAtTime(f1, when + 0.11)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, when)
      g.gain.linearRampToValueAtTime(peak, when + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.2)
      o.connect(g)
      g.connect(this.dry!)
      g.connect(this.wet!)
      o.start(when)
      o.stop(when + 0.25)
    }
    const t = ctx.currentTime + 0.005
    const r = this.night ? 0.8 : 1
    bubble(t, 240 * r, 820 * r, 0.32)
    bubble(t + 0.07, 420 * r, 1250 * r, 0.16)
  }

  /** Hovering a project card: a tiny, very quiet water-drop tick. */
  tick() {
    const ctx = this.ctx
    if (!this.on || !ctx || !this.dry) return
    const t = ctx.currentTime + 0.002
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(1500, t)
    o.frequency.exponentialRampToValueAtTime(2600, t + 0.03)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.07, t + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07)
    o.connect(g).connect(this.dry)
    o.start(t)
    o.stop(t + 0.1)
  }

  /** Arriving at a section: a soft two-note bell chime (sine plus a bell partial). */
  chime(section: number) {
    const ctx = this.ctx
    if (!this.on || !ctx || !this.dry || !this.wet) return
    const [a, b] = CHIMES[section % CHIMES.length]
    const bell = (f: number, when: number) => {
      const out = ctx.createGain()
      out.gain.value = 0.3
      out.connect(this.dry!)
      out.connect(this.wet!)
      for (const [mult, peak, decay] of [
        [1, 0.5, 1.8],
        [2.76, 0.08, 0.6],
        [2, 0.12, 1.0],
      ] as const) {
        const o = ctx.createOscillator()
        o.type = 'sine'
        o.frequency.value = f * mult
        const g = ctx.createGain()
        g.gain.setValueAtTime(0, when)
        g.gain.linearRampToValueAtTime(peak, when + 0.012)
        g.gain.exponentialRampToValueAtTime(0.0001, when + decay)
        o.connect(g).connect(out)
        o.start(when)
        o.stop(when + decay + 0.05)
      }
    }
    // An octave below the plinks so it sits under them.
    const root = this.root / 2
    const t = ctx.currentTime + 0.03
    bell(step(root, a), t)
    bell(step(root, b), t + 0.32)
  }

  dispose() {
    window.clearTimeout(this.timer)
    document.removeEventListener('visibilitychange', this.onVisibility)
    void this.ctx?.close()
    this.ctx = null
  }
}

const VOLUME_KEY = 'portfolio-volume'
export function readVolume(): number {
  try {
    const v = Number(localStorage.getItem(VOLUME_KEY))
    return localStorage.getItem(VOLUME_KEY) !== null && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5
  } catch {
    return 0.5
  }
}
export function writeVolume(v: number) {
  try {
    localStorage.setItem(VOLUME_KEY, String(v))
  } catch {
    // Not remembered; fine.
  }
}

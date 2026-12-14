/**
 * Rushing-water ambience generated with the Web Audio API (no audio files):
 * a low brown-noise roar, a band-passed hiss for spray, and a slow LFO on
 * the filter so it breathes. Off by default; created on first user gesture.
 */
export class AmbientSound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private on = false

  private build() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const len = ctx.sampleRate * 4
    const buf = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch)
      let last = 0
      for (let i = 0; i < len; i++) {
        // Brown-ish noise: integrated white noise, leaky.
        const w = Math.random() * 2 - 1
        last = (last + 0.02 * w) / 1.02
        d[i] = last * 3.2 + w * 0.08
      }
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true

    const low = ctx.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 900
    low.Q.value = 0.4

    const hissSrc = ctx.createBufferSource()
    hissSrc.buffer = buf
    hissSrc.loop = true
    hissSrc.playbackRate.value = 1.7
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 2600
    band.Q.value = 0.5
    const hissGain = ctx.createGain()
    hissGain.gain.value = 0.18

    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.07
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 260
    lfo.connect(lfoGain).connect(low.frequency)

    const master = ctx.createGain()
    master.gain.value = 0
    src.connect(low).connect(master)
    hissSrc.connect(band).connect(hissGain).connect(master)
    master.connect(ctx.destination)
    src.start()
    hissSrc.start(0, 1.3)
    lfo.start()

    this.ctx = ctx
    this.master = master
    document.addEventListener('visibilitychange', this.onVisibility)
  }

  private onVisibility = () => {
    if (!this.ctx) return
    if (document.hidden) void this.ctx.suspend()
    else if (this.on) void this.ctx.resume()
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
    if (on) {
      await ctx.resume()
      master.gain.linearRampToValueAtTime(0.32, t + 1.6)
    } else {
      master.gain.linearRampToValueAtTime(0, t + 0.6)
      window.setTimeout(() => {
        if (!this.on) void ctx.suspend()
      }, 700)
    }
  }

  dispose() {
    document.removeEventListener('visibilitychange', this.onVisibility)
    void this.ctx?.close()
    this.ctx = null
  }
}

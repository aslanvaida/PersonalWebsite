import { useEffect, useId, useRef, useState } from 'react'
import { SlidersIcon, SoundOffIcon, SoundOnIcon } from './Icons'

type Props = {
  sound: boolean
  onToggle: () => void
  /** 0..1 */
  volume: number
  onVolume: (v: number) => void
}

/** Mute toggle plus a small popover with the volume slider. */
export default function SoundControl({ sound, onToggle, volume, onVolume }: Props) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  const pct = Math.round(volume * 100)
  return (
    <div className="sound-ctl" ref={wrap}>
      <button
        type="button"
        className="icon-btn"
        onClick={onToggle}
        aria-pressed={sound}
        aria-label="Sound"
        title={sound ? 'Mute sound' : 'Play the soundscape'}
      >
        {sound ? <SoundOnIcon /> : <SoundOffIcon />}
      </button>
      <button
        type="button"
        className="icon-btn small"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        aria-label="Sound volume"
        title="Volume"
      >
        <SlidersIcon size={15} />
      </button>
      {open && (
        <div className="volume-pop" id={id} role="group" aria-label="Sound volume">
          <label>
            <span>Volume</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={pct}
              onChange={(e) => onVolume(Number(e.target.value) / 100)}
              aria-valuetext={`${pct}%`}
            />
            <output>{pct}%</output>
          </label>
          {!sound && (
            <button type="button" className="volume-on" onClick={onToggle}>
              Turn sound on
            </button>
          )}
        </div>
      )}
    </div>
  )
}

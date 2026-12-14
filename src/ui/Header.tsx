import { profile } from '../content/portfolio'
import { asset, HAS_RESUME } from '../lib/asset'
import { DownloadIcon, MoonIcon, SunIcon } from './Icons'
import SoundControl from './SoundControl'

type Props = {
  night: boolean
  onToggleNight: () => void
  sound: boolean
  onToggleSound: () => void
  volume: number
  onVolume: (v: number) => void
  showSceneControls: boolean
  go: (id: string) => void
}

export default function Header({ night, onToggleNight, sound, onToggleSound, volume, onVolume, showSceneControls, go }: Props) {
  return (
    <header className="site-header">
      <a
        className="brand"
        href="#hero"
        onClick={(e) => {
          e.preventDefault()
          go('hero')
        }}
      >
        <span className="brand-mark" aria-hidden="true">
          AV
        </span>
        <span className="brand-name">{profile.shortName}</span>
        <span className="sr-only"> (back to top)</span>
      </a>
      <div className="controls">
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleNight}
          aria-pressed={night}
          aria-label="Night mode"
          title={night ? 'Switch to daylight' : 'Switch to the night light-show'}
        >
          {night ? <MoonIcon /> : <SunIcon />}
        </button>
        {showSceneControls && <SoundControl sound={sound} onToggle={onToggleSound} volume={volume} onVolume={onVolume} />}
        {HAS_RESUME && (
          <a className="pill-link" href={asset(profile.resume)} download aria-label="Download résumé (PDF)">
            <DownloadIcon size={16} /> <span className="long">Résumé</span>
          </a>
        )}
      </div>
    </header>
  )
}

import { profile } from '../content/portfolio'
import { asset } from '../lib/asset'
import { DownloadIcon, MoonIcon, SoundOffIcon, SoundOnIcon, SunIcon } from './Icons'

type Props = {
  night: boolean
  onToggleNight: () => void
  sound: boolean
  onToggleSound: () => void
  showSceneControls: boolean
  go: (id: string) => void
}

export default function Header({ night, onToggleNight, sound, onToggleSound, showSceneControls, go }: Props) {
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
        {showSceneControls && (
          <>
            <button
              type="button"
              className="icon-btn"
              onClick={onToggleNight}
              aria-pressed={night}
              aria-label="Night light-show"
              title={night ? 'Switch to daylight' : 'Start the night light-show'}
            >
              {night ? <MoonIcon /> : <SunIcon />}
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onToggleSound}
              aria-pressed={sound}
              aria-label="Ambient water sound"
              title={sound ? 'Mute ambient sound' : 'Play ambient water sound'}
            >
              {sound ? <SoundOnIcon /> : <SoundOffIcon />}
            </button>
          </>
        )}
        <a className="pill-link" href={asset(profile.resume)} download aria-label="Download résumé (PDF)">
          <DownloadIcon size={16} /> <span className="long">Résumé</span>
        </a>
      </div>
    </header>
  )
}

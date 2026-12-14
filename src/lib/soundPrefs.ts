/** Remembered sound volume (0..1), kept apart from the sound engine so the engine can load lazily. */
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

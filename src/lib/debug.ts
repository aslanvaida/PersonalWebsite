/**
 * Developer switches: ?perf (frame-time overlay plus window.__scene / __perf),
 * ?clean (hide the UI for scene captures), ?tier=N and ?msaa=N.
 *
 * They are on in `npm run dev`. Production builds strip them unless built
 * with VITE_DEBUG_TOOLS=1 (e.g. to measure the production bundle locally);
 * the deployed site is built without it, so visitors never get them.
 */
export const DEBUG_TOOLS = import.meta.env.DEV || import.meta.env.VITE_DEBUG_TOOLS === '1'

/** A debug query parameter, or null when debug tools are off. */
export function debugParam(name: string): string | null {
  if (!DEBUG_TOOLS || typeof location === 'undefined') return null
  return new URLSearchParams(location.search).get(name)
}

/** Resolve a file in /public against Vite's base path (e.g. /portfolio/ on GitHub Pages). */
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`

/**
 * Whether public/resume.pdf was present at build time. Résumé links are only
 * rendered when it is, so the live site never shows a broken download.
 */
export const HAS_RESUME: boolean = __HAS_RESUME__

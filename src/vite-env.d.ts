/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** '1' keeps the debug switches (?perf, ?clean, ?tier, ?msaa) in a production build. */
  readonly VITE_DEBUG_TOOLS?: string
}

/** Set in vite.config.ts: public/resume.pdf exists. */
declare const __HAS_RESUME__: boolean

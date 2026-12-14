import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { noscriptContent, ogCapture } from './build/plugins.ts'

// BASE_PATH is set by the GitHub Pages workflow (e.g. /portfolio/).
// A user site repo (<name>.github.io) and Vercel are served from the root.
function basePath(): string {
  const raw = process.env.BASE_PATH ?? '/'
  if (/\.github\.io\/?$/.test(raw)) return '/'
  return raw.endsWith('/') ? raw : `${raw}/`
}

export default defineConfig({
  base: basePath(),
  plugins: [react(), noscriptContent(), ogCapture()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
})

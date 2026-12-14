import { existsSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { noscriptContent, ogCapture } from './build/plugins.ts'

// Served from the site root on Vercel.
export default defineConfig({
  base: '/',
  define: {
    // Résumé links only render once public/resume.pdf exists.
    __HAS_RESUME__: JSON.stringify(existsSync('public/resume.pdf')),
  },
  plugins: [react(), noscriptContent(), ogCapture()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
})

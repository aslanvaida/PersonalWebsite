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
    rollupOptions: {
      output: {
        // three.js in its own chunk: it changes rarely, so returning visitors keep
        // it cached across deploys. It is only requested once the page is idle.
        manualChunks(id: string) {
          if (id.includes('node_modules/three/')) return 'three'
        },
      },
    },
  },
})

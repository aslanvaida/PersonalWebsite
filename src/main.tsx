import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/wght.css'
import '@fontsource/jetbrains-mono/500.css'
import './styles.css'
import App from './App'
import { debugParam } from './lib/debug'

// ?clean hides the page UI so the scene can be captured on its own (debug builds only).
if (debugParam('clean') !== null) document.documentElement.classList.add('clean')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fraunces/opsz.css'
import '@fontsource-variable/inter/wght.css'
import '@fontsource/jetbrains-mono/500.css'
import './styles.css'
import App from './App'

// ?clean hides the page UI so the scene can be captured on its own (reference comparisons, OG image).
if (new URLSearchParams(location.search).has('clean')) document.documentElement.classList.add('clean')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

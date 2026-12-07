import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { wireAir } from './ambience'
import App from './App'
import { wireTapSounds } from './sound'
import { initTheme } from './theme'

initTheme()
wireTapSounds()
wireAir()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

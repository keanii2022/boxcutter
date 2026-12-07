// Dev-only page for the wash slab: http://127.0.0.1:5180/lab-wash.html (not in the production build).
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import WashStage from '../components/WashStage'
import { setTheme, useTheme } from '../theme'

function Lab() {
  const theme = useTheme()
  const [cleans, setCleans] = useState(0)
  const [paused, setPaused] = useState(false)
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeContent: 'center', gap: 16, padding: 'var(--gutter)' }}>
      <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
        <button id="theme" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
          {theme === 'light' ? 'Dark' : 'Light'}
        </button>
        <button id="pause" onClick={() => setPaused((p) => !p)}>
          {paused ? 'Resume' : 'Pause'}
        </button>
      </div>
      <div style={{ width: 'min(560px, calc(100vw - 2 * var(--gutter)))' }}>
        <WashStage paused={paused} onClean={() => setCleans((n) => n + 1)} />
      </div>
      <p id="status" style={{ textAlign: 'center', margin: 0 }}>
        {Array.from({ length: cleans }, () => 'CLEAN').join(' ')}
      </p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Lab />
  </StrictMode>,
)

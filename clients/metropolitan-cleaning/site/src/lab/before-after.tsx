import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import BeforeAfter from '../components/BeforeAfter'
import { setTheme, useTheme } from '../theme'

// The stand-in renders have clear backgrounds; real job photos won't, so fake that with grey.
const STAND_IN_CSS = '.lab-photos .ba-img { background: #8a8d93; }'

function Lab() {
  const theme = useTheme()
  const other = theme === 'light' ? 'dark' : 'light'
  const pair = {
    before: '/art/wash-dirty-light.webp',
    after: '/art/wash-clean-light.webp',
    alt: 'Stand-in render, not a real job',
  }
  return (
    <main className="lab-photos" style={{ padding: 20, display: 'grid', gap: 32 }}>
      <style>{STAND_IN_CSS}</style>
      <button className="btn" onClick={() => setTheme(other)} style={{ justifySelf: 'start' }}>
        Switch to {other}
      </button>
      <section style={{ width: '100%', maxWidth: 350 }}>
        <BeforeAfter {...pair} caption="Stand-in render. Real job photos go here." />
      </section>
      <section style={{ width: '100%', maxWidth: 960 }}>
        <BeforeAfter {...pair} ratio="16 / 9" />
      </section>
      <section id="broken" style={{ width: '100%', maxWidth: 350, minHeight: 20 }}>
        <BeforeAfter before="/art/missing.webp" after={pair.after} alt="Broken pair" />
      </section>
      <div style={{ height: '120vh' }} />
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Lab />
  </StrictMode>,
)

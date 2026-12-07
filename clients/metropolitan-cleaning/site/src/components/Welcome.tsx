// The first thing a visitor sees, once per visit: fog, the logo far off, "Welcome". A tap clears
// the fog and the logo flies up into its place on the page; that same tap is what lets the
// browser start the background sound. Nobody is made to tap: it lifts by itself after a few
// seconds, because people in a hurry want the phone number (Keani, 2026-12-07).
import { useCallback, useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../hooks'
import './welcome.css'

const KEY = 'mcc-welcomed'
const WAIT_MS = 3000
const LEAVE_MS = 1150

function alreadyWelcomed(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export default function Welcome() {
  const [phase, setPhase] = useState<'up' | 'leaving' | 'gone'>(() => (alreadyWelcomed() ? 'gone' : 'up'))
  const logo = useRef<HTMLImageElement>(null)
  const leave = useCallback(() => setPhase((p) => (p === 'up' ? 'leaving' : p)), [])

  useEffect(() => {
    const root = document.documentElement
    if (phase === 'gone') {
      root.classList.remove('welcome-up')
      document.body.classList.remove('locked')
      return
    }
    if (phase === 'up') {
      // The real logo stays hidden until the far one has flown into its spot.
      root.classList.add('welcome-up')
      document.body.classList.add('locked')
      const timer = window.setTimeout(leave, WAIT_MS)
      return () => window.clearTimeout(timer)
    }

    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      /* private mode: it shows again on the next load, which is fine */
    }
    const img = logo.current
    const stage = document.querySelector('.logo-stage')
    if (img && stage && !prefersReducedMotion()) {
      const from = img.getBoundingClientRect()
      const to = stage.getBoundingClientRect()
      const onScreen = to.bottom > 0 && to.top < window.innerHeight
      // Fly to exactly where the page's logo sits; if the page reloaded part-way down, just come closer.
      const dx = onScreen ? to.left + to.width / 2 - (from.left + from.width / 2) : 0
      const dy = onScreen ? to.top + to.height / 2 - (from.top + from.height / 2) : 0
      const scale = onScreen ? to.width / from.width : 3
      img.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${scale})`
    }
    const reveal = window.setTimeout(() => root.classList.remove('welcome-up'), LEAVE_MS * 0.72)
    const done = window.setTimeout(() => setPhase('gone'), LEAVE_MS)
    return () => {
      window.clearTimeout(reveal)
      window.clearTimeout(done)
    }
  }, [phase, leave])

  if (phase === 'gone') return null
  return (
    <button type="button" className={`welcome ${phase === 'leaving' ? 'leaving' : ''}`} data-sound="none" onClick={leave} aria-label="Welcome. Tap to enter the site.">
      <span className="welcome-bg" />
      <span className="welcome-fog a">
        <i />
      </span>
      <img ref={logo} className="welcome-logo" src="/logo-still.webp" alt="" width={840} height={840} draggable={false} />
      <span className="welcome-fog b">
        <i />
      </span>
      <span className="welcome-fog c">
        <i />
        <i />
      </span>
      <span className="welcome-text">
        <b>Welcome</b>
        <span>Tap to enter</span>
      </span>
    </button>
  )
}

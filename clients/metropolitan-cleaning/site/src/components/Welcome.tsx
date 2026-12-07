// The first thing a visitor sees, on every load: fog, a glow, the logo far off, "Welcome".
// It arrives slowly, and a tap sends the fog apart while the logo comes all the way forward and
// settles into its place on the page; that tap is also what lets the browser start the background
// sound. Nobody is made to tap: it lifts by itself after a few seconds, because people in a hurry
// want the phone number. Keani's notes (2026-12-07): the first version was too quick and too
// plain, so everything here is slow on purpose, and it shows again on a reload.
import { useCallback, useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../hooks'
import './welcome.css'

/** The arrival has to finish before it can leave, so a stray tap during it cannot skip the whole thing. */
const ARRIVE_MS = 2600
const WAIT_MS = 10000
/** Fog parting and the logo coming forward. Matches the long transitions in welcome.css. */
const LEAVE_MS = 2650
const FADE_MS = 600

// Only the screenshot scripts set this, so they can check the page without sitting through the welcome.
function skipped(): boolean {
  try {
    return sessionStorage.getItem('mcc-skip-welcome') === '1'
  } catch {
    return false
  }
}

type Phase = 'arriving' | 'up' | 'leaving' | 'landed' | 'gone'

export default function Welcome() {
  const [phase, setPhase] = useState<Phase>(() => (skipped() ? 'gone' : 'arriving'))
  const [ready, setReady] = useState(false)
  const wanted = useRef(false)
  const flyer = useRef<HTMLSpanElement>(null)
  const logo = useRef<HTMLImageElement>(null)

  const leave = useCallback(() => {
    wanted.current = true
    setPhase((p) => (p === 'up' ? 'leaving' : p))
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (phase === 'gone') {
      root.classList.remove('w-welcome', 'w-hide-copy', 'w-hide-logo')
      document.body.classList.remove('locked')
      return
    }

    if (phase === 'arriving') {
      // The page waits underneath: its logo and words stay out of sight until the welcome hands over.
      root.classList.add('w-welcome', 'w-hide-copy', 'w-hide-logo')
      document.body.classList.add('locked')
      // Draw the far logo at the size it will land at, so it is sharp when it gets there.
      const stage = document.querySelector('.logo-stage')
      if (stage && flyer.current) flyer.current.style.setProperty('--land', `${stage.getBoundingClientRect().width}px`)
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setReady(true)))
      const timer = window.setTimeout(() => setPhase(wanted.current ? 'leaving' : 'up'), ARRIVE_MS)
      return () => {
        cancelAnimationFrame(frame)
        window.clearTimeout(timer)
      }
    }

    if (phase === 'up') {
      const timer = window.setTimeout(leave, WAIT_MS - ARRIVE_MS)
      return () => window.clearTimeout(timer)
    }

    if (phase === 'leaving') {
      const el = flyer.current
      const img = logo.current
      const stage = document.querySelector('.logo-stage')
      if (el && img && stage && !prefersReducedMotion()) {
        // Hold the slow drift where it is, then measure, so the logo lands at exactly the page logo's size.
        img.style.animationPlayState = 'paused'
        const from = img.getBoundingClientRect()
        const to = stage.getBoundingClientRect()
        const onScreen = to.bottom > 0 && to.top < window.innerHeight
        const far = Number(getComputedStyle(el).getPropertyValue('--far')) || 0.42
        const dx = onScreen ? to.left + to.width / 2 - (from.left + from.width / 2) : 0
        const dy = onScreen ? to.top + to.height / 2 - (from.top + from.height / 2) : 0
        const scale = onScreen ? far * (to.width / from.width) : far * 2.6
        el.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${scale})`
      }
      const copy = window.setTimeout(() => root.classList.remove('w-hide-copy'), LEAVE_MS * 0.55)
      const land = window.setTimeout(() => setPhase('landed'), LEAVE_MS)
      return () => {
        window.clearTimeout(copy)
        window.clearTimeout(land)
      }
    }

    // landed: the page's own spinning logo fades in under the flown one while the welcome fades away.
    root.classList.remove('w-hide-copy', 'w-hide-logo')
    window.dispatchEvent(new Event('mcc:landed'))
    const done = window.setTimeout(() => setPhase('gone'), FADE_MS)
    return () => window.clearTimeout(done)
  }, [phase, leave])

  if (phase === 'gone') return null
  const out = phase === 'leaving' || phase === 'landed'
  return (
    <button
      type="button"
      className={`welcome ${ready ? 'ready' : ''} ${out ? 'leaving' : ''} ${phase === 'landed' ? 'landed' : ''}`}
      data-sound="none"
      onClick={leave}
      aria-label="Welcome. Tap to enter the site."
    >
      <span className="welcome-bg" />
      <span className="welcome-glow">
        <i />
      </span>
      <span className="welcome-fog a">
        <i />
      </span>
      <span ref={flyer} className="welcome-logo">
        <img ref={logo} src="/logo-front.webp" alt="" width={840} height={840} draggable={false} />
      </span>
      <span className="welcome-fog b">
        <i />
      </span>
      <span className="welcome-fog c">
        <i />
        <i />
      </span>
      <span className="welcome-text">
        <span className="welcome-place">San Francisco</span>
        <b>Welcome</b>
        <i className="welcome-rule" />
        <span className="welcome-tap">Tap to enter</span>
      </span>
    </button>
  )
}

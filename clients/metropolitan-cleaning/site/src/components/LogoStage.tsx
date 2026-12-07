import { lazy, Suspense, useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { prefersReducedMotion, useOnScreen } from '../hooks'
import type { SpinState } from './LogoCanvas'

// three.js is the heaviest thing on the page: load it after first paint, behind a still image.
const LogoCanvas = lazy(() => import('./LogoCanvas'))

export default function LogoStage({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const onScreen = useOnScreen(ref, '80px')
  const [mount, setMount] = useState(false)
  const [ready, setReady] = useState(false)
  const [tabVisible, setTabVisible] = useState(true)
  const spin = useRef<SpinState>({ velocity: 0, dragging: false })
  const last = useRef<{ x: number; t: number } | null>(null)
  const still = prefersReducedMotion()

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 300))
    const id = idle(() => setMount(true))
    const onVis = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    const onLanded = () => {
      spin.current.faceFront = true
    }
    window.addEventListener('mcc:landed', onLanded)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('mcc:landed', onLanded)
      ;(window.cancelIdleCallback ?? window.clearTimeout)(id as number)
    }
  }, [])

  const onReady = useCallback(() => setReady(true), [])

  // Sideways drags turn the logo; vertical drags still scroll the page (touch-action: pan-y).
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    last.current = { x: e.clientX, t: e.timeStamp }
    spin.current.dragging = true
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!last.current) return
    const dx = e.clientX - last.current.x
    const dt = Math.max(1, e.timeStamp - last.current.t) / 1000
    spin.current.velocity = Math.max(-9, Math.min(9, (dx / 140 / dt) * 0.9))
    last.current = { x: e.clientX, t: e.timeStamp }
  }
  const onUp = () => {
    last.current = null
    spin.current.dragging = false
  }

  return (
    <div
      ref={ref}
      className="logo-stage"
      style={{ touchAction: 'pan-y', cursor: 'grab' }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      role="img"
      aria-label="Metropolitan Commercial Cleaning logo"
    >
      <div className="fog fog-back" aria-hidden="true">
        <i />
      </div>
      <img
        className="logo-fallback"
        src="/logo-front.webp"
        alt=""
        width={840}
        height={840}
        draggable={false}
        style={{ opacity: ready ? 0 : 1 }}
      />
      {mount && (
        <div style={{ opacity: ready ? 1 : 0, transition: 'opacity 0.6s ease' }}>
          <Suspense fallback={null}>
            <LogoCanvas active={onScreen && tabVisible && !paused} still={still} spin={spin} onReady={onReady} />
          </Suspense>
        </div>
      )}
      <div className="fog fog-front" aria-hidden="true">
        <i />
        <i />
      </div>
    </div>
  )
}

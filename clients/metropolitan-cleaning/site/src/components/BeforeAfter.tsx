import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { prefersReducedMotion } from '../hooks'
import './before-after.css'

type Props = {
  before: string
  after: string
  alt: string
  caption?: string
  ratio?: string
  onFail?: () => void
}

const KEY_STEP = 5
const NUDGE_DISTANCE = 12
const NUDGE_MS = 1100
const GLIDE_MS = 220
// A touch has to travel this far sideways before it counts as a drag, so vertical swipes stay page scrolls.
const DRAG_SLOP = 6
// Labels start fading this many px before the divider reaches them and are gone by the time it touches.
const LABEL_FADE_PX = 28

const clamp = (n: number) => Math.min(100, Math.max(0, n))
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

type Gesture = {
  id: number
  startX: number
  startY: number
  offset: number
  dragging: boolean
  rect: DOMRect
}

export default function BeforeAfter({ before, after, alt, caption, ratio = '4 / 3', onFail }: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef<HTMLDivElement>(null)
  const posRef = useRef(50)
  const pendingX = useRef<number | null>(null)
  const moveFrame = useRef(0)
  const animFrame = useRef(0)
  const gesture = useRef<Gesture | null>(null)
  const touched = useRef(false)
  const layout = useRef({ width: 0, beforeEdge: 0, afterEdge: 0 })
  const [ready, setReady] = useState({ before: false, after: false })
  const [failed, setFailed] = useState(false)
  const loaded = ready.before && ready.after

  function apply(pos: number) {
    posRef.current = pos
    const frame = frameRef.current
    if (frame) {
      const { width, beforeEdge, afterEdge } = layout.current
      const x = (pos / 100) * width
      const fade = (gap: number) => Math.min(1, Math.max(0, gap / LABEL_FADE_PX)).toFixed(3)
      frame.style.setProperty('--ba-pos', pos.toFixed(3))
      frame.style.setProperty('--ba-before-label', fade(x - beforeEdge))
      frame.style.setProperty('--ba-after-label', fade(afterEdge - x))
    }
    const handle = handleRef.current
    if (handle) {
      const rounded = Math.round(pos)
      handle.setAttribute('aria-valuenow', String(rounded))
      handle.setAttribute('aria-valuetext', `${rounded}% before`)
    }
  }

  function stopAnimation() {
    cancelAnimationFrame(animFrame.current)
    animFrame.current = 0
  }

  function animate(path: (t: number) => number, ms: number) {
    stopAnimation()
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms)
      apply(path(t))
      animFrame.current = t < 1 ? requestAnimationFrame(step) : 0
    }
    animFrame.current = requestAnimationFrame(step)
  }

  function glideTo(target: number) {
    const from = posRef.current
    const to = clamp(target)
    if (prefersReducedMotion()) {
      stopAnimation()
      apply(to)
      return
    }
    animate((t) => from + (to - from) * easeInOut(t), GLIDE_MS)
  }

  useLayoutEffect(() => {
    apply(posRef.current)
  })

  // Label edges are cached here so dragging never reads layout.
  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const measure = () => {
      const beforeLabel = frame.querySelector<HTMLElement>('.ba-label-before')
      const afterLabel = frame.querySelector<HTMLElement>('.ba-label-after')
      if (!beforeLabel || !afterLabel) return
      layout.current = {
        width: frame.clientWidth,
        beforeEdge: beforeLabel.offsetLeft + beforeLabel.offsetWidth,
        afterEdge: afterLabel.offsetLeft,
      }
      apply(posRef.current)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(frame)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(
    () => () => {
      cancelAnimationFrame(moveFrame.current)
      cancelAnimationFrame(animFrame.current)
    },
    [],
  )

  // Cached images can finish before React attaches onLoad, so count them here too.
  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const check = (selector: string) => {
      const img = frame.querySelector<HTMLImageElement>(selector)
      if (img?.complete && img.naturalWidth === 0) setFailed(true)
      return Boolean(img?.complete && img.naturalWidth > 0)
    }
    setReady({ before: check('.ba-before'), after: check('.ba-after') })
  }, [before, after])

  useEffect(() => {
    const frame = frameRef.current
    if (!loaded || !frame || !('IntersectionObserver' in window) || prefersReducedMotion()) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        io.disconnect()
        if (touched.current) return
        const from = posRef.current
        animate((t) => from + NUDGE_DISTANCE * Math.sin(Math.PI * easeInOut(t)), NUDGE_MS)
      },
      { threshold: 0.6 },
    )
    io.observe(frame)
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  useEffect(() => {
    if (failed) onFail?.()
  }, [failed, onFail])

  if (failed) return null

  function posFromX(clientX: number, rect: DOMRect) {
    return clamp(((clientX - rect.left) / rect.width) * 100)
  }

  function scheduleMove(clientX: number) {
    pendingX.current = clientX
    if (moveFrame.current) return
    moveFrame.current = requestAnimationFrame(() => {
      moveFrame.current = 0
      const g = gesture.current
      if (!g || pendingX.current === null) return
      apply(posFromX(pendingX.current - g.offset, g.rect))
    })
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const frame = frameRef.current
    if (!frame || !loaded) return
    touched.current = true
    stopAnimation()
    const rect = frame.getBoundingClientRect()
    const onHandle = (e.target as Element).closest('.ba-handle') !== null
    const dividerX = rect.left + (posRef.current / 100) * rect.width
    const g: Gesture = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offset: onHandle ? e.clientX - dividerX : 0,
      dragging: onHandle || e.pointerType === 'mouse',
      rect,
    }
    gesture.current = g
    frame.setPointerCapture(e.pointerId)
    if (g.dragging) {
      if (onHandle) e.preventDefault()
      scheduleMove(e.clientX)
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    if (!g.dragging) {
      const dx = Math.abs(e.clientX - g.startX)
      const dy = Math.abs(e.clientY - g.startY)
      if (dx < DRAG_SLOP || dx < dy) return
      g.dragging = true
    }
    scheduleMove(e.clientX)
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    gesture.current = null
    const moved = Math.hypot(e.clientX - g.startX, e.clientY - g.startY)
    if (!g.dragging && moved < DRAG_SLOP) glideTo(posFromX(e.clientX, g.rect))
  }

  function onPointerCancel(e: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.id === e.pointerId) gesture.current = null
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const pos = posRef.current
    const targets: Record<string, number> = {
      ArrowLeft: pos - KEY_STEP,
      ArrowDown: pos - KEY_STEP,
      ArrowRight: pos + KEY_STEP,
      ArrowUp: pos + KEY_STEP,
      Home: 0,
      End: 100,
    }
    if (!(e.key in targets)) return
    e.preventDefault()
    touched.current = true
    glideTo(Math.round(targets[e.key]))
  }

  const onImageError = () => setFailed(true)

  return (
    <figure className="ba">
      <div
        ref={frameRef}
        className={loaded ? 'ba-frame is-loaded' : 'ba-frame'}
        style={{ aspectRatio: ratio }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onLostPointerCapture={onPointerCancel}
      >
        <img
          className="ba-img ba-after"
          src={after}
          alt={`After: ${alt}`}
          draggable={false}
          decoding="async"
          onLoad={() => setReady((r) => ({ ...r, after: true }))}
          onError={onImageError}
        />
        <img
          className="ba-img ba-before"
          src={before}
          alt={`Before: ${alt}`}
          draggable={false}
          decoding="async"
          onLoad={() => setReady((r) => ({ ...r, before: true }))}
          onError={onImageError}
        />
        <span className="ba-label ba-label-before" aria-hidden="true">
          Before
        </span>
        <span className="ba-label ba-label-after" aria-hidden="true">
          After
        </span>
        <div className="ba-divider" aria-hidden={!loaded}>
          <div
            ref={handleRef}
            className="ba-handle"
            role="slider"
            tabIndex={loaded ? 0 : -1}
            aria-label={`Before and after: ${alt}`}
            aria-valuemin={0}
            aria-valuemax={100}
            onKeyDown={onKeyDown}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M9.5 7.5 5 12l4.5 4.5M14.5 7.5 19 12l-4.5 4.5" />
            </svg>
          </div>
        </div>
      </div>
      {caption && <figcaption className="ba-caption">{caption}</figcaption>}
    </figure>
  )
}

import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../hooks'
import { sound } from '../sound'
import { themedArt, useTheme, type Theme } from '../theme'
import './wash.css'

type Props = { onClean?: () => void; paused?: boolean }
type Phase = 'loading' | 'failed' | 'dirty' | 'finishing' | 'clean' | 'restoring'
type Pair = { dirty: HTMLImageElement; clean: HTMLImageElement; cleanUrl: string }
type Mist = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; alpha: number }
type Events = {
  onPhase: (phase: Phase) => void
  onClean: () => void
  onTouched: () => void
  onShine: () => void
}

// The wash mask lives in image space, so resizing the canvas or swapping themes keeps progress.
const MASK_W = 480
const MASK_H = 300
const PROBE_W = 160
const PROBE_H = 100
const BRUSH = 0.095
const AUTO_FINISH = 0.6
const FINISH_MS = 600
const RESTORE_MS = 450
const DEMO_DELAY_MS = 450
const DEMO_MS = 1100
const IDLE_MS = 120
const WET_MS = 1400
const MAX_MIST = 70
const TAU = Math.PI * 2

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function softDot(color: string, stops: [number, number][]) {
  const c = makeCanvas(128, 128)
  const g = c.getContext('2d')
  if (!g) return c
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [at, alpha] of stops) grad.addColorStop(at, `rgba(${color}, ${alpha})`)
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  return c
}

function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.decoding = 'async'
  img.src = src
  return img.decode().then(() => img)
}

function loadPair(theme: Theme): Promise<Pair> {
  const cleanUrl = themedArt('/art/wash-clean.webp', theme)
  return Promise.all([loadImage(themedArt('/art/wash-dirty.webp', theme)), loadImage(cleanUrl)]).then(
    ([dirty, clean]) => ({ dirty, clean, cleanUrl }),
  )
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

function createWasher(canvas: HTMLCanvasElement, events: Events) {
  const view = canvas.getContext('2d')
  const work = makeCanvas(1, 1)
  const workCtx = work.getContext('2d')
  const mask = makeCanvas(MASK_W, MASK_H)
  const maskCtx = mask.getContext('2d')
  const wet = makeCanvas(MASK_W, MASK_H)
  const wetCtx = wet.getContext('2d')
  const probe = makeCanvas(PROBE_W, PROBE_H)
  const probeCtx = probe.getContext('2d', { willReadFrequently: true })
  const brushSprite = softDot('255, 255, 255', [[0, 1], [0.62, 1], [0.82, 0.45], [1, 0]])
  const wetSprite = softDot('0, 0, 0', [[0, 0.8], [0.6, 0.6], [1, 0]])
  const mistSprite = softDot('255, 255, 255', [[0, 0.9], [0.4, 0.45], [1, 0]])
  const reduced = prefersReducedMotion()

  let pair: Pair | null = null
  let slab: Uint8Array | null = null
  let slabCount = 0
  let phase: Phase = 'loading'
  let running = false
  let frame = 0
  let lastTime = 0
  let workStale = true
  let grime = 1
  let fadeMs = 0
  let wetLeftMs = 0
  let mist: Mist[] = []
  let pointerId: number | null = null
  let last: { x: number; y: number } | null = null
  let touched = false
  let seen = false
  let demo: { t: number; x: number; y: number } | null = null
  let demoDone = false
  let idleTimer = 0
  let lastMeasure = 0

  const setPhase = (next: Phase) => {
    phase = next
    events.onPhase(next)
  }

  function invalidate() {
    if (running && !frame) frame = requestAnimationFrame(tick)
  }

  function resize() {
    const rect = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = Math.max(1, Math.round(rect.width * dpr))
    const h = Math.max(1, Math.round(rect.height * dpr))
    if (work.width === w && work.height === h) return
    canvas.width = work.width = w
    canvas.height = work.height = h
    workStale = true
    invalidate()
  }

  // Positions are fractions of the stage (0..1), the same space as the art.
  function stamp(x: number, y: number, r: number) {
    if (!maskCtx || !wetCtx) return
    const mx = x * MASK_W
    const my = y * MASK_H
    const mr = r * MASK_W * (0.92 + Math.random() * 0.14)
    maskCtx.globalAlpha = 1
    maskCtx.drawImage(brushSprite, mx - mr, my - mr, mr * 2, mr * 2)
    // A few soft blobs around the rim so the lane edge reads as spray, not an eraser.
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * TAU
      const d = mr * (0.78 + Math.random() * 0.3)
      const br = mr * (0.07 + Math.random() * 0.12)
      maskCtx.globalAlpha = 0.25 + Math.random() * 0.45
      maskCtx.drawImage(brushSprite, mx + Math.cos(a) * d - br, my + Math.sin(a) * d - br, br * 2, br * 2)
    }
    maskCtx.globalAlpha = 1
    wetCtx.drawImage(wetSprite, mx - mr, my - mr, mr * 2, mr * 2)
    wetLeftMs = WET_MS
    workStale = true
  }

  function spawnMist(x: number, y: number) {
    if (reduced) return
    if (mist.length > MAX_MIST) mist = mist.slice(-MAX_MIST)
    mist.push({ x, y, vx: 0, vy: -0.00003, age: 0, life: 300, size: 0.08, alpha: 0.1 })
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * TAU
      const speed = 0.00012 + Math.random() * 0.00035
      mist.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed * 0.7 - 0.00012,
        age: 0,
        life: 380 + Math.random() * 320,
        size: 0.012 + Math.random() * 0.02,
        alpha: 0.25 + Math.random() * 0.2,
      })
    }
  }

  function stroke(from: { x: number; y: number }, to: { x: number; y: number }, r: number) {
    const dx = to.x - from.x
    const dy = (to.y - from.y) * (MASK_H / MASK_W)
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (r * 0.3)))
    for (let i = 1; i <= steps; i++) stamp(from.x + (to.x - from.x) * (i / steps), from.y + (to.y - from.y) * (i / steps), r)
    spawnMist(to.x, to.y)
    invalidate()
  }

  function onSlab(x: number, y: number) {
    if (!slab) return false
    const px = Math.floor(x * PROBE_W)
    const py = Math.floor(y * PROBE_H)
    return px >= 0 && py >= 0 && px < PROBE_W && py < PROBE_H && slab[py * PROBE_W + px] === 1
  }

  function measure(): number {
    if (!probeCtx || !slab || !slabCount) return 0
    probeCtx.clearRect(0, 0, PROBE_W, PROBE_H)
    probeCtx.drawImage(mask, 0, 0, PROBE_W, PROBE_H)
    const data = probeCtx.getImageData(0, 0, PROBE_W, PROBE_H).data
    let clean = 0
    for (let i = 0; i < slab.length; i++) if (slab[i] && data[i * 4 + 3] > 160) clean++
    return clean / slabCount
  }

  function checkProgress() {
    if (phase === 'dirty' && measure() >= AUTO_FINISH) finish()
  }

  function finish() {
    if (phase !== 'dirty' || !pair) return
    endStroke()
    demo = null
    sound.shine()
    setPhase('finishing')
    if (reduced) return completeFinish()
    events.onShine()
    fadeMs = 0
    invalidate()
  }

  function completeFinish() {
    if (maskCtx) {
      maskCtx.fillStyle = '#fff'
      maskCtx.fillRect(0, 0, MASK_W, MASK_H)
    }
    workStale = true
    grime = 0
    setPhase('clean')
    invalidate()
    events.onClean()
  }

  function reset() {
    if (phase !== 'clean') return
    maskCtx?.clearRect(0, 0, MASK_W, MASK_H)
    wetCtx?.clearRect(0, 0, MASK_W, MASK_H)
    wetLeftMs = 0
    workStale = true
    if (reduced) {
      grime = 1
      setPhase('dirty')
    } else {
      fadeMs = 0
      setPhase('restoring')
    }
    invalidate()
  }

  function startDemoIfReady() {
    if (demoDone || touched || reduced || !seen || phase !== 'dirty') return
    demoDone = true
    demo = { t: -DEMO_DELAY_MS, x: 0, y: 0 }
    invalidate()
  }

  function advance(dt: number) {
    if (demo) {
      demo.t += dt
      if (demo.t >= 0) {
        const p = easeInOut(Math.min(1, demo.t / DEMO_MS))
        const next = { x: 0.2 + 0.42 * p, y: 0.42 + 0.1 * p }
        if (demo.t - dt >= 0) stroke(demo, next, BRUSH * 0.75)
        demo.x = next.x
        demo.y = next.y
        if (p >= 1) demo = null
      }
    }
    if (phase === 'finishing') {
      fadeMs += dt
      grime = 1 - easeInOut(Math.min(1, fadeMs / FINISH_MS))
      if (fadeMs >= FINISH_MS) completeFinish()
    } else if (phase === 'restoring') {
      fadeMs += dt
      grime = easeInOut(Math.min(1, fadeMs / RESTORE_MS))
      if (fadeMs >= RESTORE_MS) setPhase('dirty')
    }
    if (wetLeftMs > 0 && wetCtx) {
      wetLeftMs -= dt
      if (wetLeftMs <= 0) wetCtx.clearRect(0, 0, MASK_W, MASK_H)
      else {
        wetCtx.globalCompositeOperation = 'destination-out'
        wetCtx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, 0.035 * (dt / 16))})`
        wetCtx.fillRect(0, 0, MASK_W, MASK_H)
        wetCtx.globalCompositeOperation = 'source-over'
      }
    }
    if (mist.length) {
      for (const m of mist) {
        m.age += dt
        m.x += m.vx * dt
        m.y += m.vy * dt
        m.vy += 0.0000006 * dt
      }
      mist = mist.filter((m) => m.age < m.life)
    }
  }

  function draw() {
    if (!view || !workCtx) return
    const w = canvas.width
    const h = canvas.height
    view.globalCompositeOperation = 'source-over'
    view.globalAlpha = 1
    view.clearRect(0, 0, w, h)
    if (!pair) return
    view.drawImage(pair.clean, 0, 0, w, h)
    if (wetLeftMs > 0) {
      view.globalCompositeOperation = 'source-atop'
      view.globalAlpha = 0.2 * Math.min(1, wetLeftMs / 400)
      view.drawImage(wet, 0, 0, w, h)
      view.globalCompositeOperation = 'source-over'
    }
    if (grime > 0.001) {
      if (workStale) {
        workCtx.globalCompositeOperation = 'source-over'
        workCtx.clearRect(0, 0, w, h)
        workCtx.drawImage(pair.dirty, 0, 0, w, h)
        workCtx.globalCompositeOperation = 'destination-out'
        workCtx.drawImage(mask, 0, 0, w, h)
        workStale = false
      }
      view.globalAlpha = grime
      view.drawImage(work, 0, 0)
    }
    for (const m of mist) {
      const life = m.age / m.life
      const size = m.size * w * (1 + life * 1.4)
      view.globalAlpha = m.alpha * (1 - life) * (1 - life)
      view.drawImage(mistSprite, m.x * w - size / 2, m.y * h - size / 2, size, size)
    }
    view.globalAlpha = 1
  }

  function tick(now: number) {
    frame = 0
    const dt = lastTime ? Math.min(50, now - lastTime) : 16
    lastTime = now
    advance(dt)
    draw()
    const busy = demo || phase === 'finishing' || phase === 'restoring' || wetLeftMs > 0 || mist.length > 0
    if (busy) invalidate()
    else lastTime = 0
  }

  function toStage(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height }
  }

  function endStroke() {
    pointerId = null
    last = null
    clearTimeout(idleTimer)
    sound.sprayStop()
  }

  function onDown(e: PointerEvent) {
    if (phase !== 'dirty' || pointerId !== null) return
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return
      // Stops the browser starting a text or image drag on desktop.
      e.preventDefault()
      canvas.setPointerCapture(e.pointerId)
    }
    pointerId = e.pointerId
    last = toStage(e)
    demo = null
    if (!touched) {
      touched = true
      events.onTouched()
    }
  }

  function onMove(e: PointerEvent) {
    if (e.pointerId !== pointerId || !last || phase !== 'dirty') return
    const at = toStage(e)
    stroke(last, at, BRUSH)
    last = at
    if (onSlab(at.x, at.y)) {
      sound.sprayStart()
      clearTimeout(idleTimer)
      idleTimer = window.setTimeout(() => sound.sprayStop(), IDLE_MS)
    }
    if (e.timeStamp - lastMeasure > 120) {
      lastMeasure = e.timeStamp
      checkProgress()
    }
  }

  function onUp(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    // A finger lifting is the first thing a phone counts as a tap, so sound can start from the next stroke.
    sound.wake()
    endStroke()
    checkProgress()
  }

  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)
  canvas.addEventListener('lostpointercapture', onUp)
  const resizer = new ResizeObserver(resize)
  resizer.observe(canvas)
  resize()

  return {
    setImages(next: Pair) {
      pair = next
      if (probeCtx) {
        probeCtx.clearRect(0, 0, PROBE_W, PROBE_H)
        probeCtx.drawImage(next.dirty, 0, 0, PROBE_W, PROBE_H)
        const data = probeCtx.getImageData(0, 0, PROBE_W, PROBE_H).data
        slab = new Uint8Array(PROBE_W * PROBE_H)
        slabCount = 0
        for (let i = 0; i < slab.length; i++) {
          if (data[i * 4 + 3] > 200) {
            slab[i] = 1
            slabCount++
          }
        }
      }
      workStale = true
      if (phase === 'loading') setPhase('dirty')
      startDemoIfReady()
      invalidate()
    },
    setRunning(next: boolean) {
      running = next
      if (next) invalidate()
      else {
        cancelAnimationFrame(frame)
        frame = 0
        lastTime = 0
        endStroke()
      }
    },
    setSeen() {
      seen = true
      startDemoIfReady()
    },
    finish,
    reset,
    destroy() {
      cancelAnimationFrame(frame)
      endStroke()
      resizer.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('lostpointercapture', onUp)
    },
  }
}

type Washer = ReturnType<typeof createWasher>

export default function WashStage({ onClean, paused = false }: Props) {
  const theme = useTheme()
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const washerRef = useRef<Washer | null>(null)
  const onCleanRef = useRef(onClean)
  const [phase, setPhase] = useState<Phase>('loading')
  const [touched, setTouched] = useState(false)
  const [shine, setShine] = useState(0)
  const [cleanUrl, setCleanUrl] = useState('')
  const [onScreen, setOnScreen] = useState(true)

  useEffect(() => {
    onCleanRef.current = onClean
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const washer = createWasher(canvas, {
      onPhase: setPhase,
      onClean: () => onCleanRef.current?.(),
      onTouched: () => setTouched(true),
      onShine: () => setShine((n) => n + 1),
    })
    washerRef.current = washer
    return () => {
      washer.destroy()
      washerRef.current = null
    }
  }, [])

  useEffect(() => {
    let live = true
    loadPair(theme).then(
      (pair) => {
        if (!live) return
        washerRef.current?.setImages(pair)
        setCleanUrl(pair.cleanUrl)
      },
      () => {
        if (live) setPhase((p) => (p === 'loading' ? 'failed' : p))
      },
    )
    return () => {
      live = false
    }
  }, [theme])

  useEffect(() => {
    const root = rootRef.current
    if (!root || !('IntersectionObserver' in window)) {
      washerRef.current?.setSeen()
      return
    }
    const io = new IntersectionObserver(
      ([e]) => {
        setOnScreen(e.isIntersecting)
        if (e.intersectionRatio >= 0.6) washerRef.current?.setSeen()
      },
      { threshold: [0, 0.6] },
    )
    io.observe(root)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    washerRef.current?.setRunning(onScreen && !paused)
  }, [onScreen, paused])

  const clean = phase === 'clean'
  const showShine = shine > 0 && (phase === 'finishing' || clean)

  return (
    <div
      ref={rootRef}
      className="wash"
      data-ready={phase !== 'loading' && phase !== 'failed' ? '' : undefined}
      data-failed={phase === 'failed' ? '' : undefined}
      data-dirty={phase === 'dirty' ? '' : undefined}
      data-still={paused || !onScreen ? '' : undefined}
    >
      <div className="wash-stage">
        <div className="wash-shadow" aria-hidden="true" />
        <div className="wash-float">
          <canvas
            ref={canvasRef}
            className="wash-canvas"
            role="img"
            aria-label={clean ? 'Clean concrete slab' : 'Dirty concrete slab'}
          />
          {showShine && (
            <div
              key={shine}
              className="wash-shine"
              aria-hidden="true"
              style={{ maskImage: `url(${cleanUrl})`, WebkitMaskImage: `url(${cleanUrl})` }}
            />
          )}
        </div>
      </div>
      <div className="wash-foot">
        <p className="wash-hint" data-gone={touched || phase !== 'dirty' ? '' : undefined} aria-hidden="true">
          Drag to wash it clean
        </p>
        <button
          type="button"
          className="wash-btn"
          data-quiet={clean ? undefined : ''}
          data-sound={clean ? 'spray' : 'none'}
          onClick={() => (clean ? washerRef.current?.reset() : washerRef.current?.finish())}
        >
          {clean ? 'Wash it again' : 'Wash it clean'}
        </button>
      </div>
    </div>
  )
}

// The background sound, made in the browser like the tap sounds (no audio files). To hear it:
// add ?air to the site's address and a small switch shows. Very quiet on purpose.
// Voiced above ~200 Hz because phone speakers drop everything lower.
import { onSoundChange, soundContext, soundIsOn } from './sound'

export type Air = 'morning'

export const airs: { id: Air; name: string }[] = [{ id: 'morning', name: 'Bay morning' }]

/** Schedules a repeating one-shot: first after `firstIn` seconds, then every `gap()` seconds. */
export type Every = (firstIn: number, gap: () => number, play: (t: number) => void) => void

export type Kit = {
  c: BaseAudioContext
  /** Straight to the listener. */
  out: AudioNode
  /** Through the room reverb. */
  wet: AudioNode
  /** Running sources, so they can be stopped when the bed ends. */
  hold: (n: AudioScheduledSourceNode) => void
  every: Every
}

const rand = (a: number, b: number) => a + Math.random() * (b - a)

// Long enough that the loop is not heard as a pattern; two channels so it has width.
function noiseBuffer(c: BaseAudioContext): AudioBuffer {
  const buf = c.createBuffer(2, c.sampleRate * 9, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return buf
}

// A soft, dark room: decaying noise, smoothed so the tail has no fizz.
function roomImpulse(c: BaseAudioContext): AudioBuffer {
  const seconds = 3.6
  const buf = c.createBuffer(2, Math.floor(c.sampleRate * seconds), c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    let smooth = 0
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length
      smooth += 0.16 * (Math.random() * 2 - 1 - smooth)
      data[i] = smooth * Math.pow(1 - t, 2.6) * Math.min(1, i / (c.sampleRate * 0.02))
    }
  }
  return buf
}

function noise(k: Kit, buf: AudioBuffer, offset: number): AudioBufferSourceNode {
  const src = k.c.createBufferSource()
  src.buffer = buf
  src.loop = true
  src.start(0, offset)
  k.hold(src)
  return src
}

function filter(c: BaseAudioContext, type: BiquadFilterType, freq: number, q = 0.5): BiquadFilterNode {
  const f = c.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  return f
}

function level(c: BaseAudioContext, value: number): GainNode {
  const g = c.createGain()
  g.gain.value = value
  return g
}

/** Makes a level breathe: it drifts `depth` either side of where it sits, once every `seconds`. */
function breathe(k: Kit, param: AudioParam, depth: number, seconds: number) {
  const osc = k.c.createOscillator()
  osc.frequency.value = 1 / seconds
  const amount = level(k.c, depth)
  osc.connect(amount).connect(param)
  osc.start()
  k.hold(osc)
}

// Bay morning: quiet surf. A far wash that never stops, slow waves that roll in, thin out and
// pull back, and one soft bell a long way off, rarely. No horns and no held notes: Keani found
// those daunting next to a friendly page (2026-12-07).
function morning(k: Kit) {
  const { c } = k
  const buf = noiseBuffer(c)

  const far = level(c, 0.016)
  breathe(k, far.gain, 0.005, 17)
  noise(k, buf, 0).connect(filter(c, 'lowpass', 750, 0.2)).connect(filter(c, 'lowpass', 1200, 0.2)).connect(filter(c, 'highpass', 220, 0.3)).connect(far).connect(k.out)

  k.every(0.8, () => rand(7, 11), (t) => {
    const rise = rand(2.6, 3.6)
    const fall = rand(4.6, 6.2)
    const peak = rand(0.03, 0.048)
    const end = t + rise + fall

    // The body of the wave opens up as it comes in and closes again as it goes out.
    const body = c.createBufferSource()
    body.buffer = buf
    body.loop = true
    const open = filter(c, 'lowpass', 380, 0.2)
    open.frequency.setValueAtTime(380, t)
    open.frequency.exponentialRampToValueAtTime(rand(1050, 1450), t + rise)
    open.frequency.exponentialRampToValueAtTime(420, end)
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak * 0.04, t + 0.4)
    g.gain.exponentialRampToValueAtTime(peak, t + rise)
    g.gain.exponentialRampToValueAtTime(peak * 0.04, end)
    g.gain.linearRampToValueAtTime(0, end + 0.4)
    body.connect(open).connect(filter(c, 'highpass', 200, 0.3)).connect(g)
    g.connect(k.out)
    g.connect(level(c, 0.25)).connect(k.wet)
    body.start(t, rand(0, 8))
    body.stop(end + 0.5)

    // Foam: a thin hiss as the water runs up the sand and sinks in.
    const foam = c.createBufferSource()
    foam.buffer = buf
    foam.loop = true
    const fg = c.createGain()
    const foamStart = t + rise * 0.7
    const foamEnd = t + rise + fall * 0.8
    fg.gain.setValueAtTime(0, foamStart)
    fg.gain.linearRampToValueAtTime(peak * 0.11, t + rise + 0.6)
    fg.gain.linearRampToValueAtTime(0, foamEnd)
    foam.connect(filter(c, 'bandpass', 3000, 0.6)).connect(filter(c, 'lowpass', 4500, 0.3)).connect(fg).connect(k.out)
    foam.start(foamStart, rand(0, 8))
    foam.stop(foamEnd + 0.1)
  })

  k.every(14, () => rand(40, 70), (t) => {
    const partials: [mult: number, gain: number, seconds: number][] = [
      [1, 0.006, 3.2],
      [2, 0.0018, 1.8],
    ]
    for (const [mult, gain, seconds] of partials) {
      const osc = c.createOscillator()
      osc.frequency.value = 587.33 * mult
      const g = c.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(gain, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
      osc.connect(g)
      g.connect(level(c, 0.2)).connect(k.out)
      g.connect(k.wet)
      osc.start(t)
      osc.stop(t + seconds + 0.05)
    }
  })
}

export const beds: Record<Air, (k: Kit) => void> = { morning }

/** Wires a bed's dry and reverb paths into `master`. Shared by the page and the offline level check. */
export function makeKit(c: BaseAudioContext, master: AudioNode, hold: Kit['hold'], every: Every): Kit {
  const room = c.createConvolver()
  room.buffer = roomImpulse(c)
  const wet = level(c, 1)
  wet.connect(room).connect(level(c, 0.55)).connect(master)
  return { c, out: master, wet, hold, every }
}

const FADE_IN = 4
const FADE_OUT = 1.2
// Measured: this lands the bed near -38 dB, far under the button pop.
export const trims: Record<Air, number> = { morning: 3.5 }

type Live = { kind: Air; c: AudioContext; master: GainNode; sources: AudioScheduledSourceNode[]; timer: number }
let live: Live | null = null
const watchers = new Set<() => void>()

function fade(l: Live, to: number, seconds: number) {
  const t = l.c.currentTime
  l.master.gain.cancelScheduledValues(t)
  l.master.gain.setValueAtTime(l.master.gain.value, t)
  l.master.gain.linearRampToValueAtTime(to, t + seconds)
}

function end(l: Live) {
  window.clearInterval(l.timer)
  fade(l, 0, FADE_OUT)
  window.setTimeout(() => {
    l.sources.forEach((s) => {
      try {
        s.stop()
      } catch {
        /* already stopped */
      }
    })
    l.master.disconnect()
  }, FADE_OUT * 1000 + 200)
}

/** Starts a bed (fading out whichever one is playing), or stops with null. Must be called from a tap. */
export function playAir(kind: Air | null) {
  if (live) {
    end(live)
    live = null
  }
  const c = kind && soundContext()
  if (kind && c) {
    const master = c.createGain()
    master.gain.value = 0
    master.connect(c.destination)
    const sources: AudioScheduledSourceNode[] = []
    const loops: { next: number; gap: () => number; play: (t: number) => void }[] = []
    const kit = makeKit(c, master, (n) => sources.push(n), (firstIn, gap, play) => loops.push({ next: c.currentTime + firstIn, gap, play }))
    beds[kind](kit)
    // One-shots are booked a little ahead of time so a busy page cannot make them late.
    const timer = window.setInterval(() => {
      if (document.hidden) return
      const now = c.currentTime
      for (const loop of loops) {
        if (loop.next < now) loop.next = now + 0.5
        if (loop.next < now + 1.5) {
          loop.play(loop.next)
          loop.next += loop.gap()
        }
      }
    }, 400)
    live = { kind, c, master, sources, timer }
    fade(live, trims[kind], FADE_IN)
  }
  watchers.forEach((fn) => fn())
}

export const currentAir = (): Air | null => live?.kind ?? null

export function onAirChange(fn: () => void): () => void {
  watchers.add(fn)
  return () => watchers.delete(fn)
}

if (typeof document !== 'undefined') {
  // Nothing plays to a tab nobody is looking at.
  document.addEventListener('visibilitychange', () => {
    if (live) fade(live, document.hidden ? 0 : trims[live.kind], document.hidden ? 0.6 : 2)
  })
  onSoundChange(() => {
    if (!soundIsOn()) playAir(null)
  })
}

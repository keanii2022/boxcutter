// Background beds, made in the browser like the tap sounds (no audio files). Three to audition:
// add ?air to the site's address and a small picker shows. Very quiet on purpose.
// Voiced above ~200 Hz because phone speakers drop everything lower.
import { onSoundChange, soundContext, soundIsOn } from './sound'

export type Air = 'chord' | 'water' | 'morning'

export const airs: { id: Air; name: string }[] = [
  { id: 'chord', name: 'Still room' },
  { id: 'water', name: 'Soft rinse' },
  { id: 'morning', name: 'Bay morning' },
]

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

// 1. Still room: an open A chord (A E B C#) held and slowly breathing, a faint hush of water under it.
function chord(k: Kit) {
  const { c } = k
  const tone = filter(c, 'lowpass', 1500, 0.3)
  tone.connect(k.out)
  tone.connect(level(c, 0.7)).connect(k.wet)
  const voices: [hz: number, gain: number, seconds: number][] = [
    [220, 0.05, 11],
    [329.63, 0.044, 13],
    [493.88, 0.03, 17],
    [554.37, 0.02, 19],
    [880, 0.006, 29],
  ]
  for (const [hz, gain, seconds] of voices) {
    const voice = level(c, gain * 0.62)
    breathe(k, voice.gain, gain * 0.38, seconds)
    voice.connect(tone)
    // Two sines a hair apart drift in and out of step, which is what keeps a held note alive.
    for (const cents of [-1.5, 1.5]) {
      const osc = c.createOscillator()
      osc.frequency.value = hz
      osc.detune.value = cents
      osc.connect(voice)
      osc.start()
      k.hold(osc)
    }
  }
  const hush = level(c, 0.011)
  breathe(k, hush.gain, 0.005, 14)
  noise(k, noiseBuffer(c), 0).connect(filter(c, 'bandpass', 760, 0.5)).connect(filter(c, 'lowpass', 1400, 0.3)).connect(hush).connect(k.out)
}

// 2. Soft rinse: slow water with no pitch, a brighter wash that swells and settles, a few far-off drops.
function water(k: Kit) {
  const { c } = k
  const buf = noiseBuffer(c)
  const body = level(c, 0.05)
  breathe(k, body.gain, 0.016, 9)
  noise(k, buf, 0).connect(filter(c, 'lowpass', 1000, 0.2)).connect(filter(c, 'lowpass', 1600, 0.2)).connect(filter(c, 'highpass', 200, 0.3)).connect(body).connect(k.out)

  // Two swells of different length never line up the same way twice, so it does not sound like a machine.
  const wash = level(c, 0.0075)
  breathe(k, wash.gain, 0.0042, 7)
  breathe(k, wash.gain, 0.003, 12.5)
  noise(k, buf, 4.2).connect(filter(c, 'bandpass', 2500, 0.7)).connect(filter(c, 'lowpass', 4200, 0.3)).connect(wash).connect(k.out)

  k.every(1.6, () => rand(1.6, 4.6), (t) => {
    const hz = rand(680, 1350)
    const osc = c.createOscillator()
    osc.frequency.setValueAtTime(hz, t)
    osc.frequency.exponentialRampToValueAtTime(hz * 1.38, t + 0.07)
    const g = c.createGain()
    const peak = rand(0.006, 0.014)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(peak, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19)
    osc.connect(g)
    g.connect(level(c, 0.35)).connect(k.out)
    g.connect(k.wet)
    osc.start(t)
    osc.stop(t + 0.22)
  })
}

// 3. Bay morning: still air, a hollow warm note, a foghorn far across the water, a buoy bell now and then.
function morning(k: Kit) {
  const { c } = k
  const air = level(c, 0.034)
  breathe(k, air.gain, 0.01, 15)
  noise(k, noiseBuffer(c), 0).connect(filter(c, 'bandpass', 520, 0.4)).connect(filter(c, 'lowpass', 950, 0.3)).connect(air).connect(k.out)

  for (const [hz, gain, seconds] of [[196, 0.014, 21], [293.66, 0.011, 16]] as const) {
    const voice = level(c, gain * 0.6)
    breathe(k, voice.gain, gain * 0.4, seconds)
    const osc = c.createOscillator()
    osc.frequency.value = hz
    osc.connect(voice)
    voice.connect(k.out)
    voice.connect(k.wet)
    osc.start()
    k.hold(osc)
  }

  const horn = (t: number, hz: number, peak: number) => {
    const dark = filter(c, 'lowpass', 540, 0.3)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(peak, t + 0.8)
    g.gain.setValueAtTime(peak, t + 2.2)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4.6)
    dark.connect(g)
    g.connect(level(c, 0.3)).connect(k.out)
    g.connect(k.wet)
    // A triangle wave has the overtones a phone speaker can actually play.
    for (const [mult, amount, type] of [[1, 1, 'triangle'], [2, 0.3, 'sine']] as const) {
      const osc = c.createOscillator()
      osc.type = type
      osc.frequency.value = hz * mult
      osc.connect(level(c, amount)).connect(dark)
      osc.start(t)
      osc.stop(t + 4.7)
    }
  }
  k.every(3.5, () => rand(17, 26), (t) => {
    horn(t, 155.56, 0.04)
    // Sometimes a second, lower horn answers from further off.
    if (Math.random() < 0.6) horn(t + 5.2, 138.59, 0.022)
  })

  k.every(12, () => rand(22, 38), (t) => {
    const partials: [mult: number, gain: number, seconds: number][] = [
      [1, 0.011, 3.6],
      [2.76, 0.004, 2.1],
      [5.4, 0.0015, 1.2],
    ]
    for (const [mult, gain, seconds] of partials) {
      const osc = c.createOscillator()
      osc.frequency.value = 659.25 * mult
      const g = c.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(gain, t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
      osc.connect(g)
      g.connect(level(c, 0.3)).connect(k.out)
      g.connect(k.wet)
      osc.start(t)
      osc.stop(t + seconds + 0.05)
    }
  })
}

export const beds: Record<Air, (k: Kit) => void> = { chord, water, morning }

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
// Measured so all three sit at the same quiet level (about -32 dB), well under the tap sounds.
export const trims: Record<Air, number> = { chord: 0.35, water: 2.6, morning: 1.45 }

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

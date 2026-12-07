// The background sound, made in the browser like the tap sounds (no audio files). It fades in
// after the visitor's first tap and follows the Sound switch in the footer. Very quiet on purpose.
// Voiced above ~200 Hz because phone speakers drop everything lower.
import { onSoundChange, soundContext, soundIsOn } from './sound'

export type Air = 'morning'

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
// pull back, gulls far off, and a cable car bell a few streets away now and then. No horns and no held notes: Keani found
// those daunting next to a friendly page (2026-12-07).
function morning(k: Kit) {
  const { c } = k
  const buf = noiseBuffer(c)

  const far = level(c, 0.015)
  breathe(k, far.gain, 0.004, 17)
  noise(k, buf, 0).connect(filter(c, 'lowpass', 750, 0.2)).connect(filter(c, 'lowpass', 1200, 0.2)).connect(filter(c, 'highpass', 220, 0.3)).connect(far).connect(k.out)

  k.every(0.8, () => rand(8, 12), (t) => {
    // Low and slow on purpose: a wave that rushes in reads as loud (Keani, 2026-12-07).
    const rise = rand(3.8, 5)
    const fall = rand(5, 6.5)
    const peak = rand(0.0125, 0.0175)
    const end = t + rise + fall

    // The body of the wave opens up as it comes in and closes again as it goes out.
    const body = c.createBufferSource()
    body.buffer = buf
    body.loop = true
    const open = filter(c, 'lowpass', 380, 0.2)
    open.frequency.setValueAtTime(380, t)
    open.frequency.exponentialRampToValueAtTime(rand(760, 980), t + rise)
    open.frequency.exponentialRampToValueAtTime(420, end)
    const g = c.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak * 0.12, t + 0.6)
    g.gain.exponentialRampToValueAtTime(peak, t + rise)
    g.gain.exponentialRampToValueAtTime(peak * 0.12, end)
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
    fg.gain.linearRampToValueAtTime(peak * 0.07, t + rise + 0.9)
    fg.gain.linearRampToValueAtTime(0, foamEnd)
    foam.connect(filter(c, 'bandpass', 3000, 0.6)).connect(filter(c, 'lowpass', 4500, 0.3)).connect(fg).connect(k.out)
    foam.start(foamStart, rand(0, 8))
    foam.stop(foamEnd + 0.1)
  })

  // Gulls, far off. Each visit is one of a few kinds of call so it never repeats like a tape:
  // long mews, a mew that breaks into a run of short cries, a laugh that slows down, a couple of
  // quick yelps, or one long falling cry. Sometimes a second bird answers from further away.
  // Mostly reverb and very quiet, so they sit behind the water instead of on top of it.
  const cry = (t: number, seconds: number, from: number, top: number, to: number, gain: number, place: AudioNode) => {
    const osc = c.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(top, t + seconds * 0.28)
    osc.frequency.exponentialRampToValueAtTime(to, t + seconds)
    if (seconds > 0.4) {
      // A long cry wavers a little; a dead-straight glide sounds like a toy.
      const waver = c.createOscillator()
      waver.frequency.value = rand(7, 10)
      waver.connect(level(c, rand(10, 22))).connect(osc.detune)
      waver.start(t)
      waver.stop(t + seconds + 0.05)
    }
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + seconds * 0.22)
    g.gain.setValueAtTime(gain, t + seconds * 0.5)
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
    // The throat: a narrow band around the cry takes the buzz off the raw wave.
    osc.connect(filter(c, 'bandpass', top * 1.9, 2.2)).connect(filter(c, 'lowpass', 3600, 0.3)).connect(g).connect(place)
    osc.start(t)
    osc.stop(t + seconds + 0.05)
  }

  const bird = (dry: number) => {
    const place = c.createGain()
    let from: AudioNode = place
    if ('createStereoPanner' in c) {
      const pan = c.createStereoPanner()
      pan.pan.value = rand(-0.7, 0.7)
      place.connect(pan)
      from = pan
    }
    from.connect(level(c, dry)).connect(k.out)
    from.connect(k.wet)
    return place
  }

  // Each returns the time its call ends.
  const calls: ((t: number, p: number, loud: number, place: AudioNode) => number)[] = [
    // long mews
    (t, p, loud, place) => {
      const count = Math.random() < 0.5 ? 1 : 2
      for (let i = 0; i < count; i++) {
        const seconds = rand(0.55, 0.72)
        cry(t, seconds, 860 * p, 1340 * p, 940 * p, loud, place)
        t += seconds + rand(0.25, 0.45)
      }
      return t
    },
    // a mew that breaks into short cries
    (t, p, loud, place) => {
      const seconds = rand(0.55, 0.7)
      cry(t, seconds, 860 * p, 1340 * p, 940 * p, loud, place)
      t += seconds + 0.3
      const shorts = 3 + Math.floor(Math.random() * 3)
      for (let i = 0; i < shorts; i++) {
        cry(t, 0.23, 1120 * p, 1640 * p, 1180 * p, loud * (1 - i * 0.14), place)
        t += 0.31
      }
      return t
    },
    // a laugh: quick cries that drop in pitch and slow down
    (t, p, loud, place) => {
      const count = 6 + Math.floor(Math.random() * 4)
      for (let i = 0; i < count; i++) {
        const drop = 1 - i * 0.025
        cry(t, 0.15 + i * 0.012, 1050 * p * drop, 1480 * p * drop, 1100 * p * drop, loud * (0.9 - i * 0.06), place)
        t += 0.2 + i * 0.022
      }
      return t
    },
    // two or three quick yelps
    (t, p, loud, place) => {
      const count = 2 + Math.floor(Math.random() * 2)
      for (let i = 0; i < count; i++) {
        cry(t, 0.17, 1250 * p, 1820 * p, 1400 * p, loud * 0.85, place)
        t += rand(0.34, 0.5)
      }
      return t
    },
    // one long falling cry
    (t, p, loud, place) => {
      const seconds = rand(0.9, 1.15)
      cry(t, seconds, 1150 * p, 1420 * p, 820 * p, loud, place)
      return t + seconds
    },
  ]

  k.every(7, () => rand(16, 34), (t) => {
    const loud = rand(0.005, 0.0075)
    const end = calls[Math.floor(Math.random() * calls.length)](t, rand(0.9, 1.1), loud, bird(0.25))
    // The answer is quieter, drier in the reverb and at its own pitch, so it reads as another bird further off.
    if (Math.random() < 0.35) calls[Math.floor(Math.random() * calls.length)](end + rand(0.6, 2), rand(0.84, 1.16), loud * 0.5, bird(0.1))
  })

  // A cable car bell a few streets away: ding-ding, sometimes a third. Brass, so the overtones are
  // not in tune with the note, but soft and short so it never clangs.
  const ding = (t: number, gain: number) => {
    const partials: [mult: number, amount: number, seconds: number][] = [
      [1, 1, 1.3],
      [2.4, 0.4, 0.8],
      [3.9, 0.16, 0.45],
    ]
    for (const [mult, amount, seconds] of partials) {
      const osc = c.createOscillator()
      osc.frequency.value = 932 * mult
      const g = c.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(gain * amount, t + 0.006)
      g.gain.exponentialRampToValueAtTime(0.0001, t + seconds)
      osc.connect(g)
      g.connect(level(c, 0.2)).connect(k.out)
      g.connect(k.wet)
      osc.start(t)
      osc.stop(t + seconds + 0.05)
    }
  }
  // Keani wanted it more often than once a minute (2026-12-07).
  k.every(12, () => rand(24, 44), (t) => {
    const gain = rand(0.0045, 0.0062)
    ding(t, gain)
    ding(t + 0.27, gain * 0.9)
    if (Math.random() < 0.4) ding(t + 0.27 + rand(0.5, 0.7), gain * 0.8)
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
// Measured: this lands the bed near -49 dB, far under the button pop. Keani turned it down three times from -38 (2026-12-07).
export const trims: Record<Air, number> = { morning: 1.15 }

type Live = { kind: Air; c: AudioContext; master: GainNode; sources: AudioScheduledSourceNode[]; timer: number }
let live: Live | null = null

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

/** Starts the bed, or stops it with null. Starting must happen inside a tap. */
function playAir(kind: Air | null) {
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
}

/** True once the bed is actually sounding (the browser has let audio through). */
export const airIsPlaying = () => !!live && live.c.state === 'running'

/** Call once at startup. Browsers only allow sound after a tap, so the first one starts the bed. */
export function wireAir() {
  // iPhones only send "click" for buttons and links, so a tap on plain text or empty space never
  // reached a click listener (Keani, 2026-12-07: sound only started from the logo). Finger-up and
  // key presses count as a tap everywhere. The listeners stay on: after a lock screen or a call the
  // phone can pause audio again, and the next tap brings it back.
  const wake = () => {
    if (!soundIsOn()) return
    if (!live) playAir('morning')
    if (live && live.c.state !== 'running') live.c.resume().catch(() => {})
  }
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(type, wake, { capture: true, passive: true })
  // Nothing plays to a tab nobody is looking at.
  document.addEventListener('visibilitychange', () => {
    if (live) fade(live, document.hidden ? 0 : trims[live.kind], document.hidden ? 0.6 : 2)
  })
  onSoundChange(() => {
    if (!soundIsOn()) playAir(null)
    else if (!live) playAir('morning')
  })
}

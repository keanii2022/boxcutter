// Small interface sounds, made in the browser (no audio files). Quiet on purpose.
// Phones on silent stay silent.
import { useSyncExternalStore } from 'react'

const KEY = 'mcc-sound'
const listeners = new Set<() => void>()
let enabled = true
try {
  enabled = localStorage.getItem(KEY) !== 'off'
} catch {
  /* private mode: sound stays on for this visit */
}

let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null

// Browsers only allow audio after a tap, so the context is made on the first one.
function audio(): AudioContext | null {
  if (!enabled) return null
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return null
      ctx = new Ctor()
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  } catch {
    return null
  }
}

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  return noise
}

// One knob for every sound. 1 was the first pass; Keani asked for a touch louder (2026-12-06).
const LEVEL = 1.4

// Every button makes the same sound: a short, dull pop. A low note that drops and is gone,
// with no ring and no sparkle (Keani, 2026-12-07: the site is for a 50-year-old owner, keep it plain).
function pop(hz: number, gain: number, delay = 0) {
  const c = audio()
  if (!c) return
  const t = c.currentTime + delay
  const osc = c.createOscillator()
  osc.frequency.setValueAtTime(hz, t)
  osc.frequency.exponentialRampToValueAtTime(hz * 0.5, t + 0.05)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain * LEVEL, t + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065)
  osc.connect(g).connect(c.destination)
  osc.start(t)
  osc.stop(t + 0.08)
}

let spraying: { src: AudioBufferSourceNode; gain: GainNode } | null = null

function sprayStart() {
  if (spraying) return
  const c = audio()
  if (!c) return
  const t = c.currentTime
  const src = c.createBufferSource()
  src.buffer = noiseBuffer(c)
  src.loop = true
  const low = c.createBiquadFilter()
  low.type = 'highpass'
  low.frequency.value = 1100
  const body = c.createBiquadFilter()
  body.type = 'bandpass'
  body.frequency.value = 3400
  body.Q.value = 0.6
  const gain = c.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.03 * LEVEL, t + 0.04)
  src.connect(low).connect(body).connect(gain).connect(c.destination)
  src.start(t)
  spraying = { src, gain }
}

// Uses the existing context, not audio(), so a spray still stops after sound is switched off.
function sprayStop() {
  if (!spraying || !ctx) return
  const { src, gain } = spraying
  spraying = null
  const t = ctx.currentTime
  gain.gain.cancelScheduledValues(t)
  gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12)
  src.stop(t + 0.14)
}

/** The shared audio context for longer sounds (the background beds). Null while sound is off. */
export function soundContext(): AudioContext | null {
  return audio()
}

export function onSoundChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const soundIsOn = () => enabled

export const sound = {
  /** Any button. */
  tap: () => pop(330, 0.075),
  /** A reply arriving in the chat: the same pop, quieter. */
  reply: () => pop(300, 0.04),
  /** The request is ready: two pops. */
  done: () => {
    pop(330, 0.07)
    pop(400, 0.07, 0.11)
  },
  /** Washing the slab: a soft hose hiss that runs until sprayStop. */
  sprayStart,
  sprayStop,
  /** Unlocks audio from inside a tap without playing anything. */
  wake: () => {
    audio()
  },
}

export function setSound(on: boolean) {
  enabled = on
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    /* ignore */
  }
  listeners.forEach((fn) => fn())
  if (on) sound.tap()
}

export function useSound(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => enabled,
    () => true,
  )
}

// One listener covers every button on the page.
export function wireTapSounds() {
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('button, a.btn, a.bar-phone')
      if (!el || (el as HTMLButtonElement).disabled) return
      if (!el.matches('[data-sound="none"]')) sound.tap()
    },
    true,
  )
}

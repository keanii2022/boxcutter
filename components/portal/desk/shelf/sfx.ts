// Desk sounds, made on the fly with Web Audio so there are no audio files to load. Each tool's sound is
// timed to its 3D act (see acts.ts), so a coin clinks when it lands and the printer ticks while paper feeds.
import type { ToolId } from './tools';

const KEY = 'bc-desk-sound';

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let listening = false;

export const soundOn = () => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
};

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {}
}

let stale = false;

/** Call after anything that grabs the phone's audio (the mic, a call) so the next tap builds a fresh context. */
export function markSfxStale() {
  stale = true;
}

// iOS parks a context as "interrupted" (not "suspended") after the screen locks, the tab hides or the mic runs,
// and sometimes reports "running" afterwards while playing nothing. Rebuilding it inside the next tap is the only
// reliable way back, and any tap on the page may resume it.
function listenForInterruptions() {
  document.addEventListener('visibilitychange', () => { if (document.hidden) stale = true; });
  const wake = () => { if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {}); };
  document.addEventListener('touchend', wake, { capture: true, passive: true });
  document.addEventListener('click', wake, { capture: true });
}

// Browsers only allow audio after a tap, so the context is made lazily inside the first gesture.
function audio(): AudioContext | null {
  if (!soundOn() || typeof window === 'undefined') return null;
  if (ctx && (stale || ctx.state === 'closed' || (ctx.state as string) === 'interrupted')) {
    void ctx.close().catch(() => {});
    ctx = null;
    out = null;
    noiseBuf = null;
  }
  stale = false;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    out = ctx.createGain();
    out.gain.value = 0.3;
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 8500;
    out.connect(soften).connect(ctx.destination);
    if (!listening) { listening = true; listenForInterruptions(); }
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
  return ctx;
}

interface Tone {
  f: number;
  to?: number;
  at?: number;
  dur: number;
  gain: number;
  type?: OscillatorType;
}

function tone(c: AudioContext, { f, to, at = 0, dur, gain, type = 'sine' }: Tone) {
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

interface Hiss {
  at?: number;
  dur: number;
  gain: number;
  freq: number;
  to?: number;
  q?: number;
  type?: BiquadFilterType;
  /** Seconds to swell in; 0 is a hard tick. */
  swell?: number;
}

function hiss(c: AudioContext, { at = 0, dur, gain, freq, to, q = 1, type = 'bandpass', swell = 0.004 }: Hiss) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = c.currentTime + at;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const fl = c.createBiquadFilter();
  fl.type = type;
  fl.Q.value = q;
  fl.frequency.setValueAtTime(freq, t);
  if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + swell);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(fl).connect(g).connect(out!);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

/** A small metal ping with off-key overtones, like a coin on glass. */
function clink(c: AudioContext, at: number, pitch = 1) {
  tone(c, { f: 2480 * pitch, at, dur: 0.32, gain: 0.12, type: 'sine' });
  tone(c, { f: 3720 * pitch, at, dur: 0.22, gain: 0.06, type: 'sine' });
  tone(c, { f: 5310 * pitch, at, dur: 0.12, gain: 0.035, type: 'sine' });
  hiss(c, { at, dur: 0.02, gain: 0.05, freq: 6000, type: 'highpass' });
}

const TOOL: Record<ToolId, (c: AudioContext) => void> = {
  brain: (c) => {
    // Two soft thumps on the beats (acts.ts), then a rising shimmer while it turns.
    tone(c, { f: 110, to: 70, at: 0.04, dur: 0.18, gain: 0.22 });
    tone(c, { f: 110, to: 70, at: 0.32, dur: 0.16, gain: 0.14 });
    [784, 988, 1175, 1568].forEach((f, i) => tone(c, { f, at: 0.42 + i * 0.11, dur: 0.5, gain: 0.05, type: 'sine' }));
    hiss(c, { at: 0.4, dur: 0.9, gain: 0.03, freq: 3000, to: 6000, q: 0.8, swell: 0.3 });
  },
  leads: (c) => {
    tone(c, { f: 520, to: 760, dur: 0.1, gain: 0.08, type: 'triangle' });
    [0.46, 0.72, 0.99].forEach((at, i) => tone(c, { f: [880, 1109, 1319][i], at, dur: 0.16, gain: 0.14 }));
  },
  boomerang: (c) => {
    hiss(c, { dur: 0.6, gain: 0.2, freq: 450, to: 2600, q: 2.4, swell: 0.35 });
    hiss(c, { at: 0.55, dur: 0.55, gain: 0.16, freq: 2600, to: 500, q: 2.4, swell: 0.06 });
    tone(c, { f: 640, at: 1.12, dur: 0.08, gain: 0.12, type: 'triangle' });
  },
  reviews: (c) => {
    [1047, 1319, 1568].forEach((f, i) => tone(c, { f, at: i * 0.09, dur: 0.6, gain: 0.12, type: 'triangle' }));
    tone(c, { f: 2637, at: 0.42, dur: 0.3, gain: 0.04 });
    tone(c, { f: 3136, at: 0.5, dur: 0.3, gain: 0.035 });
  },
  quotes: (c) => {
    tone(c, { f: 1200, dur: 0.03, gain: 0.08, type: 'square' });
    for (let at = 0.16; at < 0.95; at += 0.045) hiss(c, { at, dur: 0.014, gain: 0.09, freq: 3200, type: 'highpass' });
    hiss(c, { at: 0.15, dur: 0.82, gain: 0.03, freq: 900, q: 0.7, swell: 0.05 });
  },
  posts: (c) => {
    tone(c, { f: 300, to: 430, dur: 0.38, gain: 0.025, type: 'sawtooth' });
    tone(c, { f: 2100, at: 0.42, dur: 0.025, gain: 0.07, type: 'square' });
    hiss(c, { at: 0.5, dur: 0.035, gain: 0.32, freq: 2600, type: 'highpass' });
    hiss(c, { at: 0.56, dur: 0.06, gain: 0.18, freq: 1300, q: 1.2 });
  },
  money: (c) => {
    // Coin i starts falling at 0.1 + 0.18i and lands about 0.3s later (acts.ts gravity).
    [0, 1, 2].forEach((i) => clink(c, 0.1 + i * 0.18 + 0.3, 1 + i * 0.06));
    tone(c, { f: 260, to: 190, at: 0.42, dur: 0.14, gain: 0.08 });
  },
};

export const sfx = {
  press() {
    const c = audio();
    if (!c) return;
    tone(c, { f: 1500, to: 900, dur: 0.035, gain: 0.07, type: 'triangle' });
    hiss(c, { dur: 0.014, gain: 0.05, freq: 4500, type: 'highpass' });
  },
  tool(id: ToolId) {
    const c = audio();
    if (c) TOOL[id](c);
  },
  flip() {
    const c = audio();
    if (!c) return;
    hiss(c, { dur: 0.24, gain: 0.16, freq: 700, to: 2600, q: 1.6, swell: 0.08 });
    tone(c, { f: 330, to: 495, at: 0.1, dur: 0.14, gain: 0.08 });
  },
  open() {
    const c = audio();
    if (!c) return;
    hiss(c, { dur: 0.22, gain: 0.08, freq: 900, to: 3400, q: 1.2, swell: 0.12 });
  },
  toggle(on: boolean) {
    const c = audio();
    if (!c || !on) return;
    tone(c, { f: 660, dur: 0.09, gain: 0.08 });
    tone(c, { f: 990, at: 0.07, dur: 0.12, gain: 0.08 });
  },
};

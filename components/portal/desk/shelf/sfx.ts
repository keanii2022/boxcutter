// Desk sounds, made on the fly with Web Audio so there are no audio files to load. Each tool's sound is
// timed to its 3D act (see acts.ts), so a coin clinks when it lands and the printer ticks while paper feeds.
import type { ToolId } from './tools';

const KEY = 'bc-desk-sound';

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
// Where tone() and hiss() send their sound: the desk's level, or the louder bus for the app's little UI sounds.
let target: AudioNode | null = null;
let uiBus: GainNode | null = null;
const UI_LEVEL = 1.8;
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
  if (on) startAmbient();
  else stopAmbient();
}

const AMBIENT_KEY = 'bc-hub-ambient';

export const ambientOn = () => {
  try {
    return localStorage.getItem(AMBIENT_KEY) !== 'off';
  } catch {
    return true;
  }
};

export function setAmbientOn(on: boolean) {
  try {
    localStorage.setItem(AMBIENT_KEY, on ? 'on' : 'off');
  } catch {}
  if (on) startAmbient();
  else stopAmbient();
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
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    stale = true;
    stopAmbient(0.2);
  });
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
  target = out;
  return ctx;
}

function ui(): AudioContext | null {
  const c = audio();
  if (!c) return null;
  if (!uiBus || uiBus.context !== c) {
    uiBus = c.createGain();
    uiBus.gain.value = UI_LEVEL;
    uiBus.connect(out!);
  }
  target = uiBus;
  return c;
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
  o.connect(g).connect(target!);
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
  src.connect(fl).connect(g).connect(target!);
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

// ---------- Little sounds for the rest of the app ----------
// A soft marimba-ish note: a sine with a quiet octave on top, quick to fade.
function mallet(c: AudioContext, f: number, at = 0, gain = 0.09, dur = 0.22) {
  tone(c, { f, at, dur, gain });
  tone(c, { f: f * 2, at, dur: dur * 0.5, gain: gain * 0.28 });
}

/** A water-drop "plip": a sine that bends up as it fades. */
function plip(c: AudioContext, f: number, at = 0, gain = 0.07) {
  tone(c, { f, to: f * 1.6, at, dur: 0.07, gain });
}

// Tabs, left to right, climb a pentatonic so each has its own note.
const TAB_NOTES = [784, 880, 1047, 1175, 1319];
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

export const uiSfx = {
  /** Any ordinary button or link. Pitch drifts a little so a run of taps doesn't sound like a machine. */
  tap() {
    const c = ui();
    if (c) plip(c, pick([620, 660, 700, 740]), 0, 0.06);
  },
  /** Main buttons: a rounder two-note boop. */
  boop() {
    const c = ui();
    if (!c) return;
    tone(c, { f: 392, to: 523, dur: 0.09, gain: 0.08 });
    mallet(c, 1047, 0.07, 0.07, 0.26);
  },
  tab(index: number) {
    const c = ui();
    if (!c) return;
    const f = TAB_NOTES[Math.min(index, TAB_NOTES.length - 1)];
    mallet(c, f * 0.75, 0, 0.06, 0.12);
    mallet(c, f, 0.06, 0.08, 0.24);
  },
  /** Chips and pick tiles: a pop that goes up when picked, down when unpicked. */
  pop(picked: boolean) {
    const c = ui();
    if (!c) return;
    if (picked) tone(c, { f: 560, to: 1180, dur: 0.08, gain: 0.08 });
    else tone(c, { f: 900, to: 480, dur: 0.08, gain: 0.06 });
    hiss(c, { dur: 0.012, gain: 0.03, freq: 5000, type: 'highpass' });
  },
  switchTo(on: boolean) {
    const c = ui();
    if (!c) return;
    if (on) { plip(c, 660, 0, 0.06); plip(c, 990, 0.07, 0.07); }
    else { tone(c, { f: 740, to: 440, dur: 0.1, gain: 0.06 }); }
  },
  sheetUp() {
    const c = ui();
    if (!c) return;
    hiss(c, { dur: 0.26, gain: 0.04, freq: 700, to: 2400, q: 1.1, swell: 0.14 });
    tone(c, { f: 330, to: 660, dur: 0.18, gain: 0.05 });
    mallet(c, 1319, 0.16, 0.045, 0.3);
  },
  sheetDown() {
    const c = ui();
    if (!c) return;
    hiss(c, { dur: 0.22, gain: 0.03, freq: 2000, to: 600, q: 1.1, swell: 0.05 });
    tone(c, { f: 620, to: 310, dur: 0.16, gain: 0.04 });
  },
  /** Something got done (the toast that follows approving, sending, saving): a tiny happy chime. */
  done() {
    const c = ui();
    if (!c) return;
    [1047, 1319, 1568].forEach((f, i) => mallet(c, f, 0.05 + i * 0.07, 0.05, 0.3));
  },
  sent() {
    const c = ui();
    if (!c) return;
    hiss(c, { dur: 0.16, gain: 0.05, freq: 1200, to: 4200, q: 1.4, swell: 0.05 });
    plip(c, 880, 0.08, 0.06);
  },
  /** A message from Jack lands. */
  received() {
    const c = ui();
    if (!c) return;
    mallet(c, 1175, 0, 0.06, 0.22);
    mallet(c, 1568, 0.09, 0.06, 0.34);
  },
};

// ---------- Background: "the hub" ----------
// A warm, slow room tone so the app feels lived-in: a soft four-chord pad that drifts every ~10s,
// with a music-box note now and then drifting through an echo. Everything sits above ~170 Hz because
// phone speakers lose the low end. The site's box hum is a drone; this one moves, so it reads as music.
const CHORDS = [
  [174.61, 220, 261.63, 329.63, 392], // Fmaj9
  [146.83 * 2, 220, 261.63, 349.23, 440], // Dm9 voiced up
  [233.08, 293.66, 349.23, 440, 523.25], // Bbmaj7
  [196, 261.63, 329.63, 392, 440], // C6/9 over G
];
// Music-box notes: F major pentatonic, two octaves up.
const BELLS = [698.46, 783.99, 880, 1046.5, 1174.66, 1396.91, 1567.98, 1760];
const CHORD_SECONDS = 10;
const AMBIENT_LEVEL = 0.6;

interface Ambient {
  c: AudioContext;
  bus: GainNode;
  echo: GainNode;
  chordTimer: number;
  bellTimer: number;
  voices: { osc: OscillatorNode[]; gain: GainNode }[];
  step: number;
}
let amb: Ambient | null = null;

function padChord(a: Ambient) {
  const { c, bus } = a;
  const t = c.currentTime;
  const notes = CHORDS[a.step % CHORDS.length];
  a.step++;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.11, t + 3.5);
  gain.connect(bus);
  const osc: OscillatorNode[] = [];
  notes.forEach((f, i) => {
    // Two voices a few cents apart per note give a slow chorus shimmer.
    [-4, 4].forEach((cents) => {
      const o = c.createOscillator();
      o.type = i === 0 ? 'sine' : 'triangle';
      o.frequency.value = f;
      o.detune.value = cents;
      const g = c.createGain();
      g.gain.value = i === 0 ? 0.5 : 0.22;
      o.connect(g).connect(gain);
      o.start(t);
      osc.push(o);
    });
  });
  const old = a.voices.shift();
  if (old) {
    old.gain.gain.cancelScheduledValues(t);
    old.gain.gain.setValueAtTime(Math.max(old.gain.gain.value, 0.0001), t);
    old.gain.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
    old.osc.forEach((o) => o.stop(t + 4.6));
  }
  a.voices.push({ osc, gain });
}

function bell(a: Ambient) {
  const { c, bus, echo } = a;
  const t = c.currentTime + 0.05;
  const f = pick(BELLS);
  [[f, 0.05, 1.6], [f * 3, 0.012, 0.5], [f * 4.2, 0.006, 0.25]].forEach(([hz, peak, len]) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g);
    g.connect(bus);
    g.connect(echo);
    o.start(t);
    o.stop(t + len + 0.05);
  });
}

function scheduleBell(a: Ambient) {
  a.bellTimer = window.setTimeout(() => {
    if (amb !== a) return;
    bell(a);
    scheduleBell(a);
  }, 2600 + Math.random() * 5200);
}

/** Starts the room tone if it's wanted and allowed; call from inside a tap. Safe to call on every tap. */
export function startAmbient() {
  if (!soundOn() || !ambientOn() || typeof document === 'undefined' || document.hidden) return;
  const c = audio();
  if (!c) return;
  if (amb?.c === c) return;
  if (amb) stopAmbient(0);
  const t = c.currentTime;
  const bus = c.createGain();
  bus.gain.setValueAtTime(0.0001, t);
  bus.gain.exponentialRampToValueAtTime(AMBIENT_LEVEL, t + 4);
  // A slow filter sweep keeps the pad breathing instead of sitting still.
  const warm = c.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = 1100;
  warm.Q.value = 0.7;
  const lfo = c.createOscillator();
  const lfoDepth = c.createGain();
  lfo.frequency.value = 0.05;
  lfoDepth.gain.value = 450;
  lfo.connect(lfoDepth).connect(warm.frequency);
  lfo.start();
  bus.connect(warm).connect(out!);
  // The echo: a soft, darkening repeat for the music-box notes only.
  const echo = c.createGain();
  echo.gain.value = 0.5;
  const delay = c.createDelay(1);
  delay.delayTime.value = 0.38;
  const feedback = c.createGain();
  feedback.gain.value = 0.38;
  const dark = c.createBiquadFilter();
  dark.type = 'lowpass';
  dark.frequency.value = 2400;
  echo.connect(delay).connect(dark).connect(feedback).connect(delay);
  dark.connect(warm);
  const a: Ambient = { c, bus, echo, chordTimer: 0, bellTimer: 0, voices: [], step: Math.floor(Math.random() * CHORDS.length) };
  amb = a;
  padChord(a);
  a.chordTimer = window.setInterval(() => padChord(a), CHORD_SECONDS * 1000);
  scheduleBell(a);
}

export function stopAmbient(fade = 1.2) {
  const a = amb;
  if (!a) return;
  amb = null;
  window.clearInterval(a.chordTimer);
  window.clearTimeout(a.bellTimer);
  const t = a.c.currentTime;
  try {
    a.bus.gain.cancelScheduledValues(t);
    a.bus.gain.setValueAtTime(Math.max(a.bus.gain.value, 0.0001), t);
    a.bus.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(fade, 0.02));
    a.voices.forEach((v) => v.osc.forEach((o) => o.stop(t + fade + 0.1)));
  } catch {}
}

/** For the hub's tap listener: browsers only start audio inside a tap, so every tap (re)starts the room
 * tone if it isn't playing: the first visit, after the lock screen, after the mic took the audio. */
export function wakeAmbient() {
  if (!amb || amb.c !== ctx || amb.c.state !== 'running') startAmbient();
}

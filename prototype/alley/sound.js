import { t } from './i18n.js';
// Synthesized wet, rubbery sounds for the box: droplet plips, low blorps, a rubber creak while it's
// stretched, a band-snap when it lets go. On by default but quiet; the button mutes it for the session.
// iOS only starts audio inside a user gesture, so the AudioContext is made on the first touch.
// Web Audio follows the iPhone silent switch, so phones on silent stay silent.
const MASTER = 0.65;
// Which stretch sound plays while the skin is pulled; try others with ?stretch=balloon etc.
// The squeak family share one voice, tuned per kind; the rest are their own thing.
const SQUEAKS = {
  squeak: { wave: 'sine', base: 500, rise: 900, flutterHz: 31, flutterDepth: 30, gain: 0.045, nasal: false },
  balloon: { wave: 'triangle', base: 220, rise: 380, flutterHz: 14, flutterDepth: 40, gain: 0.06, nasal: false },
  duck: { wave: 'sawtooth', base: 650, rise: 650, flutterHz: 22, flutterDepth: 15, gain: 0.038, nasal: true },
};
const STRETCH_KINDS = [...Object.keys(SQUEAKS), 'chirp', 'hiss', 'squelch', 'creak'];
const STRETCH = STRETCH_KINDS.find((kind) => new URLSearchParams(location.search).get('stretch') === kind) ?? 'duck';
const SQUEAK = SQUEAKS[STRETCH] ?? SQUEAKS.duck;
// What a tossed, spinning box sounds like; try others with ?spin=wheel, ?spin=swish etc.
const SPIN_KINDS = ['whirr', 'wheel', 'duck', 'swish', 'top', 'rattle', 'pling'];
const SPIN = SPIN_KINDS.find((kind) => new URLSearchParams(location.search).get('spin') === kind) ?? 'top';
// Spin speed (radians per second) that counts as full volume.
const SPIN_FULL = 20;
// The floating cards' notes: an A = 432 major pentatonic from 432 Hz up two octaves.
const CARD_NOTES = [432, 486, 540, 648, 720, 864, 972, 1080, 1296, 1440, 1728, 1944, 2160, 2592];
// The box's hum. Phone speakers drop everything under ~150 Hz, so the drone sits an octave up.
// drone: [hz, wave, level]; pairs a fraction of a hertz apart beat against each other.
// sweep: [rate Hz, depth Hz] on the filter. shimmer: glassy partials over the top.
const AURAS = {
  // A beating fifth under a sweeping resonant filter.
  hum: {
    gain: 0.075, filter: 'lowpass', cutoff: 750, q: 5, sweep: [0.09, 280], shimmerLevel: 0.05, flutter: 4.7,
    drone: [[146.83, 'sine', 0.5], [147.31, 'sine', 0.4], [220, 'triangle', 0.25], [220.55, 'triangle', 0.2], [293.66, 'sawtooth', 0.05], [440.4, 'sawtooth', 0.025]],
    shimmer: [1174.66, 1761.2],
  },
  // Breathy and choir-like: air through a moving vocal band over a soft open chord.
  halo: {
    gain: 0.09, filter: 'bandpass', cutoff: 900, q: 3, sweep: [0.06, 350], shimmerLevel: 0.04, flutter: 0.7, air: 0.5,
    drone: [[293.66, 'sine', 0.3], [440, 'sine', 0.25], [587.33, 'triangle', 0.12], [659.6, 'sine', 0.08]],
    shimmer: [1318.5, 1975.5],
  },
  // A ship's engine room: a dark, phasing saw rumble, tuned to A = 432 (A3 216, its fifth 324, A4 432).
  reactor: {
    gain: 0.045, filter: 'lowpass', cutoff: 520, q: 9, sweep: [0.13, 220], shimmerLevel: 0.025, flutter: 7.3,
    drone: [[216, 'sawtooth', 0.22], [216.8, 'sawtooth', 0.2], [324, 'square', 0.06], [432, 'sawtooth', 0.05]],
    shimmer: [2592],
  },
  // Wind chimes in zero gravity: no drone body, just bell tones drifting in and out.
  crystal: {
    gain: 0.08, filter: 'highpass', cutoff: 400, q: 0.7, sweep: [0.05, 100], shimmerLevel: 0.22, flutter: 0.35,
    drone: [[587.33, 'sine', 0.06]],
    shimmer: [880, 1174.66, 1318.5, 1760],
  },
  // One pure 432 Hz sine, binaural: the right ear sits BEAT Hz higher, so on headphones the brain
  // hears a slow pulse between the ears. On a single speaker the two just mix into a soft wobble.
  tone: {
    gain: 0.05, filter: 'lowpass', cutoff: 2000, q: 0.7, sweep: [0.05, 0], shimmerLevel: 0, flutter: 1,
    binaural: { hz: 432, beat: 6 },
    label: 'binaural hemisync 432hz',
    drone: [],
    shimmer: [],
  },
  // The old sci-fi movie theremin: one wavering, singing tone.
  theremin: {
    gain: 0.06, filter: 'lowpass', cutoff: 1400, q: 1, sweep: [0.07, 300], shimmerLevel: 0.0, flutter: 1,
    vibrato: { rate: 5.6, cents: 28 },
    drone: [[440, 'sine', 0.45], [880, 'sine', 0.06]],
    shimmer: [],
  },
};
const AURA = Object.hasOwn(AURAS, new URLSearchParams(location.search).get('aura')) ? new URLSearchParams(location.search).get('aura') : 'reactor';

export function createSound(button) {
  let context = null;
  let out = null;
  let noise = null;
  let creak = null;
  let spinVoice = null;
  let aura = null;
  let charge = null;
  let purrVoice = null;
  let space = null;
  let thinkingVoice = null;
  let enabled = sessionStorage.getItem('goo-sound') !== 'off';
  // Sound is on from the start, but browsers keep it silent until the first tap. If that first tap
  // is on the sound button itself, it should start the sound, not switch it off.
  let wokenElsewhere = false;

  function setup() {
    if (context) return;
    context = new (window.AudioContext || window.webkitAudioContext)();
    // Everything goes through one soft lowpass so nothing reads as a beep.
    const soften = context.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 3200;
    out = context.createGain();
    out.gain.value = enabled ? MASTER : 0;
    out.connect(soften).connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    creak = startCreak();
    spinVoice = startSpinVoice();
    aura = startAura();
    charge = startCharge();
    purrVoice = startPurr();
    space = startSpace();
    thinkingVoice = startThinking();
  }

  // "now playing" shows for a few seconds when the hum starts, with its own on/off for just the hum.
  const nowPlaying = document.getElementById('now-playing');
  const nowPlayingText = nowPlaying?.querySelector('span');
  const auraButton = nowPlaying?.querySelector('button');
  const NOW_PLAYING_SECONDS = 5;
  let nowPlayingTimer = 0;
  let auraOn = sessionStorage.getItem('goo-aura') !== 'off';
  function announce() {
    const label = AURAS[AURA].label;
    if (!nowPlaying || !label) return;
    nowPlayingText.textContent = `now playing: ${label}`;
    auraButton.textContent = auraOn ? 'on' : 'off';
    auraButton.setAttribute('aria-pressed', String(auraOn));
    auraButton.setAttribute('aria-label', auraOn ? 'Turn the hum off' : 'Turn the hum on');
    nowPlaying.classList.add('shown');
    clearTimeout(nowPlayingTimer);
    nowPlayingTimer = setTimeout(() => nowPlaying.classList.remove('shown'), NOW_PLAYING_SECONDS * 1000);
  }
  auraButton?.addEventListener('click', () => {
    auraOn = !auraOn;
    sessionStorage.setItem('goo-aura', auraOn ? 'on' : 'off');
    announce();
  });

  function render() {
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', t(enabled ? 'sound.on' : 'sound.off'));
    button.classList.toggle('on', enabled);
  }

  button.addEventListener('click', () => {
    const firstTapStartsSound = enabled && !wokenElsewhere;
    wokenElsewhere = true;
    if (!firstTapStartsSound) enabled = !enabled;
    sessionStorage.setItem('goo-sound', enabled ? 'on' : 'off');
    setup();
    context.resume();
    out.gain.setTargetAtTime(enabled ? MASTER : 0, context.currentTime, 0.05);
    if (enabled) {
      plip(0.25, 620);
      announce();
    }
    render();
  });
  render();

  // iOS only lets audio start on a tap's end (touchend / click), not on pointerdown, so listen
  // for those anywhere until the context is actually running.
  const UNLOCK_EVENTS = ['touchend', 'click', 'pointerup', 'keydown'];
  function unlockFromGesture(event) {
    // The haptic trick fires a fake click; iOS doesn't count it as a tap, and if it ended this
    // listening early the real tap would never get to start the audio.
    if (!event.isTrusted) return;
    // On the entrance only the tap that goes in starts the sound; the language button waits.
    if (document.body.classList.contains('entering') && !event.target.closest?.('#entry')) return;
    if (!event.target.closest?.('#sound')) wokenElsewhere = true;
    setup();
    if (context.state !== 'running') context.resume();
    // A silent one-sample sound inside the gesture is what finally wakes older iOS audio.
    const tick = context.createBufferSource();
    tick.buffer = context.createBuffer(1, 1, context.sampleRate);
    tick.connect(context.destination);
    tick.start();
    if (context.state === 'running') stopListening();
    else context.onstatechange = () => context.state === 'running' && stopListening();
  }
  function stopListening() {
    if (enabled) announce();
    for (const type of UNLOCK_EVENTS) document.removeEventListener(type, unlockFromGesture, true);
  }
  for (const type of UNLOCK_EVENTS) document.addEventListener(type, unlockFromGesture, { capture: true, passive: true });

  const ready = () => enabled && context && context.state === 'running';

  function envelope(gainNode, peak, attack, release, at = context.currentTime) {
    gainNode.gain.setValueAtTime(0.0001, at);
    gainNode.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
  }

  // A water droplet: a sine whose pitch jumps up as it decays, like a bubble closing.
  function plip(gain, hz, at = context.currentTime) {
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz, at);
    osc.frequency.exponentialRampToValueAtTime(hz * 2.4, at + 0.05);
    envelope(amp, gain, 0.003, 0.07, at);
    osc.connect(amp).connect(out);
    osc.start(at);
    osc.stop(at + 0.12);
  }

  // Per-turn sounds never come faster than this, so a fast spin hums along instead of machine-gunning.
  const MIN_TICK_GAP = 0.09;
  function tickAllowed() {
    if (context.currentTime < (spinVoice.nextTickAt ?? 0)) return false;
    spinVoice.nextTickAt = context.currentTime + MIN_TICK_GAP;
    return true;
  }

  // A short swell of air, the sound of something swung past your ear.
  function muffledSwish(gain, peakHz, at = context.currentTime) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const amp = context.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(peakHz * 0.4, at);
    filter.frequency.exponentialRampToValueAtTime(peakHz, at + 0.06);
    filter.frequency.exponentialRampToValueAtTime(peakHz * 0.5, at + 0.16);
    envelope(amp, gain, 0.05, 0.12, at);
    source.connect(filter).connect(amp).connect(out);
    source.start(at, Math.random());
    source.stop(at + 0.22);
  }

  // A sharp, bright click: a few milliseconds of noise above the low end.
  function crack(gain, at = context.currentTime) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const amp = context.createGain();
    source.buffer = noise;
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    envelope(amp, gain, 0.001, 0.025, at);
    source.connect(filter).connect(amp).connect(out);
    source.start(at, Math.random());
    source.stop(at + 0.05);
  }

  function chirp(gain, hz, at = context.currentTime) {
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz, at);
    osc.frequency.exponentialRampToValueAtTime(hz * 1.7, at + 0.06);
    envelope(amp, gain, 0.005, 0.07, at);
    osc.connect(amp).connect(out);
    osc.start(at);
    osc.stop(at + 0.1);
  }

  // A low, thick blorp: falling sine plus muffled noise.
  function blorp(gain, hz, length, at = context.currentTime) {
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz, at);
    osc.frequency.exponentialRampToValueAtTime(hz * 0.4, at + length);
    envelope(amp, gain, 0.008, length, at);
    osc.connect(amp).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.05);
    muffled(gain * 0.5, 700, 260, length * 0.8, at);
  }

  function muffled(gain, fromHz, toHz, length, at = context.currentTime) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const amp = context.createGain();
    source.buffer = noise;
    filter.type = 'lowpass';
    filter.Q.value = 6;
    filter.frequency.setValueAtTime(fromHz, at);
    filter.frequency.exponentialRampToValueAtTime(toHz, at + length);
    envelope(amp, gain, 0.01, length, at);
    source.connect(filter).connect(amp).connect(out);
    source.start(at, Math.random());
    source.stop(at + length + 0.05);
  }

  // Jelly ringing: a low tone with a wobble that dies out.
  function wobble(gain, hz, length) {
    const at = context.currentTime;
    const osc = context.createOscillator();
    const lfo = context.createOscillator();
    const depth = context.createGain();
    const amp = context.createGain();
    osc.type = 'sine';
    osc.frequency.value = hz;
    lfo.frequency.value = 7 + Math.random() * 3;
    depth.gain.setValueAtTime(hz * 0.18, at);
    depth.gain.exponentialRampToValueAtTime(1, at + length);
    lfo.connect(depth).connect(osc.frequency);
    envelope(amp, gain, 0.01, length, at);
    osc.connect(amp).connect(out);
    osc.start(at);
    lfo.start(at);
    osc.stop(at + length + 0.05);
    lfo.stop(at + length + 0.05);
  }

  // A struck tone that rings out: tumblers, bells, glass. wet sends some of it into the hall.
  function ring(gain, hz, length, at = context.currentTime, { wave = 'sine', wet = 0 } = {}) {
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = wave;
    osc.frequency.value = hz;
    envelope(amp, gain, 0.002, length, at);
    osc.connect(amp).connect(out);
    if (wet) {
      const send = context.createGain();
      send.gain.value = wet;
      amp.connect(send).connect(space);
    }
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  // A small hall: stereo noise that dies away, so the unlock and the room feel big.
  function startSpace() {
    const impulse = context.createBuffer(2, context.sampleRate * 2.6, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = impulse.getChannelData(channel);
      for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / samples.length, 3.2);
    }
    const reverb = context.createConvolver();
    reverb.buffer = impulse;
    // Lows stay out of the tail: a phone speaker can't play them, they'd only muddy it.
    const input = context.createBiquadFilter();
    input.type = 'highpass';
    input.frequency.value = 300;
    const level = context.createGain();
    level.gain.value = 0.6;
    input.connect(reverb).connect(level).connect(out);
    return input;
  }

  // One metal part of an old lock moving: a click with an inharmonic ring, pitched for a speaker.
  function tumbler(gain, at) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const amp = context.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = 4;
    filter.frequency.value = 2400 + Math.random() * 400;
    envelope(amp, gain, 0.001, 0.018, at);
    source.connect(filter).connect(amp).connect(out);
    source.start(at, Math.random());
    source.stop(at + 0.04);
    const hz = 1800 + Math.random() * 120;
    ring(gain * 0.35, hz, 0.06, at, { wet: 0.3 });
    ring(gain * 0.2, hz * 1.51, 0.035, at, { wet: 0.3 });
  }

  // The break: a key turning in an old lock, then a door to something big swinging open,
  // a rising A major chord tuned to A = 432 like the hum.
  function keyUnlock(at) {
    tumbler(0.2, at);
    tumbler(0.15, at + 0.09);
    for (let i = 0; i < 4; i++) tumbler(0.05 + 0.015 * i, at + 0.19 + i * 0.032);
    // The latch giving: heavier and lower than the clicks.
    const latchAt = at + 0.34;
    const thunk = context.createBufferSource();
    const thunkBand = context.createBiquadFilter();
    const thunkAmp = context.createGain();
    thunk.buffer = noise;
    thunkBand.type = 'bandpass';
    thunkBand.Q.value = 2.5;
    thunkBand.frequency.value = 750;
    envelope(thunkAmp, 0.3, 0.002, 0.07, latchAt);
    thunk.connect(thunkBand).connect(thunkAmp).connect(out);
    thunk.start(latchAt, Math.random());
    thunk.stop(latchAt + 0.1);
    ring(0.1, 540, 0.12, latchAt, { wave: 'triangle', wet: 0.4 });
    ring(0.05, 1300, 0.08, latchAt, { wet: 0.4 });

    const bloomAt = latchAt + 0.04;
    const fadeAt = bloomAt + 2.3;
    const bus = context.createGain();
    bus.gain.setValueAtTime(0.0001, bloomAt);
    bus.gain.exponentialRampToValueAtTime(1.3, bloomAt + 1.1);
    bus.gain.exponentialRampToValueAtTime(0.0001, fadeAt);
    const send = context.createGain();
    send.gain.value = 0.9;
    bus.connect(out);
    bus.connect(send).connect(space);
    // The top notes shimmer; the body stays steady under them.
    const shimmer = context.createGain();
    const flutter = context.createOscillator();
    const flutterDepth = context.createGain();
    shimmer.gain.value = 0.7;
    flutter.frequency.value = 6.5;
    flutterDepth.gain.value = 0.3;
    flutter.connect(flutterDepth).connect(shimmer.gain);
    shimmer.connect(bus);
    flutter.start(bloomAt);
    flutter.stop(fadeAt + 0.05);
    // A4 C#5 E5 A5 C#6 E6, entering one after another from the bottom up.
    const chord = [[432, 'triangle', 0.05], [544.29, 'triangle', 0.04], [647.27, 'triangle', 0.035], [864, 'sine', 0.03], [1088.57, 'sine', 0.022], [1294.54, 'sine', 0.018]];
    chord.forEach(([hz, wave, level], i) => {
      const start = bloomAt + i * 0.09;
      const voice = context.createGain();
      voice.gain.setValueAtTime(0, start);
      voice.gain.linearRampToValueAtTime(level, start + 0.25);
      voice.connect(i < 3 ? bus : shimmer);
      for (const cents of [-5, 5]) {
        const osc = context.createOscillator();
        osc.type = wave;
        // Each note slides up into tune, so the whole chord rises as it opens.
        osc.frequency.setValueAtTime(hz * 0.97, start);
        osc.frequency.exponentialRampToValueAtTime(hz, start + 0.7);
        osc.detune.value = cents;
        osc.connect(voice);
        osc.start(start);
        osc.stop(fadeAt + 0.05);
      }
    });
    // Air rushing through the open door.
    const air = context.createBufferSource();
    const airBand = context.createBiquadFilter();
    const airAmp = context.createGain();
    air.buffer = noise;
    air.loop = true;
    airBand.type = 'bandpass';
    airBand.Q.value = 1.4;
    airBand.frequency.setValueAtTime(600, bloomAt);
    airBand.frequency.exponentialRampToValueAtTime(2800, bloomAt + 1.4);
    airAmp.gain.value = 0.05;
    air.connect(airBand).connect(airAmp).connect(bus);
    air.start(bloomAt, Math.random());
    air.stop(fadeAt + 0.05);
    // Sparkles drifting up over the bloom.
    const sparkles = [1728, 2177.1, 2592, 1728 * 1.5, 1296, 2177.1];
    sparkles.forEach((hz, i) => ring(0.025, hz, 0.4, bloomAt + 0.3 + i * 0.22 + Math.random() * 0.08, { wet: 1 }));
  }

  // Jack thinking: sparse ember crackles baked into a looping buffer, silent until thinking() opens it.
  function startThinking() {
    const crackle = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const samples = crackle.getChannelData(0);
    for (let pop = 0; pop < 34; pop++) {
      const startSample = Math.floor(Math.random() * (samples.length - 600));
      const length = Math.floor(context.sampleRate * (0.002 + Math.random() * 0.007));
      const loudness = 0.25 + Math.random() * 0.75;
      for (let i = 0; i < length; i++) samples[startSample + i] += (Math.random() * 2 - 1) * loudness * Math.pow(1 - i / length, 2);
    }
    const source = context.createBufferSource();
    source.buffer = crackle;
    source.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.9;
    band.frequency.value = 2200;
    const amp = context.createGain();
    amp.gain.value = 0;
    source.connect(band).connect(amp).connect(out);
    source.start();
    // A faint warm hiss under the pops, like a fire breathing.
    const hiss = context.createBufferSource();
    hiss.buffer = noise;
    hiss.loop = true;
    const hissBand = context.createBiquadFilter();
    hissBand.type = 'bandpass';
    hissBand.Q.value = 1.5;
    hissBand.frequency.value = 1400;
    const hissLevel = context.createGain();
    hissLevel.gain.value = 0.04;
    hiss.connect(hissBand).connect(hissLevel).connect(amp);
    hiss.start();
    return { amp };
  }

  // The stretch sound runs the whole time at zero volume; drag() opens it up while the skin is pulled.
  // Soft filtered noise, no oscillator: a pitched tone here read as a buzz.
  function startCreak() {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const amp = context.createGain();
    source.buffer = noise;
    source.loop = true;
    filter.type = 'lowpass';
    filter.Q.value = 1.2;
    filter.frequency.value = 250;
    amp.gain.value = 0;
    source.connect(filter).connect(amp).connect(out);
    source.start();
    // Squeak: a sine with a fast flutter, only heard while the pull is moving, like rubbed balloon.
    const squeak = context.createOscillator();
    const flutter = context.createOscillator();
    const flutterDepth = context.createGain();
    const squeakAmp = context.createGain();
    const squeakTone = context.createBiquadFilter();
    squeak.type = SQUEAK.wave;
    squeak.frequency.value = SQUEAK.base;
    flutter.frequency.value = SQUEAK.flutterHz;
    flutterDepth.gain.value = SQUEAK.flutterDepth;
    flutter.connect(flutterDepth).connect(squeak.frequency);
    // The duck's honk is a buzzy wave squeezed through a narrow band; the others just get softened.
    squeakTone.type = SQUEAK.nasal ? 'bandpass' : 'lowpass';
    squeakTone.Q.value = SQUEAK.nasal ? 7 : 0.7;
    squeakTone.frequency.value = SQUEAK.nasal ? 1400 : 4000;
    squeakAmp.gain.value = 0;
    squeak.connect(squeakTone).connect(squeakAmp).connect(out);
    squeak.start();
    flutter.start();
    return { filter, amp, squeak, squeakTone, squeakAmp, level: 0, tickedAt: 0, nextGrainAt: 0 };
  }

  // The break's own build-up, unlike the hold's creak: an electric whine that climbs and flutters
  // faster and faster, with the scrape of a blade scoring along the cuts underneath.
  function startCharge() {
    const amp = context.createGain();
    amp.gain.value = 0;
    amp.connect(out);
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 6;
    band.frequency.value = 500;
    // The flutter: a tremolo whose rate charge() speeds up.
    const tremolo = context.createGain();
    tremolo.gain.value = 0.6;
    const flutter = context.createOscillator();
    const flutterDepth = context.createGain();
    flutter.frequency.value = 4;
    flutterDepth.gain.value = 0.4;
    flutter.connect(flutterDepth).connect(tremolo.gain);
    flutter.start();
    band.connect(tremolo).connect(amp);
    const tones = [1, 1.5, 2.01].map((ratio) => {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = 110 * ratio;
      oscillator.connect(band);
      oscillator.start();
      return { oscillator, ratio };
    });
    const scrape = context.createBufferSource();
    scrape.buffer = noise;
    scrape.loop = true;
    const scrapeBand = context.createBiquadFilter();
    scrapeBand.type = 'bandpass';
    scrapeBand.Q.value = 2.5;
    scrapeBand.frequency.value = 2400;
    const scrapeAmp = context.createGain();
    scrapeAmp.gain.value = 0;
    scrape.connect(scrapeBand).connect(scrapeAmp).connect(out);
    scrape.start();
    return { amp, band, flutter, tones, scrapeBand, scrapeAmp, level: 0 };
  }

  // A purr: breathy noise in the mid band (phone speakers drop a real purr's low rumble), pulsed
  // at purr speed. Silent until purr(true).
  function startPurr() {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 420;
    band.Q.value = 1.6;
    const pulse = context.createGain();
    pulse.gain.value = 0.5;
    const rate = context.createOscillator();
    const depth = context.createGain();
    rate.frequency.value = 24;
    depth.gain.value = 0.5;
    rate.connect(depth).connect(pulse.gain);
    rate.start();
    const amp = context.createGain();
    amp.gain.value = 0;
    source.connect(band).connect(pulse).connect(amp).connect(out);
    source.start();
    return { amp, band };
  }

  function startAura() {
    const preset = AURAS[AURA];
    const amp = context.createGain();
    amp.gain.value = 0;
    amp.connect(out);
    const filter = context.createBiquadFilter();
    filter.type = preset.filter;
    filter.frequency.value = preset.cutoff;
    filter.Q.value = preset.q;
    filter.connect(amp);
    // A slow wobble in pitch (cents), shared by every drone voice: the theremin's waver.
    const vibrato = context.createOscillator();
    const vibratoDepth = context.createGain();
    vibrato.frequency.value = preset.vibrato?.rate ?? 0;
    vibratoDepth.gain.value = preset.vibrato?.cents ?? 0;
    vibrato.connect(vibratoDepth);
    vibrato.start();
    for (const [hz, type, level] of preset.drone) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.value = hz;
      vibratoDepth.connect(oscillator.detune);
      gain.gain.value = level;
      oscillator.connect(gain).connect(filter);
      oscillator.start();
    }
    if (preset.binaural) {
      const ears = context.createChannelMerger(2);
      [preset.binaural.hz, preset.binaural.hz + preset.binaural.beat].forEach((hz, ear) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = hz;
        gain.gain.value = 0.5;
        oscillator.connect(gain).connect(ears, 0, ear);
        oscillator.start();
      });
      ears.connect(filter);
    }
    if (preset.air) {
      const source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const gain = context.createGain();
      gain.gain.value = preset.air;
      source.connect(gain).connect(filter);
      source.start();
    }
    const sweep = context.createOscillator();
    const sweepDepth = context.createGain();
    sweep.frequency.value = preset.sweep[0];
    sweepDepth.gain.value = preset.sweep[1];
    sweep.connect(sweepDepth).connect(filter.frequency);
    sweep.start();
    // The glassy top skips the filter, each partial with its own slow shimmer.
    const shimmer = context.createGain();
    shimmer.gain.value = 0;
    shimmer.connect(amp);
    preset.shimmer.forEach((hz, i) => {
      const oscillator = context.createOscillator();
      const tremolo = context.createGain();
      const flutter = context.createOscillator();
      const flutterDepth = context.createGain();
      oscillator.frequency.value = hz;
      tremolo.gain.value = 0.5;
      flutter.frequency.value = preset.flutter + i * 0.37;
      flutterDepth.gain.value = 0.45;
      flutter.connect(flutterDepth).connect(tremolo.gain);
      oscillator.connect(tremolo).connect(shimmer);
      oscillator.start();
      flutter.start();
    });
    return { amp, filter, shimmer, preset, swellAt: -Infinity };
  }

  // The spin's own voice, silent until spin() opens it: airy noise for the whirr, a honk for the duck.
  function startSpinVoice() {
    const amp = context.createGain();
    const band = context.createBiquadFilter();
    amp.gain.value = 0;
    band.type = 'bandpass';
    let source;
    let partner = null;
    if (SPIN === 'duck') {
      source = context.createOscillator();
      source.type = 'sawtooth';
      source.frequency.value = 300;
      band.Q.value = 6;
    } else if (SPIN === 'top') {
      // Two sines a few hertz apart beat against each other, the wavering hum of a spinning top.
      source = context.createOscillator();
      partner = context.createOscillator();
      source.frequency.value = 180;
      partner.frequency.value = 185;
      band.type = 'lowpass';
      band.Q.value = 0.7;
      partner.connect(band);
      partner.start();
    } else {
      source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      band.Q.value = 1.6;
    }
    band.frequency.value = SPIN === 'top' ? 2000 : 400;
    if (SPIN === 'rattle') {
      band.type = 'lowpass';
      band.Q.value = 2;
    }
    source.connect(band).connect(amp).connect(out);
    source.start();
    return { source, partner, band, amp, level: 0, turned: 0, nextRattleAt: 0 };
  }

  return {
    // The first touch anywhere is the gesture iOS needs to start audio.
    unlock() {
      setup();
      if (context.state !== 'running') context.resume();
    },
    // Every frame: how far the skin is stretched, 0 to 1.
    drag(amount) {
      // While it's being held to bursting, pressure() owns the voices.
      if (!context || (creak.pressure ?? 0) > 0) return;
      const level = enabled ? amount : 0;
      const change = level - creak.level;
      const now = context.currentTime;
      if (SQUEAKS[STRETCH]) {
        // Only heard while the pull is moving, like rubbing a balloon.
        const moving = level > 0.05 ? Math.min(1, Math.abs(change) * 25) : 0;
        const hz = SQUEAK.base + SQUEAK.rise * level;
        creak.squeakAmp.gain.setTargetAtTime(SQUEAK.gain * moving, now, 0.04);
        creak.squeak.frequency.setTargetAtTime(hz, now, 0.05);
        if (SQUEAK.nasal) creak.squeakTone.frequency.setTargetAtTime(hz * 2, now, 0.05);
        creak.level = level;
        return;
      }
      if (STRETCH === 'chirp') {
        // Little upward chirps on quick tugs, nothing while it's held still.
        if (level > 0.05 && Math.abs(change) > 0.012 && now >= creak.nextGrainAt) {
          chirp(0.04 + 0.03 * level, 800 + 700 * level);
          creak.nextGrainAt = now + 0.1 + Math.random() * 0.05;
        }
        creak.level = level;
        return;
      }
      if (STRETCH === 'squelch' || STRETCH === 'creak') {
        // Grains: squelch bubbles or creak clicks, coming faster the further it's pulled, only while moving.
        if (level > 0.05 && Math.abs(change) > 0.002 && now >= creak.nextGrainAt) {
          if (STRETCH === 'squelch') {
            plip(0.03 + 0.04 * level, 160 + Math.random() * 260);
            creak.nextGrainAt = now + 0.22 - 0.15 * level + Math.random() * 0.06;
          } else {
            muffled(0.05 + 0.05 * level, 1400 + 800 * level, 900, 0.012);
            creak.nextGrainAt = now + 0.06 - 0.04 * level + Math.random() * 0.02;
          }
        }
        creak.level = level;
        return;
      }
      if (Math.abs(change) < 0.01) return;
      // Sticky little ticks as the goo pulls further, like strands letting go.
      if (level > creak.tickedAt + 0.12) {
        creak.tickedAt = level;
        plip(0.03 + 0.03 * level, 260 + Math.random() * 220);
      } else if (level < creak.tickedAt - 0.2) {
        creak.tickedAt = level;
      }
      creak.level = level;
      creak.amp.gain.setTargetAtTime(0.07 * level, now, 0.08);
      creak.filter.frequency.setTargetAtTime(250 + 650 * level, now, 0.1);
    },
    squish(strength) {
      if (!ready()) return;
      const s = Math.min(1.5, strength);
      blorp(0.22 * s, 150 + 40 * Math.random(), 0.2);
      plip(0.06 * s, 500 + Math.random() * 300, context.currentTime + 0.08);
    },
    // The floating cards: each one has its own note, so a board of them plays like a little glass
    // instrument. Tapping rings it; a bump plays it soft under a squish.
    cardNote(index, strength = 1) {
      if (!ready()) return;
      const at = context.currentTime;
      const hz = CARD_NOTES[index % CARD_NOTES.length];
      ring(0.06 * strength, hz, 0.35, at, { wet: 0.3 });
      ring(0.025 * strength, hz * 2, 0.14, at);
      ring(0.012 * strength, hz * 3.01, 0.08, at);
    },
    cardBump(strength, index) {
      if (!ready()) return;
      const at = context.currentTime;
      blorp(0.1 * strength, 300 + 60 * Math.random(), 0.09, at);
      ring(0.03 * strength, CARD_NOTES[index % CARD_NOTES.length], 0.18, at, { wet: 0.2 });
    },
    stretch(amount) {
      if (!ready()) return;
      muffled(0.05 + 0.06 * amount, 300, 900, 0.25);
    },
    snap(strength) {
      if (!ready()) return;
      const at = context.currentTime;
      // A rubber band letting go: a crisp crack, a quick thwup, then the body slapping back.
      crack(0.22 * strength, at);
      blorp(0.2 * strength, 420, 0.08, at);
      blorp(0.16 * strength, 130, 0.18, at + 0.05);
      plip(0.07 * strength, 700 + Math.random() * 200, at + 0.12);
    },
    // Something got done: two soft drops a step apart, just after the snap.
    done() {
      if (!ready()) return;
      const at = context.currentTime + 0.16;
      plip(0.07, 880, at);
      plip(0.06, 1320, at + 0.09);
    },
    // Held too long: a rising, straining hiss, 0 to 1. Shares the stretch hiss voice.
    // Also a squeak climbing in pitch, like a balloon about to go.
    pressure(amount) {
      if (!context) return;
      const current = creak.pressure ?? 0;
      // Small changes are skipped, but never the drop to 0: a leftover sliver of pressure would
      // keep drag() locked out, and the stretch sound would never come back.
      if (amount === current || (amount > 0 && Math.abs(amount - current) < 0.01)) return;
      creak.pressure = amount;
      const now = context.currentTime;
      const level = enabled ? amount : 0;
      creak.amp.gain.setTargetAtTime(0.07 * level * level, now, 0.06);
      creak.filter.frequency.setTargetAtTime(220 + 1600 * level * level, now, 0.08);
      creak.squeakAmp.gain.setTargetAtTime(level > 0 ? 0.02 + 0.03 * level : 0, now, 0.05);
      creak.squeak.frequency.setTargetAtTime(260 + 1300 * level * level, now, 0.06);
      if (SQUEAK.nasal) creak.squeakTone.frequency.setTargetAtTime((260 + 1300 * level * level) * 2, now, 0.06);
    },
    // Every frame on the way to the break: 0 to 1.
    charge(amount) {
      if (!context || amount === charge.level) return;
      charge.level = amount;
      const now = context.currentTime;
      const level = enabled ? amount : 0;
      const climb = level * level;
      charge.amp.gain.setTargetAtTime(0.11 * Math.pow(level, 1.5), now, 0.05);
      for (const { oscillator, ratio } of charge.tones) oscillator.frequency.setTargetAtTime((110 + 520 * climb) * ratio, now, 0.05);
      charge.band.frequency.setTargetAtTime(400 + 2200 * climb, now, 0.05);
      charge.flutter.frequency.setTargetAtTime(4 + 28 * climb, now, 0.05);
      charge.scrapeAmp.gain.setTargetAtTime(0.035 * level, now, 0.05);
      charge.scrapeBand.frequency.setTargetAtTime(1800 + 1600 * level, now, 0.05);
    },
    // The cut going through: a soft slice under the key turning, then the pieces coming apart wetly.
    cut() {
      if (!ready()) return;
      const at = context.currentTime;
      muffled(0.12, 5200, 900, 0.14, at);
      crack(0.1, at + 0.01);
      for (let i = 0; i < 3; i++) plip(0.02 + Math.random() * 0.015, 900 + Math.random() * 700, at + 0.1 + Math.random() * 0.3);
      keyUnlock(at);
    },
    // The chat room appears: a soft airy swell with a faint high chord, "you're inside now".
    roomEnter() {
      if (!ready()) return;
      const at = context.currentTime;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const amp = context.createGain();
      const send = context.createGain();
      source.buffer = noise;
      source.loop = true;
      filter.type = 'bandpass';
      filter.Q.value = 1.2;
      filter.frequency.setValueAtTime(500, at);
      filter.frequency.exponentialRampToValueAtTime(2200, at + 0.7);
      filter.frequency.exponentialRampToValueAtTime(1200, at + 1.8);
      envelope(amp, 0.07, 0.7, 1.1, at);
      send.gain.value = 0.6;
      source.connect(filter).connect(amp).connect(out);
      amp.connect(send).connect(space);
      source.start(at, Math.random());
      source.stop(at + 1.9);
      for (const hz of [864, 1294.54]) {
        const osc = context.createOscillator();
        const pad = context.createGain();
        osc.frequency.value = hz;
        envelope(pad, 0.025, 0.6, 1.2, at + 0.1);
        osc.connect(pad).connect(out);
        pad.connect(send);
        osc.start(at + 0.1);
        osc.stop(at + 2);
      }
      ring(0.02, 1728, 0.5, at + 0.55, { wet: 1 });
    },
    // Jack's message arriving: a warm glass blip on a note of the A = 432 scale, never quite the same twice.
    messageIn() {
      if (!ready()) return;
      const at = context.currentTime;
      const notes = [864, 969.79, 1088.57, 1294.54];
      const hz = notes[Math.floor(Math.random() * notes.length)] * (1 + (Math.random() - 0.5) * 0.02);
      ring(0.07, hz, 0.28, at, { wet: 0.25 });
      ring(0.03, hz / 2, 0.2, at, { wave: 'triangle' });
      ring(0.022, hz * 2, 0.12, at);
      ring(0.01, hz * 2.76, 0.07, at);
    },
    // Your message sending: a short rising whoosh that ends in a soft tick.
    messageOut() {
      if (!ready()) return;
      const at = context.currentTime;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const amp = context.createGain();
      source.buffer = noise;
      filter.type = 'bandpass';
      filter.Q.value = 1.6;
      filter.frequency.setValueAtTime(700, at);
      filter.frequency.exponentialRampToValueAtTime(2600, at + 0.08);
      envelope(amp, 0.08, 0.03, 0.07, at);
      source.connect(filter).connect(amp).connect(out);
      source.start(at, Math.random());
      source.stop(at + 0.12);
      crack(0.05, at + 0.085);
      ring(0.015, 1500, 0.04, at + 0.085);
    },
    // While Jack is thinking: a soft ember crackle; thinking(false) fades it quickly.
    thinking(on) {
      if (!context) return;
      const level = enabled && on ? 0.16 : 0;
      thinkingVoice.amp.gain.setTargetAtTime(level, context.currentTime, level ? 0.3 : 0.06);
    },
    // Jack held still: the purr swells in, and fades when he's let go.
    purr(on) {
      if (!context) return;
      const now = context.currentTime;
      purrVoice.amp.gain.setTargetAtTime(on && enabled ? 0.11 : 0, now, on ? 0.25 : 0.12);
      purrVoice.band.frequency.setTargetAtTime(on ? 380 + Math.random() * 80 : 420, now, 0.3);
    },
    // Scrolling back from Jack: he's sucked down into the blob, a wet slurp that falls in pitch.
    // Kept above ~250 Hz: phone speakers lose anything lower.
    slurp() {
      if (!ready()) return;
      const at = context.currentTime;
      for (const [from, to, level] of [[950, 280, 0.2], [1900, 560, 0.06]]) {
        const osc = context.createOscillator();
        const amp = context.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(from, at);
        osc.frequency.exponentialRampToValueAtTime(to, at + 0.4);
        envelope(amp, level, 0.03, 0.42, at);
        osc.connect(amp).connect(out);
        osc.start(at);
        osc.stop(at + 0.5);
      }
      muffled(0.16, 2800, 500, 0.4, at);
      plip(0.07, 760, at + 0.34);
    },
    // A blob tearing back into pieces, or a piece peeling up off the floor: a short sticky pop.
    unstick(strength) {
      if (!ready()) return;
      const at = context.currentTime;
      blorp(0.13 * strength, 380 + Math.random() * 140, 0.12, at);
      plip(0.07 * strength, 950 + Math.random() * 450, at + 0.03);
    },
    // The pieces snapping back into a whole box: the cut in reverse, a rising zip and a click shut.
    seal() {
      if (!ready()) return;
      const at = context.currentTime;
      muffled(0.14, 500, 4200, 0.18, at);
      crack(0.14, at + 0.17);
    },
    // It bursts: a deep pop, then drops scattering everywhere.
    burst() {
      if (!ready()) return;
      const at = context.currentTime;
      blorp(0.4, 260, 0.12, at);
      blorp(0.3, 90, 0.4, at + 0.04);
      muffled(0.18, 2400, 300, 0.35, at);
      for (let i = 0; i < 14; i++) plip(0.03 + Math.random() * 0.03, 450 + Math.random() * 1100, at + 0.1 + Math.random() * 1.1);
      this.done();
    },
    // Cut every looping play voice now (the page is covered, or the box is gone). The aura hum is
    // ambience, not play, so it's left to aura().
    silence() {
      if (!context) return;
      const now = context.currentTime;
      for (const gain of [creak.amp.gain, creak.squeakAmp.gain, spinVoice.amp.gain, charge.amp.gain, charge.scrapeAmp.gain, thinkingVoice.amp.gain, purrVoice.amp.gain]) gain.setTargetAtTime(0, now, 0.03);
      charge.level = 0;
      creak.level = 0;
      creak.pressure = 0;
      spinVoice.level = 0;
    },
    // Every frame while tossed: how fast it's spinning (radians per second).
    spin(speed, dt) {
      if (!context) return;
      const level = enabled ? Math.min(1, speed / SPIN_FULL) : 0;
      if (SPIN === 'wheel') {
        // A tick every quarter turn, slowing down like a prize wheel.
        spinVoice.turned += speed * dt;
        if (spinVoice.turned >= Math.PI / 2) {
          spinVoice.turned %= Math.PI / 2;
          if (ready() && tickAllowed()) crack(0.05 + 0.1 * level);
        }
        if (speed === 0) spinVoice.turned = 0;
        return;
      }
      if (SPIN === 'swish' || SPIN === 'pling') {
        // One per half turn: a stick-swing swish, or a droplet note that drops in pitch as it slows.
        spinVoice.turned += speed * dt;
        if (spinVoice.turned >= Math.PI) {
          spinVoice.turned %= Math.PI;
          if (ready() && tickAllowed() && SPIN === 'swish') muffledSwish(0.04 + 0.12 * level, 500 + 1500 * level);
          else if (ready() && tickAllowed()) plip(0.03 + 0.06 * level, 400 + 900 * level);
        }
        if (speed === 0) spinVoice.turned = 0;
        return;
      }
      const now = context.currentTime;
      if (SPIN === 'rattle' && level > 0.02 && now >= spinVoice.nextRattleAt && ready()) {
        // Little knocks, closer together the faster it goes, over a low rumble.
        crack(0.02 + 0.05 * level);
        spinVoice.nextRattleAt = now + 0.05 + (1 - level) * 0.18 + Math.random() * 0.04;
      }
      if (Math.abs(level - spinVoice.level) < 0.005) return;
      spinVoice.level = level;
      if (SPIN === 'duck') {
        // Falls in pitch as it slows: weeeeooo.
        spinVoice.amp.gain.setTargetAtTime(0.035 * Math.sqrt(level), now, 0.05);
        spinVoice.source.frequency.setTargetAtTime(220 + 700 * level, now, 0.05);
        spinVoice.band.frequency.setTargetAtTime((220 + 700 * level) * 2, now, 0.05);
      } else if (SPIN === 'top') {
        spinVoice.amp.gain.setTargetAtTime(0.04 * Math.sqrt(level), now, 0.06);
        spinVoice.source.frequency.setTargetAtTime(120 + 260 * level, now, 0.06);
        spinVoice.partner.frequency.setTargetAtTime(124 + 268 * level, now, 0.06);
      } else if (SPIN === 'rattle') {
        spinVoice.amp.gain.setTargetAtTime(0.06 * level, now, 0.06);
        spinVoice.band.frequency.setTargetAtTime(120 + 300 * level, now, 0.06);
      } else {
        spinVoice.amp.gain.setTargetAtTime(0.09 * level, now, 0.06);
        spinVoice.band.frequency.setTargetAtTime(250 + 1100 * level, now, 0.06);
      }
    },
    // Tossed: a quick airy swoosh.
    whoosh(strength) {
      // At most one every 0.4 s, however fast someone re-tosses.
      if (!ready() || context.currentTime < (spinVoice.whooshReadyAt ?? 0)) return;
      spinVoice.whooshReadyAt = context.currentTime + 0.4;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const amp = context.createGain();
      const at = context.currentTime;
      source.buffer = noise;
      filter.type = 'bandpass';
      filter.Q.value = 1.4;
      filter.frequency.setValueAtTime(400, at);
      filter.frequency.exponentialRampToValueAtTime(1800, at + 0.12);
      filter.frequency.exponentialRampToValueAtTime(500, at + 0.4);
      envelope(amp, 0.06 + 0.1 * strength, 0.05, 0.38, at);
      source.connect(filter).connect(amp).connect(out);
      source.start(at, Math.random());
      source.stop(at + 0.5);
    },
    // Every frame: level 0 to 1 (0 once the box is gone), energy 0 to 1 from how hard it's played with.
    aura(level, energy) {
      if (!context) return;
      const now = context.currentTime;
      const { preset } = aura;
      const swell = now >= aura.swellAt ? Math.exp(-(now - aura.swellAt) * 1.8) : 0;
      const heard = auraOn ? level : 0;
      aura.amp.gain.setTargetAtTime(preset.gain * heard * (1 + 0.4 * swell), now, heard > 0 ? 0.6 : 0.08);
      aura.filter.frequency.setTargetAtTime(preset.cutoff * (1 + 1.2 * energy + 1.4 * swell), now, 0.15);
      aura.shimmer.gain.setTargetAtTime(preset.shimmerLevel * (1 + 2 * energy + 4 * swell), now, 0.15);
    },
    // Reshaping for the next business: the hum brightens and rises instead of a thump.
    morph() {
      if (aura) aura.swellAt = context.currentTime;
    },
    // Shaking itself off: a few drops flicked away.
    shake() {
      if (!ready()) return;
      const at = context.currentTime;
      muffled(0.05, 500, 1400, 0.5, at);
      for (let i = 0; i < 4; i++) plip(0.035, 600 + Math.random() * 700, at + 0.08 + i * (0.08 + Math.random() * 0.1));
    },
    bloom(strength) {
      if (!ready()) return;
      const at = context.currentTime;
      wobble(0.12 * strength, 120 + Math.random() * 30, 0.45);
      for (let i = 0; i < 2; i++) plip(0.06 * strength, 550 + Math.random() * 450, at + 0.02 + i * (0.05 + Math.random() * 0.05));
    },
  };
}

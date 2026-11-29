// Synthesized wet, rubbery sounds for the box: droplet plips, low blorps, a rubber creak while it's
// stretched, a band-snap when it lets go. On by default but quiet; the button mutes it for the session.
// iOS only starts audio inside a user gesture, so the AudioContext is made on the first touch.
// Web Audio follows the iPhone silent switch, so phones on silent stay silent.
const MASTER = 0.55;
// Which stretch sound plays while the skin is pulled; try them with ?stretch=squelch etc.
const STRETCH_KINDS = ['hiss', 'squelch', 'squeak', 'creak'];
const STRETCH = STRETCH_KINDS.find((kind) => new URLSearchParams(location.search).get('stretch') === kind) ?? 'hiss';

export function createSound(button) {
  let context = null;
  let out = null;
  let noise = null;
  let creak = null;
  let enabled = sessionStorage.getItem('goo-sound') !== 'off';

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
  }

  function render() {
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Sound on' : 'Sound off');
    button.classList.toggle('on', enabled);
  }

  button.addEventListener('click', () => {
    enabled = !enabled;
    sessionStorage.setItem('goo-sound', enabled ? 'on' : 'off');
    setup();
    context.resume();
    out.gain.setTargetAtTime(enabled ? MASTER : 0, context.currentTime, 0.05);
    if (enabled) plip(0.25, 620);
    render();
  });
  render();

  // iOS only lets audio start on a tap's end (touchend / click), not on pointerdown, so listen
  // for those anywhere until the context is actually running.
  const UNLOCK_EVENTS = ['touchend', 'click', 'pointerup', 'keydown'];
  function unlockFromGesture() {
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
    squeak.type = 'sine';
    squeak.frequency.value = 600;
    flutter.frequency.value = 31;
    flutterDepth.gain.value = 30;
    flutter.connect(flutterDepth).connect(squeak.frequency);
    squeakAmp.gain.value = 0;
    squeak.connect(squeakAmp).connect(out);
    squeak.start();
    flutter.start();
    return { filter, amp, squeak, squeakAmp, level: 0, tickedAt: 0, nextGrainAt: 0 };
  }

  return {
    // The first touch anywhere is the gesture iOS needs to start audio.
    unlock() {
      setup();
      if (context.state !== 'running') context.resume();
    },
    // Every frame: how far the skin is stretched, 0 to 1.
    drag(amount) {
      if (!context) return;
      const level = enabled ? amount : 0;
      const change = level - creak.level;
      const now = context.currentTime;
      if (STRETCH === 'squeak') {
        const moving = level > 0.05 ? Math.min(1, Math.abs(change) * 25) : 0;
        creak.squeakAmp.gain.setTargetAtTime(0.06 * moving, now, 0.04);
        creak.squeak.frequency.setTargetAtTime(500 + 900 * level, now, 0.05);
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
    stretch(amount) {
      if (!ready()) return;
      muffled(0.05 + 0.06 * amount, 300, 900, 0.25);
    },
    snap(strength) {
      if (!ready()) return;
      const at = context.currentTime;
      // A rubber band letting go: a quick thwup, then the body slapping back.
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
    pressure(amount) {
      if (!context || Math.abs(amount - (creak.pressure ?? 0)) < 0.01) return;
      creak.pressure = amount;
      const now = context.currentTime;
      const level = enabled ? amount : 0;
      creak.amp.gain.setTargetAtTime(0.09 * level * level, now, 0.06);
      creak.filter.frequency.setTargetAtTime(220 + 1600 * level * level, now, 0.08);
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

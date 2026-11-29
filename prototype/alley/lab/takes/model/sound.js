// Synthesized one-shots, off until the visitor turns them on. The AudioContext is created inside
// that tap because iOS only unlocks audio within a user gesture. Web Audio follows the iPhone
// silent switch, so muted phones stay silent.
export function createSound(button) {
  let context = null;
  let noise = null;
  let enabled = sessionStorage.getItem('goo-sound') === 'on';

  function setup() {
    if (context) return;
    context = new (window.AudioContext || window.webkitAudioContext)();
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  function render() {
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Sound on' : 'Sound off');
    button.classList.toggle('on', enabled);
  }

  button.addEventListener('click', () => {
    enabled = !enabled;
    sessionStorage.setItem('goo-sound', enabled ? 'on' : 'off');
    if (enabled) {
      setup();
      context.resume();
      blip(0.35, 220, 90, 0.09);
    }
    render();
  });
  render();

  const ready = () => enabled && context && context.state === 'running';

  function envelope(gainNode, peak, attack, release) {
    const now = context.currentTime;
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.exponentialRampToValueAtTime(peak, now + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + attack + release);
  }

  function blip(gain, startHz, endHz, length) {
    const oscillator = context.createOscillator();
    const amp = context.createGain();
    const now = context.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(startHz, now);
    oscillator.frequency.exponentialRampToValueAtTime(endHz, now + length);
    envelope(amp, gain, 0.006, length);
    oscillator.connect(amp).connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + length + 0.05);
  }

  function wet(gain, filterHz, sweepToHz, length, q = 3) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const amp = context.createGain();
    const now = context.currentTime;
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(filterHz, now);
    filter.frequency.exponentialRampToValueAtTime(sweepToHz, now + length);
    envelope(amp, gain, 0.01, length);
    source.connect(filter).connect(amp).connect(context.destination);
    source.start(now, Math.random() * 0.5);
    source.stop(now + length + 0.05);
  }

  return {
    // A visitor who turned sound on earlier this session gets it back on their first touch.
    unlock() {
      if (!enabled) return;
      setup();
      if (context.state !== 'running') context.resume();
    },
    squish(strength) {
      if (!ready()) return;
      const s = Math.min(1.5, strength);
      blip(0.18 * s, 140 + 80 * s, 55, 0.16);
      wet(0.12 * s, 900, 300, 0.12);
    },
    stretch(amount) {
      if (!ready()) return;
      wet(0.06 + 0.08 * amount, 300, 300 + 900 * amount, 0.35, 6);
    },
    snap(strength) {
      if (!ready()) return;
      blip(0.22 * strength, 700, 160, 0.09);
      wet(0.16 * strength, 2400, 600, 0.07, 1.5);
    },
    bloom(strength) {
      if (!ready()) return;
      for (let i = 0; i < 3; i++) blip(0.08 * strength, 320 + i * 170 + Math.random() * 60, 120, 0.12 + i * 0.04);
    },
  };
}

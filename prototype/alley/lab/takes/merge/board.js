// Whiteboard text: light cleanup of what a visitor typed, then drawn in a marker hand.

const FALLBACK = "Whatever's slowing you down";
// Word starts only, so "skills" or "Sussex" stay fine. Tiny on purpose: it catches the obvious.
const CRUDE = /\b(fuck|shit|bitch|cunt|dick|cock|pussy|asshole|bastard|slut|whore|fag|nigg|retard|porn|rape|nazi|wank|twat|piss)/;
const LOOKALIKES = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const MARKER_FONT = 'Caveat';
const INK = '#1c2b4f';
// The board surface is about 1.15 times wider than tall.
const WIDTH = 1024;
const HEIGHT = 890;

function isCrude(text) {
  const plain = text.toLowerCase().replace(/[013457@$!]/g, (c) => LOOKALIKES[c]).replace(/[^a-z\s]/g, '');
  // Masked swears like f*ck count too.
  return /[a-z]\*+[a-z]/i.test(text) || CRUDE.test(plain) || CRUDE.test(plain.replace(/\s/g, ''));
}

export function cleanBullet(raw) {
  let text = raw.replace(/\s+/g, ' ').trim().replace(/[.!?,;:]+$/, '');
  if (!text) return '';
  if (isCrude(text)) return FALLBACK;
  // Shouting gets calmed; otherwise keep the visitor's casing (acronyms like CRM survive).
  if (text.length > 3 && text === text.toUpperCase() && /[A-Z]/.test(text)) text = text.toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export async function markerReady() {
  try {
    await document.fonts.load(`700 80px "${MARKER_FONT}"`);
  } catch {
    // The system fallback still reads as handwriting.
  }
}

function fontFor(size) {
  return `700 ${size}px "${MARKER_FONT}", "Marker Felt", "Comic Sans MS", cursive`;
}

export function drawBoard(bullets) {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f4f4f0';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // Faint ghosts of old, wiped writing, so the board reads as used rather than printed.
  ctx.fillStyle = 'rgba(70, 80, 110, 0.035)';
  for (const [x, y, rx, ry] of [[300, 640, 260, 60], [760, 220, 200, 40], [620, 760, 180, 34]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, -0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  const pad = WIDTH * 0.09;
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.textBaseline = 'alphabetic';
  ctx.save();
  ctx.translate(pad, 0);
  ctx.rotate(-0.025);

  ctx.font = fontFor(132);
  ctx.fillText('I help with:', 0, 190);
  const titleWidth = ctx.measureText('I help with:').width;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(4, 222);
  ctx.quadraticCurveTo(titleWidth * 0.5, 212, titleWidth + 6, 226);
  ctx.stroke();

  const indent = 62;
  const room = WIDTH - pad * 2 - indent;
  let size = 112;
  ctx.font = fontFor(size);
  const widest = Math.max(...bullets.map((line) => ctx.measureText(line).width));
  if (widest > room) size = Math.floor((size * room) / widest);
  ctx.font = fontFor(size);
  const lineGap = Math.min(size * 1.3, (HEIGHT - 330) / Math.max(bullets.length, 1));
  bullets.forEach((line, i) => {
    const baseline = 340 + i * lineGap + size * 0.25;
    const drift = (i % 2 ? 1 : -1) * 6;
    ctx.beginPath();
    ctx.arc(18 + drift, baseline - size * 0.28, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText(line, indent + drift, baseline);
  });
  ctx.restore();
  return canvas;
}

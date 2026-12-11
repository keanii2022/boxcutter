// Draws the card straight onto a canvas (no screenshot library) so the PNG is crisp and matches the printed card.
import { cardText, shownLink, type AskWords, type CardLang, type QrModules } from '@/lib/portal/tools/reviewCard';

const W = 1050;
const H = 1400;
const INK = '#111111';
const SOFT = '#55524d';
const ORANGE = '#e8740c';

function fitText(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, family: string, maxWidth: number) {
  let px = size;
  ctx.font = `${weight} ${px}px ${family}`;
  while (px > 18 && ctx.measureText(text).width > maxWidth) {
    px -= 2;
    ctx.font = `${weight} ${px}px ${family}`;
  }
}

export function cardPng(words: AskWords, link: string, qr: QrModules, lang: CardLang = 'en'): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  // The portal font lives in a CSS variable set by next/font, not on <body>.
  const grotesk = getComputedStyle(document.documentElement).getPropertyValue('--font-space-grotesk').trim();
  const family = grotesk ? `${grotesk}, system-ui, sans-serif` : 'system-ui, sans-serif';
  const text = cardText(words, lang);
  const mono = 'ui-monospace, Menlo, monospace';
  const inner = W - 140;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  let y = 200;
  if (words.business) {
    ctx.fillStyle = INK;
    fitText(ctx, words.business, 750, 64, family, inner);
    ctx.fillText(words.business, W / 2, y);
    y += 70;
  }
  ctx.fillStyle = ORANGE;
  ctx.font = `40px ${family}`;
  ctx.fillText('★★★★★', W / 2, y);
  y += 100;

  ctx.fillStyle = INK;
  fitText(ctx, text.headline, 700, 76, family, inner);
  ctx.fillText(text.headline, W / 2, y);
  y += 64;
  ctx.fillStyle = SOFT;
  fitText(ctx, text.line, 450, 44, family, inner);
  ctx.fillText(text.line, W / 2, y);
  y += 60;

  const qrSide = 560;
  const cell = Math.floor(qrSide / qr.size);
  const side = cell * qr.size;
  const left = Math.round((W - side) / 2);
  ctx.fillStyle = INK;
  for (let row = 0; row < qr.size; row++) {
    for (let col = 0; col < qr.size; col++) {
      if (qr.dark(col, row)) ctx.fillRect(left + col * cell, y + row * cell, cell, cell);
    }
  }
  y += side + 80;

  ctx.fillStyle = SOFT;
  ctx.font = `450 36px ${family}`;
  fitText(ctx, text.scan, 450, 36, family, inner);
  ctx.fillText(text.scan, W / 2, y);
  y += 64;
  // Long links can't be read off a card anyway; the QR carries them.
  const shown = shownLink(link);
  if (shown.length <= 60) {
    ctx.fillStyle = INK;
    fitText(ctx, shown, 600, 36, mono, inner);
    ctx.fillText(shown, W / 2, y);
  }

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

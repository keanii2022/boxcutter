// Print-shop file: eight portrait business cards (2 x 3.5 in) on a landscape letter sheet with crop marks.
// Written by hand (no PDF library): one JPEG of the card, placed eight times, plus vector crop marks.
import type { AskWords, CardLang, QrModules } from '@/lib/portal/tools/reviewCard';
import { CARD_PX_WIDTH, drawCard } from './cardPng';

const PT = 72;
const PAGE_W = 11 * PT;
const PAGE_H = 8.5 * PT;
const CARD_W = 2 * PT;
const CARD_H = 3.5 * PT;
const COLS = 4;
const ROWS = 2;
const GRID_LEFT = (PAGE_W - COLS * CARD_W) / 2;
const GRID_BOTTOM = 44;
const GRID_TOP = GRID_BOTTOM + ROWS * CARD_H;
// Marks stop short of the card edge so none of them land on a cut card.
const MARK_GAP = 6;
const MARK_LEN = 14;
const NOTE = 'Business cards, 2 x 3.5 in. Print at 100% (actual size) on cardstock, then cut on the marks.';

function cropMarks() {
  const lines: string[] = [];
  const segment = (x1: number, y1: number, x2: number, y2: number) => lines.push(`${x1} ${y1} m ${x2} ${y2} l S`);
  for (let i = 0; i <= COLS; i++) {
    const x = GRID_LEFT + i * CARD_W;
    segment(x, GRID_TOP + MARK_GAP, x, GRID_TOP + MARK_GAP + MARK_LEN);
    segment(x, GRID_BOTTOM - MARK_GAP, x, GRID_BOTTOM - MARK_GAP - MARK_LEN);
  }
  for (let j = 0; j <= ROWS; j++) {
    const y = GRID_BOTTOM + j * CARD_H;
    const right = GRID_LEFT + COLS * CARD_W;
    segment(GRID_LEFT - MARK_GAP, y, GRID_LEFT - MARK_GAP - MARK_LEN, y);
    segment(right + MARK_GAP, y, right + MARK_GAP + MARK_LEN, y);
  }
  return lines.join('\n');
}

function pageContent() {
  const cards: string[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      cards.push(`q ${CARD_W} 0 0 ${CARD_H} ${GRID_LEFT + col * CARD_W} ${GRID_BOTTOM + row * CARD_H} cm /Card Do Q`);
    }
  }
  return [
    ...cards,
    `0 G 0.5 w\n${cropMarks()}`,
    `BT /Note 8 Tf 0.33 g ${GRID_LEFT} ${PAGE_H - 24} Td (${NOTE.replace(/[()\\]/g, '\\$&')}) Tj ET`,
  ].join('\n');
}

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

function buildPdf(jpeg: Uint8Array, pxW: number, pxH: number): Blob {
  const content = pageContent();
  const objects: (string | [string, Uint8Array, string])[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents 4 0 R `
      + '/Resources << /XObject << /Card 5 0 R >> /Font << /Note 6 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    [
      `<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 `
        + `/Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      '\nendstream',
    ],
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];

  const parts: Uint8Array[] = [];
  let size = 0;
  const push = (bytes: Uint8Array) => { parts.push(bytes); size += bytes.length; };
  const offsets: number[] = [];
  push(ascii('%PDF-1.4\n'));
  objects.forEach((obj, i) => {
    offsets.push(size);
    push(ascii(`${i + 1} 0 obj\n`));
    if (typeof obj === 'string') push(ascii(obj));
    else { push(ascii(obj[0])); push(obj[1]); push(ascii(obj[2])); }
    push(ascii('\nendobj\n'));
  });
  const xrefAt = size;
  // Each xref entry must be exactly 20 bytes, hence the fixed-width offsets and the trailing space.
  const xref = offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  push(ascii(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${xref}`));
  push(ascii(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`));
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}

export async function cardPrintPdf(words: AskWords, link: string, qr: QrModules, lang: CardLang): Promise<Blob | null> {
  const pxH = Math.round((CARD_PX_WIDTH * CARD_H) / CARD_W);
  const canvas = drawCard(words, link, qr, lang, pxH);
  if (!canvas) return null;
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.95));
  if (!jpeg) return null;
  return buildPdf(new Uint8Array(await jpeg.arrayBuffer()), CARD_PX_WIDTH, pxH);
}

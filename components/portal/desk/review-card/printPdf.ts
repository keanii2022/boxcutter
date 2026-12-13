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
const NOTE_Y = PAGE_H - 24;
const GRID_RIGHT = GRID_LEFT + COLS * CARD_W;
// The credit sits in the sheet margin, opposite the note, so it's cut away with the trim and the cards stay clean.
const CREDIT_SIZE = 7;
const CREDIT_URL = 'https://boxcuttersf.com';
const credit = (lang: CardLang) => `${lang === 'es' ? 'Hecho con Boxcutter' : 'Made with Boxcutter'} \u00b7 boxcuttersf.com`;

// Helvetica advance widths (per 1000 em) for the credit's characters, to right-align it without a font library.
const HELVETICA: Record<string, number> = {
  ' ': 278, '.': 278, '\u00b7': 278, B: 667, H: 722, M: 833,
  a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, h: 556, i: 222, m: 833, n: 556, o: 556, r: 333, s: 500, t: 278, u: 556, w: 722, x: 500,
};
const textWidth = (text: string, size: number) => [...text].reduce((w, c) => w + (HELVETICA[c] ?? 556), 0) * size / 1000;
// WinAnsi string literal: escape PDF specials, write the middle dot as its octal code.
const pdfText = (text: string) => text.replace(/[()\\]/g, '\\$&').replace(/\u00b7/g, '\\267');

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
    segment(GRID_LEFT - MARK_GAP, y, GRID_LEFT - MARK_GAP - MARK_LEN, y);
    segment(GRID_RIGHT + MARK_GAP, y, GRID_RIGHT + MARK_GAP + MARK_LEN, y);
  }
  return lines.join('\n');
}

function creditBox(lang: CardLang) {
  const text = credit(lang);
  const width = textWidth(text, CREDIT_SIZE);
  return { text, x: GRID_RIGHT - width, width };
}

function pageContent(lang: CardLang) {
  const cards: string[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      cards.push(`q ${CARD_W} 0 0 ${CARD_H} ${GRID_LEFT + col * CARD_W} ${GRID_BOTTOM + row * CARD_H} cm /Card Do Q`);
    }
  }
  return [
    ...cards,
    `0 G 0.5 w\n${cropMarks()}`,
    `BT /Note 8 Tf 0.33 g ${GRID_LEFT} ${NOTE_Y} Td (${pdfText(NOTE)}) Tj ET`,
    `BT /Note ${CREDIT_SIZE} Tf 0.45 g ${creditBox(lang).x.toFixed(2)} ${NOTE_Y} Td (${pdfText(credit(lang))}) Tj ET`,
  ].join('\n');
}

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

function buildPdf(jpeg: Uint8Array, pxW: number, pxH: number, lang: CardLang): Blob {
  const content = pageContent(lang);
  const { x, width } = creditBox(lang);
  const link = `[${x.toFixed(2)} ${NOTE_Y - 2} ${(x + width).toFixed(2)} ${NOTE_Y + CREDIT_SIZE}]`;
  const objects: (string | [string, Uint8Array, string])[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents 4 0 R `
      + '/Resources << /XObject << /Card 5 0 R >> /Font << /Note 6 0 R >> >> /Annots [7 0 R] >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    [
      `<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 `
        + `/Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      '\nendstream',
    ],
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Type /Annot /Subtype /Link /Rect ${link} /Border [0 0 0] /A << /S /URI /URI (${CREDIT_URL}) >> >>`,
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
  return buildPdf(new Uint8Array(await jpeg.arrayBuffer()), CARD_PX_WIDTH, pxH, lang);
}

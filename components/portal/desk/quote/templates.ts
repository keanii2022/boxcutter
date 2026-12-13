// The quote templates, in picker order. A new one is one entry here plus its section in QuoteDoc.module.css.

import type { QuoteLook } from '@/lib/portal/tools/quote';
import s from './QuoteDoc.module.css';

export interface QuoteTemplate {
  id: string;
  /** [English, Español] */
  name: [string, string];
  className: string;
  /** Its own color; the first swatch in fine-tuning. Every swatch has to read on white. */
  accent: string;
  swatches: string[];
  align: NonNullable<QuoteLook['align']>;
  details: NonNullable<QuoteLook['details']>;
}

export const QUOTE_TEMPLATES: QuoteTemplate[] = [
  {
    id: 'shipping', name: ['Label', 'Etiqueta'], className: s.shipping, align: 'start', details: 'top',
    accent: '#c4410c', swatches: ['#1c1a17', '#1f4fd1', '#0a7c55', '#b4233c', '#5b3cc4'],
  },
  {
    id: 'clean', name: ['Clean', 'Limpia'], className: s.clean, align: 'start', details: 'top',
    accent: '#2b59c3', swatches: ['#17181c', '#0f766e', '#b4233c', '#6d3fd1', '#a1520b'],
  },
  {
    id: 'bold', name: ['Bold', 'Audaz'], className: s.bold, align: 'start', details: 'top',
    accent: '#e2530a', swatches: ['#17181c', '#1f4fd1', '#0a7c55', '#c2185b', '#5b3cc4'],
  },
  {
    id: 'classic', name: ['Classic', 'Clásica'], className: s.classic, align: 'center', details: 'top',
    accent: '#1f3a5f', swatches: ['#6b1f2a', '#2f4f3a', '#3b3b3b', '#7a5a1e', '#4a3a6b'],
  },
  {
    id: 'warm', name: ['Warm', 'Cálida'], className: s.warm, align: 'start', details: 'bottom',
    accent: '#c2522d', swatches: ['#2f7a5f', '#b5476b', '#3d6db3', '#8a5a2b', '#6a4c9c'],
  },
];

export const DEFAULT_TEMPLATE_ID = 'shipping';

export const templateOf = (id: string | undefined): QuoteTemplate =>
  QUOTE_TEMPLATES.find((t) => t.id === id) ?? QUOTE_TEMPLATES.find((t) => t.id === DEFAULT_TEMPLATE_ID) ?? QUOTE_TEMPLATES[0];

/** White or ink, whichever reads on the accent (for text set on a block of it). */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#17181c' : '#ffffff';
}

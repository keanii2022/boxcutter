// Demo parser: turns "Full groom for two doodles Saturday" into line items from the owner's trade price book.
// The real version has Jack turn speech into line items from the owner's QuickBooks item list.
import { priceBookFor, type PriceBookItem } from '@/lib/portal/desk/quotes';
import { newId } from '@/lib/portal/store';
import type { LineItem, Trade } from '@/lib/portal/types';

export interface KnownPerson { id: string; name: string }

export interface ParsedQuote {
  items: LineItem[];
  customerName: string;
  customerId?: string;
  /** "Saturday", "Tomorrow": printed on the receipt, not stored. */
  when?: string;
}

const COUNTS: Record<string, number> = {
  one: 1, two: 2, both: 2, three: 3, four: 4, five: 5, six: 6,
  un: 1, uno: 1, una: 1, dos: 2, ambos: 2, ambas: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6,
};
// \b treats accented letters as word breaks ("baño", "sábado"), so words are bounded by any letter or digit instead.
const START = '(?<![\\p{L}\\p{N}])';
const END = '(?![\\p{L}\\p{N}])';
const WHEN = new RegExp(
  `${START}(today|tonight|tomorrow|this weekend|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|` +
    `hoy|esta noche|mañana|este fin de semana|la próxima semana|lunes|martes|miércoles|jueves|viernes|sábado|domingo)${END}`,
  'u',
);
const BOTH = new RegExp(`${START}(both|ambos|ambas)${END}`, 'u');

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (word: string, flags = '') => new RegExp(`${START}${escape(word)}${END}`, `u${flags}`);

export function parseQuote(said: string, people: KnownPerson[], trade: Trade): ParsedQuote {
  const book = priceBookFor(trade);
  let text = ` ${said.toLowerCase().replace(/[’‘]/g, "'")} `;

  const unitCount = book.units && new RegExp(
    `${START}(\\d+|${Object.keys(COUNTS).join('|')})\\s+(?:\\p{L}+\\s+){0,2}?(?:${book.units})${END}`,
    'u',
  );
  const countMatch = unitCount ? (text.match(unitCount) ?? (BOTH.test(text) ? ['both', 'both'] : null)) : null;
  const units = countMatch ? (COUNTS[countMatch[1]] ?? Math.min(Number(countMatch[1]) || 1, 9)) : 1;

  const person =
    people.find((p) => text.includes(p.name.toLowerCase())) ??
    people.find((p) => wordRe(p.name.split(' ')[0].toLowerCase()).test(text));

  const whenMatch = text.match(WHEN);
  const when = whenMatch ? whenMatch[1].replace(/^./, (c) => c.toUpperCase()) : undefined;

  const found: (PriceBookItem & { at: number })[] = [];
  for (const entry of book.items) {
    const hits = entry.words.map((w) => text.search(wordRe(w))).filter((i) => i >= 0);
    if (!hits.length) continue;
    found.push({ ...entry, at: Math.min(...hits) });
    // Blank out with same-length spaces so later matches keep their positions for ordering.
    for (const w of entry.words) text = text.replace(wordRe(w, 'g'), (m) => ' '.repeat(m.length));
  }
  found.sort((a, b) => a.at - b.at);
  const alone = found.some((e) => e.alone);
  const services = alone ? found.filter((e) => !e.multi) : found;

  const items: LineItem[] = services.map((e) => ({ id: newId(), label: e.label, qty: units, price: e.price }));
  if (book.multiDiscount && !alone && units > 1 && services.some((e) => e.multi)) {
    items.push({ id: newId(), label: book.multiDiscount.label, qty: units - 1, price: book.multiDiscount.price });
  }

  return { items, customerName: person?.name ?? '', customerId: person?.id, when };
}

// Quote maker: the saved shape plus the pure math and wording. Amounts are kept as the text the owner typed,
// so a half-typed "12." survives a save; every total is worked out in whole cents to dodge float drift.

import type { Kind } from '../kinds';
import { getLang, localeOf, tr, type Lang } from '../lang';
import { dueDate, invoiceBalance, type QuoteInvoice } from './quoteFollowUp';

export type LineUnit = 'flat' | 'each' | 'hour';

export interface QuoteItem {
  id: string;
  description: string;
  /** How many when priced each, hours when by the hour; unused on a flat line. */
  qty: string;
  price: string;
  /** Missing on older saves, which were all qty × price, so they read as each. */
  unit?: LineUnit;
  /** True keeps this line as a tap-to-add item; false (switched off) forgets a kept one; missing leaves the kept list alone. */
  keep?: boolean;
}

export type AmountMode = 'percent' | 'flat';
export type QuoteStatus = 'sent' | 'accepted' | 'lost';
export type DocType = 'quote' | 'estimate';

export interface Quote {
  id: string;
  /** "Q-0001", counted up across every saved quote. */
  number: string;
  createdAt: string;
  updatedAt: string;
  customer: { name: string; phone: string; email: string };
  items: QuoteItem[];
  taxPct: string;
  /** Taken off before tax. Missing on older saves. */
  discount?: { mode: AmountMode; value: string };
  deposit: { mode: AmountMode; value: string };
  notes: string;
  validDays: string;
  status?: QuoteStatus;
  /** Missing means quote. */
  docType?: DocType;
  /** Missing means on: the "reply YES to book" line. */
  replyYes?: boolean;
  /** The language it was made in, so the customer always gets it in that one. Missing (older saves) means the current language. */
  lang?: Lang;
  /** When it was marked Sent. Missing on quotes marked before follow-ups existed, which never get a nudge. */
  sentAt?: string;
  nudgedAt?: string;
  /** The owner dismissed the follow-up for this quote. */
  nudgeOff?: boolean;
  invoice?: QuoteInvoice;
}

/** A line the owner kept to tap back in on the next quote. */
export interface SavedItem {
  description: string;
  price: string;
  unit: LineUnit;
}

/** The quote being worked on, kept so a reload or a back swipe doesn't lose it. */
export interface QuoteDraft {
  quote: Quote;
  copyOf?: string;
}

/** Who the quote is from, in their own words. */
export interface QuoteFrom {
  business: string;
  owner: string;
  email: string;
}

/**
 * How the owner's quotes look, set once and carried by every quote (saved ones too).
 * Fine-tune fields left out mean "whatever the template does".
 */
export interface QuoteLook {
  /** A template id; one this page doesn't know (a newer link on an older page) falls back to the default. */
  template?: string;
  /** "#rrggbb" */
  accent?: string;
  align?: 'start' | 'center';
  /** Where the phone/license/address line sits. */
  details?: 'top' | 'bottom';
  /** A small data URL. Stays on this device and in the printout; too big to ride in a link. */
  logo?: string;
  phone?: string;
  license?: string;
  address?: string;
  website?: string;
}

export const LIMITS = { name: 80, business: 80, phone: 30, email: 120, description: 160, notes: 1000, amount: 14, license: 40, address: 120, website: 80 } as const;
export const isAccent = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
export const DEFAULT_VALID_DAYS = 30;
/** Past this a text gets split or cut off by some phones; email and PDF have no such limit. */
export const LONG_TEXT = 1500;
const MAX_QTY = 100_000;
const MAX_PRICE = 1_000_000;
const MAX_LINE_CENTS = 100_000_000;
const MAX_VALID_DAYS = 365;
const MAX_SAVED_ITEMS = 24;

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const formatMoney = (cents: number) => money.format(cents / 100);
export const formatDate = (iso: string, lang: Lang = getLang()) =>
  new Intl.DateTimeFormat(localeOf(lang), { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(iso));

/** The language the customer sees this quote in. */
export const quoteLang = (quote: Quote): Lang => quote.lang ?? getLang();
const pick = (lang: Lang, en: string, es: string) => (lang === 'es' ? es : en);

export const blankItem = (id: string): QuoteItem => ({ id, description: '', qty: '1', price: '', unit: 'flat' });

export function blankQuote(id: string, itemId: string): Quote {
  const now = new Date().toISOString();
  return {
    id, number: '', createdAt: now, updatedAt: now,
    customer: { name: '', phone: '', email: '' },
    items: [blankItem(itemId)],
    taxPct: '', discount: { mode: 'percent', value: '' }, deposit: { mode: 'percent', value: '' }, notes: '',
    validDays: String(DEFAULT_VALID_DAYS), docType: 'quote', replyYes: true, lang: getLang(),
  };
}

export const unitOf = (item: QuoteItem): LineUnit => item.unit ?? 'each';
export const docTitle = (quote: Quote, lang = quoteLang(quote)) =>
  quote.docType === 'estimate' ? pick(lang, 'Estimate', 'Presupuesto') : pick(lang, 'Quote', 'Cotización');
export const replyYesOn = (quote: Quote) => quote.replyYes !== false;
export const estimateLine = (lang: Lang) => pick(lang, 'Final price may change if the job changes.', 'El precio final puede cambiar si cambia el trabajo.');

const bare = (raw: string) => raw.trim().replace(/^\$\s*/, '').replace(/\s*%$/, '');
const GROUPED = /^(?:\d{1,3}(?:,\d{3})+|\d*)(?:\.\d*)?$/;

/** Why typed text isn't a plain amount: digits, one dot, commas only every three digits, an optional $ or %. */
export function numberProblem(raw: string): string | null {
  const text = bare(raw);
  if (text.startsWith('-')) return tr('Can’t be below zero', 'No puede ser menos de cero');
  if (!/\d/.test(text) || /[^\d.,]/.test(text)) return tr('Numbers only', 'Solo números');
  if ((text.match(/\./g) ?? []).length > 1 || /\.\d*,/.test(text)) return tr('One dot for cents, like 1250.50', 'Un solo punto para los centavos, como 1250.50');
  if (!GROUPED.test(text)) return tr('Commas go every 3 digits, like 1,250', 'Las comas van cada 3 dígitos, como 1,250');
  return null;
}

/** Reads "$1,250.50" or " 3 " as a number; null when it isn't one. */
export function readNumber(raw: string): number | null {
  if (raw.trim() === '' || numberProblem(raw)) return null;
  return Number(bare(raw).replace(/,/g, ''));
}

export type AmountKind = 'qty' | 'price' | 'percent' | 'flat' | 'days';

/** Why a typed amount can't be used, or null when it's fine. Blank counts as fine; callers decide what's required. */
export function amountProblem(raw: string, kind: AmountKind): string | null {
  if (raw.trim() === '') return null;
  const problem = numberProblem(raw);
  if (problem) return problem;
  const n = readNumber(raw) ?? 0;
  if (kind === 'percent' && n > 100) return tr('Up to 100%', 'Hasta 100%');
  if (kind === 'qty' && n > MAX_QTY) return tr('Up to 100,000', 'Hasta 100,000');
  if (kind === 'price' || kind === 'flat') {
    if (/\.\d{3,}$/.test(bare(raw))) return tr('Up to 2 decimals', 'Hasta 2 decimales');
    if (n > MAX_PRICE) return tr('Up to $1,000,000', 'Hasta $1,000,000');
  }
  if (kind === 'days' && (!Number.isInteger(n) || n < 1 || n > MAX_VALID_DAYS)) return tr('Whole days, 1 to 365', 'Días completos, de 1 a 365');
  return null;
}

const usable = (raw: string, kind: AmountKind) => (amountProblem(raw, kind) ? 0 : readNumber(raw) ?? 0);
const toCents = (dollars: number) => Math.round(dollars * 100);
const qtyOf = (item: QuoteItem) => (unitOf(item) === 'flat' || item.qty.trim() === '' ? 1 : usable(item.qty, 'qty'));

export const lineCents = (item: QuoteItem) => Math.round(qtyOf(item) * toCents(usable(item.price, 'price')));

/** Why one line can't go out as typed, beyond its own fields. */
export const lineProblem = (item: QuoteItem) =>
  lineCents(item) > MAX_LINE_CENTS ? tr('One line can be up to $1,000,000', 'Una línea puede ser de hasta $1,000,000') : null;

export interface Totals {
  subtotal: number;
  /** What comes off, never more than the subtotal. */
  discount: number;
  /** Set when the discount is a percent, for its label. */
  discountPct: number | null;
  /** The discount as typed would take the total below zero. */
  discountOver: boolean;
  tax: number;
  taxPct: number;
  total: number;
  deposit: number;
  /** A flat deposit bigger than the total. */
  depositOver: boolean;
}

export function totalsOf(quote: Quote): Totals {
  const subtotal = quote.items.reduce((sum, item) => sum + lineCents(item), 0);
  const off = quote.discount ?? { mode: 'percent', value: '' };
  const offPercent = off.mode === 'percent';
  const offValue = usable(off.value, offPercent ? 'percent' : 'flat');
  const discountAsTyped = offPercent ? Math.round((subtotal * offValue) / 100) : toCents(offValue);
  const discount = Math.min(discountAsTyped, subtotal);
  const taxPct = usable(quote.taxPct, 'percent');
  const tax = Math.round(((subtotal - discount) * taxPct) / 100);
  const total = subtotal - discount + tax;
  const percent = quote.deposit.mode === 'percent';
  const depositValue = usable(quote.deposit.value, percent ? 'percent' : 'flat');
  const depositAsTyped = percent ? Math.round((total * depositValue) / 100) : toCents(depositValue);
  return {
    subtotal, discount, discountPct: offPercent && discount > 0 ? offValue : null, discountOver: discountAsTyped > subtotal,
    tax, taxPct, total, deposit: Math.min(depositAsTyped, total), depositOver: depositAsTyped > total,
  };
}

/** California's cap on home repair deposits is the lower of 10% or $1,000; past either we point at their state's rule. */
export function depositNeedsStateNote(t: Totals): boolean {
  return t.deposit > 100_000 || (t.total > 0 && t.deposit * 10 > t.total);
}

export function validUntil(quote: Quote): string {
  const days = amountProblem(quote.validDays, 'days') ? DEFAULT_VALID_DAYS : readNumber(quote.validDays) ?? DEFAULT_VALID_DAYS;
  const date = new Date(quote.updatedAt);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

export const pastGoodUntil = (quote: Quote, now = new Date()) => new Date(validUntil(quote)) < now;

/** Rows with nothing typed in them are left off the quote instead of showing as $0.00 lines. */
export const filledItems = (quote: Quote) => quote.items.filter((item) => item.description.trim() || item.price.trim());

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** The first thing stopping the quote from going out, in plain words. */
export function quoteProblem(quote: Quote, visit: string): string | null {
  if (!quote.customer.name.trim()) return tr('Add who it’s for first.', 'Primero agrega para quién es.');
  const items = filledItems(quote);
  if (items.length === 0) return tr(`Add at least one line to the ${visit}.`, 'Agrega por lo menos una línea.');
  for (const item of items) {
    const name = `“${clip(item.description.trim(), 30)}”`;
    if (!item.description.trim()) return tr('One line is missing what it’s for.', 'A una línea le falta decir qué es.');
    if (item.price.trim() === '') return tr(`${name} needs a price.`, `${name} necesita un precio.`);
    if (amountProblem(item.price, 'price') || amountProblem(item.qty, 'qty')) return tr(`Check the numbers on ${name}.`, `Revisa los números de ${name}.`);
    if (lineProblem(item)) return tr(`${name} is over $1,000,000. Split it into smaller lines.`, `${name} pasa de $1,000,000. Divídelo en líneas más pequeñas.`);
  }
  if (totalsOf(quote).subtotal <= 0) return tr('The total is $0.00. Add a price above zero.', 'El total es $0.00. Agrega un precio mayor a cero.');
  return null;
}

/** Problems on the extras screen, which only block leaving that screen. */
export function extrasProblem(quote: Quote): string | null {
  const off = quote.discount;
  if (amountProblem(quote.taxPct, 'percent')) return tr('Check the tax.', 'Revisa el impuesto.');
  if (off && amountProblem(off.value, off.mode)) return tr('Check the discount.', 'Revisa el descuento.');
  if (amountProblem(quote.deposit.value, quote.deposit.mode)) return tr('Check the deposit.', 'Revisa el depósito.');
  if (amountProblem(quote.validDays, 'days')) return tr('Check how long it’s good for.', 'Revisa la vigencia.');
  const t = totalsOf(quote);
  if (t.total <= 0) {
    return t.discount > 0
      ? tr('The discount takes the total to $0.00. Make it smaller.', 'El descuento deja el total en $0.00. Hazlo más pequeño.')
      : tr('The total is $0.00. Add a price above zero.', 'El total es $0.00. Agrega un precio mayor a cero.');
  }
  if (t.depositOver) return tr(`The deposit is more than the ${formatMoney(t.total)} total.`, `El depósito es más que el total de ${formatMoney(t.total)}.`);
  return null;
}

/** The next number never repeats: the saved counter only goes up, seeded from the highest number already used. */
export function nextNumber(quotes: Quote[], counter = 0): { number: string; count: number } {
  const highest = quotes.reduce((max, q) => Math.max(max, Number(q.number.replace(/\D/g, '')) || 0), counter);
  const count = highest + 1;
  return { number: `Q-${String(count).padStart(4, '0')}`, count };
}

const plainNumber = (n: number, lang: Lang) => n.toLocaleString(localeOf(lang), { maximumFractionDigits: 2 });

/** "3 hrs × $45.00/hr" or "3 × $40.00" when there's more than one, plus the line amount. */
export function priceLine(item: QuoteItem, lang: Lang = getLang()) {
  const qty = qtyOf(item);
  const rate = formatMoney(toCents(usable(item.price, 'price')));
  const unit = unitOf(item);
  const each = unit === 'hour'
    ? pick(lang, `${plainNumber(qty, lang)} ${qty === 1 ? 'hr' : 'hrs'} × ${rate}/hr`, `${plainNumber(qty, lang)} h × ${rate}/h`)
    : unit === 'each' && qty !== 1 ? `${plainNumber(qty, lang)} × ${rate}` : '';
  return { each, amount: formatMoney(lineCents(item)) };
}

export const percentLabel = (pct: number, lang: Lang = getLang()) => `${pct.toLocaleString(localeOf(lang), { maximumFractionDigits: 3 })}%`;
export const discountLabel = (t: Totals, lang: Lang = getLang()) => {
  const word = pick(lang, 'Discount', 'Descuento');
  return t.discountPct === null ? word : `${word} (${percentLabel(t.discountPct, lang)})`;
};

/** "(555) 010-0000" for a US number in any format; anything else as typed. */
export function displayPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  const local = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  const international = raw.trim().startsWith('+') && !digits.startsWith('1');
  if (local.length !== 10 || international) return raw.trim();
  return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
}

/** The "reply YES" line, naming the owner when there's a name to call. */
export function bookLine(from: QuoteFrom, lang: Lang = getLang()): string {
  const who = from.owner || from.business;
  if (lang === 'es') return who ? `Para agendar, responde SÍ o llama o manda mensaje a ${who}.` : 'Para agendar, responde SÍ.';
  return who ? `To book, reply YES or call/text ${who}.` : 'To book, reply YES.';
}

export const emailSubject = (quote: Quote, from: QuoteFrom) =>
  `${docTitle(quote)} ${quote.number}${from.business ? pick(quoteLang(quote), ` from ${from.business}`, ` de ${from.business}`) : ''}`;

/** Two same-content quotes; saving one over the other is no change at all. */
const contentOf = (q: Quote) => JSON.stringify([
  q.customer.name.trim(), q.customer.phone.trim(), q.customer.email.trim(),
  filledItems(q).map((i) => [i.description, i.qty, i.price, unitOf(i)]),
  q.taxPct, q.discount?.value.trim() ? [q.discount.mode, q.discount.value] : null, q.deposit, q.notes, q.validDays,
  q.docType ?? 'quote', replyYesOn(q),
]);
export const sameContent = (a: Quote, b: Quote) => contentOf(a) === contentOf(b);

/** Folds a saved quote's kept lines into the tap-to-add list. */
export function rememberItems(saved: SavedItem[], items: QuoteItem[]): SavedItem[] {
  const next = [...saved];
  for (const item of items) {
    const description = item.description.trim();
    const at = next.findIndex((s) => s.description.toLowerCase() === description.toLowerCase());
    if (item.keep) {
      const entry: SavedItem = { description, price: item.price.trim(), unit: unitOf(item) };
      if (at >= 0) next[at] = entry;
      else next.unshift(entry);
    } else if (item.keep === false && at >= 0) {
      next.splice(at, 1);
    }
  }
  return next.slice(0, MAX_SAVED_ITEMS);
}

export function savedItemLabel(item: SavedItem): string {
  const cents = toCents(usable(item.price, 'price'));
  if (!cents) return item.description;
  return `${item.description} · ${formatMoney(cents)}${item.unit === 'hour' ? tr('/hr', '/h') : item.unit === 'each' ? tr(' ea', ' c/u') : ''}`;
}

/** Plain text that reads well in a text message or an email body. */
export function quoteText(quote: Quote, from: QuoteFrom): string {
  const lang = quoteLang(quote);
  const say = (en: string, es: string) => pick(lang, en, es);
  const t = totalsOf(quote);
  const title = docTitle(quote, lang);
  const firstName = quote.customer.name.trim().split(/\s+/)[0];
  const lines: string[] = [
    say(
      `Hi ${firstName}, here’s your ${title.toLowerCase()}${from.business ? ` from ${from.business}` : ''}.`,
      `Hola, ${firstName}, aquí está tu ${title.toLowerCase()}${from.business ? ` de ${from.business}` : ''}.`,
    ),
    '',
    `${title} ${quote.number} · ${formatDate(quote.updatedAt, lang)}`,
    '',
  ];
  for (const item of filledItems(quote)) {
    const { each, amount } = priceLine(item, lang);
    lines.push(`${item.description.trim()}${each ? ` (${each})` : ''}: ${amount}`);
  }
  lines.push('');
  if (t.tax > 0 || t.discount > 0) lines.push(`Subtotal: ${formatMoney(t.subtotal)}`);
  if (t.discount > 0) lines.push(`${discountLabel(t, lang)}: −${formatMoney(t.discount)}`);
  if (t.tax > 0) lines.push(`${say('Tax', 'Impuesto')} (${percentLabel(t.taxPct, lang)}): ${formatMoney(t.tax)}`);
  lines.push(`Total: ${formatMoney(t.total)}`);
  if (t.deposit > 0) lines.push(`${say('Deposit due', 'Depósito a pagar')}: ${formatMoney(t.deposit)}`);
  lines.push('', say(`Good until ${formatDate(validUntil(quote), lang)}.`, `Vigente hasta el ${formatDate(validUntil(quote), lang)}.`));
  if (quote.docType === 'estimate') lines.push(estimateLine(lang));
  if (quote.notes.trim()) lines.push('', quote.notes.trim());
  const signoff = [from.owner, from.business].filter(Boolean).join(', ');
  if (signoff) lines.push('', say(`Thanks, ${signoff}`, `Gracias, ${signoff}`));
  if (replyYesOn(quote)) lines.push('', bookLine(from, lang));
  return lines.join('\n');
}

export const invoiceTitle = (lang: Lang) => pick(lang, 'Invoice', 'Factura');

/** "On receipt" or the date, for under a "Due" label. */
export function dueText(invoice: QuoteInvoice, lang: Lang): string {
  const due = dueDate(invoice);
  return due ? formatDate(due, lang) : pick(lang, 'On receipt', 'Al recibirla');
}

export function invoiceTotals(quote: Quote, invoice: QuoteInvoice) {
  const t = totalsOf(quote);
  return { ...t, balance: invoiceBalance(t.total, t.deposit, Boolean(invoice.paidAt)) };
}

export const invoiceSubject = (quote: Quote, invoice: QuoteInvoice, from: QuoteFrom) =>
  `${invoiceTitle(quoteLang(quote))} ${invoice.number}${from.business ? pick(quoteLang(quote), ` from ${from.business}`, ` de ${from.business}`) : ''}`;

/** The invoice as a text or email body. No "reply YES" or estimate line: the job is already booked. */
export function invoiceText(quote: Quote, invoice: QuoteInvoice, from: QuoteFrom): string {
  const lang = quoteLang(quote);
  const say = (en: string, es: string) => pick(lang, en, es);
  const t = invoiceTotals(quote, invoice);
  const firstName = quote.customer.name.trim().split(/\s+/)[0];
  const lines: string[] = [
    say(
      `Hi ${firstName}, here’s your invoice${from.business ? ` from ${from.business}` : ''}.`,
      `Hola, ${firstName}, aquí está tu factura${from.business ? ` de ${from.business}` : ''}.`,
    ),
    '',
    `${invoiceTitle(lang)} ${invoice.number} · ${formatDate(invoice.createdAt, lang)}`,
    '',
  ];
  for (const item of filledItems(quote)) {
    const { each, amount } = priceLine(item, lang);
    lines.push(`${item.description.trim()}${each ? ` (${each})` : ''}: ${amount}`);
  }
  lines.push('');
  if (t.tax > 0 || t.discount > 0) lines.push(`Subtotal: ${formatMoney(t.subtotal)}`);
  if (t.discount > 0) lines.push(`${discountLabel(t, lang)}: −${formatMoney(t.discount)}`);
  if (t.tax > 0) lines.push(`${say('Tax', 'Impuesto')} (${percentLabel(t.taxPct, lang)}): ${formatMoney(t.tax)}`);
  lines.push(`Total: ${formatMoney(t.total)}`);
  if (t.deposit > 0) lines.push(`${say('Deposit paid', 'Depósito pagado')}: −${formatMoney(t.deposit)}`);
  lines.push(`${say('Balance due', 'Saldo a pagar')}: ${formatMoney(t.balance)}`);
  lines.push('', invoice.paidAt
    ? say(`Paid on ${formatDate(invoice.paidAt, lang)}. Thank you!`, `Pagada el ${formatDate(invoice.paidAt, lang)}. ¡Gracias!`)
    : `${say('Due', 'Vence')}: ${dueText(invoice, lang)}`);
  if (quote.notes.trim()) lines.push('', quote.notes.trim());
  const signoff = [from.owner, from.business].filter(Boolean).join(', ');
  if (signoff) lines.push('', say(`Thanks, ${signoff}`, `Gracias, ${signoff}`));
  return lines.join('\n');
}

export interface QuoteHints {
  first: string;
  second: string;
  notes: string;
  /** Header over the lines on the quote. */
  column: string;
}

const HINTS_ES = {
  groomer: { first: 'Baño completo, perro grande', second: 'Corte de uñas', notes: 'El pelo enredado puede tardar más. Incluye champú.', column: 'Servicio' },
  barber: { first: 'Corte y arreglo de barba', second: 'Afeitado con toalla caliente', notes: 'Por favor llega 5 minutos antes.', column: 'Servicio' },
  bakery: { first: '2 docenas de conchas', second: 'Pastel personalizado, para 20', notes: 'Se recoge el sáb. a las 9am.', column: 'Artículo' },
  cleaner: { first: 'Limpieza profunda, 2 recámaras', second: 'Dentro del refri', notes: 'Incluye productos.', column: 'Servicio' },
  landscaper: { first: 'Corte de pasto y orillas, semanal', second: 'Mulch, 4 yardas', notes: 'Nos llevamos el pasto cortado.', column: 'Trabajo' },
  handyman: { first: 'Colgar 3 repisas', second: 'Resanar tablaroca', notes: 'Materiales a costo.', column: 'Trabajo' },
  plumber: { first: 'Cambiar la llave de la cocina', second: 'Visita de servicio', notes: 'Incluye piezas. Mano de obra garantizada 90 días.', column: 'Trabajo' },
  general: { first: 'Servicio principal', second: 'Extra', notes: '¿Preguntas? Solo responde a este mensaje.', column: 'Descripción' },
} satisfies Record<string, QuoteHints>;

const HINTS = {
  groomer: { first: 'Full groom, large dog', second: 'Nail trim', notes: 'Matted coats can take longer. Shampoo included.', column: 'Service' },
  barber: { first: 'Cut and beard trim', second: 'Hot towel shave', notes: 'Please come 5 minutes early.', column: 'Service' },
  bakery: { first: '2 dozen conchas', second: 'Custom cake, serves 20', notes: 'Pickup Sat 9am.', column: 'Item' },
  cleaner: { first: 'Deep clean, 2 bedrooms', second: 'Inside the fridge', notes: 'Supplies included.', column: 'Service' },
  landscaper: { first: 'Weekly mow and edge', second: 'Mulch, 4 yards', notes: 'Clippings hauled away.', column: 'Work' },
  handyman: { first: 'Hang 3 shelves', second: 'Patch drywall', notes: 'Materials billed at cost.', column: 'Work' },
  plumber: { first: 'Replace kitchen faucet', second: 'Service call', notes: 'Parts included. Labor covered for 90 days.', column: 'Work' },
  general: { first: 'Main service', second: 'Add-on', notes: 'Questions? Just reply to this message.', column: 'Description' },
} satisfies Record<string, QuoteHints>;

/** Example wording that fits their kind of work, so a baker doesn't see cleaning lines. */
export function hintsFor(kind: Kind, lang: Lang = getLang()): QuoteHints {
  const hints = lang === 'es' ? HINTS_ES : HINTS;
  const label = kind.label.toLowerCase();
  if (kind.group === 'Pets') return hints.groomer;
  if (/barber|hair salon/.test(label)) return hints.barber;
  if (/bakery|cake/.test(label)) return hints.bakery;
  if (kind.group === 'Cleaning') return hints.cleaner;
  if (kind.group === 'Outdoor') return hints.landscaper;
  if (label.includes('plumb')) return hints.plumber;
  if (kind.group === 'Home services') return hints.handyman;
  return hints.general;
}

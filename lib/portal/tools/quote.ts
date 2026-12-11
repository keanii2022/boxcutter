// Quote maker: the saved shape plus the pure math and wording. Amounts are kept as the text the owner typed,
// so a half-typed "12." survives a save; every total is worked out in whole cents to dodge float drift.

import type { Kind } from '../kinds';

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

export const LIMITS = { name: 80, business: 80, phone: 30, email: 120, description: 160, notes: 1000, amount: 14 } as const;
export const DEFAULT_VALID_DAYS = 30;
/** Past this a text gets split or cut off by some phones; email and PDF have no such limit. */
export const LONG_TEXT = 1500;
const MAX_QTY = 100_000;
const MAX_PRICE = 1_000_000;
const MAX_LINE_CENTS = 100_000_000;
const MAX_VALID_DAYS = 365;
const MAX_SAVED_ITEMS = 24;

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export const formatMoney = (cents: number) => money.format(cents / 100);
export const formatDate = (iso: string) => day.format(new Date(iso));

export const blankItem = (id: string): QuoteItem => ({ id, description: '', qty: '1', price: '', unit: 'flat' });

export function blankQuote(id: string, itemId: string): Quote {
  const now = new Date().toISOString();
  return {
    id, number: '', createdAt: now, updatedAt: now,
    customer: { name: '', phone: '', email: '' },
    items: [blankItem(itemId)],
    taxPct: '', discount: { mode: 'percent', value: '' }, deposit: { mode: 'percent', value: '' }, notes: '',
    validDays: String(DEFAULT_VALID_DAYS), docType: 'quote', replyYes: true,
  };
}

export const unitOf = (item: QuoteItem): LineUnit => item.unit ?? 'each';
export const docTitle = (quote: Quote) => (quote.docType === 'estimate' ? 'Estimate' : 'Quote');
export const replyYesOn = (quote: Quote) => quote.replyYes !== false;
export const ESTIMATE_LINE = 'Final price may change if the job changes.';

const bare = (raw: string) => raw.trim().replace(/^\$\s*/, '').replace(/\s*%$/, '');
const GROUPED = /^(?:\d{1,3}(?:,\d{3})+|\d*)(?:\.\d*)?$/;

/** Why typed text isn't a plain amount: digits, one dot, commas only every three digits, an optional $ or %. */
export function numberProblem(raw: string): string | null {
  const text = bare(raw);
  if (text.startsWith('-')) return 'Can’t be below zero';
  if (!/\d/.test(text) || /[^\d.,]/.test(text)) return 'Numbers only';
  if ((text.match(/\./g) ?? []).length > 1 || /\.\d*,/.test(text)) return 'One dot for cents, like 1250.50';
  if (!GROUPED.test(text)) return 'Commas go every 3 digits, like 1,250';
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
  if (kind === 'percent' && n > 100) return 'Up to 100%';
  if (kind === 'qty' && n > MAX_QTY) return 'Up to 100,000';
  if (kind === 'price' || kind === 'flat') {
    if (/\.\d{3,}$/.test(bare(raw))) return 'Up to 2 decimals';
    if (n > MAX_PRICE) return 'Up to $1,000,000';
  }
  if (kind === 'days' && (!Number.isInteger(n) || n < 1 || n > MAX_VALID_DAYS)) return 'Whole days, 1 to 365';
  return null;
}

const usable = (raw: string, kind: AmountKind) => (amountProblem(raw, kind) ? 0 : readNumber(raw) ?? 0);
const toCents = (dollars: number) => Math.round(dollars * 100);
const qtyOf = (item: QuoteItem) => (unitOf(item) === 'flat' || item.qty.trim() === '' ? 1 : usable(item.qty, 'qty'));

export const lineCents = (item: QuoteItem) => Math.round(qtyOf(item) * toCents(usable(item.price, 'price')));

/** Why one line can't go out as typed, beyond its own fields. */
export const lineProblem = (item: QuoteItem) => (lineCents(item) > MAX_LINE_CENTS ? 'One line can be up to $1,000,000' : null);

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
  if (!quote.customer.name.trim()) return 'Add who it’s for first.';
  const items = filledItems(quote);
  if (items.length === 0) return `Add at least one line to the ${visit}.`;
  for (const item of items) {
    const name = `“${clip(item.description.trim(), 30)}”`;
    if (!item.description.trim()) return 'One line is missing what it’s for.';
    if (item.price.trim() === '') return `${name} needs a price.`;
    if (amountProblem(item.price, 'price') || amountProblem(item.qty, 'qty')) return `Check the numbers on ${name}.`;
    if (lineProblem(item)) return `${name} is over $1,000,000. Split it into smaller lines.`;
  }
  if (totalsOf(quote).subtotal <= 0) return 'The total is $0.00. Add a price above zero.';
  return null;
}

/** Problems on the extras screen, which only block leaving that screen. */
export function extrasProblem(quote: Quote): string | null {
  const off = quote.discount;
  if (amountProblem(quote.taxPct, 'percent')) return 'Check the tax.';
  if (off && amountProblem(off.value, off.mode)) return 'Check the discount.';
  if (amountProblem(quote.deposit.value, quote.deposit.mode)) return 'Check the deposit.';
  if (amountProblem(quote.validDays, 'days')) return 'Check how long it’s good for.';
  const t = totalsOf(quote);
  if (t.total <= 0) return t.discount > 0 ? 'The discount takes the total to $0.00. Make it smaller.' : 'The total is $0.00. Add a price above zero.';
  if (t.depositOver) return `The deposit is more than the ${formatMoney(t.total)} total.`;
  return null;
}

/** The next number never repeats: the saved counter only goes up, seeded from the highest number already used. */
export function nextNumber(quotes: Quote[], counter = 0): { number: string; count: number } {
  const highest = quotes.reduce((max, q) => Math.max(max, Number(q.number.replace(/\D/g, '')) || 0), counter);
  const count = highest + 1;
  return { number: `Q-${String(count).padStart(4, '0')}`, count };
}

const plainNumber = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** "3 hrs × $45.00/hr" or "3 × $40.00" when there's more than one, plus the line amount. */
export function priceLine(item: QuoteItem) {
  const qty = qtyOf(item);
  const rate = formatMoney(toCents(usable(item.price, 'price')));
  const unit = unitOf(item);
  const each = unit === 'hour'
    ? `${plainNumber(qty)} ${qty === 1 ? 'hr' : 'hrs'} × ${rate}/hr`
    : unit === 'each' && qty !== 1 ? `${plainNumber(qty)} × ${rate}` : '';
  return { each, amount: formatMoney(lineCents(item)) };
}

export const percentLabel = (pct: number) => `${pct.toLocaleString('en-US', { maximumFractionDigits: 3 })}%`;
export const discountLabel = (t: Totals) => (t.discountPct === null ? 'Discount' : `Discount (${percentLabel(t.discountPct)})`);

/** The "reply YES" line, naming the owner when there's a name to call. */
export function bookLine(from: QuoteFrom): string {
  const who = from.owner || from.business;
  return who ? `To book, reply YES or call/text ${who}.` : 'To book, reply YES.';
}

export const emailSubject = (quote: Quote, from: QuoteFrom) =>
  `${docTitle(quote)} ${quote.number}${from.business ? ` from ${from.business}` : ''}`;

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
  return `${item.description} · ${formatMoney(cents)}${item.unit === 'hour' ? '/hr' : item.unit === 'each' ? ' ea' : ''}`;
}

/** Plain text that reads well in a text message or an email body. */
export function quoteText(quote: Quote, from: QuoteFrom): string {
  const t = totalsOf(quote);
  const title = docTitle(quote);
  const firstName = quote.customer.name.trim().split(/\s+/)[0];
  const lines: string[] = [
    `Hi ${firstName}, here’s your ${title.toLowerCase()}${from.business ? ` from ${from.business}` : ''}.`,
    '',
    `${title} ${quote.number} · ${formatDate(quote.updatedAt)}`,
    '',
  ];
  for (const item of filledItems(quote)) {
    const { each, amount } = priceLine(item);
    lines.push(`${item.description.trim()}${each ? ` (${each})` : ''}: ${amount}`);
  }
  lines.push('');
  if (t.tax > 0 || t.discount > 0) lines.push(`Subtotal: ${formatMoney(t.subtotal)}`);
  if (t.discount > 0) lines.push(`${discountLabel(t)}: −${formatMoney(t.discount)}`);
  if (t.tax > 0) lines.push(`Tax (${percentLabel(t.taxPct)}): ${formatMoney(t.tax)}`);
  lines.push(`Total: ${formatMoney(t.total)}`);
  if (t.deposit > 0) lines.push(`Deposit due: ${formatMoney(t.deposit)}`);
  lines.push('', `Good until ${formatDate(validUntil(quote))}.`);
  if (quote.docType === 'estimate') lines.push(ESTIMATE_LINE);
  if (quote.notes.trim()) lines.push('', quote.notes.trim());
  const signoff = [from.owner, from.business].filter(Boolean).join(', ');
  if (signoff) lines.push('', `Thanks, ${signoff}`);
  if (replyYesOn(quote)) lines.push('', bookLine(from));
  return lines.join('\n');
}

export interface QuoteHints {
  first: string;
  second: string;
  notes: string;
  /** Header over the lines on the quote. */
  column: string;
}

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
export function hintsFor(kind: Kind): QuoteHints {
  const label = kind.label.toLowerCase();
  if (kind.group === 'Pets') return HINTS.groomer;
  if (/barber|hair salon/.test(label)) return HINTS.barber;
  if (/bakery|cake/.test(label)) return HINTS.bakery;
  if (kind.group === 'Cleaning') return HINTS.cleaner;
  if (kind.group === 'Outdoor') return HINTS.landscaper;
  if (label.includes('plumb')) return HINTS.plumber;
  if (kind.group === 'Home services') return HINTS.handyman;
  return HINTS.general;
}

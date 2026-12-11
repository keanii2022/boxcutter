// Quote maker: the saved shape plus the pure math and wording. Amounts are kept as the text the owner typed,
// so a half-typed "12." survives a save; every total is worked out in whole cents to dodge float drift.

export interface QuoteItem {
  id: string;
  description: string;
  qty: string;
  price: string;
}

export type DepositMode = 'percent' | 'flat';

export interface Quote {
  id: string;
  /** "Q-0001", counted up across every saved quote. */
  number: string;
  createdAt: string;
  updatedAt: string;
  customer: { name: string; phone: string; email: string };
  items: QuoteItem[];
  taxPct: string;
  deposit: { mode: DepositMode; value: string };
  notes: string;
  validDays: string;
}

/** Who the quote is from, in their own words. */
export interface QuoteFrom {
  business: string;
  owner: string;
  email: string;
}

export const LIMITS = { name: 80, phone: 30, email: 120, description: 160, notes: 1000, amount: 14 } as const;
export const DEFAULT_VALID_DAYS = 30;
const MAX_QTY = 100_000;
const MAX_PRICE = 10_000_000;
const MAX_VALID_DAYS = 365;

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export const formatMoney = (cents: number) => money.format(cents / 100);
export const formatDate = (iso: string) => day.format(new Date(iso));

export const blankItem = (id: string): QuoteItem => ({ id, description: '', qty: '1', price: '' });

export function blankQuote(id: string, itemId: string): Quote {
  const now = new Date().toISOString();
  return {
    id, number: '', createdAt: now, updatedAt: now,
    customer: { name: '', phone: '', email: '' },
    items: [blankItem(itemId)],
    taxPct: '', deposit: { mode: 'percent', value: '' }, notes: '', validDays: String(DEFAULT_VALID_DAYS),
  };
}

/** Reads "$1,250.50" or " 3 " as a number; null when it isn't one. */
export function readNumber(raw: string): number | null {
  const cleaned = raw.replace(/[$,%\s]/g, '');
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export type AmountKind = 'qty' | 'price' | 'percent' | 'flat' | 'days';

/** Why a typed amount can't be used, or null when it's fine. Blank counts as fine; callers decide what's required. */
export function amountProblem(raw: string, kind: AmountKind): string | null {
  if (raw.trim() === '') return null;
  const n = readNumber(raw);
  if (n === null) return 'Numbers only';
  if (n < 0) return 'Can’t be below zero';
  if (kind === 'percent' && n > 100) return 'Up to 100%';
  if (kind === 'qty' && n > MAX_QTY) return 'Up to 100,000';
  if ((kind === 'price' || kind === 'flat') && n > MAX_PRICE) return 'Up to $10,000,000';
  if (kind === 'days' && (!Number.isInteger(n) || n < 1 || n > MAX_VALID_DAYS)) return 'Whole days, 1 to 365';
  return null;
}

const usable = (raw: string, kind: AmountKind) => (amountProblem(raw, kind) ? 0 : readNumber(raw) ?? 0);
const toCents = (dollars: number) => Math.round(dollars * 100);
const qtyOf = (item: QuoteItem) => (item.qty.trim() === '' ? 1 : usable(item.qty, 'qty'));

export const lineCents = (item: QuoteItem) => Math.round(qtyOf(item) * toCents(usable(item.price, 'price')));

export interface Totals {
  subtotal: number;
  tax: number;
  taxPct: number;
  total: number;
  deposit: number;
}

export function totalsOf(quote: Quote): Totals {
  const subtotal = quote.items.reduce((sum, item) => sum + lineCents(item), 0);
  const taxPct = usable(quote.taxPct, 'percent');
  const tax = Math.round((subtotal * taxPct) / 100);
  const total = subtotal + tax;
  const percent = quote.deposit.mode === 'percent';
  const depositValue = usable(quote.deposit.value, percent ? 'percent' : 'flat');
  const deposit = percent ? Math.round((total * depositValue) / 100) : Math.min(toCents(depositValue), total);
  return { subtotal, tax, taxPct, total, deposit };
}

export function validUntil(quote: Quote): string {
  const days = amountProblem(quote.validDays, 'days') ? DEFAULT_VALID_DAYS : readNumber(quote.validDays) ?? DEFAULT_VALID_DAYS;
  const date = new Date(quote.updatedAt);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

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
  }
  return null;
}

/** Problems on the extras screen, which only block leaving that screen. */
export function extrasProblem(quote: Quote): string | null {
  if (amountProblem(quote.taxPct, 'percent')) return 'Check the tax.';
  if (amountProblem(quote.deposit.value, quote.deposit.mode)) return 'Check the deposit.';
  if (amountProblem(quote.validDays, 'days')) return 'Check how long it’s good for.';
  return null;
}

export function nextNumber(quotes: Quote[]): string {
  const highest = quotes.reduce((max, q) => Math.max(max, Number(q.number.replace(/\D/g, '')) || 0), 0);
  return `Q-${String(highest + 1).padStart(4, '0')}`;
}

/** "3 × $40.00" when there's more than one, plus the line amount. */
export function priceLine(item: QuoteItem) {
  const qty = qtyOf(item);
  const each = qty === 1 ? '' : `${qty.toLocaleString('en-US')} × ${formatMoney(toCents(usable(item.price, 'price')))}`;
  return { each, amount: formatMoney(lineCents(item)) };
}

export const percentLabel = (pct: number) => `${pct.toLocaleString('en-US', { maximumFractionDigits: 3 })}%`;

export const emailSubject = (quote: Quote, from: QuoteFrom) => `Quote ${quote.number}${from.business ? ` from ${from.business}` : ''}`;

/** Plain text that reads well in a text message or an email body. */
export function quoteText(quote: Quote, from: QuoteFrom): string {
  const t = totalsOf(quote);
  const firstName = quote.customer.name.trim().split(/\s+/)[0];
  const lines: string[] = [
    `Hi ${firstName}, here’s your quote${from.business ? ` from ${from.business}` : ''}.`,
    '',
    `Quote ${quote.number} · ${formatDate(quote.updatedAt)}`,
    '',
  ];
  for (const item of filledItems(quote)) {
    const { each, amount } = priceLine(item);
    lines.push(`${item.description.trim()}${each ? ` (${each})` : ''}: ${amount}`);
  }
  lines.push('');
  if (t.tax > 0) lines.push(`Subtotal: ${formatMoney(t.subtotal)}`, `Tax (${percentLabel(t.taxPct)}): ${formatMoney(t.tax)}`);
  lines.push(`Total: ${formatMoney(t.total)}`);
  if (t.deposit > 0) lines.push(`Deposit due: ${formatMoney(t.deposit)}`);
  lines.push('', `Good until ${formatDate(validUntil(quote))}.`);
  if (quote.notes.trim()) lines.push('', quote.notes.trim());
  const signoff = [from.owner, from.business].filter(Boolean).join(', ');
  if (signoff) lines.push('', `Thanks, ${signoff}`);
  return lines.join('\n');
}

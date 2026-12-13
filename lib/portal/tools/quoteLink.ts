// A quote packed into a link, so a customer can open it on their phone with no account and no server.
// The data rides in the URL hash: browsers never send the hash to the server, so the quote stays between the two of them.

import { LIMITS, type AmountMode, type LineUnit, type Quote, type QuoteFrom } from './quote';

export interface SharedQuote {
  quote: Quote;
  from: QuoteFrom;
  column: string;
  /** Digits only; empty means the customer page shows the reply line instead of a Yes button. */
  phone: string;
}

export const LINK_PATH = '/q';

const toB64Url = (bytes: Uint8Array) => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromB64Url = (text: string) => {
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function squeeze(text: string, way: 'in' | 'out', bytes?: Uint8Array): Promise<Uint8Array> {
  const source = way === 'in' ? new Blob([text]) : new Blob([bytes as BlobPart]);
  const stream = source.stream().pipeThrough(way === 'in' ? new CompressionStream('deflate-raw') : new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export const phoneDigits = (raw: string) => raw.replace(/[^\d+]/g, '').slice(0, 16);

export async function quoteLink(origin: string, shared: SharedQuote): Promise<string> {
  // Status and kept-item flags are the owner's bookkeeping, not the customer's business.
  const quote = { ...shared.quote, status: undefined };
  const items = quote.items.filter((item) => item.description.trim()).map((item) => ({ ...item, keep: undefined }));
  const packed = JSON.stringify({ ...shared, quote: { ...quote, items }, phone: phoneDigits(shared.phone) });
  return `${origin}${LINK_PATH}#${toB64Url(await squeeze(packed, 'in'))}`;
}

const str = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');
const mode = (value: unknown): AmountMode => (value === 'flat' ? 'flat' : 'percent');
const unit = (value: unknown): LineUnit => (value === 'flat' || value === 'hour' ? value : 'each');
const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});

/** Anyone can hand-craft a link, so every field is rebuilt from scratch rather than trusted. */
function readShared(raw: unknown): SharedQuote | null {
  const top = record(raw);
  const q = record(top.quote);
  const items = Array.isArray(q.items) ? q.items.slice(0, 60).map((value, i) => {
    const item = record(value);
    return { id: str(item.id, 40) || `l${i}`, description: str(item.description, LIMITS.description), qty: str(item.qty, LIMITS.amount), price: str(item.price, LIMITS.amount), unit: unit(item.unit) };
  }) : [];
  if (!items.length) return null;
  const customer = record(q.customer);
  const from = record(top.from);
  const discount = record(q.discount);
  const deposit = record(q.deposit);
  const when = str(q.updatedAt, 40);
  const dated = when && !Number.isNaN(Date.parse(when)) ? when : new Date().toISOString();
  return {
    quote: {
      id: str(q.id, 40) || 'shared', number: str(q.number, 20), createdAt: dated, updatedAt: dated,
      customer: { name: str(customer.name, LIMITS.name), phone: str(customer.phone, LIMITS.phone), email: str(customer.email, LIMITS.email) },
      items, taxPct: str(q.taxPct, LIMITS.amount),
      discount: { mode: mode(discount.mode), value: str(discount.value, LIMITS.amount) },
      deposit: { mode: mode(deposit.mode), value: str(deposit.value, LIMITS.amount) },
      notes: str(q.notes, LIMITS.notes), validDays: str(q.validDays, 4),
      docType: q.docType === 'estimate' ? 'estimate' : 'quote', replyYes: q.replyYes !== false,
      lang: q.lang === 'es' || q.lang === 'en' ? q.lang : undefined,
    },
    from: { business: str(from.business, LIMITS.business), owner: str(from.owner, LIMITS.name), email: str(from.email, LIMITS.email) },
    column: str(top.column, 30) || (q.lang === 'es' ? 'Artículo' : 'Item'),
    phone: phoneDigits(str(top.phone, 30)),
  };
}

export async function openQuoteLink(hash: string): Promise<SharedQuote | null> {
  const packed = hash.replace(/^#/, '');
  if (!packed || packed.length > 12000) return null;
  try {
    return readShared(JSON.parse(new TextDecoder().decode(await squeeze('', 'out', fromB64Url(packed)))));
  } catch {
    return null;
  }
}

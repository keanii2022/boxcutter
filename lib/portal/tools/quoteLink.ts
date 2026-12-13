// A quote packed into a link, so a customer can open it on their phone with no account and no server.
// The data rides in the URL hash: browsers never send the hash to the server, so the quote stays between the two of them.

import { isAccent, LIMITS, type AmountMode, type LineUnit, type Quote, type QuoteFrom, type QuoteLook } from './quote';

export interface SharedQuote {
  quote: Quote;
  from: QuoteFrom;
  column: string;
  /** Digits only; empty means the customer page shows the reply line instead of a Yes button. */
  phone: string;
  /** Template, fine-tune and business info. Never the logo: a data URL would make the link too long to text. */
  look: QuoteLook;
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

// Links get texted, so every character counts: fields go in a fixed-order array with no key names,
// trailing blanks are dropped, and only what the customer page shows is sent (no ids, status or kept-item flags).
const UNIT_CODE: Record<LineUnit, string> = { each: 'e', flat: 'f', hour: 'h' };
const UNIT_FROM_CODE: Record<string, LineUnit> = { e: 'each', f: 'flat', h: 'hour' };

const trimTail = (list: unknown[]): unknown[] => {
  const out = [...list];
  while (out.length && (out[out.length - 1] === '' || out[out.length - 1] === 0)) out.pop();
  return out;
};
const amountCode = (a: { mode: AmountMode; value: string }) => (a.value.trim() ? (a.mode === 'flat' ? 'f' : 'p') + a.value.trim() : '');
const amountFromCode = (code: unknown) => {
  const text = typeof code === 'string' ? code : '';
  return { mode: text[0] === 'f' ? 'flat' : 'percent', value: text.slice(1) };
};

function pack(shared: SharedQuote): unknown[] {
  const { quote, from } = shared;
  const items = quote.items
    .filter((item) => item.description.trim())
    .map((item) => trimTail([item.description.trim(), item.price.trim(), item.unit === 'flat' ? '' : UNIT_CODE[item.unit ?? 'each'], item.qty.trim() === '1' ? '' : item.qty.trim()]));
  const { look } = shared;
  const packedLook = trimTail([
    look.template ?? '', look.accent?.slice(1) ?? '', look.align === 'center' ? 'c' : look.align === 'start' ? 's' : '',
    look.details === 'top' ? 't' : look.details === 'bottom' ? 'b' : '',
    look.license?.trim() ?? '', look.address?.trim() ?? '', look.website?.trim() ?? '',
  ]);
  const flags = (quote.docType === 'estimate' ? 1 : 0) + (quote.replyYes === false ? 2 : 0);
  return trimTail([
    quote.number,
    trimTail([quote.customer.name.trim(), quote.customer.phone.trim(), quote.customer.email.trim()]),
    items,
    quote.taxPct.trim(),
    amountCode(quote.discount ?? { mode: 'percent', value: '' }),
    amountCode(quote.deposit),
    quote.notes.trim(),
    quote.validDays.trim() === '30' ? '' : quote.validDays.trim(),
    flags,
    quote.lang ?? '',
    trimTail([from.business.trim(), from.owner.trim(), from.email.trim()]),
    shared.column,
    phoneDigits(shared.phone),
    Math.floor(Date.parse(quote.updatedAt) / 60000).toString(36),
    packedLook.length ? packedLook : '',
  ]);
}

/** Turns the short array back into the long shape, which readShared then checks field by field. */
function unpack(list: unknown[]): unknown {
  const at = (i: number) => list[i];
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const customer = arr(at(1));
  const from = arr(at(10));
  const minutes = parseInt(typeof at(13) === 'string' ? (at(13) as string) : '', 36);
  const look = arr(at(14));
  const flags = typeof at(8) === 'number' ? (at(8) as number) : 0;
  return {
    quote: {
      number: at(0),
      customer: { name: customer[0], phone: customer[1], email: customer[2] },
      items: arr(at(2)).map((value) => {
        const item = arr(value);
        return { description: item[0], price: item[1], unit: UNIT_FROM_CODE[String(item[2] ?? 'f')] ?? 'flat', qty: item[3] ?? '1' };
      }),
      taxPct: at(3), discount: amountFromCode(at(4)), deposit: amountFromCode(at(5)), notes: at(6),
      validDays: at(7) || '30',
      docType: flags & 1 ? 'estimate' : 'quote', replyYes: !(flags & 2),
      lang: at(9) || undefined,
      updatedAt: Number.isFinite(minutes) ? new Date(minutes * 60000).toISOString() : '',
    },
    from: { business: from[0], owner: from[1], email: from[2] },
    column: at(11),
    phone: at(12),
    look: {
      template: look[0], accent: look[1] ? `#${look[1]}` : undefined,
      align: look[2] === 'c' ? 'center' : look[2] === 's' ? 'start' : undefined,
      details: look[3] === 't' ? 'top' : look[3] === 'b' ? 'bottom' : undefined,
      license: look[4], address: look[5], website: look[6],
    },
  };
}

export async function quoteLink(origin: string, shared: SharedQuote): Promise<string> {
  const text = JSON.stringify(pack(shared));
  // Deflate only pays off on longer quotes; short ones come out smaller as plain text.
  const zipped = toB64Url(await squeeze(text, 'in'));
  const plain = toB64Url(new TextEncoder().encode(text));
  return `${origin}${LINK_PATH}#${zipped.length < plain.length ? `z.${zipped}` : `j.${plain}`}`;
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
  const look = record(top.look);
  const phone = phoneDigits(str(top.phone, 30));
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
    phone,
    // Links made before templates carry no look, so they open in the default one.
    look: {
      template: /^[a-z0-9-]{1,24}$/.test(str(look.template, 24)) ? str(look.template, 24) : undefined,
      accent: isAccent(look.accent) ? look.accent : undefined,
      align: look.align === 'center' || look.align === 'start' ? look.align : undefined,
      details: look.details === 'top' || look.details === 'bottom' ? look.details : undefined,
      phone, license: str(look.license, LIMITS.license), address: str(look.address, LIMITS.address), website: str(look.website, LIMITS.website),
    },
  };
}

export async function openQuoteLink(hash: string): Promise<SharedQuote | null> {
  const packed = hash.replace(/^#/, '');
  if (!packed || packed.length > 12000) return null;
  try {
    // Short links start "z." or "j."; anything else is the older long link (no "." in base64url), still honored.
    const [kind, body] = packed[1] === '.' ? [packed[0], packed.slice(2)] : ['old', packed];
    if (kind === 'j') return readShared(unpack(JSON.parse(new TextDecoder().decode(fromB64Url(body)))));
    const text = new TextDecoder().decode(await squeeze('', 'out', fromB64Url(body)));
    return readShared(kind === 'z' ? unpack(JSON.parse(text)) : JSON.parse(text));
  } catch {
    return null;
  }
}

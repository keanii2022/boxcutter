// Follow-up nudges and quote-to-invoice: the pure rules, kept apart from quote.ts so they load under node:test.
// Types only from quote.ts; anything that needs the screen's language takes it as an argument.

import type { DocType, Quote } from './quote';

type Lang = 'en' | 'es';

/** The invoice a won quote turned into. Same items and look as the quote; only these few things are its own. */
export interface QuoteInvoice {
  /** "INV-0012" for quote "Q-0012". */
  number: string;
  createdAt: string;
  /** 0 means due on receipt. */
  dueDays: DueDays;
  paidAt?: string;
}

export const DUE_CHOICES = [0, 7, 14, 30] as const;
export type DueDays = (typeof DUE_CHOICES)[number];

export const NUDGE_AFTER_DAYS = 3;
const DAY_MS = 86_400_000;

export const daysSince = (iso: string, now: Date) => Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS);

/**
 * Sent, no answer, and three days since it went out (or since the last nudge).
 * Quotes marked Sent before this existed have no sentAt, so they never ask.
 */
export function needsNudge(quote: Pick<Quote, 'status' | 'sentAt' | 'nudgedAt' | 'nudgeOff'>, now: Date): boolean {
  if (quote.status !== 'sent' || !quote.sentAt || quote.nudgeOff) return false;
  return daysSince(quote.nudgedAt ?? quote.sentAt, now) >= NUDGE_AFTER_DAYS;
}

const firstWord = (text: string) => text.trim().split(/\s+/)[0] ?? '';

export interface NudgeInput {
  customerName: string;
  number: string;
  docType?: DocType;
  /** The first line on the quote, so they know which one. */
  firstItem: string;
  /** Left out of the message while it's still being made. */
  link: string;
  owner: string;
  business: string;
  lang: Lang;
}

/**
 * A short, friendly check-in the owner can edit before it goes. Never carries the Boxcutter footer.
 * The link ends its line with no period after it: some phones fold a trailing dot into the link and break it.
 */
export function nudgeMessage(input: NudgeInput): string {
  const name = firstWord(input.customerName);
  const item = input.firstItem.trim();
  const which = item ? `${input.number}: ${item}` : input.number;
  const signoff = [input.owner.trim(), input.business.trim()].filter(Boolean).join(', ');
  const estimate = input.docType === 'estimate';
  const es = input.lang === 'es';
  const opener = es
    ? `Hola${name ? `, ${name}` : ''}, solo quería saber cómo vas con ${estimate ? 'el presupuesto' : 'la cotización'} que te mandé (${which}).`
    : `Hi${name ? ` ${name}` : ''}, just checking in on the ${estimate ? 'estimate' : 'quote'} I sent over (${which}).`;
  const again = input.link ? ` ${es ? 'Aquí está otra vez' : 'Here it is again'}: ${input.link}` : '';
  const ask = es
    ? '¿Tienes alguna pregunta o quieres que cambie algo? Solo responde aquí.'
    : 'Any questions, or anything you’d like changed? Just reply here.';
  const thanks = es ? 'Gracias' : 'Thanks';
  return `${opener}${again}\n\n${ask}\n\n${signoff ? `${thanks}, ${signoff}` : thanks}`;
}

/** Q-0012 → INV-0012. Quote numbers never repeat and a quote makes one invoice, so invoice numbers never repeat either. */
export function invoiceNumber(quoteNumber: string): string {
  const digits = quoteNumber.replace(/\D/g, '');
  return `INV-${digits.padStart(4, '0')}`;
}

export const newInvoice = (quoteNumber: string, now: string): QuoteInvoice => ({ number: invoiceNumber(quoteNumber), createdAt: now, dueDays: 0 });

/** Null when it's due on receipt. */
export function dueDate(invoice: QuoteInvoice): string | null {
  if (invoice.dueDays === 0) return null;
  const date = new Date(invoice.createdAt);
  date.setDate(date.getDate() + invoice.dueDays);
  return date.toISOString();
}

/** In cents. The quote's deposit counts as already paid; once marked paid nothing is left. */
export function invoiceBalance(totalCents: number, depositCents: number, paid: boolean): number {
  return paid ? 0 : Math.max(totalCents - depositCents, 0);
}

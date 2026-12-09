import { money } from '@/lib/portal/pricing';
import type { LineItem, Quote, QuoteStage } from '@/lib/portal/types';

const DAY = 86_400_000;
/** No reply to a quote, or no payment past due, for this long and Jack drafts a nudge. */
const NUDGE_AFTER_DAYS = 3;

export const TRACK = ['Sent', 'Opened', 'Accepted', 'Invoiced', 'Paid'] as const;
const TRACK_INDEX: Partial<Record<QuoteStage, number>> = { sent: 0, opened: 1, accepted: 2, invoiced: 3, paid: 4 };

export const quoteTotal = (items: LineItem[]) => items.reduce((sum, i) => sum + i.qty * i.price, 0);
export const trackIndex = (stage: QuoteStage) => TRACK_INDEX[stage] ?? -1;
export const firstName = (name: string) => name.split(' ')[0];

export const isOverdue = (q: Quote, now = Date.now()) =>
  q.stage === 'invoiced' && !!q.dueOn && new Date(`${q.dueOn}T23:59:59`).getTime() < now;

export const dueLabel = (dueOn: string) =>
  new Date(`${dueOn}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export const daysSince = (iso: string, now = Date.now()) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / DAY));

export interface Nudge { kind: 'follow-up' | 'reminder'; chaserId?: string; body: string }

/** The nudge Jack has ready for this quote, if any. It only goes out when the owner taps. */
export function waitingNudge(q: Quote, signOff: string, now = Date.now()): Nudge | null {
  const kind = q.stage === 'sent' || q.stage === 'opened' ? 'follow-up' : isOverdue(q, now) ? 'reminder' : null;
  if (!kind) return null;
  const stored = q.chasers.find((c) => c.status === 'waiting');
  if (stored) return { kind, chaserId: stored.id, body: stored.body };

  const lastSent = q.chasers.filter((c) => c.status === 'sent').map((c) => new Date(c.at).getTime());
  const since = Math.max(new Date((kind === 'follow-up' ? q.sentAt : q.dueOn) ?? q.createdAt).getTime(), ...lastSent);
  if (now - since < NUDGE_AFTER_DAYS * DAY) return null;

  const hi = `Hi ${firstName(q.customerName)},`;
  const body = kind === 'follow-up'
    ? `${hi} just checking quote #${q.number} came through. Happy to hold a spot for you. Thanks, ${signOff}`
    : `${hi} a friendly nudge on invoice #${q.number} for ${money(quoteTotal(q.items))}. Reply here if anything looks off. Thanks, ${signOff}`;
  return { kind, body };
}

/** "$95", or "−$15" for a discount. */
export const signedMoney = (n: number) => (n < 0 ? `−${money(-n)}` : money(n));

export const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

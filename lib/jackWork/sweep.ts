import type { Customer } from '../portal/types.ts';
// Types only from gmail.ts: the portal imports this file, and Gmail's reading code stays on the server.
import type { MailHeader } from './gmail.ts';

// The real inbox sweep (Step 71 on Gmail): who the business already works with, worked out from
// mail headers alone. No model call, nothing sent, nothing in Gmail changed. Pure, time passed in.

const DAY_MS = 24 * 60 * 60_000;

/** How far back the sweep reads, and how many messages at most. */
export const SWEEP_DAYS = 90;
export const SWEEP_MAX_MESSAGES = 300;
/** Cards shown at most, so a busy inbox is still a deck the owner can finish. */
export const SWEEP_MAX_PEOPLE = 50;
/** Separate days of mail, both ways, that make someone a regular. */
export const REGULAR_DAYS = 3;
/** Owner mail to more people than this is a group send, not a conversation. */
const GROUP_SEND = 5;

const QUOTE_SUBJECT = /\b(quotes?|estimates?|bids?|proposals?|pricing)\b|cotizaci[oó]n|presupuesto|estimado/i;

export type SweepKind = 'quote' | 'regular' | 'customer';

/** One person the sweep found. Lives only in the response and the phone until the owner keeps them. */
export interface SweepPerson {
  id: string;
  name: string;
  email: string;
  kind: SweepKind;
  firstAt: number;
  lastAt: number;
  /** Separate days with mail either way. */
  days: number;
  /** The quote that's waiting on them, for kind 'quote'. */
  quote?: { subject: string; at: number };
}

export type SweepResult =
  | { ok: true; people: SweepPerson[]; read: number; since: number; capped: boolean }
  | { ok: false; reason: 'off' | 'not-connected' | 'expired' | 'error' };

type Touch = { at: number; sent: boolean; threadId: string; subject: string };

const dayKey = (at: number, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

const ORDER: Record<SweepKind, number> = { quote: 0, regular: 1, customer: 2 };

/**
 * Past customers (the owner wrote back to them), open quotes (the owner sent a quote and heard nothing after),
 * regulars (mail on 3+ separate days). Everyone else, including strangers the owner never answered, is left out.
 */
export function groupPeople(mail: MailHeader[], opts: { ownerEmail: string; timeZone: string }): SweepPerson[] {
  // owner+quotes@ reaches the owner's own inbox, so plus-tags don't make a separate person.
  const withoutTag = (address: string) => address.toLowerCase().replace(/\+[^@]*@/, '@');
  const owner = withoutTag(opts.ownerEmail);
  const isOwner = (address: string) => withoutTag(address) === owner;
  const people = new Map<string, { name: string; touches: Touch[] }>();
  const add = (address: string, name: string, touch: Touch) => {
    if (!address || isOwner(address)) return;
    const person = people.get(address) ?? { name: '', touches: [] };
    // The name they sign their own mail with beats the one the owner typed.
    if (name && (!person.name || !touch.sent)) person.name = name;
    person.touches.push(touch);
    people.set(address, person);
  };

  for (const m of mail) {
    if (m.automated) continue;
    const touch: Touch = { at: m.at, sent: m.sent, threadId: m.threadId, subject: m.subject };
    if (m.sent) {
      const others = m.to.filter((a) => !isOwner(a.address));
      if (others.length > GROUP_SEND) continue;
      for (const a of others) add(a.address, a.name, touch);
    } else {
      const who = m.replyTo ?? m.from;
      add(who.address, who.name, touch);
    }
  }

  const found: SweepPerson[] = [];
  for (const [email, { name, touches }] of people) {
    const sent = touches.filter((t) => t.sent);
    if (!sent.length) continue;
    const received = touches.filter((t) => !t.sent);
    const lastHeard = Math.max(0, ...received.map((t) => t.at));
    const repliedTo = sent.some((s) => received.some((r) => r.threadId === s.threadId && r.at < s.at));
    const openQuote = sent.filter((s) => QUOTE_SUBJECT.test(s.subject) && s.at > lastHeard).sort((a, b) => b.at - a.at)[0];
    const days = new Set(touches.map((t) => dayKey(t.at, opts.timeZone))).size;

    const kind: SweepKind | null = openQuote ? 'quote' : days >= REGULAR_DAYS ? 'regular' : repliedTo ? 'customer' : null;
    if (!kind) continue;
    const times = touches.map((t) => t.at);
    found.push({
      id: `gmail:${email}`,
      name: name || email,
      email,
      kind,
      firstAt: Math.min(...times),
      lastAt: Math.max(...times),
      days,
      ...(openQuote ? { quote: { subject: openQuote.subject, at: openQuote.at } } : {}),
    });
  }

  return found.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || b.lastAt - a.lastAt).slice(0, SWEEP_MAX_PEOPLE);
}

export const sweepSince = (now: number) => now - SWEEP_DAYS * DAY_MS;

const sameEmail = (c: Customer, email: string) => c.email?.toLowerCase() === email;

/** A found person as a desk customer, still waiting on the owner's swipe. */
export function toCustomer(p: SweepPerson): Customer {
  return {
    id: p.id,
    name: p.name,
    email: p.email,
    sources: ['gmail'],
    ...(p.quote ? { note: `“${p.quote.subject}”` } : {}),
    kept: null,
    mailSeen: { kind: p.kind, days: p.days, lastAt: new Date(p.lastAt).toISOString(), ...(p.quote ? { quoteSubject: p.quote.subject } : {}) },
  };
}

/** Who still needs a swipe: anyone already kept on the desk is skipped. */
export const notYetKept = (customers: Customer[], people: SweepPerson[]) =>
  people.filter((p) => !customers.some((c) => c.kept === true && sameEmail(c, p.email)));

/** The kept people go on the desk; someone already there (same email) gets Gmail added rather than a twin. */
export function keepPeople(customers: Customer[], kept: SweepPerson[]): Customer[] {
  const out = [...customers];
  for (const p of kept) {
    const fresh = { ...toCustomer(p), kept: true };
    const at = out.findIndex((c) => sameEmail(c, p.email));
    if (at === -1) out.push(fresh);
    else out[at] = { ...out[at], sources: [...new Set([...out[at].sources, 'gmail' as const])], kept: true, mailSeen: fresh.mailSeen, note: out[at].note ?? fresh.note };
  }
  return out;
}

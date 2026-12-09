// Small plain-words helpers for the sweep screens.
import { accountInfo } from '@/lib/portal/catalog';
import { money } from '@/lib/portal/pricing';
import type { AccountId, Customer } from '@/lib/portal/types';

export const listWords = (words: string[]) =>
  words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

export const appNames = (ids: AccountId[]) => listWords(ids.map((id) => accountInfo(id).label));

/** Whose sign-in page the owner lands on when connecting. */
export function signInOwner(id: AccountId) {
  if (id === 'gmail' || id === 'google-calendar' || id === 'google-business') return 'Google';
  if (id === 'outlook') return 'Microsoft';
  return accountInfo(id).label;
}

export const initials = (name: string) => name.split(' ').map((w) => w[0]).slice(0, 2).join('');

const daysSince = (iso: string) => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 86_400_000));

export function agoWords(iso?: string) {
  if (!iso) return 'Not sure';
  const d = daysSince(iso);
  if (d < 7) return d <= 1 ? 'Yesterday' : `${d} days ago`;
  if (d < 60) return `${Math.round(d / 7)} weeks ago`;
  return `${Math.round(d / 30)} months ago`;
}

export function everyWords(days: number) {
  if (days >= 56 && days % 30 <= 5) return `every ${Math.round(days / 30)} months`;
  if (days >= 28 && days <= 31) return 'every month';
  return `every ${Math.round(days / 7)} weeks`;
}

export type TagTone = 'good' | 'warm' | 'owed' | 'quiet';

/** The one tag that matters most about this person, in a few words. */
export function customerTag(c: Omit<Customer, 'kept'>): { text: string; tone: TagTone } {
  const note = c.note ?? '';
  const owes = note.match(/Owes \$(\d+)/i);
  if (owes) return { text: `Owes ${money(Number(owes[1]))}`, tone: 'owed' };
  if (/unpaid/i.test(note)) return { text: `Owes ${money(c.avgTicket ?? 0)}`, tone: 'owed' };
  if (/quote/i.test(note)) return { text: 'Quote, no reply yet', tone: 'warm' };
  if (c.everyDays && c.lastJob && Date.now() - Date.parse(c.lastJob) > c.everyDays * 1.5 * 86_400_000) {
    return { text: `Overdue, usually ${everyWords(c.everyDays)}`, tone: 'warm' };
  }
  if (c.everyDays) return { text: `Regular, ${everyWords(c.everyDays)}`, tone: 'good' };
  const stars = note.match(/(\d)-star/);
  if (stars) return { text: `${stars[1]}-star review`, tone: Number(stars[1]) >= 4 ? 'good' : 'warm' };
  return { text: 'Booked once', tone: 'quiet' };
}

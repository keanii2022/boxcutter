// Small plain-words helpers for the sweep screens.
import { accountInfo } from '@/lib/portal/catalog';
import { money } from '@/lib/portal/pricing';
import type { AccountId, Customer } from '@/lib/portal/types';
import { tr } from '@/lib/portal/lang';

/** `and` is the joining word; pass it to build a line in a set language (stored text), else it follows the current one. */
export const listWords = (words: string[], and = tr('and', 'y')) =>
  words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} ${and} ${words[words.length - 1]}`;

export const appNames = (ids: AccountId[], and?: string) => listWords(ids.map((id) => accountInfo(id).label), and);

/** Whose sign-in page the owner lands on when connecting. */
export function signInOwner(id: AccountId) {
  if (id === 'gmail' || id === 'google-calendar' || id === 'google-business') return 'Google';
  if (id === 'outlook') return 'Microsoft';
  return accountInfo(id).label;
}

export const initials = (name: string) => name.split(' ').map((w) => w[0]).slice(0, 2).join('');

const daysSince = (iso: string) => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 86_400_000));

export function agoWords(iso?: string) {
  if (!iso) return tr('Not sure', 'No sé');
  const d = daysSince(iso);
  if (d < 7) return d <= 1 ? tr('Yesterday', 'Ayer') : tr(`${d} days ago`, `Hace ${d} días`);
  if (d < 60) return tr(`${Math.round(d / 7)} weeks ago`, `Hace ${Math.round(d / 7)} semanas`);
  return tr(`${Math.round(d / 30)} months ago`, `Hace ${Math.round(d / 30)} meses`);
}

export function everyWords(days: number) {
  if (days >= 56 && days % 30 <= 5) return tr(`every ${Math.round(days / 30)} months`, `cada ${Math.round(days / 30)} meses`);
  if (days >= 28 && days <= 31) return tr('every month', 'cada mes');
  return tr(`every ${Math.round(days / 7)} weeks`, `cada ${Math.round(days / 7)} semanas`);
}

export type TagTone = 'good' | 'warm' | 'owed' | 'quiet';

/** The one tag that matters most about this person, in a few words. */
export function customerTag(c: Omit<Customer, 'kept'>): { text: string; tone: TagTone } {
  if (c.mailSeen?.kind === 'quote') return { text: tr('Quote, no reply yet', 'Cotización sin respuesta'), tone: 'warm' };
  if (c.mailSeen?.kind === 'regular') return { text: tr(`Emailed on ${c.mailSeen.days} days`, `Correos en ${c.mailSeen.days} días`), tone: 'good' };
  if (c.mailSeen) return { text: tr('You wrote back', 'Le respondiste'), tone: 'quiet' };
  const note = c.note ?? '';
  // Notes come in either language (the demo pool is built in the current one).
  const owes = note.match(/(?:Owes|Debe) \$(\d+)/i);
  const owesLine = (n: number) => tr(`Owes ${money(n)}`, `Debe ${money(n)}`);
  if (owes) return { text: owesLine(Number(owes[1])), tone: 'owed' };
  if (/unpaid|sin pagar/i.test(note)) return { text: owesLine(c.avgTicket ?? 0), tone: 'owed' };
  if (/quote|cotización/i.test(note)) return { text: tr('Quote, no reply yet', 'Cotización sin respuesta'), tone: 'warm' };
  if (c.everyDays && c.lastJob && Date.now() - Date.parse(c.lastJob) > c.everyDays * 1.5 * 86_400_000) {
    return { text: tr(`Overdue, usually ${everyWords(c.everyDays)}`, `Atrasado, suele ser ${everyWords(c.everyDays)}`), tone: 'warm' };
  }
  if (c.everyDays) return { text: tr(`Regular, ${everyWords(c.everyDays)}`, `Fijo, ${everyWords(c.everyDays)}`), tone: 'good' };
  const stars = note.match(/(\d)-star|(\d) estrellas/);
  const n = stars && (stars[1] ?? stars[2]);
  if (n) return { text: tr(`${n}-star review`, `Reseña de ${n} estrellas`), tone: Number(n) >= 4 ? 'good' : 'warm' };
  return { text: tr('Booked once', 'Reservó una vez'), tone: 'quiet' };
}

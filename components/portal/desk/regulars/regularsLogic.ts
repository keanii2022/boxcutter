// Who's due, who's coming up, who went quiet: all worked out from the sweep's kept customers.
import type { Customer, Draft, PortalState } from '@/lib/portal/types';
import { localeOf, tr } from '@/lib/portal/lang';

const DAY = 86_400_000;
/** Within this many days of their usual gap counts as due. */
const DUE_WINDOW = 5;
/** One-time customers only show up here once they've been away this long. */
const QUIET_DAYS = 90;
const OPEN_WEEKDAYS = [2, 4, 6];

export type Group = 'due' | 'soon' | 'quiet';

export interface Rhythm {
  customer: Customer;
  group: Group;
  daysSince: number;
  /** Days until their usual gap is up; negative once late. Only for customers with a rhythm. */
  daysLeft?: number;
  /** 0 at their last job, 1 when due; capped at 1 for drawing. */
  progress: number;
  overdue: boolean;
  textedAt?: string;
}

/** Texts sent from this tool are kept as approved drafts so they show in history and survive a reload. */
export const textIdPrefix = (customer: Customer) => `reg-${customer.id}-`;

function textedSince(customer: Customer, drafts: Draft[], since: number) {
  return drafts.find((d) => d.id.startsWith(textIdPrefix(customer)) && d.status === 'approved' && Date.parse(d.createdAt) > since)?.createdAt;
}

export function rhythmOf(customer: Customer, drafts: Draft[], now = Date.now()): Rhythm | null {
  if (!customer.lastJob) return null;
  const last = Date.parse(customer.lastJob);
  const daysSince = Math.floor((now - last) / DAY);
  const textedAt = textedSince(customer, drafts, last);
  if (!customer.everyDays) {
    return daysSince > QUIET_DAYS ? { customer, group: 'quiet', daysSince, progress: 1, overdue: false, textedAt } : null;
  }
  const ratio = daysSince / customer.everyDays;
  const daysLeft = customer.everyDays - daysSince;
  const group: Group = ratio > 2 ? 'quiet' : daysLeft <= DUE_WINDOW ? 'due' : 'soon';
  return { customer, group, daysSince, daysLeft, progress: Math.min(ratio, 1), overdue: group === 'due' && daysLeft < 0, textedAt };
}

export function rhythms(state: PortalState) {
  const all = state.desk.customers
    .filter((c) => c.kept === true)
    .map((c) => rhythmOf(c, state.drafts))
    .filter((r): r is Rhythm => r !== null);
  const byLeft = (a: Rhythm, b: Rhythm) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0);
  return {
    due: all.filter((r) => r.group === 'due').sort(byLeft),
    soon: all.filter((r) => r.group === 'soon').sort(byLeft),
    quiet: all.filter((r) => r.group === 'quiet').sort((a, b) => a.daysSince - b.daysSince),
  };
}

/** Money from regulars whose usual gap is up within 30 days and who haven't been texted yet. */
export function waitingThisMonth(list: Rhythm[]) {
  return list
    .filter((r) => !r.textedAt && r.group !== 'quiet' && r.daysLeft !== undefined && r.daysLeft <= 30)
    .reduce((sum, r) => sum + (r.customer.avgTicket ?? 0), 0);
}

/** Green right after a job, warming to orange as they come due. */
export function ringColor(r: Rhythm) {
  if (r.textedAt) return 'var(--p-green)';
  if (r.group === 'quiet') return 'var(--p-text-3)';
  const t = Math.min(Math.max((r.progress - 0.5) / 0.45, 0), 1);
  const hue = 150 - t * 121;
  const sat = 65 + t * 35;
  const light = 57 + t * 5;
  return `hsl(${hue.toFixed(0)} ${sat.toFixed(0)}% ${light.toFixed(0)}%)`;
}

export function statusLine(r: Rhythm) {
  if (r.textedAt) return tr('Texted', 'Mensaje enviado');
  if (r.group === 'quiet') {
    return r.daysSince >= 60
      ? tr(`Seen ${Math.round(r.daysSince / 30)} months ago`, `Visto hace ${Math.round(r.daysSince / 30)} meses`)
      : tr(`Seen ${r.daysSince} days ago`, `Visto hace ${r.daysSince} días`);
  }
  const left = r.daysLeft ?? 0;
  if (left < 0) return tr(`${-left} day${left === -1 ? '' : 's'} late`, `${-left} ${left === -1 ? 'día' : 'días'} de retraso`);
  if (left === 0) return tr('Due today', 'Le toca hoy');
  return tr(`Due in ${left} day${left === 1 ? '' : 's'}`, `Le toca en ${left} ${left === 1 ? 'día' : 'días'}`);
}

export const firstName = (name: string) => name.split(' ')[0];
export const initials = (name: string) => name.split(' ').map((p) => p[0]).slice(0, 2).join('');

/** "Biscuit, golden doodle." gives "Biscuit". */
export function petName(note?: string) {
  return note?.match(/^([A-Z][a-z]+),/)?.[1];
}

/** The next two open days, skipping tomorrow so the owner has room to plan. */
function openDays(now = new Date()) {
  const days: string[] = [];
  for (let i = 2; days.length < 2 && i < 10; i++) {
    const d = new Date(now.getTime() + i * DAY);
    if (OPEN_WEEKDAYS.includes(d.getDay())) days.push(d.toLocaleDateString(localeOf(), { weekday: 'long' }));
  }
  return days;
}

export function rebookText(customer: Customer, job: string) {
  const pet = petName(customer.note);
  const [a, b] = openDays();
  const mornings = /morning|mañana/i.test(customer.note ?? '');
  const name = firstName(customer.name);
  return tr(
    `Hi ${name}, ${pet ? `${pet}’s about due for a ${job}.` : `you’re about due for your next ${job}.`} I have ${a} or ${b}${mornings ? ' morning' : ''} open, want one?`,
    `Hola ${name}, ${pet ? `a ${pet} ya le toca su ${job}.` : `ya casi es hora de tu siguiente ${job}.`} Tengo libre el ${a} o el ${b}${mornings ? ' en la mañana' : ''}, ¿te aparto uno?`,
  );
}

export function winBackText(customer: Customer, sender: string, business: string) {
  const pet = petName(customer.note);
  const sorry = /late|review|tarde|reseña/i.test(customer.note ?? '');
  const name = firstName(customer.name);
  return tr(
    `Hi ${name}, it’s ${sender} from ${business}. It’s been a while${pet ? ` since I’ve seen ${pet}` : ''}.${sorry ? ' I’d love a chance to do better than last time.' : ''} Want me to hold a spot for you this month?`,
    `Hola ${name}, soy ${sender} de ${business}. Hace tiempo que no ${pet ? `veo a ${pet}` : 'nos vemos'}.${sorry ? ' Me encantaría la oportunidad de hacerlo mejor que la última vez.' : ''} ¿Te aparto un lugar este mes?`,
  );
}

export const preparedText = (r: Rhythm, sender: string, business: string, job: string) =>
  r.group === 'quiet' ? winBackText(r.customer, sender, business) : rebookText(r.customer, job);

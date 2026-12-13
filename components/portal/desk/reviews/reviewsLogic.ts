// The reviews tool's math and words: rating, who to ask, and the texts Jack prepares.
import type { PortalState, Review } from '@/lib/portal/types';
import { sweepPool } from '@/lib/portal/desk/sweep';
import { tr } from '@/lib/portal/lang';
import { shortBusiness, wordsFor } from '@/lib/portal/trades';
import { firstName, petName } from '../regulars/regularsLogic';

const DAY = 86_400_000;
/** Customers seen within this many days are fresh enough to ask. */
const ASK_WITHIN_DAYS = 30;
/** Placeholder until the real review link comes from the connected listing. */
const reviewLink = (business = 'Bright Paws') => `${shortBusiness(business).toLowerCase().replace(/[^a-z0-9]/g, '')}.example/review`;

export const SOURCE_LABEL: Record<Review['source'], string> = { 'google-business': 'Google', yelp: 'Yelp', facebook: 'Facebook' };

const daysSince = (iso: string) => Math.floor((Date.now() - Date.parse(iso)) / DAY);
const agoWord = (days: number) =>
  days <= 0 ? tr('today', 'hoy') : days === 1 ? tr('yesterday', 'ayer') : tr(`${days} days ago`, `hace ${days} días`);

/** "Jules Martin" becomes "Jules M.", the way review sites show names. */
export function shortName(full: string) {
  const [first, last] = full.split(' ');
  return last ? `${first} ${last[0]}.` : first;
}

export function averageRating(reviews: Review[]) {
  return reviews.length ? reviews.reduce((sum, r) => sum + r.stars, 0) / reviews.length : 0;
}

export const newThisMonth = (reviews: Review[]) => reviews.filter((r) => daysSince(r.at) <= 30).length;

export function askText(link: string, name: string, note?: string) {
  const pet = petName(note);
  return tr(
    `Hi ${firstName(name)}, thanks for having me out${pet ? ` for ${pet}` : ''}! If you have a minute, a quick review helps my small business a lot: ${link}`,
    `¡Hola ${firstName(name)}, gracias por recibirme${pet ? ` con ${pet}` : ''}! Si tienes un minuto, una reseña rápida ayuda mucho a mi pequeño negocio: ${link}`,
  );
}

export interface AskItem {
  key: string;
  name: string;
  line: string;
  text: string;
  /** Set when the ask is already in state (Jack lined it up); otherwise it comes from a kept customer. */
  askId?: string;
}

/** Happy recent customers who haven't been asked or reviewed yet, newest job first, then the asks Jack already lined up. */
export function askQueue(state: PortalState): AskItem[] {
  const link = reviewLink(state.user?.business || undefined);
  const doneLine = wordsFor(state.user).doneLine;
  const asked = new Set(state.desk.reviewAsks.map((a) => a.customerName));
  const reviewed = new Set(state.desk.reviews.map((r) => r.author));
  // Repeat customers stand in for "happy" until there's a real signal (tips, replies) to go on.
  const fresh = state.desk.customers
    .filter((c) => c.kept === true && c.everyDays && c.lastJob && daysSince(c.lastJob) <= ASK_WITHIN_DAYS)
    .filter((c) => !asked.has(c.name) && !reviewed.has(shortName(c.name)))
    .sort((a, b) => Date.parse(b.lastJob!) - Date.parse(a.lastJob!))
    .map((c) => ({ key: c.id, name: c.name, line: `${doneLine} ${agoWord(daysSince(c.lastJob!))}`, text: askText(link, c.name, c.note) }));
  const lined = state.desk.reviewAsks
    .filter((a) => a.status === 'waiting')
    .map((a) => ({ key: a.id, askId: a.id, name: a.customerName, line: tr(`Written ${agoWord(daysSince(a.at))}, not sent yet`, `Escrito ${agoWord(daysSince(a.at))}, sin enviar`), text: askText(link, a.customerName) }));
  return [...fresh, ...lined];
}

/** The full customer behind a review, if the sweep found them. */
export function customerFor(review: Review) {
  return sweepPool().find((c) => shortName(c.name) === review.author);
}

export function directText(review: Review, sender: string, business: string) {
  const first = review.author.split(' ')[0];
  const late = /late|tarde/i.test(review.text);
  return tr(
    `Hi ${first}, it’s ${sender} from ${business}. I saw your review and I’m sorry ${late ? 'about running late' : 'we let you down'}. I’d love a chance to make it right. Want me to hold a spot for you, right on time?`,
    `Hola ${first}, soy ${sender} de ${business}. Vi tu reseña y siento ${late ? 'haber llegado tarde' : 'haberte quedado mal'}. Me encantaría la oportunidad de compensarte. ¿Te aparto un lugar, esta vez puntual?`,
  );
}

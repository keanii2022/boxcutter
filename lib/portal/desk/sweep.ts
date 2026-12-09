// What the inbox sweep "finds" in the demo. Invented people for the invented demo business
// (Bright Paws Mobile Grooming); public repo, nothing real.
import type { AccountId, Customer, SweepRange, Trade } from '../types';

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

/** What Jack reads from each app during the sweep. Read-only: he can't send or change anything. */
export const SWEEP_READS: Partial<Record<AccountId, string[]>> = {
  gmail: ['Clients and their emails', 'Quotes you sent', 'Complaints and thank-yous'],
  outlook: ['Clients and their emails', 'Quotes you sent'],
  'google-calendar': ['Past appointments', 'Who books on a schedule'],
  quickbooks: ['Customers', 'Invoices and who still owes', 'Past quotes'],
  square: ['Who paid and how much', 'Past bookings'],
  stripe: ['Who paid and how much'],
  'google-business': ['Your reviews', 'Questions people asked'],
  instagram: ['Messages and comments', 'Who follows and books'],
  facebook: ['Messages and reviews'],
  yelp: ['Your reviews'],
  spreadsheet: ['Client lists you keep'],
};

/** The sources a demo sweep offers, in order. */
export const SWEEP_SOURCES: AccountId[] = ['gmail', 'google-calendar', 'quickbooks', 'square', 'google-business', 'instagram'];

export const SWEEP_POOL: Omit<Customer, 'kept'>[] = [
  { id: 'cu1', name: 'Maria Lopez', email: 'maria.l@example.com', phone: '(415) 555-0142', address: 'Hayes St', sources: ['gmail', 'google-calendar', 'square'], lastJob: daysAgo(44), everyDays: 42, avgTicket: 95, totalSpent: 1140, note: 'Biscuit, golden doodle. Prefers mornings.' },
  { id: 'cu2', name: 'Dev Patel', email: 'devp@example.com', phone: '(415) 555-0177', address: 'Fell St', sources: ['gmail', 'google-business', 'square'], lastJob: daysAgo(30), everyDays: 30, avgTicket: 80, totalSpent: 960, note: 'Pepper, schnauzer. Left a 5-star review.' },
  { id: 'cu3', name: 'Lena Brooks', email: 'lena.b@example.com', phone: '(415) 555-0119', address: 'Oak St', sources: ['google-calendar', 'square'], lastJob: daysAgo(12), everyDays: 28, avgTicket: 85, totalSpent: 680, note: 'Mochi, shih tzu. Gate code in her notes.' },
  { id: 'cu4', name: 'Tom Okafor', email: 'tom.o@example.com', phone: '(415) 555-0163', address: 'Page St', sources: ['gmail', 'quickbooks'], lastJob: daysAgo(70), everyDays: 56, avgTicket: 120, totalSpent: 720, note: 'Two huskies. Owes $120 from last visit.' },
  { id: 'cu5', name: 'Grace Kim', email: 'gracek@example.com', phone: '(415) 555-0108', address: 'Divisadero St', sources: ['instagram', 'square'], lastJob: daysAgo(35), everyDays: 35, avgTicket: 75, totalSpent: 450, note: 'Found you on Instagram.' },
  { id: 'cu6', name: 'Rosa Alvarez', email: 'rosa.a@example.com', phone: '(415) 555-0131', address: 'Grove St', sources: ['gmail', 'google-calendar', 'quickbooks'], lastJob: daysAgo(95), everyDays: 45, avgTicket: 90, totalSpent: 810, note: 'Hasn’t booked in 3 months. Usually every 6 weeks.' },
  { id: 'cu7', name: 'Sam Whitaker', email: 'samw@example.com', phone: '(415) 555-0186', address: 'Baker St', sources: ['gmail'], lastJob: daysAgo(20), avgTicket: 110, totalSpent: 110, note: 'Asked for a quote on two dogs. Never heard back.' },
  { id: 'cu8', name: 'Priya Nair', email: 'priya.n@example.com', phone: '(415) 555-0124', address: 'Laguna St', sources: ['google-calendar', 'square', 'google-business'], lastJob: daysAgo(26), everyDays: 28, avgTicket: 85, totalSpent: 1020, note: 'Luna, poodle mix. Always tips.' },
  { id: 'cu9', name: 'Ben Carter', email: 'benc@example.com', phone: '(415) 555-0150', address: 'Masonic Ave', sources: ['quickbooks', 'gmail'], lastJob: daysAgo(18), avgTicket: 140, totalSpent: 140, note: 'Invoice #1032 unpaid, 18 days.' },
  { id: 'cu10', name: 'Hana Sato', email: 'hana.s@example.com', phone: '(415) 555-0193', address: 'Steiner St', sources: ['instagram', 'gmail'], lastJob: daysAgo(60), everyDays: 60, avgTicket: 70, totalSpent: 280, note: 'Cat grooming too, asked twice.' },
  { id: 'cu11', name: 'Owen Reyes', email: 'owen.r@example.com', phone: '(415) 555-0115', address: 'Ashbury St', sources: ['square', 'google-calendar'], lastJob: daysAgo(40), everyDays: 42, avgTicket: 90, totalSpent: 630 },
  { id: 'cu12', name: 'Jules Martin', email: 'jules.m@example.com', phone: '(415) 555-0172', address: 'Scott St', sources: ['gmail', 'google-business'], lastJob: daysAgo(150), avgTicket: 85, totalSpent: 85, note: 'Left a 3-star review about running late.' },
];

export const SWEEP_FOUND = { clients: 142, regulars: 9, quotes: 6, unpaid: 4, reviews: 23 };

/** The four stops on the "how far back" timeline, nearest first. */
export const SWEEP_RANGES: { id: SweepRange; label: string; years: number }[] = [
  { id: '6m', label: '6 months', years: 0.5 },
  { id: '1y', label: '1 year', years: 1 },
  { id: '2y', label: '2 years', years: 2 },
  { id: 'all', label: 'Everything', years: 4.5 },
];

/** Rough yearly volume per kind of thing, for the live estimate while the owner drags. */
export const SWEEP_VOLUME = [
  { word: 'emails', perYear: 4200, from: ['gmail', 'outlook'] },
  { word: 'appointments', perYear: 310, from: ['google-calendar', 'square'] },
  { word: 'invoices', perYear: 180, from: ['quickbooks', 'stripe'] },
  { word: 'messages', perYear: 640, from: ['instagram', 'facebook'] },
  { word: 'reviews', perYear: 14, from: ['google-business', 'yelp'] },
  { word: 'client rows', perYear: 90, from: ['spreadsheet'] },
] as const satisfies readonly { word: string; perYear: number; from: readonly AccountId[] }[];

/** Which apps feed each number, and how much each one adds. Gmail alone still finds a bit of everything. */
const FEEDS: Record<keyof typeof SWEEP_FOUND, Partial<Record<AccountId, number>>> = {
  clients: { gmail: 3, outlook: 3, square: 3, quickbooks: 2, 'google-calendar': 2, instagram: 1, facebook: 1, stripe: 1, spreadsheet: 2 },
  regulars: { 'google-calendar': 3, square: 3, gmail: 1, outlook: 1, quickbooks: 1 },
  quotes: { gmail: 3, outlook: 3, quickbooks: 2 },
  unpaid: { quickbooks: 3, square: 2, stripe: 2, gmail: 1, outlook: 1 },
  reviews: { 'google-business': 3, yelp: 2, facebook: 1, gmail: 1 },
};
const RANGE_SCALE: Record<SweepRange, number> = { '6m': 0.62, '1y': 1, '2y': 1.45, all: 1.9 };

/** What a sweep of these apps over this range finds. With the six demo apps over a year it's exactly SWEEP_FOUND. */
export function sweepFinds(sources: AccountId[], range: SweepRange) {
  const out = { ...SWEEP_FOUND };
  for (const key of Object.keys(FEEDS) as (keyof typeof SWEEP_FOUND)[]) {
    const weights = FEEDS[key];
    const full = SWEEP_SOURCES.reduce((n, id) => n + (weights[id] ?? 0), 0);
    const got = sources.reduce((n, id) => n + (weights[id] ?? 0), 0);
    // Regulars and money owed are recent by nature, so reading further back adds less.
    const scale = key === 'regulars' || key === 'unpaid' ? Math.sqrt(RANGE_SCALE[range]) : RANGE_SCALE[range];
    out[key] = got === 0 ? 0 : Math.max(1, Math.round(SWEEP_FOUND[key] * Math.min(1.25, got / full) * scale));
  }
  return out;
}

/** The pool's notes are groomer notes (pets by name); other trades get their own for the same people. */
const POOL_NOTES: Record<Exclude<Trade, 'groomer'>, Record<string, string>> = {
  cleaner: {
    cu1: 'Three bedrooms every two weeks. Prefers mornings.',
    cu2: 'Deep clean every month. Left a 5-star review.',
    cu3: 'Key under the planter. Gate code in her notes.',
    cu4: 'Move-out clean. Owes $120 from last visit.',
    cu7: 'Asked for a quote on two units. Never heard back.',
    cu8: 'Every four weeks, has a cat. Always tips.',
    cu10: 'Asked about windows too, twice.',
  },
  landscaper: {
    cu1: 'Front and back lawn, every six weeks. Prefers mornings.',
    cu2: 'Monthly hedge trim. Left a 5-star review.',
    cu3: 'Side gate sticks. Gate code in her notes.',
    cu4: 'Big yard cleanup. Owes $120 from last visit.',
    cu7: 'Asked for a quote on two yards. Never heard back.',
    cu8: 'Roses out front, careful with them. Always tips.',
    cu10: 'Asked about a drip system too, twice.',
  },
  handyman: {
    cu1: 'Odd jobs every few weeks. Prefers mornings.',
    cu2: 'Fixed the deck rail. Left a 5-star review.',
    cu3: 'Rental unit. Gate code in her notes.',
    cu4: 'Bathroom fan swap. Owes $120 from last visit.',
    cu7: 'Asked for a quote on two doors. Never heard back.',
    cu8: 'Keeps a running list for each visit. Always tips.',
    cu10: 'Asked about mounting a TV too, twice.',
  },
};

export function poolFor(trade: Trade): Omit<Customer, 'kept'>[] {
  if (trade === 'groomer') return SWEEP_POOL;
  const notes = POOL_NOTES[trade];
  return SWEEP_POOL.map((p) => (notes[p.id] ? { ...p, note: notes[p.id] } : p));
}

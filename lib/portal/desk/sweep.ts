// What the inbox sweep "finds" in the demo. Invented people for the invented demo business
// (Bright Paws Mobile Grooming); public repo, nothing real.
import type { AccountId, Customer, SweepRange, Trade } from '../types';
import { tr } from '../lang';

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

/** What Jack reads from each app during the sweep. Read-only: he can't send or change anything. */
export const SWEEP_READ_FROM: AccountId[] = ['gmail', 'outlook', 'google-calendar', 'quickbooks', 'square', 'stripe', 'google-business', 'instagram', 'facebook', 'yelp', 'spreadsheet'];

export function sweepReads(id: AccountId): string[] {
  const clients = tr('Clients and their emails', 'Clientes y sus correos');
  const quotes = tr('Quotes you sent', 'Cotizaciones que enviaste');
  const paid = tr('Who paid and how much', 'Quién pagó y cuánto');
  const reviews = tr('Your reviews', 'Tus reseñas');
  const reads: Partial<Record<AccountId, string[]>> = {
    gmail: [clients, quotes, tr('Complaints and thank-yous', 'Quejas y agradecimientos')],
    outlook: [clients, quotes],
    'google-calendar': [tr('Past appointments', 'Citas pasadas'), tr('Who books on a schedule', 'Quién reserva con regularidad')],
    quickbooks: [tr('Customers', 'Clientes'), tr('Invoices and who still owes', 'Facturas y quién todavía debe'), tr('Past quotes', 'Cotizaciones pasadas')],
    square: [paid, tr('Past bookings', 'Reservas pasadas')],
    stripe: [paid],
    'google-business': [reviews, tr('Questions people asked', 'Preguntas que te hicieron')],
    instagram: [tr('Messages and comments', 'Mensajes y comentarios'), tr('Who follows and books', 'Quién te sigue y reserva')],
    facebook: [tr('Messages and reviews', 'Mensajes y reseñas')],
    yelp: [reviews],
    spreadsheet: [tr('Client lists you keep', 'Tus listas de clientes')],
  };
  return reads[id] ?? [];
}

/** The sources a demo sweep offers, in order. */
export const SWEEP_SOURCES: AccountId[] = ['gmail', 'google-calendar', 'quickbooks', 'square', 'google-business', 'instagram'];

export const sweepPool = (): Omit<Customer, 'kept'>[] => [
  { id: 'cu1', name: 'Maria Lopez', email: 'maria.l@example.com', phone: '(415) 555-0142', address: 'Hayes St', sources: ['gmail', 'google-calendar', 'square'], lastJob: daysAgo(44), everyDays: 42, avgTicket: 95, totalSpent: 1140, note: tr('Biscuit, golden doodle. Prefers mornings.', 'Biscuit, golden doodle. Prefiere las mañanas.') },
  { id: 'cu2', name: 'Dev Patel', email: 'devp@example.com', phone: '(415) 555-0177', address: 'Fell St', sources: ['gmail', 'google-business', 'square'], lastJob: daysAgo(30), everyDays: 30, avgTicket: 80, totalSpent: 960, note: tr('Pepper, schnauzer. Left a 5-star review.', 'Pepper, schnauzer. Dejó una reseña de 5 estrellas.') },
  { id: 'cu3', name: 'Lena Brooks', email: 'lena.b@example.com', phone: '(415) 555-0119', address: 'Oak St', sources: ['google-calendar', 'square'], lastJob: daysAgo(12), everyDays: 28, avgTicket: 85, totalSpent: 680, note: tr('Mochi, shih tzu. Gate code in her notes.', 'Mochi, shih tzu. El código del portón está en sus notas.') },
  { id: 'cu4', name: 'Tom Okafor', email: 'tom.o@example.com', phone: '(415) 555-0163', address: 'Page St', sources: ['gmail', 'quickbooks'], lastJob: daysAgo(70), everyDays: 56, avgTicket: 120, totalSpent: 720, note: tr('Two huskies. Owes $120 from last visit.', 'Dos huskies. Debe $120 de la última visita.') },
  { id: 'cu5', name: 'Grace Kim', email: 'gracek@example.com', phone: '(415) 555-0108', address: 'Divisadero St', sources: ['instagram', 'square'], lastJob: daysAgo(35), everyDays: 35, avgTicket: 75, totalSpent: 450, note: tr('Found you on Instagram.', 'Te encontró en Instagram.') },
  { id: 'cu6', name: 'Rosa Alvarez', email: 'rosa.a@example.com', phone: '(415) 555-0131', address: 'Grove St', sources: ['gmail', 'google-calendar', 'quickbooks'], lastJob: daysAgo(95), everyDays: 45, avgTicket: 90, totalSpent: 810, note: tr('Hasn’t booked in 3 months. Usually every 6 weeks.', 'No reserva hace 3 meses. Normalmente cada 6 semanas.') },
  { id: 'cu7', name: 'Sam Whitaker', email: 'samw@example.com', phone: '(415) 555-0186', address: 'Baker St', sources: ['gmail'], lastJob: daysAgo(20), avgTicket: 110, totalSpent: 110, note: tr('Asked for a quote on two dogs. Never heard back.', 'Pidió cotización para dos perros. Nunca le respondieron.') },
  { id: 'cu8', name: 'Priya Nair', email: 'priya.n@example.com', phone: '(415) 555-0124', address: 'Laguna St', sources: ['google-calendar', 'square', 'google-business'], lastJob: daysAgo(26), everyDays: 28, avgTicket: 85, totalSpent: 1020, note: tr('Luna, poodle mix. Always tips.', 'Luna, mezcla de poodle. Siempre deja propina.') },
  { id: 'cu9', name: 'Ben Carter', email: 'benc@example.com', phone: '(415) 555-0150', address: 'Masonic Ave', sources: ['quickbooks', 'gmail'], lastJob: daysAgo(18), avgTicket: 140, totalSpent: 140, note: tr('Invoice #1032 unpaid, 18 days.', 'Factura #1032 sin pagar, 18 días.') },
  { id: 'cu10', name: 'Hana Sato', email: 'hana.s@example.com', phone: '(415) 555-0193', address: 'Steiner St', sources: ['instagram', 'gmail'], lastJob: daysAgo(60), everyDays: 60, avgTicket: 70, totalSpent: 280, note: tr('Cat grooming too, asked twice.', 'Preguntó dos veces por arreglo de gatos.') },
  { id: 'cu11', name: 'Owen Reyes', email: 'owen.r@example.com', phone: '(415) 555-0115', address: 'Ashbury St', sources: ['square', 'google-calendar'], lastJob: daysAgo(40), everyDays: 42, avgTicket: 90, totalSpent: 630 },
  { id: 'cu12', name: 'Jules Martin', email: 'jules.m@example.com', phone: '(415) 555-0172', address: 'Scott St', sources: ['gmail', 'google-business'], lastJob: daysAgo(150), avgTicket: 85, totalSpent: 85, note: tr('Left a 3-star review about running late.', 'Dejó una reseña de 3 estrellas por llegar tarde.') },
];

export const SWEEP_FOUND = { clients: 142, regulars: 9, quotes: 6, unpaid: 4, reviews: 23 };

/** The four stops on the "how far back" timeline, nearest first. */
export const SWEEP_RANGES: { id: SweepRange; years: number }[] = [
  { id: '6m', years: 0.5 },
  { id: '1y', years: 1 },
  { id: '2y', years: 2 },
  { id: 'all', years: 4.5 },
];

export function rangeLabel(id: SweepRange): string {
  switch (id) {
    case '6m': return tr('6 months', '6 meses');
    case '1y': return tr('1 year', '1 año');
    case '2y': return tr('2 years', '2 años');
    case 'all': return tr('Everything', 'Todo');
  }
}

/** Rough yearly volume per kind of thing, for the live estimate while the owner drags. */
export const sweepVolume = () => [
  { word: tr('emails', 'correos'), perYear: 4200, from: ['gmail', 'outlook'] },
  { word: tr('appointments', 'citas'), perYear: 310, from: ['google-calendar', 'square'] },
  { word: tr('invoices', 'facturas'), perYear: 180, from: ['quickbooks', 'stripe'] },
  { word: tr('messages', 'mensajes'), perYear: 640, from: ['instagram', 'facebook'] },
  { word: tr('reviews', 'reseñas'), perYear: 14, from: ['google-business', 'yelp'] },
  { word: tr('client rows', 'filas de clientes'), perYear: 90, from: ['spreadsheet'] },
] satisfies { word: string; perYear: number; from: AccountId[] }[];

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
const poolNotes = (): Record<Exclude<Trade, 'groomer'>, Record<string, string>> => ({
  cleaner: {
    cu1: tr('Three bedrooms every two weeks. Prefers mornings.', 'Tres recámaras cada dos semanas. Prefiere las mañanas.'),
    cu2: tr('Deep clean every month. Left a 5-star review.', 'Limpieza profunda cada mes. Dejó una reseña de 5 estrellas.'),
    cu3: tr('Key under the planter. Gate code in her notes.', 'Llave bajo la maceta. El código del portón está en sus notas.'),
    cu4: tr('Move-out clean. Owes $120 from last visit.', 'Limpieza de mudanza. Debe $120 de la última visita.'),
    cu7: tr('Asked for a quote on two units. Never heard back.', 'Pidió cotización para dos unidades. Nunca le respondieron.'),
    cu8: tr('Every four weeks, has a cat. Always tips.', 'Cada cuatro semanas, tiene un gato. Siempre deja propina.'),
    cu10: tr('Asked about windows too, twice.', 'Preguntó dos veces por las ventanas también.'),
  },
  landscaper: {
    cu1: tr('Front and back lawn, every six weeks. Prefers mornings.', 'Jardín de enfrente y de atrás, cada seis semanas. Prefiere las mañanas.'),
    cu2: tr('Monthly hedge trim. Left a 5-star review.', 'Poda de setos cada mes. Dejó una reseña de 5 estrellas.'),
    cu3: tr('Side gate sticks. Gate code in her notes.', 'El portón de al lado se atora. El código está en sus notas.'),
    cu4: tr('Big yard cleanup. Owes $120 from last visit.', 'Limpieza grande de jardín. Debe $120 de la última visita.'),
    cu7: tr('Asked for a quote on two yards. Never heard back.', 'Pidió cotización para dos jardines. Nunca le respondieron.'),
    cu8: tr('Roses out front, careful with them. Always tips.', 'Rosas al frente, cuidado con ellas. Siempre deja propina.'),
    cu10: tr('Asked about a drip system too, twice.', 'Preguntó dos veces por un sistema de riego.'),
  },
  handyman: {
    cu1: tr('Odd jobs every few weeks. Prefers mornings.', 'Arreglos varios cada pocas semanas. Prefiere las mañanas.'),
    cu2: tr('Fixed the deck rail. Left a 5-star review.', 'Le arreglaste el barandal del deck. Dejó una reseña de 5 estrellas.'),
    cu3: tr('Rental unit. Gate code in her notes.', 'Unidad de renta. El código del portón está en sus notas.'),
    cu4: tr('Bathroom fan swap. Owes $120 from last visit.', 'Cambio de extractor del baño. Debe $120 de la última visita.'),
    cu7: tr('Asked for a quote on two doors. Never heard back.', 'Pidió cotización para dos puertas. Nunca le respondieron.'),
    cu8: tr('Keeps a running list for each visit. Always tips.', 'Tiene una lista para cada visita. Siempre deja propina.'),
    cu10: tr('Asked about mounting a TV too, twice.', 'Preguntó dos veces por montar una TV.'),
  },
});

export function poolFor(trade: Trade): Omit<Customer, 'kept'>[] {
  if (trade === 'groomer') return sweepPool();
  const notes = poolNotes()[trade];
  return sweepPool().map((p) => (notes[p.id] ? { ...p, note: notes[p.id] } : p));
}

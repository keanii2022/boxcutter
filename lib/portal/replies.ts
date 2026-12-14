// The free reply helper: tricky customer moments, the few details each one needs, and the message for each tone.
// Everything is filled in on the device from these templates. Pure on purpose: no store, no DOM, so it can be tested alone.
// Templates speak in the owner's words through `visit` (appointment, job, order...) and `person` (client, customer...).
// Public repo: every example name is invented.
import type { Person, Visit } from './kinds';
import { getLang, tr, type Lang } from './lang';
import { readNumber } from './tools/idea';

export type Tone = 'friendly' | 'firm' | 'short';
export type Channel = 'text' | 'email';
export type CategoryId = 'money' | 'schedule' | 'upset' | 'thanks' | 'no' | 'winback';
export type FieldId =
  | 'name' | 'amount' | 'payBy' | 'when' | 'late' | 'newTime' | 'opening' | 'offer'
  | 'price' | 'starting' | 'service' | 'what' | 'request' | 'friend' | 'item' | 'hours';

const TONE_IDS: Tone[] = ['friendly', 'firm', 'short'];

export const tones = (): { id: Tone; label: string }[] => [
  { id: 'friendly', label: tr('Friendly', 'Amable') },
  { id: 'firm', label: tr('Firm', 'Firme') },
  { id: 'short', label: tr('Short', 'Corto') },
];

/** Who's writing and the words their kind of work uses. */
export interface Context {
  visit: Visit;
  person: Person;
  /** Short business name, or '' if they haven't set one. */
  business: string;
  /** The owner's first name, or ''. */
  owner: string;
  /** Medical or mental-health work: public replies stay generic so they never confirm who was seen. */
  health?: boolean;
}

export type Details = Partial<Record<FieldId, string>>;

export interface Field {
  label: string;
  placeholder: string;
  chips?: string[];
  money?: boolean;
}

const FIELDS: Record<FieldId, Field> = {
  name: { label: 'Their first name', placeholder: 'Maya' },
  amount: { label: 'How much', placeholder: '120', money: true },
  payBy: { label: 'Pay by', placeholder: 'Friday', chips: ['tomorrow', 'Friday', 'the end of the week'] },
  when: { label: 'When', placeholder: 'Friday at 2', chips: ['today', 'tomorrow', 'Friday', 'next week'] },
  late: { label: 'How late', placeholder: '15 minutes', chips: ['10 minutes', '20 minutes', 'half an hour', 'an hour'] },
  newTime: { label: 'A new time you can offer', placeholder: 'Thursday at 3', chips: ['tomorrow', 'later this week', 'next week'] },
  opening: { label: 'Your next opening', placeholder: 'Tuesday at 10', chips: ['tomorrow', 'this week', 'next week', 'in two weeks'] },
  offer: { label: 'What you can offer', placeholder: 'Like 10%, $20, or free. Blank keeps your price', chips: ['10%', '15%', '$20 off', 'free'] },
  price: { label: 'New price', placeholder: '65', money: true },
  starting: { label: 'Starting', placeholder: 'March 1', chips: ['next week', 'next month', 'the first of the month'] },
  service: { label: 'What’s going up', placeholder: 'Blank means all your prices' },
  what: { label: 'What it was about', placeholder: 'the bathroom grout' },
  request: { label: 'What they asked for', placeholder: 'an extra room' },
  friend: { label: 'Who they sent your way', placeholder: 'Jordan' },
  item: { label: 'What the quote was for', placeholder: 'the fence repair' },
  hours: { label: 'Your hours', placeholder: '8am to 6pm', chips: ['8 to 5', '9 to 6', 'weekdays, 9 to 5'] },
};

const FIELDS_ES: Record<FieldId, Field> = {
  name: { label: 'Su nombre', placeholder: 'Maya' },
  amount: { label: 'Cuánto', placeholder: '120', money: true },
  payBy: { label: 'Pagar para', placeholder: 'el viernes', chips: ['mañana', 'el viernes', 'el fin de semana'] },
  when: { label: 'Cuándo', placeholder: 'el viernes a las 2', chips: ['hoy', 'mañana', 'el viernes', 'la próxima semana'] },
  late: { label: 'Qué tan tarde', placeholder: '15 minutos', chips: ['10 minutos', '20 minutos', 'media hora', 'una hora'] },
  newTime: { label: 'Un nuevo horario que puedas ofrecer', placeholder: 'el jueves a las 3', chips: ['mañana', 'más tarde esta semana', 'la próxima semana'] },
  opening: { label: 'Tu próximo espacio libre', placeholder: 'el martes a las 10', chips: ['mañana', 'esta semana', 'la próxima semana', 'en dos semanas'] },
  offer: { label: 'Lo que puedes ofrecer', placeholder: 'Como 10%, $20 o gratis. Vacío deja tu precio', chips: ['10%', '15%', '$20 menos', 'gratis'] },
  price: { label: 'Precio nuevo', placeholder: '65', money: true },
  starting: { label: 'A partir de', placeholder: 'el 1 de marzo', chips: ['la próxima semana', 'el próximo mes', 'el primero del mes'] },
  service: { label: 'Qué sube', placeholder: 'Vacío es para todos tus precios' },
  what: { label: 'De qué se trataba', placeholder: 'la lechada del baño' },
  request: { label: 'Lo que te pidieron', placeholder: 'un cuarto extra' },
  friend: { label: 'A quién te recomendó', placeholder: 'Jordan' },
  item: { label: 'De qué era la cotización', placeholder: 'la reparación de la cerca' },
  hours: { label: 'Tu horario', placeholder: '8am a 6pm', chips: ['8 a 5', '9 a 6', 'lunes a viernes, 9 a 5'] },
};

/** A detail's label, placeholder and chips in the current language. */
export const fieldOf = (id: FieldId): Field => (getLang() === 'es' ? FIELDS_ES : FIELDS)[id];

/** The words a template can use: details cleaned up (or '' when blank) plus the owner's wording. */
interface W {
  name: string;
  amount: string;
  payBy: string;
  when: string;
  late: string;
  newTime: string;
  opening: string;
  offer: string;
  price: string;
  starting: string;
  /** What the new price is for, like "deep cleaning". Blank means their price in general. */
  service: string;
  what: string;
  request: string;
  friend: string;
  item: string;
  hours: string;
  visit: Visit;
  /** "job", "jobs": fine as a count ("every job"), never as "your job", which reads like employment. */
  v: string;
  vs: string;
  /** What gets scheduled: "appointment", "an appointment". */
  appt: string;
  aAppt: string;
  /** Finishes "the balance for ___": "your appointment", "the work we did". */
  done: string;
  /** Finishes "my price for ___": "your appointment", "a visit". */
  each: string;
  /** "client", "clients". */
  p: string;
  ps: string;
  /** Finishes "Can I ___?" when something went wrong. */
  fix: string;
  /** Finishes "Want to ___?" for someone who's been away. */
  again: string;
  /** Finishes "If you still want to ___". */
  setUp: string;
  /** Only the Spanish templates use these three, where Spanish needs the word's gender: "la cita", "este pedido", "tu próxima clase". */
  theAppt: string;
  thisV: string;
  nextAppt: string;
  business: string;
  owner: string;
  health: boolean;
}

interface VisitWords { plural: string; appt: string; aAppt: string; done: string; each: string; fix: string; again: string; setUp: string }

const VISIT_WORDS: Record<Visit, VisitWords> = {
  appointment: {
    plural: 'appointments', appt: 'appointment', aAppt: 'an appointment', done: 'your appointment', each: 'your appointment',
    fix: 'get you back in to fix it', again: 'book your next appointment', setUp: 'book an appointment',
  },
  job: {
    plural: 'jobs', appt: 'appointment', aAppt: 'an appointment', done: 'the work we did', each: 'a visit',
    fix: 'come back out and fix it', again: 'get back on the schedule', setUp: 'get on the schedule',
  },
  order: {
    plural: 'orders', appt: 'order', aAppt: 'an order', done: 'your order', each: 'your order',
    fix: 'replace it', again: 'put in another order', setUp: 'place an order',
  },
  project: {
    plural: 'projects', appt: 'project', aAppt: 'a project', done: 'your project', each: 'your project',
    fix: 'come back and fix it', again: 'start the next project', setUp: 'get the project going',
  },
  class: {
    plural: 'classes', appt: 'class', aAppt: 'a class', done: 'your class', each: 'your class',
    fix: 'save you a spot in the next class', again: 'come back to class', setUp: 'sign up for a class',
  },
  booking: {
    plural: 'bookings', appt: 'booking', aAppt: 'a booking', done: 'your booking', each: 'your booking',
    fix: 'make it up to you', again: 'book your next date', setUp: 'lock in a date',
  },
  session: {
    plural: 'sessions', appt: 'session', aAppt: 'a session', done: 'your session', each: 'your session',
    fix: 'make it up with an extra session', again: 'book your next session', setUp: 'book a session',
  },
};

interface VisitWordsEs extends VisitWords { v: string; theAppt: string; thisV: string; nextAppt: string }

const VISIT_WORDS_ES: Record<Visit, VisitWordsEs> = {
  appointment: {
    v: 'cita', plural: 'citas', appt: 'cita', aAppt: 'una cita', theAppt: 'la cita', thisV: 'esta cita', nextAppt: 'tu próxima cita',
    done: 'tu cita', each: 'tu cita', fix: 'darte otra cita para arreglarlo', again: 'agendar tu próxima cita', setUp: 'agendar una cita',
  },
  job: {
    v: 'trabajo', plural: 'trabajos', appt: 'cita', aAppt: 'una cita', theAppt: 'la cita', thisV: 'este trabajo', nextAppt: 'tu próxima cita',
    done: 'el trabajo que hicimos', each: 'cada visita', fix: 'volver a arreglarlo', again: 'volver a agendarte', setUp: 'agendar una visita',
  },
  order: {
    v: 'pedido', plural: 'pedidos', appt: 'pedido', aAppt: 'un pedido', theAppt: 'el pedido', thisV: 'este pedido', nextAppt: 'tu próximo pedido',
    done: 'tu pedido', each: 'tu pedido', fix: 'reponértelo', again: 'hacer otro pedido', setUp: 'hacer un pedido',
  },
  project: {
    v: 'proyecto', plural: 'proyectos', appt: 'proyecto', aAppt: 'un proyecto', theAppt: 'el proyecto', thisV: 'este proyecto', nextAppt: 'tu próximo proyecto',
    done: 'tu proyecto', each: 'tu proyecto', fix: 'volver a arreglarlo', again: 'empezar el próximo proyecto', setUp: 'arrancar el proyecto',
  },
  class: {
    v: 'clase', plural: 'clases', appt: 'clase', aAppt: 'una clase', theAppt: 'la clase', thisV: 'esta clase', nextAppt: 'tu próxima clase',
    done: 'tu clase', each: 'tu clase', fix: 'guardarte un lugar en la próxima clase', again: 'volver a clases', setUp: 'inscribirte en una clase',
  },
  booking: {
    v: 'reserva', plural: 'reservas', appt: 'reserva', aAppt: 'una reserva', theAppt: 'la reserva', thisV: 'esta reserva', nextAppt: 'tu próxima reserva',
    done: 'tu reserva', each: 'tu reserva', fix: 'compensártelo', again: 'reservar tu próxima fecha', setUp: 'apartar una fecha',
  },
  session: {
    v: 'sesión', plural: 'sesiones', appt: 'sesión', aAppt: 'una sesión', theAppt: 'la sesión', thisV: 'esta sesión', nextAppt: 'tu próxima sesión',
    done: 'tu sesión', each: 'tu sesión', fix: 'compensártelo con una sesión extra', again: 'agendar tu próxima sesión', setUp: 'agendar una sesión',
  },
};

const PERSON_ES: Record<Person, [one: string, many: string]> = {
  client: ['cliente', 'clientes'], customer: ['cliente', 'clientes'], patient: ['paciente', 'pacientes'],
  student: ['alumno', 'alumnos'], guest: ['cliente', 'clientes'],
};

/** "appointment" or "cita": the kind's word for what gets booked, in the current language. */
export const visitWord = (visit: Visit, many = false) =>
  getLang() === 'es' ? VISIT_WORDS_ES[visit][many ? 'plural' : 'v'] : many ? `${visit}s` : visit;
export const personWord = (person: Person, many = false) =>
  getLang() === 'es' ? PERSON_ES[person][many ? 1 : 0] : many ? `${person}s` : person;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Trims and drops trailing punctuation so "Friday." doesn't end up as "by Friday..". */
const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().replace(/[.,!?;:]+$/, '');

/** "The bathroom grout" reads as "the bathroom grout" mid-sentence; "TV mount" stays as typed. */
const lowerStart = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

const dollars = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 !== 0 ? 2 : 0, maximumFractionDigits: 2 })}`;

const amountProblems = () => ({
  nan: tr('Just the number, like 120 or 1,250.50', 'Solo el número, como 120 o 1,250.50'),
  negative: tr('Can’t be below zero', 'No puede ser menos de cero'),
  zero: tr('More than 0, or leave it blank', 'Más de 0, o déjalo vacío'),
  huge: tr('That looks too big. Check for an extra zero', 'Se ve muy grande. Revisa si sobra un cero'),
});

function readAmount(raw: string): { value: number } | { problem: string } {
  const n = readNumber(raw);
  if (!n.ok) return { problem: amountProblems()[n.reason === 'empty' ? 'nan' : n.reason] };
  if (n.value === 0) return { problem: amountProblems().zero };
  if (/\.\d{3,}$/.test(raw.trim())) return { problem: tr('Up to 2 decimals', 'Hasta 2 decimales') };
  return { value: n.value };
}

/** "$1,250.50" or "17,50" as dollars; '' when blank or not a usable amount (the details screen says why). */
export function formatMoney(raw: string | undefined): string {
  if (!raw?.trim()) return '';
  const a = readAmount(raw);
  return 'value' in a ? dollars(a.value) : '';
}

type Offer = { free: true } | { percent: number } | { off: number };

/** "free", "10%", "$20", "$20 off" or a plain "20" (dollars), or the same in Spanish ("gratis", "$20 menos"). Blank keeps their price. */
function readOffer(raw: string): Offer | { problem: string } | null {
  const s = clean(raw).toLowerCase();
  if (!s) return null;
  if (/^(for )?free( of charge)?$|^no charge$|^gratis$|^sin (costo|cargo)$/.test(s)) return { free: true };
  const bare = s.replace(/\s*(off|menos|de descuento)$/, '');
  const percent = bare.endsWith('%');
  const a = readAmount(bare.replace(/\s*%$/, ''));
  if ('problem' in a) {
    return { problem: a.problem === amountProblems().nan ? tr('A number, a percent like 10%, or free', 'Un número, un porcentaje como 10%, o gratis') : a.problem };
  }
  if (!percent) return { off: a.value };
  if (a.value > 100) return { problem: tr('Up to 100%', 'Hasta 100%') };
  return a.value === 100 ? { free: true } : { percent: a.value };
}

/** Finishes "I can do ___ this time": "10% off", "$20 off", "it for free" (in Spanish "Puedo ___ esta vez"). */
export function formatOffer(raw: string | undefined, lang: Lang = getLang()): string {
  const o = readOffer(raw ?? '');
  if (!o || 'problem' in o) return '';
  if (lang === 'es') {
    if ('free' in o) return 'dejártelo gratis';
    return 'percent' in o ? `hacerte un ${o.percent}% de descuento` : `hacerte ${dollars(o.off)} de descuento`;
  }
  if ('free' in o) return 'it for free';
  return 'percent' in o ? `${o.percent}% off` : `${dollars(o.off)} off`;
}

/** Why a typed detail can't be used, or null. Only amounts and offers are checked; blank is always fine. */
export function detailProblem(id: FieldId, raw: string | undefined): string | null {
  if (!raw?.trim()) return null;
  if (id === 'offer') {
    const o = readOffer(raw);
    return o && 'problem' in o ? o.problem : null;
  }
  if (!FIELDS[id].money) return null;
  const a = readAmount(raw);
  return 'problem' in a ? a.problem : null;
}

function words(d: Details, c: Context, lang: Lang): W {
  const es = lang === 'es';
  const vw = es ? VISIT_WORDS_ES[c.visit] : VISIT_WORDS[c.visit];
  const english = {
    v: c.visit, p: c.person, ps: `${c.person}s`,
    theAppt: `the ${vw.appt}`, thisV: `this ${c.visit}`, nextAppt: `your next ${vw.appt}`,
  };
  const local = es
    ? { ...VISIT_WORDS_ES[c.visit], p: PERSON_ES[c.person][0], ps: PERSON_ES[c.person][1] }
    : english;
  return {
    name: cap(clean(d.name)),
    amount: formatMoney(d.amount),
    payBy: clean(d.payBy),
    when: clean(d.when),
    late: clean(d.late),
    newTime: clean(d.newTime),
    opening: clean(d.opening),
    offer: formatOffer(d.offer, lang),
    price: formatMoney(d.price),
    starting: clean(d.starting),
    service: lowerStart(clean(d.service)),
    what: lowerStart(clean(d.what)),
    request: lowerStart(clean(d.request)),
    friend: cap(clean(d.friend)),
    item: lowerStart(clean(d.item)),
    hours: clean(d.hours),
    visit: c.visit,
    v: local.v,
    vs: vw.plural,
    appt: vw.appt,
    aAppt: vw.aAppt,
    done: vw.done,
    each: vw.each,
    p: local.p,
    ps: local.ps,
    fix: vw.fix,
    again: vw.again,
    setUp: vw.setUp,
    theAppt: local.theAppt,
    thisV: local.thisV,
    nextAppt: local.nextAppt,
    business: clean(c.business),
    owner: cap(clean(c.owner)),
    health: !!c.health,
  };
}

/** A template returns paragraphs. Texts join them with spaces, emails put a blank line between. */
type Write = (w: W) => (string | false)[];

export interface Category {
  id: CategoryId;
  label: (c: Context) => string;
  line: () => string;
}

export interface Situation {
  id: string;
  category: CategoryId;
  title: (c: Context) => string;
  fields: FieldId[];
  /** Placeholder overrides where the shared one would read oddly. */
  hints?: Partial<Record<FieldId, string>>;
  keywords: string[];
  /** Words that rule it out: "paid late" is about money, not running late. */
  notWith?: string[];
  /** Tones that make sense here; a thank-you has no firm version. */
  tones: Tone[];
  /** Posted under a review, not sent to one person: no channel, no greeting. */
  public?: boolean;
  subject: (w: W) => string;
  write: Partial<Record<Tone, Write>>;
}

export const CATEGORIES: Category[] = [
  { id: 'money', label: () => tr('Money', 'Dinero'), line: () => tr('Unpaid, discounts, deposits', 'Pagos pendientes, descuentos, depósitos') },
  { id: 'schedule', label: () => tr('Scheduling', 'Horarios'), line: () => tr('Running late, moving, no-shows', 'Retrasos, cambios, faltas') },
  { id: 'upset', label: (c) => tr(`A ${c.person} is upset`, `Un ${PERSON_ES[c.person][0]} está molesto`), line: () => tr('Complaints and mistakes', 'Quejas y errores') },
  { id: 'thanks', label: () => tr('Reviews and thanks', 'Reseñas y gracias'), line: () => tr('Asking, replying, thank-yous', 'Pedir, responder, agradecer') },
  { id: 'no', label: () => tr('Saying no or changing prices', 'Decir que no o cambiar precios'), line: () => tr('Price changes, extras, policies', 'Cambios de precio, extras, reglas') },
  { id: 'winback', label: () => tr('Winning them back', 'Recuperar clientes'), line: () => tr('Quiet, gone, or never replied', 'Callados, perdidos o sin respuesta') },
];

const ALL: Tone[] = ['friendly', 'firm', 'short'];
const WARM: Tone[] = ['friendly', 'short'];

// Public replies for health work: never confirm the reviewer was seen here, never repeat what they wrote.
const PRIVACY_LINE = 'To protect everyone’s privacy, we don’t discuss anyone’s care in public.';
const CALL_LINE = 'We’d welcome the chance to talk. Please call the office directly.';

// "the $120 balance" or "the balance"
const bal = (w: W) => (w.amount ? `the ${w.amount} balance` : 'the balance');

export const SITUATIONS: Situation[] = [
  // ---------- Money ----------
  {
    id: 'unpaid', category: 'money', title: () => 'They haven’t paid', fields: ['name', 'amount', 'payBy'], tones: ALL,
    keywords: ['paid', 'pay', 'owe', 'owes', 'invoice', 'overdue', 'payment', 'unpaid', 'bill', 'money', 'late', 'balance', 'collect', 'outstanding'],
    subject: (w) => `Invoice for ${w.done}`,
    write: {
      friendly: (w) => [
        `Hope you’re doing well. Just a friendly nudge on ${bal(w)} for ${w.done}.`,
        w.payBy ? `If you can send it by ${w.payBy}, that would be great.` : 'Easy to miss, I know.',
        'Want me to resend the invoice?',
      ],
      firm: (w) => [
        `I’m following up on ${bal(w)} for ${w.done}. It’s now past due.`,
        `Please send it by ${w.payBy || 'the end of the week'}. If something is holding it up, let me know and we’ll sort it out.`,
      ],
      short: (w) => [`Quick reminder, ${bal(w)} for ${w.done} is still open. Can you send it ${w.payBy ? `by ${w.payBy}` : 'when you get a sec'}?`],
    },
  },
  {
    id: 'second-notice', category: 'money', title: () => 'Still unpaid after a reminder', fields: ['name', 'amount', 'payBy'], tones: ALL,
    keywords: ['second', 'again', 'still', 'ignoring', 'final', 'notice', 'reminder', 'chasing', 'unpaid', 'late', 'overdue', 'paid'],
    subject: () => 'Second reminder: your balance',
    write: {
      friendly: (w) => [
        `Circling back on ${bal(w)} for ${w.done}. I sent a reminder a little while ago and haven’t seen it come through yet.`,
        'If money is tight right now, just tell me and we can work something out.',
        `Otherwise, can you send it ${w.payBy ? `by ${w.payBy}` : 'this week'}?`,
      ],
      firm: (w) => [
        `This is my second reminder about ${bal(w)} for ${w.done}, and it’s now well past due.`,
        `I need it paid by ${w.payBy || 'Friday'}. After that I’ll have to add a late fee and hold off on new ${w.vs}.`,
      ],
      short: (w) => [`Second reminder on ${bal(w)} for ${w.done}. Please send it by ${w.payBy || 'Friday'}. Thanks.`],
    },
  },
  {
    id: 'discount', category: 'money', title: () => 'They want a discount', fields: ['name', 'offer'], tones: ALL,
    keywords: ['discount', 'cheaper', 'deal', 'lower', 'haggle', 'negotiate', 'less', 'coupon', 'price'],
    subject: () => 'About the price',
    write: {
      friendly: (w) => w.offer
        ? ['Thanks for asking!', `I can do ${w.offer} this time. I want this to work for you.`]
        : [
          'Thanks for asking! I totally get wanting to save where you can.',
          'I keep my prices as fair as I can while still doing the work right, so I can’t go lower this time. I’d love to have you, though.',
        ],
      firm: (w) => w.offer
        ? [`I can do ${w.offer} this one time.`, `After that it’s back to my regular price, which already reflects the time and care I put into every ${w.v}.`]
        : ['I appreciate you asking, but my prices are set and I don’t discount.', `They reflect the time and care I put into every ${w.v}. I’m happy to help whenever you’re ready.`],
      short: (w) => [w.offer ? `I can do ${w.offer} this time. Want me to lock it in?` : 'Thanks for asking. My prices are set, but I’d love to help whenever you’re ready.'],
    },
  },
  {
    id: 'deposit', category: 'money', title: (c) => `Deposit before the ${VISIT_WORDS[c.visit].appt}`, fields: ['name', 'amount', 'when'], tones: ALL,
    hints: { amount: '50' },
    keywords: ['deposit', 'hold', 'spot', 'upfront', 'advance', 'reserve', 'prepay', 'booking'],
    subject: (w) => `Holding your ${w.appt}`,
    write: {
      friendly: (w) => [
        `So glad to get you on the books${w.when ? ` for ${w.when}` : ''}!`,
        w.amount ? `To hold your spot I take ${w.amount} up front as a deposit, and it comes off your total.` : 'To hold your spot I take a small deposit up front, and it comes off your total.',
        'Once it’s in, you’re all set.',
      ],
      firm: (w) => [
        `To lock in your ${w.appt}${w.when ? ` for ${w.when}` : ''}, I need ${w.amount ? `a deposit of ${w.amount}` : 'the deposit'} up front.`,
        'The spot isn’t held until it comes in, and it goes toward your total.',
      ],
      short: (w) => [`To hold your ${w.appt}${w.when ? ` for ${w.when}` : ''}, I just need ${w.amount ? `${w.amount} as a deposit` : 'the deposit'}. It comes off your total.`],
    },
  },
  {
    id: 'declined', category: 'money', title: () => 'Their payment didn’t go through', fields: ['name', 'amount'], tones: ALL,
    keywords: ['declined', 'card', 'bounced', 'failed', 'through', 'bank', 'expired', 'payment'],
    subject: () => 'Your payment didn’t go through',
    write: {
      friendly: (w) => [
        `Heads up, the ${w.amount ? `${w.amount} ` : ''}payment for ${w.done} didn’t go through on my end.`,
        'It happens all the time, usually an expired card. Could you try again or send it another way when you get a chance?',
      ],
      firm: (w) => [
        `The ${w.amount ? `${w.amount} ` : ''}payment for ${w.done} was declined.`,
        'Please send it another way by the end of the week so we’re all square.',
      ],
      short: (w) => [`The ${w.amount ? `${w.amount} ` : ''}payment for ${w.done} didn’t go through. Mind trying again?`],
    },
  },
  {
    id: 'payment-plan', category: 'money', title: () => 'They ask to pay over time', fields: ['name', 'amount'], tones: ALL,
    keywords: ['plan', 'split', 'installments', 'later', 'afford', 'half', 'time', 'tight'],
    subject: () => 'Splitting up the payment',
    write: {
      friendly: (w) => [
        'Thanks for being upfront with me, I really appreciate it.',
        `We can split ${bal(w)} into a few payments. Does every two weeks work for you?`,
      ],
      firm: (w) => [
        `I can split ${bal(w)} into two payments, half now and half in two weeks.`,
        `I’ll need the first half before your next ${w.appt}.`,
      ],
      short: (w) => [`Sure, we can split ${bal(w)}. Half now and half in two weeks?`],
    },
  },
  {
    id: 'refund', category: 'money', title: () => 'Refund or money back', fields: ['name', 'amount', 'what'], tones: ALL,
    hints: { amount: 'Leave blank to offer a fix instead', what: 'the color didn’t match' },
    keywords: ['refund', 'refunds', 'refunded', 'money', 'back', 'return', 'returned', 'reimburse', 'chargeback', 'dispute', 'repay'],
    subject: (w) => (w.amount ? 'Your refund' : 'About a refund'),
    write: {
      friendly: (w) => w.amount
        ? [`I’m sorry ${w.what ? `that ${w.what}` : 'it didn’t work out'}. I want you to feel good about working with me.`, `I’m sending back ${w.amount} today. It can take a few business days to show up.`]
        : [`I’m sorry ${w.what ? `that ${w.what}` : 'it didn’t work out'}. I want to make it right.`, `Before we talk about money back, can I ${w.fix}, no charge? If that doesn’t work for you, we’ll figure it out together.`],
      firm: (w) => w.amount
        ? [`I can refund ${w.amount}. I’ll send it today, and it can take a few business days to show up.`, 'Thank you for your patience.']
        : ['I’m not able to offer a refund on this one.', `I’d like to ${w.fix} at no charge instead. Let me know what works for you.`],
      short: (w) => [w.amount ? `Sorry about that. I’m refunding ${w.amount} today.` : `Sorry about that. Can I ${w.fix} instead, no charge?`],
    },
  },

  // ---------- Scheduling ----------
  {
    id: 'reminder', category: 'schedule', title: (c) => `Remind them about their ${VISIT_WORDS[c.visit].appt}`, fields: ['name', 'when'], tones: ALL,
    keywords: ['remind', 'reminder', 'confirm', 'tomorrow', 'upcoming', 'coming'],
    subject: (w) => `Reminder: your ${w.appt} ${w.when || 'is coming up'}`,
    write: {
      friendly: (w) => [`Just a reminder about your ${w.appt} ${w.when || 'coming up'}. Looking forward to it!`, 'Reply here if you need to change anything.'],
      firm: (w) => [`Reminder: your ${w.appt} is ${w.when || 'coming up soon'}.`, 'If anything changes, please let me know at least a day ahead so I can fill the spot.'],
      short: (w) => [`Reminder: your ${w.appt} is ${w.when || 'coming up'}. See you then!`],
    },
  },
  {
    id: 'running-late', category: 'schedule', title: () => 'You’re running late', fields: ['name', 'late'], tones: ALL,
    keywords: ['late', 'running', 'behind', 'traffic', 'delay', 'delayed', 'stuck'],
    notWith: ['paid', 'pay', 'paying', 'payment', 'payments', 'invoice', 'bill', 'balance', 'owe', 'owes'],
    subject: () => 'Running a little behind',
    write: {
      friendly: (w) => w.visit === 'order'
        ? [`So sorry, your order is running ${w.late ? `about ${w.late}` : 'a little'} behind.`, 'I’ll text you the second it’s ready.']
        : [`So sorry, I’m running ${w.late ? `about ${w.late}` : 'a few minutes'} behind.`, 'I’ll be there as soon as I can. Thanks for your patience!'],
      firm: (w) => w.visit === 'order'
        ? [`Your order is running ${w.late ? `about ${w.late}` : 'a little'} behind. Sorry about that.`, 'I’ll let you know as soon as it’s ready.']
        : [`I’m running ${w.late ? `about ${w.late}` : 'a few minutes'} behind today. Sorry about that.`, 'I’ll still take care of everything we planned.'],
      short: (w) => w.visit === 'order'
        ? [`Your order is running ${w.late ? `about ${w.late}` : 'a little'} behind, sorry! I’ll text when it’s ready.`]
        : [`Running ${w.late ? `about ${w.late}` : 'a few minutes'} behind, sorry! On my way.`],
    },
  },
  {
    id: 'reschedule', category: 'schedule', title: (c) => `You need to move their ${VISIT_WORDS[c.visit].appt}`, fields: ['name', 'newTime'], tones: ALL,
    keywords: ['reschedule', 'move', 'change', 'sick', 'emergency', 'push', 'postpone', 'rebook'],
    subject: (w) => `Moving your ${w.appt}`,
    write: {
      friendly: (w) => [
        `I’m so sorry, something came up and I need to move your ${w.appt}.`,
        w.newTime ? `Would ${w.newTime} work for you instead?` : 'What day works best for you this week or next?',
        'Thanks for being flexible.',
      ],
      firm: (w) => [
        `I need to move your ${w.appt}, and I’m sorry for the change.`,
        w.newTime ? `I can do ${w.newTime} instead. Does that work?` : 'Send me a couple of times that work and I’ll lock one in.',
      ],
      short: (w) => [`Sorry, I need to move your ${w.appt}. ${w.newTime ? `Does ${w.newTime} work?` : 'What works for you instead?'}`],
    },
  },
  {
    id: 'no-show', category: 'schedule', title: (c) => (c.visit === 'order' ? 'They never picked up' : 'They didn’t show up'), fields: ['name'], tones: ALL,
    keywords: ['show', 'noshow', 'missed', 'stood', 'never', 'came', 'forgot', 'pickup', 'pick'],
    subject: (w) => (w.visit === 'order' ? 'Your order is ready' : 'Missed you today'),
    write: {
      friendly: (w) => w.visit === 'order'
        ? ['Your order is ready and waiting for you here.', 'Hope everything’s okay! When’s a good time to swing by?']
        : ['Looks like we missed each other today. Hope everything’s okay!', 'Want me to find you a new time?'],
      firm: (w) => w.visit === 'order'
        ? ['Your order is still here waiting for pickup.', 'Please grab it by tomorrow. I can’t hold it much longer.']
        : [`You missed your ${w.appt} today without a heads up.`, 'I’m happy to rebook, but I’ll need a day’s notice next time or I’ll have to charge for the spot.'],
      short: (w) => [w.visit === 'order' ? 'Your order is ready and waiting! When can you grab it?' : 'Missed you today! Want to pick a new time?'],
    },
  },
  {
    id: 'late-cancel', category: 'schedule', title: () => 'They cancelled last minute', fields: ['name', 'amount'], tones: ALL,
    hints: { amount: 'Cancellation fee, like 25' },
    keywords: ['cancel', 'cancelled', 'canceled', 'cancellation', 'last', 'minute', 'fee'],
    subject: (w) => `Your cancelled ${w.appt}`,
    write: {
      friendly: (w) => [
        'Thanks for letting me know, I hope everything’s okay.',
        w.amount ? `Just a heads up, since it was so last minute there’s a cancellation fee of ${w.amount}.` : 'Totally understand, life happens.',
        'Want to pick a new time?',
      ],
      firm: (w) => [
        `Since this was cancelled less than a day out, ${w.amount ? `the ${w.amount} late cancellation fee` : 'my late cancellation fee'} applies.`,
        `Late cancels leave a spot I can’t fill, and this keeps things fair for every ${w.p}. I’ll send the invoice over.`,
      ],
      short: (w) => [`Got it, thanks for the heads up. ${w.amount ? `Since it was last minute, the ${w.amount} cancellation fee applies.` : 'Want to pick a new time?'}`],
    },
  },
  {
    id: 'booked-up', category: 'schedule', title: () => 'You’re fully booked', fields: ['name', 'opening'], tones: ALL,
    keywords: ['booked', 'full', 'busy', 'openings', 'waitlist', 'availability', 'schedule'],
    subject: () => 'My next opening',
    write: {
      friendly: (w) => [
        'Thanks so much for reaching out!',
        w.opening
          ? `I’m fully booked right now, but my next opening is ${w.opening}. Want me to hold it for you?`
          : 'I’m fully booked right now, but I can put you on my waitlist and text you the moment a spot opens.',
      ],
      firm: (w) => [
        `I’m fully booked right now. ${w.opening ? `The soonest I can do is ${w.opening}.` : 'I can add you to my waitlist and reach out when something opens.'}`,
        'Let me know if you’d like that.',
      ],
      short: (w) => [w.opening ? `I’m booked up, but I have ${w.opening} open. Want it?` : 'I’m booked up right now. Want me to add you to my waitlist?'],
    },
  },

  // ---------- Upset ----------
  {
    id: 'unhappy', category: 'upset', title: () => 'They’re unhappy with the work', fields: ['name', 'what'], tones: ALL,
    keywords: ['unhappy', 'complaint', 'complain', 'bad', 'happy', 'wrong', 'quality', 'redo', 'fix', 'upset', 'disappointed'],
    subject: () => 'Making it right',
    write: {
      friendly: (w) => [
        `I’m really sorry ${w.what ? `about ${w.what}` : 'you’re not happy with how things turned out'}. That’s not what I want for you.`,
        `I’d love to make it right. Can I ${w.fix}, no charge?`,
      ],
      firm: (w) => [
        `Thanks for telling me ${w.what ? `about ${w.what}` : 'what went wrong'}. I take that seriously.`,
        `I’d like to ${w.fix} at no charge. What day works for you?`,
      ],
      short: (w) => [`So sorry ${w.what ? `about ${w.what}` : 'it wasn’t right'}. Can I ${w.fix}, no charge?`],
    },
  },
  {
    id: 'my-mistake', category: 'upset', title: () => 'You made a mistake on the bill or paperwork', fields: ['name', 'what'], tones: ALL,
    hints: { what: 'the date on your invoice' },
    keywords: ['mistake', 'fault', 'error', 'oops', 'apologize', 'apology', 'sorry', 'invoice', 'receipt', 'paperwork', 'typo', 'wrong', 'date', 'overcharged', 'charged'],
    subject: () => 'My mistake',
    write: {
      friendly: (w) => [
        `I owe you an apology. ${w.what ? `I got ${w.what} wrong` : 'I made a mistake'}, and that’s on me.`,
        'I’m fixing it now and I’ll send you a corrected copy. Thanks for your patience.',
      ],
      firm: (w) => [
        `That was my mistake${w.what ? ` with ${w.what}` : ''}, and I’m sorry.`,
        'I’ll send a corrected copy today. If anything was charged wrong, I’ll make it right.',
      ],
      short: (w) => [`My mistake${w.what ? ` on ${w.what}` : ''}, sorry! I’ll send a corrected copy right away.`],
    },
  },
  {
    id: 'my-mistake-work', category: 'upset', title: (c) => (c.visit === 'order' ? 'You got their order wrong' : 'You made a mistake on the work'),
    fields: ['name', 'what'], tones: ALL,
    hints: { what: 'the spot I missed' },
    keywords: ['mistake', 'fault', 'error', 'messed', 'oops', 'forgot', 'missed', 'apologize', 'apology', 'sorry', 'redo', 'wrong', 'broke', 'damaged'],
    subject: () => 'My mistake',
    write: {
      friendly: (w) => [
        `I owe you an apology. ${w.what ? `I got ${w.what} wrong` : 'I made a mistake'}, and that’s on me.`,
        `I’d like to ${w.fix}, no charge. When works for you?`,
      ],
      firm: (w) => [
        `That was my mistake${w.what ? ` with ${w.what}` : ''}, and I’m sorry.`,
        `I’ll ${w.fix}, and you won’t be charged for it.`,
      ],
      short: (w) => [`My mistake${w.what ? ` on ${w.what}` : ''}, sorry! I’ll ${w.fix} right away, no charge.`],
    },
  },
  {
    id: 'bill-shock', category: 'upset', title: () => 'They’re upset about the bill', fields: ['name', 'amount'], tones: ALL,
    keywords: ['bill', 'expensive', 'overcharged', 'much', 'charge', 'charged', 'shocked', 'invoice', 'higher', 'cost'],
    subject: () => 'About your bill',
    write: {
      friendly: (w) => [
        `Thanks for asking about the bill${w.amount ? ` for ${w.amount}` : ''}. I’m happy to walk you through it.`,
        'Want me to send a breakdown of what went into it? If anything looks off, I’ll fix it.',
      ],
      firm: (w) => [
        `I understand the ${w.amount ? `${w.amount} ` : ''}total was more than you expected.`,
        `It covers the full ${w.v} as we discussed. I’m happy to send the breakdown so you can see each part.`,
      ],
      short: (w) => [`Happy to explain the ${w.amount ? `${w.amount} ` : ''}bill. Want me to send the breakdown?`],
    },
  },
  {
    id: 'took-long', category: 'upset', title: () => 'It took longer than you said', fields: ['name'], tones: ALL,
    keywords: ['slow', 'long', 'longer', 'delay', 'waiting', 'promised', 'taking', 'wait'],
    subject: () => 'Sorry for the wait',
    write: {
      friendly: () => ['I’m sorry this took longer than I said it would. I know you were counting on it.', 'Thank you for being so patient. I’ll keep you posted at every step from here.'],
      firm: () => ['You’re right, this ran past the time I gave you, and I’m sorry.', 'It’s my top priority now, and I’ll update you by tomorrow.'],
      short: () => ['Sorry this is taking longer than I said. It’s my top priority and I’ll update you soon.'],
    },
  },
  {
    id: 'rude', category: 'upset', title: () => 'They’re being rude', fields: ['name'], tones: ALL,
    keywords: ['rude', 'yelling', 'angry', 'mean', 'disrespectful', 'abusive', 'unreasonable', 'threat', 'threatening'],
    subject: () => 'Our conversation',
    write: {
      friendly: () => ['I can tell you’re frustrated, and I want to help.', 'Can we talk it through on a call? I think we can sort this out together.'],
      firm: () => ['I want to help sort this out, but I need us to keep things respectful.', 'When you’re ready to talk it through calmly, I’m here.'],
      short: () => ['I want to help. Let’s keep it respectful and talk it through when you’re ready.'],
    },
  },

  // ---------- Reviews and thanks ----------
  {
    id: 'ask-review', category: 'thanks', title: () => 'Ask for a review', fields: ['name'], tones: WARM,
    keywords: ['review', 'google', 'stars', 'rating', 'feedback', 'yelp', 'ask'],
    subject: () => 'A quick favor',
    write: {
      friendly: (w) => [
        `Thanks again for choosing ${w.business || 'me'}!`,
        `If you have a minute, a quick review would mean the world to a small business like mine. It helps other ${w.ps} find me.`,
      ],
      short: () => ['Thanks again! If you have a sec, a quick review would really help me out.'],
    },
  },
  {
    id: 'good-review', category: 'thanks', title: () => 'Reply to a good review', fields: ['name'], tones: WARM, public: true,
    keywords: ['good', 'great', 'five', 'positive', 'nice', 'compliment', 'review', 'reply'],
    subject: () => '',
    write: {
      friendly: (w) => w.health
        ? ['Thank you for taking the time to leave a review. Kind words like these mean a lot to our whole team.', PRIVACY_LINE]
        : [`Thank you so much${w.name ? `, ${w.name}` : ''}! It was a pleasure working with you, and I’m so glad you’re happy.`, 'See you next time!'],
      short: (w) => w.health
        ? ['Thank you for the kind review. It means a lot to our team.']
        : [`Thank you${w.name ? `, ${w.name}` : ''}! So glad you’re happy. See you next time.`],
    },
  },
  {
    id: 'bad-review', category: 'thanks', title: () => 'Reply to a bad review', fields: ['name', 'what'], tones: ALL, public: true,
    keywords: ['bad', 'negative', 'one', 'star', 'complaint', 'public', 'reply', 'review', 'angry'],
    subject: () => '',
    write: {
      friendly: (w) => w.health ? ['Thank you for your feedback. We take every concern seriously.', PRIVACY_LINE, CALL_LINE] : [
        `Thank you for the feedback${w.name ? `, ${w.name}` : ''}. I’m sorry ${w.what ? `about ${w.what}` : 'this wasn’t the experience you expected'}.`,
        'I’d really like to make it right. Please reach out to me directly so we can talk.',
      ],
      firm: (w) => w.health ? ['We hold ourselves to a high standard and take every concern seriously.', PRIVACY_LINE, CALL_LINE] : [
        `Thank you for sharing this${w.name ? `, ${w.name}` : ''}. I’m sorry ${w.what ? `about ${w.what}` : 'you were disappointed'}.`,
        `I hold every ${w.v} to a high standard, and I’d like to hear more. Please reach out to me directly and I’ll do what I can to make it right.`,
      ],
      short: (w) => [w.health
        ? `Thank you for your feedback. We can’t discuss anyone’s care online, but please call the office so we can talk.`
        : `Sorry to hear this${w.name ? `, ${w.name}` : ''}. Please reach out directly so I can make it right.`],
    },
  },
  {
    id: 'referral', category: 'thanks', title: () => 'Thank them for a referral', fields: ['name', 'friend'], tones: WARM,
    keywords: ['referral', 'referred', 'recommend', 'recommended', 'friend', 'sent', 'thank', 'mouth'],
    subject: () => 'Thank you!',
    write: {
      friendly: (w) => [`Thank you so much for sending ${w.friend || 'your friend'} my way! That means a lot.`, 'Referrals are how a small business like mine grows. I owe you one!'],
      short: (w) => [`Thanks for sending ${w.friend || 'your friend'} my way! Means a lot.`],
    },
  },
  {
    id: 'tip', category: 'thanks', title: () => 'Thank them for a tip', fields: ['name'], tones: WARM,
    keywords: ['tip', 'tips', 'tipped', 'tipping', 'gratuity', 'extra', 'generous', 'thank', 'thanks'],
    subject: () => 'Thank you!',
    write: {
      friendly: () => ['Thank you so much for the tip! That was really generous.', 'It means a lot, and I can’t wait to see you next time.'],
      short: () => ['Thanks so much for the tip! Really appreciate it.'],
    },
  },
  {
    id: 'first-timer', category: 'thanks', title: (c) => `Thank a first-time ${c.person}`, fields: ['name'], tones: WARM,
    keywords: ['first', 'new', 'thank', 'thanks', 'welcome'],
    subject: (w) => `Thanks for choosing ${w.business || 'me'}`,
    write: {
      friendly: (w) => [`Thanks so much for choosing ${w.business || 'me'}! I hope you loved it.`, 'If there’s anything I can do better, just tell me. I’d love to see you again.'],
      short: (w) => [`Thanks for choosing ${w.business || 'me'}! Hope to see you again soon.`],
    },
  },

  // ---------- Saying no or changing prices ----------
  {
    id: 'price-up', category: 'no', title: () => 'Your prices are going up', fields: ['name', 'service', 'price', 'starting'], tones: ALL,
    keywords: ['price', 'prices', 'increase', 'raise', 'raising', 'rates', 'expensive'],
    subject: () => 'A heads up on pricing',
    write: {
      friendly: (w) => [
        'I wanted to give you a heads up before anything changes.',
        `Starting ${w.starting || 'next month'}, ${w.service ? `my price for ${w.service}` : 'your price'} goes up${w.price ? ` to ${w.price}` : ' a little'}.`,
        'Costs have gone up on my end, and this lets me keep doing the work right. Thanks for sticking with me, it means a lot.',
      ],
      firm: (w) => [
        `Starting ${w.starting || 'next month'}, ${w.service ? `my price for ${w.service} is going up` : 'my prices are going up'}${w.price ? ` to ${w.price}` : ''}.`,
        `This applies to all my ${w.ps}. Let me know if you have any questions.`,
      ],
      short: (w) => [`Heads up, starting ${w.starting || 'next month'} ${w.service || 'your price'} will be ${w.price || 'a little more'}. Thanks for understanding!`],
    },
  },
  {
    id: 'not-a-fit', category: 'no', title: () => 'You don’t do that kind of work', fields: ['name', 'request'], tones: ALL,
    hints: { request: 'electrical work' },
    keywords: ['dont', 'fit', 'refer', 'someone', 'outside', 'specialty', 'offer', 'turn', 'down'],
    subject: () => 'About your request',
    write: {
      friendly: (w) => [
        'Thanks for thinking of me!',
        `${w.request ? `${cap(w.request)} isn’t something I do` : 'That isn’t something I do'}, so I’d hate to take it on and not do it justice. I’m happy to point you to someone who can.`,
      ],
      firm: (w) => [`Thanks for reaching out. ${w.request ? `${cap(w.request)} is outside what I offer` : 'That’s outside what I offer'}, so I’ll have to pass on this one.`, 'Good luck with it!'],
      short: (w) => [`Thanks for asking! ${w.request ? `I don’t do ${w.request}` : 'That’s not something I do'}, but I’m happy to point you to someone who does.`],
    },
  },
  {
    id: 'too-busy', category: 'no', title: () => 'You can’t take it on right now', fields: ['name'], tones: ALL,
    keywords: ['busy', 'time', 'decline', 'pass', 'capacity', 'cant', 'full', 'turn', 'down'],
    subject: () => 'Thanks for reaching out',
    write: {
      friendly: () => ['Thank you so much for thinking of me!', 'I’m at capacity right now and can’t give this the attention it deserves. I hope you’ll keep me in mind down the road.'],
      firm: (w) => [`Thanks for reaching out. I’m not able to take on new ${w.vs} right now, so I’ll have to pass.`, 'I wish you the best with it.'],
      short: () => ['Thanks for thinking of me! I’m full right now and can’t take this one on.'],
    },
  },
  {
    id: 'extra-work', category: 'no', title: () => 'They want extra for free', fields: ['name', 'request', 'amount'], tones: ALL,
    hints: { amount: 'Extra charge, like 40' },
    keywords: ['extra', 'free', 'scope', 'add', 'additional', 'included', 'more'],
    subject: () => 'About the extra work',
    write: {
      friendly: (w) => [
        `Happy to help with ${w.request || 'that'} too!`,
        `It’s outside what we planned for this ${w.v}, so it would be ${w.amount ? `an extra ${w.amount}` : 'a little extra'}. Want me to add it on?`,
      ],
      firm: (w) => [
        `${w.request ? cap(w.request) : 'That'} isn’t part of the ${w.v} we agreed on.`,
        `I can add it for ${w.amount ? `an extra ${w.amount}` : 'an extra charge'}. Let me know and I’ll update the total.`,
      ],
      short: (w) => [`I can do ${w.request || 'that'} for ${w.amount ? `an extra ${w.amount}` : 'a small extra charge'}. Want me to add it?`],
    },
  },
  {
    id: 'policy', category: 'no', title: () => 'A new cancellation policy', fields: ['name', 'starting'], tones: ALL,
    keywords: ['policy', 'cancellation', 'rule', 'rules', 'terms', 'notice', 'fee'],
    subject: () => 'A small change to cancellations',
    write: {
      friendly: (w) => [
        'Quick update on how I handle cancellations.',
        `Starting ${w.starting || 'next month'}, I’ll need at least 24 hours’ notice to cancel or move ${w.aAppt}.`,
        `Late cancels leave a spot I can’t fill, so this keeps things fair for every ${w.p}. Thanks for understanding!`,
      ],
      firm: (w) => [
        `Starting ${w.starting || 'next month'}, cancellations need at least 24 hours’ notice.`,
        `Late cancels and no-shows will be charged a fee. This keeps things fair for every ${w.p}.`,
      ],
      short: (w) => [`Heads up, starting ${w.starting || 'next month'} I need 24 hours’ notice to cancel or move ${w.aAppt}. Thanks!`],
    },
  },
  {
    id: 'after-hours', category: 'no', title: () => 'They text you late at night', fields: ['name', 'hours'], tones: ALL,
    keywords: ['night', 'midnight', 'texting', 'texts', 'hours', 'boundary', 'boundaries', 'weekend', 'calling', 'nonstop', 'constantly', 'messaging'],
    subject: () => 'My hours',
    write: {
      friendly: (w) => [
        'Thanks for reaching out, I always want to help.',
        `Just a heads up, I answer messages ${w.hours ? `during my hours, ${w.hours}` : 'during business hours'}.`,
        'Anything that comes in late at night, I’ll get to first thing the next morning.',
      ],
      firm: (w) => [
        `I answer messages ${w.hours ? `during my hours, ${w.hours}` : 'during business hours'}.`,
        'Messages sent after that will get a reply the next morning. Thanks for understanding.',
      ],
      short: (w) => [`Heads up, I reply ${w.hours ? `during my hours (${w.hours})` : 'during business hours'}. Late texts get an answer the next morning!`],
    },
  },
  {
    id: 'part-ways', category: 'no', title: () => 'Stop working with someone', fields: ['name'], tones: ALL,
    keywords: ['fire', 'end', 'stop', 'part', 'ways', 'drop', 'quit', 'done', 'longer', 'let'],
    subject: () => 'Moving forward',
    write: {
      friendly: (w) => [
        'Thank you for the time we’ve worked together.',
        `I’ve realized I’m not the best fit for what you need, so I won’t be booking any more ${w.vs}. I’m happy to recommend someone who might be a better match.`,
      ],
      firm: () => ['I’ve decided it’s best for us to part ways.', 'Anything you’ve already paid for, I’ll finish or refund. I wish you the best.'],
      short: () => ['I’ve decided it’s best we part ways. Thank you for understanding, and I wish you the best.'],
    },
  },

  // ---------- Winning them back ----------
  {
    id: 'miss-you', category: 'winback', title: () => 'You haven’t seen them in a while', fields: ['name'], tones: WARM,
    keywords: ['while', 'long', 'miss', 'seen', 'lapsed', 'back', 'return', 'inactive', 'months'],
    subject: () => 'It’s been a while!',
    write: {
      friendly: (w) => ['It’s been a while, and I was just thinking about you!', `If you’re ready to ${w.again}, I’d love to see you.`],
      short: (w) => [`It’s been a while! Want to ${w.again}?`],
    },
  },
  {
    id: 'quote-quiet', category: 'winback', title: () => 'They never answered your quote', fields: ['name', 'item'], tones: ALL,
    keywords: ['quote', 'estimate', 'answered', 'reply', 'follow', 'bid', 'proposal', 'ghosted'],
    subject: () => 'Following up on your quote',
    write: {
      friendly: (w) => [`Just checking in on the quote I sent${w.item ? ` for ${w.item}` : ''}.`, 'Any questions I can answer? Happy to adjust anything to make it work for you.'],
      firm: (w) => [`Following up on the quote${w.item ? ` for ${w.item}` : ''}. I can hold that price until the end of the week.`, 'Let me know if you’d like to move forward.'],
      short: (w) => [`Any thoughts on the quote${w.item ? ` for ${w.item}` : ''}? Happy to answer questions.`],
    },
  },
  {
    id: 'went-quiet', category: 'winback', title: () => 'They stopped replying', fields: ['name'], tones: ALL,
    keywords: ['quiet', 'ghosted', 'ghosting', 'response', 'stopped', 'replying', 'silent', 'disappeared', 'answer'],
    subject: () => 'Just checking in',
    write: {
      friendly: (w) => ['Just checking in, no pressure at all!', `If you still want to ${w.setUp}, I’m here whenever you’re ready.`],
      firm: () => ['I haven’t heard back, so I’ll assume the timing isn’t right and close this out for now.', 'If anything changes, just reply here and we’ll pick it back up.'],
      short: () => ['Still interested? Just reply here whenever you’re ready.'],
    },
  },
  {
    id: 'opening', category: 'winback', title: () => 'You have an opening to fill', fields: ['name', 'opening'], tones: WARM,
    keywords: ['opening', 'openings', 'slot', 'available', 'spot', 'spots', 'fill', 'week'],
    subject: () => 'I have an opening',
    write: {
      friendly: (w) => [`I just had a spot open up ${w.opening || 'this week'} and thought of you!`, 'Want me to save it for you?'],
      short: (w) => [`I have an opening ${w.opening || 'this week'}. Want it?`],
    },
  },
  {
    id: 'went-elsewhere', category: 'winback', title: () => 'They went with someone else', fields: ['name'], tones: WARM,
    keywords: ['someone', 'else', 'competitor', 'switched', 'another', 'went', 'left', 'lost', 'chose'],
    subject: () => 'Thanks for considering me',
    write: {
      friendly: () => ['Totally understand, and thanks for letting me know.', 'If it doesn’t work out or you need a hand down the road, I’m always here.'],
      short: () => ['No worries at all, thanks for letting me know. I’m here if you ever need me.'],
    },
  },
];

// ---------- Spanish ----------
// Each moment in Spanish, written for Spanish rather than translated word by word. The English above stays the source of
// which moments exist, their fields and tones; these give the words. Keywords skip accents, since the search drops them.

const PRIVACY_LINE_ES = 'Para proteger la privacidad de todos, no hablamos en público sobre la atención de nadie.';
const CALL_LINE_ES = 'Nos encantaría hablar contigo. Por favor llama directamente a la oficina.';

const balEs = (w: W) => (w.amount ? `el saldo de ${w.amount}` : 'el saldo');
/** " de $120" when there's an amount, else nothing. */
const ifAny = (prefix: string, value: string) => (value ? `${prefix}${value}` : '');

interface SituationEs {
  title: (c: Context) => string;
  subject: (w: W) => string;
  hints?: Partial<Record<FieldId, string>>;
  keywords: string[];
  notWith?: string[];
  write: Partial<Record<Tone, Write>>;
}

const ES: Record<string, SituationEs> = {
  // ---------- Dinero ----------
  unpaid: {
    title: () => 'No te ha pagado',
    keywords: ['pago', 'pagar', 'pagado', 'debe', 'deuda', 'factura', 'vencido', 'saldo', 'cobrar', 'dinero', 'pendiente'],
    subject: (w) => `Factura por ${w.done}`,
    write: {
      friendly: (w) => [
        `Espero que estés muy bien. Solo un recordatorio amable sobre ${balEs(w)} por ${w.done}.`,
        w.payBy ? `Si me lo puedes mandar para ${w.payBy}, sería genial.` : 'Sé que es fácil que se pase.',
        '¿Quieres que te reenvíe la factura?',
      ],
      firm: (w) => [
        `Te escribo por ${balEs(w)} por ${w.done}. Ya está vencido.`,
        `Por favor mándalo para ${w.payBy || 'el fin de semana'}. Si algo lo está frenando, avísame y lo resolvemos.`,
      ],
      short: (w) => [`Un recordatorio rápido: ${balEs(w)} por ${w.done} sigue pendiente. ¿Me lo puedes mandar ${w.payBy ? `para ${w.payBy}` : 'cuando tengas un momento'}?`],
    },
  },
  'second-notice': {
    title: () => 'Sigue sin pagar después del recordatorio',
    keywords: ['segundo', 'otra', 'vez', 'sigue', 'ignora', 'final', 'aviso', 'recordatorio', 'pendiente', 'vencido', 'pago'],
    subject: () => 'Segundo recordatorio: tu saldo',
    write: {
      friendly: (w) => [
        `Te escribo otra vez por ${balEs(w)} por ${w.done}. Te mandé un recordatorio hace poco y todavía no lo veo.`,
        'Si el dinero está apretado ahorita, dime y buscamos una solución.',
        `Si no, ¿me lo puedes mandar ${w.payBy ? `para ${w.payBy}` : 'esta semana'}?`,
      ],
      firm: (w) => [
        `Este es mi segundo recordatorio sobre ${balEs(w)} por ${w.done}, y ya lleva bastante vencido.`,
        `Necesito el pago para ${w.payBy || 'el viernes'}. Después tendré que agregar un cargo por atraso y no podré tomar más ${w.vs}.`,
      ],
      short: (w) => [`Segundo recordatorio sobre ${balEs(w)} por ${w.done}. Por favor mándalo para ${w.payBy || 'el viernes'}. Gracias.`],
    },
  },
  discount: {
    title: () => 'Quiere un descuento',
    keywords: ['descuento', 'barato', 'rebaja', 'bajar', 'regatear', 'negociar', 'menos', 'cupon', 'precio', 'oferta'],
    subject: () => 'Sobre el precio',
    write: {
      friendly: (w) => w.offer
        ? ['¡Gracias por preguntar!', `Puedo ${w.offer} esta vez. Quiero que esto te funcione.`]
        : [
          '¡Gracias por preguntar! Entiendo perfecto que quieras ahorrar donde puedas.',
          'Mantengo mis precios lo más justos que puedo sin dejar de hacer bien el trabajo, así que esta vez no puedo bajarlo. Pero me encantaría atenderte.',
        ],
      firm: (w) => w.offer
        ? [`Puedo ${w.offer} solo esta vez.`, `Después vuelve a mi precio normal, que ya refleja el tiempo y el cuidado que pongo en cada ${w.v}.`]
        : ['Te agradezco la pregunta, pero mis precios son fijos y no hago descuentos.', `Reflejan el tiempo y el cuidado que pongo en cada ${w.v}. Con gusto te ayudo cuando quieras.`],
      short: (w) => [w.offer ? `Puedo ${w.offer} esta vez. ¿Te lo aparto?` : 'Gracias por preguntar. Mis precios son fijos, pero con gusto te ayudo cuando quieras.'],
    },
  },
  deposit: {
    title: (c) => `Depósito antes de ${VISIT_WORDS_ES[c.visit].theAppt}`,
    hints: { amount: '50' },
    keywords: ['deposito', 'apartar', 'lugar', 'adelantado', 'anticipo', 'reservar', 'reserva', 'prepago'],
    subject: (w) => `Para apartar tu ${w.appt}`,
    write: {
      friendly: (w) => [
        `¡Qué gusto agendarte${ifAny(' para ', w.when)}!`,
        w.amount ? `Para apartar tu lugar pido ${w.amount} por adelantado como depósito, y se descuenta de tu total.` : 'Para apartar tu lugar pido un pequeño depósito por adelantado, y se descuenta de tu total.',
        'En cuanto llegue, ya quedó todo.',
      ],
      firm: (w) => [
        `Para confirmar tu ${w.appt}${ifAny(' para ', w.when)}, necesito ${w.amount ? `un depósito de ${w.amount}` : 'el depósito'} por adelantado.`,
        'El lugar no queda apartado hasta que llegue, y se descuenta de tu total.',
      ],
      short: (w) => [`Para apartar tu ${w.appt}${ifAny(' para ', w.when)}, solo necesito ${w.amount ? `${w.amount} de depósito` : 'el depósito'}. Se descuenta de tu total.`],
    },
  },
  declined: {
    title: () => 'Su pago no pasó',
    keywords: ['rechazado', 'rechazo', 'tarjeta', 'rebotado', 'fallo', 'paso', 'banco', 'vencida', 'pago'],
    subject: () => 'Tu pago no pasó',
    write: {
      friendly: (w) => [
        `Te aviso que el pago${ifAny(' de ', w.amount)} por ${w.done} no me llegó.`,
        'Pasa todo el tiempo, casi siempre es una tarjeta vencida. ¿Puedes intentarlo otra vez o mandarlo de otra forma cuando puedas?',
      ],
      firm: (w) => [
        `El pago${ifAny(' de ', w.amount)} por ${w.done} fue rechazado.`,
        'Por favor mándalo de otra forma antes del fin de semana para quedar al corriente.',
      ],
      short: (w) => [`El pago${ifAny(' de ', w.amount)} por ${w.done} no pasó. ¿Lo intentas otra vez?`],
    },
  },
  'payment-plan': {
    title: () => 'Pide pagar en partes',
    keywords: ['plan', 'dividir', 'partes', 'plazos', 'despues', 'alcanza', 'mitad', 'tiempo', 'apretado', 'abonos'],
    subject: () => 'Pagar en partes',
    write: {
      friendly: (w) => [
        'Gracias por decírmelo con confianza, de verdad lo aprecio.',
        `Podemos dividir ${balEs(w)} en unos cuantos pagos. ¿Te funciona cada dos semanas?`,
      ],
      firm: (w) => [
        `Puedo dividir ${balEs(w)} en dos pagos: la mitad ahora y la otra mitad en dos semanas.`,
        `Necesito la primera mitad antes de ${w.nextAppt}.`,
      ],
      short: (w) => [`Claro, podemos dividir ${balEs(w)}. ¿La mitad ahora y la otra en dos semanas?`],
    },
  },
  refund: {
    title: () => 'Reembolso o devolución de dinero',
    hints: { amount: 'Déjalo vacío para ofrecer arreglarlo', what: 'el color no quedó igual' },
    keywords: ['reembolso', 'reembolsar', 'devolucion', 'devolver', 'dinero', 'regresar', 'disputa', 'contracargo'],
    subject: (w) => (w.amount ? 'Tu reembolso' : 'Sobre un reembolso'),
    write: {
      friendly: (w) => w.amount
        ? [`Siento mucho que no haya salido bien${ifAny(': ', w.what)}. Quiero que te sientas bien de haber trabajado conmigo.`, `Hoy te devuelvo ${w.amount}. Puede tardar unos días hábiles en aparecer.`]
        : [`Siento mucho que no haya salido bien${ifAny(': ', w.what)}. Quiero arreglarlo.`, `Antes de hablar de devolver dinero, ¿puedo ${w.fix}, sin costo? Si eso no te funciona, lo resolvemos juntos.`],
      firm: (w) => w.amount
        ? [`Puedo reembolsarte ${w.amount}. Te lo mando hoy, y puede tardar unos días hábiles en aparecer.`, 'Gracias por tu paciencia.']
        : ['En este caso no puedo ofrecer un reembolso.', `En cambio, me gustaría ${w.fix} sin costo. Dime qué te funciona.`],
      short: (w) => [w.amount ? `Perdón por eso. Hoy te reembolso ${w.amount}.` : `Perdón por eso. ¿Puedo ${w.fix} en lugar de eso, sin costo?`],
    },
  },

  // ---------- Horarios ----------
  reminder: {
    title: (c) => `Recuérdale su ${VISIT_WORDS_ES[c.visit].appt}`,
    keywords: ['recordar', 'recordatorio', 'confirmar', 'manana', 'proxima', 'pronto'],
    subject: (w) => `Recordatorio: tu ${w.appt} ${w.when ? `es ${w.when}` : 'se acerca'}`,
    write: {
      friendly: (w) => [`Te recuerdo que tu ${w.appt} es ${w.when || 'pronto'}. ¡Ya nos vemos!`, 'Contéstame aquí si necesitas cambiar algo.'],
      firm: (w) => [`Recordatorio: tu ${w.appt} es ${w.when || 'muy pronto'}.`, 'Si algo cambia, avísame por lo menos con un día de anticipación para poder llenar el espacio.'],
      short: (w) => [`Recordatorio: tu ${w.appt} es ${w.when || 'pronto'}. ¡Nos vemos!`],
    },
  },
  'running-late': {
    title: () => 'Vas tarde',
    keywords: ['tarde', 'retraso', 'atrasado', 'trafico', 'demora', 'atorado'],
    notWith: ['pago', 'pagos', 'pagar', 'pagado', 'pagando', 'factura', 'saldo', 'debe', 'deuda'],
    subject: () => 'Voy un poco tarde',
    write: {
      friendly: (w) => w.visit === 'order'
        ? [`Perdón, tu pedido viene ${w.late ? `como ${w.late}` : 'un poco'} atrasado.`, 'Te escribo en cuanto esté listo.']
        : [`Perdón, voy ${w.late ? `como ${w.late}` : 'unos minutos'} tarde.`, 'Llego lo antes posible. ¡Gracias por tu paciencia!'],
      firm: (w) => w.visit === 'order'
        ? [`Tu pedido viene ${w.late ? `como ${w.late}` : 'un poco'} atrasado. Perdón por eso.`, 'Te aviso en cuanto esté listo.']
        : [`Hoy voy ${w.late ? `como ${w.late}` : 'unos minutos'} tarde. Perdón por eso.`, 'Igual vamos a hacer todo lo que planeamos.'],
      short: (w) => w.visit === 'order'
        ? [`Tu pedido viene ${w.late ? `como ${w.late}` : 'un poco'} atrasado, ¡perdón! Te escribo cuando esté listo.`]
        : [`Voy ${w.late ? `como ${w.late}` : 'unos minutos'} tarde, ¡perdón! Ya voy en camino.`],
    },
  },
  reschedule: {
    title: (c) => `Tienes que mover su ${VISIT_WORDS_ES[c.visit].appt}`,
    keywords: ['reagendar', 'mover', 'cambiar', 'enfermo', 'emergencia', 'posponer', 'cambio'],
    subject: (w) => `Hay que mover tu ${w.appt}`,
    write: {
      friendly: (w) => [
        `Lo siento mucho, me surgió algo y tengo que mover tu ${w.appt}.`,
        w.newTime ? `¿Te serviría ${w.newTime}?` : '¿Qué día te queda mejor esta semana o la próxima?',
        'Gracias por ser flexible.',
      ],
      firm: (w) => [
        `Tengo que mover tu ${w.appt}, y perdón por el cambio.`,
        w.newTime ? `Tengo libre ${w.newTime}. ¿Te funciona?` : 'Mándame un par de horarios que te sirvan y aparto uno.',
      ],
      short: (w) => [`Perdón, tengo que mover tu ${w.appt}. ${w.newTime ? `¿Te sirve ${w.newTime}?` : '¿Qué otro horario te funciona?'}`],
    },
  },
  'no-show': {
    title: (c) => (c.visit === 'order' ? 'Nunca recogió su pedido' : 'No llegó'),
    keywords: ['llego', 'falto', 'vino', 'presento', 'aparecio', 'planton', 'olvido', 'recogio', 'recoger'],
    subject: (w) => (w.visit === 'order' ? 'Tu pedido está listo' : 'Hoy no nos vimos'),
    write: {
      friendly: (w) => w.visit === 'order'
        ? ['Tu pedido está listo y aquí te espera.', '¡Espero que todo esté bien! ¿Cuándo te queda bien pasar?']
        : ['Parece que hoy no nos vimos. ¡Espero que todo esté bien!', '¿Quieres que te busque otro horario?'],
      firm: (w) => w.visit === 'order'
        ? ['Tu pedido sigue aquí esperando a que lo recojas.', 'Por favor pasa por él a más tardar mañana. No lo puedo guardar mucho más.']
        : [`Hoy faltaste a tu ${w.appt} sin avisar.`, 'Con gusto te reagendo, pero la próxima vez necesito un día de aviso o tendré que cobrar el espacio.'],
      short: (w) => [w.visit === 'order' ? '¡Tu pedido está listo y te espera! ¿Cuándo pasas por él?' : '¡Hoy no nos vimos! ¿Quieres elegir otro horario?'],
    },
  },
  'late-cancel': {
    title: () => 'Canceló a última hora',
    hints: { amount: 'Cargo por cancelar, como 25' },
    keywords: ['cancelo', 'cancelar', 'cancelacion', 'ultima', 'hora', 'cargo'],
    subject: () => 'Sobre tu cancelación',
    write: {
      friendly: (w) => [
        'Gracias por avisarme, espero que todo esté bien.',
        w.amount ? `Solo para que sepas, como fue tan a última hora hay un cargo por cancelación de ${w.amount}.` : 'Te entiendo perfecto, así es la vida.',
        '¿Quieres elegir otro horario?',
      ],
      firm: (w) => [
        `Como cancelaste con menos de un día de anticipación, aplica ${w.amount ? `el cargo por cancelación tardía de ${w.amount}` : 'mi cargo por cancelación tardía'}.`,
        `Las cancelaciones tardías dejan un espacio que no puedo llenar, y esto lo mantiene justo para cada ${w.p}. Te mando la factura.`,
      ],
      short: (w) => [`Entendido, gracias por avisar. ${w.amount ? `Como fue a última hora, aplica el cargo por cancelación de ${w.amount}.` : '¿Quieres elegir otro horario?'}`],
    },
  },
  'booked-up': {
    title: () => 'Tienes la agenda llena',
    keywords: ['lleno', 'llena', 'agenda', 'ocupado', 'espacio', 'espera', 'disponible', 'horario'],
    subject: () => 'Mi próximo espacio libre',
    write: {
      friendly: (w) => [
        '¡Mil gracias por escribirme!',
        w.opening
          ? `Ahorita tengo la agenda llena, pero mi próximo espacio libre es ${w.opening}. ¿Te lo aparto?`
          : 'Ahorita tengo la agenda llena, pero puedo ponerte en mi lista de espera y escribirte en cuanto se abra un espacio.',
      ],
      firm: (w) => [
        `Ahorita tengo la agenda llena. ${w.opening ? `Lo más pronto que puedo es ${w.opening}.` : 'Puedo ponerte en mi lista de espera y avisarte cuando se abra algo.'}`,
        'Dime si te interesa.',
      ],
      short: (w) => [w.opening ? `Tengo la agenda llena, pero tengo libre ${w.opening}. ¿Lo quieres?` : 'Ahorita tengo la agenda llena. ¿Te pongo en mi lista de espera?'],
    },
  },

  // ---------- Molestos ----------
  unhappy: {
    title: () => 'No le gustó el trabajo',
    keywords: ['molesto', 'queja', 'quejarse', 'mal', 'contento', 'equivocado', 'calidad', 'rehacer', 'arreglar', 'enojado', 'decepcionado'],
    subject: () => 'Para arreglarlo',
    write: {
      friendly: (w) => [
        `Lo siento mucho ${w.what ? `por lo de ${w.what}` : 'que el resultado no te haya gustado'}. No es lo que quiero para ti.`,
        `Me encantaría arreglarlo. ¿Puedo ${w.fix}, sin costo?`,
      ],
      firm: (w) => [
        `Gracias por contarme ${w.what ? `lo de ${w.what}` : 'qué salió mal'}. Lo tomo en serio.`,
        `Me gustaría ${w.fix} sin costo. ¿Qué día te funciona?`,
      ],
      short: (w) => [`Perdón ${w.what ? `por lo de ${w.what}` : 'que no haya quedado bien'}. ¿Puedo ${w.fix}, sin costo?`],
    },
  },
  'my-mistake': {
    title: () => 'Te equivocaste en la cuenta o los papeles',
    hints: { what: 'la fecha de tu factura' },
    keywords: ['error', 'culpa', 'equivoque', 'perdon', 'disculpa', 'factura', 'recibo', 'papeles', 'fecha', 'cobre', 'cobro'],
    subject: () => 'Fue mi error',
    write: {
      friendly: (w) => [
        `Te debo una disculpa. ${w.what ? `Me equivoqué con ${w.what}` : 'Cometí un error'}, y es mi culpa.`,
        'Ya lo estoy corrigiendo y te mando una copia corregida. Gracias por tu paciencia.',
      ],
      firm: (w) => [
        `Fue mi error${ifAny(' con ', w.what)}, y lo siento.`,
        'Hoy te mando una copia corregida. Si se cobró algo mal, lo arreglo.',
      ],
      short: (w) => [`¡Fue mi error${ifAny(' con ', w.what)}, perdón! Te mando una copia corregida enseguida.`],
    },
  },
  'my-mistake-work': {
    title: (c) => (c.visit === 'order' ? 'Te equivocaste con su pedido' : 'Te equivocaste en el trabajo'),
    hints: { what: 'la parte que se me pasó' },
    keywords: ['error', 'culpa', 'equivoque', 'olvide', 'perdon', 'disculpa', 'rehacer', 'mal', 'rompi', 'dano'],
    subject: () => 'Fue mi error',
    write: {
      friendly: (w) => [
        `Te debo una disculpa. ${w.what ? `Me equivoqué con ${w.what}` : 'Cometí un error'}, y es mi culpa.`,
        `Me gustaría ${w.fix}, sin costo. ¿Cuándo te funciona?`,
      ],
      firm: (w) => [
        `Fue mi error${ifAny(' con ', w.what)}, y lo siento.`,
        `Voy a ${w.fix}, y no se te va a cobrar.`,
      ],
      short: (w) => [`¡Fue mi error${ifAny(' con ', w.what)}, perdón! Voy a ${w.fix} enseguida, sin costo.`],
    },
  },
  'bill-shock': {
    title: () => 'Está molesto por la cuenta',
    keywords: ['cuenta', 'caro', 'cobro', 'cobraste', 'mucho', 'cargo', 'factura', 'costo', 'alto'],
    subject: () => 'Sobre tu cuenta',
    write: {
      friendly: (w) => [
        `Gracias por preguntar por la cuenta${ifAny(' de ', w.amount)}. Con gusto te la explico.`,
        '¿Quieres que te mande el desglose de lo que incluye? Si algo no cuadra, lo corrijo.',
      ],
      firm: (w) => [
        `Entiendo que el total${ifAny(' de ', w.amount)} fue más de lo que esperabas.`,
        `Cubre todo lo que hablamos para ${w.thisV}. Con gusto te mando el desglose para que veas cada parte.`,
      ],
      short: (w) => [`Con gusto te explico la cuenta${ifAny(' de ', w.amount)}. ¿Te mando el desglose?`],
    },
  },
  'took-long': {
    title: () => 'Tardaste más de lo que dijiste',
    keywords: ['lento', 'tardo', 'tardando', 'demora', 'esperando', 'prometiste', 'espera'],
    subject: () => 'Perdón por la espera',
    write: {
      friendly: () => ['Perdón porque esto tardó más de lo que te dije. Sé que contabas con ello.', 'Gracias por tu paciencia. De aquí en adelante te mantengo al tanto en cada paso.'],
      firm: () => ['Tienes razón, esto se pasó del tiempo que te di, y lo siento.', 'Ahora es mi prioridad número uno, y te doy noticias a más tardar mañana.'],
      short: () => ['Perdón, esto está tardando más de lo que te dije. Es mi prioridad y pronto te doy noticias.'],
    },
  },
  rude: {
    title: () => 'Te está faltando el respeto',
    keywords: ['grosero', 'gritando', 'enojado', 'irrespetuoso', 'abusivo', 'amenaza', 'insulto', 'respeto'],
    subject: () => 'Nuestra conversación',
    write: {
      friendly: () => ['Entiendo tu frustración, y quiero ayudarte.', '¿Lo hablamos por teléfono? Creo que juntos lo podemos resolver.'],
      firm: () => ['Quiero ayudar a resolver esto, pero necesito que nos hablemos con respeto.', 'Cuando quieras hablarlo con calma, aquí estoy.'],
      short: () => ['Quiero ayudarte. Hablemos con respeto y lo resolvemos cuando quieras.'],
    },
  },

  // ---------- Reseñas y gracias ----------
  'ask-review': {
    title: () => 'Pedir una reseña',
    keywords: ['resena', 'google', 'estrellas', 'calificacion', 'opinion', 'yelp', 'pedir'],
    subject: () => 'Un pequeño favor',
    write: {
      friendly: (w) => [
        w.business ? `¡Gracias otra vez por elegir ${w.business}!` : '¡Gracias otra vez por elegirme!',
        `Si tienes un minuto, una reseña rápida significaría muchísimo para un negocio pequeño como el mío. Ayuda a que otros ${w.ps} me encuentren.`,
      ],
      short: () => ['¡Gracias otra vez! Si tienes un momento, una reseña rápida me ayudaría mucho.'],
    },
  },
  'good-review': {
    title: () => 'Responder una buena reseña',
    keywords: ['buena', 'excelente', 'cinco', 'positiva', 'bonita', 'cumplido', 'resena', 'responder'],
    subject: () => '',
    write: {
      friendly: (w) => w.health
        ? ['Gracias por tomarte el tiempo de dejar una reseña. Palabras así significan mucho para todo nuestro equipo.', PRIVACY_LINE_ES]
        : [`¡Muchísimas gracias${ifAny(', ', w.name)}! Fue un gusto trabajar contigo, y me alegra mucho que hayas quedado feliz.`, '¡Nos vemos la próxima!'],
      short: (w) => w.health
        ? ['Gracias por la reseña tan amable. Significa mucho para nuestro equipo.']
        : [`¡Gracias${ifAny(', ', w.name)}! Me alegra que hayas quedado feliz. Nos vemos la próxima.`],
    },
  },
  'bad-review': {
    title: () => 'Responder una mala reseña',
    keywords: ['mala', 'negativa', 'una', 'estrella', 'queja', 'publica', 'responder', 'resena', 'enojado'],
    subject: () => '',
    write: {
      friendly: (w) => w.health ? ['Gracias por tus comentarios. Tomamos en serio cada inquietud.', PRIVACY_LINE_ES, CALL_LINE_ES] : [
        `Gracias por tus comentarios${ifAny(', ', w.name)}. Siento mucho ${w.what ? `lo de ${w.what}` : 'que no haya sido la experiencia que esperabas'}.`,
        'De verdad me gustaría arreglarlo. Por favor escríbeme directamente para que lo hablemos.',
      ],
      firm: (w) => w.health ? ['Nos exigimos mucho y tomamos en serio cada inquietud.', PRIVACY_LINE_ES, CALL_LINE_ES] : [
        `Gracias por compartir esto${ifAny(', ', w.name)}. Siento mucho ${w.what ? `lo de ${w.what}` : 'que te hayas llevado una decepción'}.`,
        `Le pongo un estándar alto a cada ${w.v}, y me gustaría saber más. Por favor escríbeme directamente y haré lo posible por arreglarlo.`,
      ],
      short: (w) => [w.health
        ? 'Gracias por tus comentarios. No podemos hablar en línea sobre la atención de nadie, pero por favor llama a la oficina para que lo hablemos.'
        : `Siento leer esto${ifAny(', ', w.name)}. Por favor escríbeme directamente para arreglarlo.`],
    },
  },
  referral: {
    title: () => 'Agradecer una recomendación',
    keywords: ['recomendacion', 'recomendo', 'recomendar', 'amigo', 'amiga', 'mando', 'gracias', 'boca'],
    subject: () => '¡Gracias!',
    write: {
      friendly: (w) => [
        w.friend ? `¡Mil gracias por mandarme a ${w.friend}! Significa mucho.` : '¡Mil gracias por recomendarme! Significa mucho.',
        'Las recomendaciones son lo que hace crecer a un negocio pequeño como el mío. ¡Te debo una!',
      ],
      short: (w) => [w.friend ? `¡Gracias por mandarme a ${w.friend}! Significa mucho.` : '¡Gracias por recomendarme! Significa mucho.'],
    },
  },
  tip: {
    title: () => 'Agradecer una propina',
    keywords: ['propina', 'propinas', 'extra', 'generoso', 'generosa', 'gracias'],
    subject: () => '¡Gracias!',
    write: {
      friendly: () => ['¡Muchísimas gracias por la propina! Fue muy generoso de tu parte.', 'Significa mucho, y ya quiero verte la próxima vez.'],
      short: () => ['¡Mil gracias por la propina! De verdad lo aprecio.'],
    },
  },
  'first-timer': {
    title: (c) => `Agradecer a un ${PERSON_ES[c.person][0]} nuevo`,
    keywords: ['primera', 'primer', 'nuevo', 'nueva', 'gracias', 'bienvenida'],
    subject: (w) => (w.business ? `Gracias por elegir ${w.business}` : 'Gracias por elegirme'),
    write: {
      friendly: (w) => [
        w.business ? `¡Mil gracias por elegir ${w.business}! Espero que te haya encantado.` : '¡Mil gracias por elegirme! Espero que te haya encantado.',
        'Si hay algo que pueda hacer mejor, solo dime. Me encantaría volver a verte.',
      ],
      short: (w) => [w.business ? `¡Gracias por elegir ${w.business}! Espero verte pronto.` : '¡Gracias por elegirme! Espero verte pronto.'],
    },
  },

  // ---------- Decir que no o cambiar precios ----------
  'price-up': {
    title: () => 'Vas a subir tus precios',
    keywords: ['precio', 'precios', 'aumento', 'subir', 'subo', 'tarifas', 'caro'],
    subject: () => 'Un aviso sobre mis precios',
    write: {
      friendly: (w) => [
        'Quería avisarte antes de que cambie algo.',
        `A partir de ${w.starting || 'el próximo mes'}, ${w.service ? `mi precio por ${w.service}` : 'tu precio'} sube${w.price ? ` a ${w.price}` : ' un poco'}.`,
        'Mis costos han subido, y esto me permite seguir haciendo bien el trabajo. Gracias por seguir conmigo, significa mucho.',
      ],
      firm: (w) => [
        `A partir de ${w.starting || 'el próximo mes'}, ${w.service ? `mi precio por ${w.service} sube` : 'mis precios suben'}${w.price ? ` a ${w.price}` : ''}.`,
        `Esto aplica a todos mis ${w.ps}. Avísame si tienes alguna pregunta.`,
      ],
      short: (w) => [`Un aviso: a partir de ${w.starting || 'el próximo mes'}, ${w.service || 'tu precio'} ${w.service ? 'costará' : 'será'} ${w.price || 'un poco más'}. ¡Gracias por entender!`],
    },
  },
  'not-a-fit': {
    title: () => 'No haces ese tipo de trabajo',
    hints: { request: 'trabajo eléctrico' },
    keywords: ['no', 'hago', 'recomendar', 'alguien', 'fuera', 'especialidad', 'ofrezco', 'rechazar'],
    subject: () => 'Sobre lo que me pediste',
    write: {
      friendly: (w) => [
        '¡Gracias por pensar en mí!',
        `${w.request ? `${cap(w.request)} no es algo que yo haga` : 'Eso no es algo que yo haga'}, y no quisiera tomarlo y no hacerlo bien. Con gusto te recomiendo a alguien que sí.`,
      ],
      firm: (w) => [`Gracias por escribirme. ${w.request ? `${cap(w.request)} no está entre lo que ofrezco` : 'Eso no está entre lo que ofrezco'}, así que esta vez tengo que pasar.`, '¡Mucha suerte!'],
      short: (w) => [`¡Gracias por preguntar! ${w.request ? `No hago ${w.request}` : 'Eso no es algo que yo haga'}, pero con gusto te recomiendo a alguien que sí.`],
    },
  },
  'too-busy': {
    title: () => 'No puedes tomarlo ahora',
    keywords: ['ocupado', 'tiempo', 'rechazar', 'pasar', 'capacidad', 'puedo', 'lleno', 'agenda'],
    subject: () => 'Gracias por escribirme',
    write: {
      friendly: () => ['¡Mil gracias por pensar en mí!', 'Ahorita estoy a tope y no le puedo dar a esto la atención que merece. Ojalá me tengas en cuenta más adelante.'],
      firm: (w) => [`Gracias por escribirme. Ahorita no puedo tomar más ${w.vs}, así que tengo que pasar.`, 'Te deseo lo mejor.'],
      short: () => ['¡Gracias por pensar en mí! Ahorita no me da la agenda para tomar esto.'],
    },
  },
  'extra-work': {
    title: () => 'Quiere extras gratis',
    hints: { amount: 'Cargo extra, como 40' },
    keywords: ['extra', 'gratis', 'adicional', 'agregar', 'incluido', 'mas'],
    subject: () => 'Sobre el trabajo extra',
    write: {
      friendly: (w) => [
        `¡Con gusto te ayudo también con ${w.request || 'eso'}!`,
        `Está fuera de lo que planeamos para ${w.thisV}, así que sería ${w.amount ? `${w.amount} extra` : 'un poco extra'}. ¿Quieres que lo agregue?`,
      ],
      firm: (w) => [
        `${w.request ? cap(w.request) : 'Eso'} no es parte de lo que acordamos para ${w.thisV}.`,
        `Lo puedo agregar por ${w.amount ? `${w.amount} extra` : 'un cargo extra'}. Avísame y actualizo el total.`,
      ],
      short: (w) => [`Puedo hacer ${w.request || 'eso'} por ${w.amount ? `${w.amount} extra` : 'un pequeño cargo extra'}. ¿Lo agrego?`],
    },
  },
  policy: {
    title: () => 'Nueva regla de cancelación',
    keywords: ['regla', 'reglas', 'politica', 'cancelacion', 'terminos', 'aviso', 'cargo'],
    subject: () => 'Un pequeño cambio en las cancelaciones',
    write: {
      friendly: (w) => [
        'Un aviso rápido sobre cómo manejo las cancelaciones.',
        `A partir de ${w.starting || 'el próximo mes'}, voy a necesitar por lo menos 24 horas de aviso para cancelar o mover ${w.aAppt}.`,
        `Las cancelaciones tardías dejan un espacio que no puedo llenar, así que esto lo mantiene justo para cada ${w.p}. ¡Gracias por entender!`,
      ],
      firm: (w) => [
        `A partir de ${w.starting || 'el próximo mes'}, las cancelaciones necesitan por lo menos 24 horas de aviso.`,
        `Las cancelaciones tardías y las faltas tendrán un cargo. Esto lo mantiene justo para cada ${w.p}.`,
      ],
      short: (w) => [`Un aviso: a partir de ${w.starting || 'el próximo mes'}, necesito 24 horas de aviso para cancelar o mover ${w.aAppt}. ¡Gracias!`],
    },
  },
  'after-hours': {
    title: () => 'Te escribe tarde en la noche',
    keywords: ['noche', 'medianoche', 'mensajes', 'textos', 'horario', 'horas', 'limite', 'limites', 'semana', 'llamando', 'escribiendo'],
    subject: () => 'Mi horario',
    write: {
      friendly: (w) => [
        'Gracias por escribirme, siempre quiero ayudarte.',
        `Solo un aviso: contesto mensajes ${w.hours ? `en mi horario, ${w.hours}` : 'en horario de trabajo'}.`,
        'Lo que llegue tarde en la noche, lo contesto a primera hora del día siguiente.',
      ],
      firm: (w) => [
        `Contesto mensajes ${w.hours ? `en mi horario, ${w.hours}` : 'en horario de trabajo'}.`,
        'Los mensajes que lleguen después los contesto a la mañana siguiente. Gracias por entender.',
      ],
      short: (w) => [`Un aviso: contesto ${w.hours ? `en mi horario (${w.hours})` : 'en horario de trabajo'}. ¡Lo que llegue tarde lo contesto a la mañana siguiente!`],
    },
  },
  'part-ways': {
    title: () => 'Dejar de trabajar con alguien',
    keywords: ['despedir', 'terminar', 'dejar', 'parar', 'ya', 'basta', 'separar', 'cortar'],
    subject: () => 'De aquí en adelante',
    write: {
      friendly: (w) => [
        'Gracias por el tiempo que hemos trabajado juntos.',
        `Me di cuenta de que no soy la mejor opción para lo que necesitas, así que no voy a agendar más ${w.vs}. Con gusto te recomiendo a alguien que te quede mejor.`,
      ],
      firm: () => ['Decidí que lo mejor es que dejemos de trabajar juntos.', 'Lo que ya pagaste, lo termino o te lo devuelvo. Te deseo lo mejor.'],
      short: () => ['Decidí que lo mejor es dejar de trabajar juntos. Gracias por entender, y te deseo lo mejor.'],
    },
  },

  // ---------- Recuperar clientes ----------
  'miss-you': {
    title: () => 'Hace tiempo que no lo ves',
    keywords: ['tiempo', 'extrano', 'visto', 'volver', 'regresar', 'inactivo', 'meses'],
    subject: () => '¡Ha pasado un tiempo!',
    write: {
      friendly: (w) => ['Ha pasado un tiempo, ¡y justo estaba pensando en ti!', `Si quieres ${w.again}, me encantaría verte.`],
      short: (w) => [`¡Ha pasado un tiempo! ¿Quieres ${w.again}?`],
    },
  },
  'quote-quiet': {
    title: () => 'Nunca contestó tu cotización',
    keywords: ['cotizacion', 'presupuesto', 'contesto', 'respuesta', 'seguimiento', 'propuesta', 'desaparecio'],
    subject: () => 'Seguimiento de tu cotización',
    write: {
      friendly: (w) => [`Solo quería saber qué te pareció la cotización que te mandé${ifAny(' de ', w.item)}.`, '¿Tienes alguna pregunta? Con gusto ajusto lo que haga falta para que te funcione.'],
      firm: (w) => [`Te escribo por la cotización${ifAny(' de ', w.item)}. Puedo mantener ese precio hasta el fin de semana.`, 'Avísame si quieres seguir adelante.'],
      short: (w) => [`¿Qué te pareció la cotización${ifAny(' de ', w.item)}? Con gusto te respondo cualquier pregunta.`],
    },
  },
  'went-quiet': {
    title: () => 'Dejó de contestar',
    keywords: ['callado', 'desaparecio', 'respuesta', 'contesta', 'contestar', 'silencio', 'responde'],
    subject: () => 'Solo para saber cómo vas',
    write: {
      friendly: (w) => ['Solo paso a saludar, ¡sin presión!', `Si todavía quieres ${w.setUp}, aquí estoy cuando quieras.`],
      firm: () => ['Como no he sabido de ti, voy a suponer que no es buen momento y lo dejo aquí por ahora.', 'Si algo cambia, contéstame aquí y lo retomamos.'],
      short: () => ['¿Todavía te interesa? Contéstame aquí cuando quieras.'],
    },
  },
  opening: {
    title: () => 'Tienes un espacio libre',
    keywords: ['espacio', 'libre', 'disponible', 'hueco', 'lugar', 'llenar', 'semana'],
    subject: () => 'Tengo un espacio libre',
    write: {
      friendly: (w) => [`¡Se me abrió un espacio ${w.opening || 'esta semana'} y pensé en ti!`, '¿Quieres que te lo aparte?'],
      short: (w) => [`Tengo un espacio libre ${w.opening || 'esta semana'}. ¿Lo quieres?`],
    },
  },
  'went-elsewhere': {
    title: () => 'Se fue con alguien más',
    keywords: ['alguien', 'competencia', 'cambio', 'otro', 'otra', 'fue', 'perdi', 'eligio'],
    subject: () => 'Gracias por considerarme',
    write: {
      friendly: () => ['Te entiendo perfecto, y gracias por avisarme.', 'Si no funciona o necesitas una mano más adelante, aquí estoy siempre.'],
      short: () => ['No te preocupes, gracias por avisarme. Aquí estoy si algún día me necesitas.'],
    },
  },
};

const spanish = (situation: Situation, lang: Lang = getLang()) => (lang === 'es' ? ES[situation.id] : undefined);

/** The moment's name in the current language. */
export const situationTitle = (situation: Situation, c: Context) => (spanish(situation) ?? situation).title(c);

/** A detail's placeholder for this moment, where the shared one would read oddly. */
export const hintFor = (situation: Situation, id: FieldId) => (spanish(situation) ?? situation).hints?.[id] ?? fieldOf(id).placeholder;

export const situationsIn = (category: CategoryId) => SITUATIONS.filter((s) => s.category === category);

/** Health review replies stay generic, so there's nothing to fill in. */
export const fieldsFor = (situation: Situation, c: Context): FieldId[] => (situation.public && c.health ? [] : situation.fields);
export const situationById = (id: string) => SITUATIONS.find((s) => s.id === id);

// ---------- Putting the message together ----------

/** Collapses stray spaces and the space-before-comma a blank detail can leave behind. */
const tidy = (s: string) => s.replace(/[ \t]+/g, ' ').replace(/ ([,.!?])/g, '$1').trim();

/** Spanish joins "de el" into "del" and "a el" into "al" when a typed detail starts with "el" ("a partir de el viernes"). */
const tidyEs = (s: string) => tidy(s).replace(/\bde el\b/g, 'del').replace(/\ba el\b/g, 'al');

const CLOSINGS: Record<Tone, string> = { friendly: 'Thanks so much', firm: 'Thank you', short: 'Thanks' };
const CLOSINGS_ES: Record<Tone, string> = { friendly: 'Mil gracias', firm: 'Gracias', short: 'Gracias' };

export interface Reply {
  subject: string;
  body: string;
}

/** An English/Spanish pair a detail can be swapped between, like a tapped chip or a kind of work. */
export type WordPair = [en: string, es: string];

/** Tapped chips (and the extra pairs given) switch to the language the message goes out in; typed words stay as typed. */
function inLanguage(details: Details, lang: Lang, extra: WordPair[]): Details {
  const out: Details = { ...details };
  for (const [key, value] of Object.entries(details) as [FieldId, string][]) {
    const enChips = FIELDS[key].chips ?? [];
    const esChips = FIELDS_ES[key].chips ?? [];
    const pairs: WordPair[] = [...enChips.map((en, i): WordPair => [en, esChips[i] ?? en]), ...extra];
    const typed = value.trim().toLowerCase();
    const hit = pairs.find(([en, es]) => en.toLowerCase() === typed || es.toLowerCase() === typed);
    if (hit) out[key] = lang === 'es' ? hit[1] : hit[0];
  }
  return out;
}

export function writeReply(
  situation: Situation, details: Details, context: Context, tone: Tone, channel: Channel,
  lang: Lang = getLang(), pairs: WordPair[] = [],
): Reply {
  const w = words(inLanguage(details, lang, pairs), context, lang);
  const es = spanish(situation, lang);
  const use = situation.tones.includes(tone) ? tone : situation.tones[0];
  const clean = es ? tidyEs : tidy;
  const paragraphs = ((es ?? situation).write[use]!(w).filter(Boolean) as string[]).map(clean);
  const subject = clean((es ?? situation).subject(w));

  if (situation.public) {
    return { subject, body: [paragraphs.join(' '), w.owner].filter(Boolean).join('\n\n') };
  }

  if (channel === 'email') {
    const signature = [w.owner, w.business].filter(Boolean);
    const thanks = (es ? CLOSINGS_ES : CLOSINGS)[use];
    const closing = signature.length ? `${thanks},\n${signature.join('\n')}` : `${thanks}.`;
    const greeting = es ? (w.name ? `Hola, ${w.name}:` : 'Hola:') : `Hi ${w.name || 'there'},`;
    return { subject, body: [greeting, ...paragraphs, closing].join('\n\n') };
  }

  const hello = es
    ? (use === 'firm' ? `Hola${w.name ? `, ${w.name}` : ''}.` : `¡Hola${w.name ? `, ${w.name}` : ''}!`)
    : use === 'firm' ? `Hi ${w.name || 'there'}.` : `Hi ${w.name || 'there'}!`;
  const sign = use === 'short' ? w.owner || w.business : [w.owner, w.business].filter(Boolean).join(es ? ' de ' : ' at ');
  return { subject, body: [`${hello} ${paragraphs.join(' ')}`, sign].filter(Boolean).join('\n\n') };
}

// ---------- "Something else": closest situations by keyword ----------

const STOP = new Set([
  'the', 'a', 'an', 'my', 'i', 'to', 'is', 'it', 'they', 'them', 'their', 'he', 'she', 'his', 'her', 'and', 'of', 'for', 'on', 'in', 'me', 'you', 'was', 'be', 'have', 'has', 'with', 'at', 'this', 'that', 'what', 'how', 'do', 'say', 'want', 'wants', 'customer', 'client',
  'el', 'la', 'los', 'las', 'un', 'una', 'mi', 'yo', 'de', 'del', 'es', 'lo', 'le', 'les', 'su', 'sus', 'que', 'se', 'te', 'y', 'en', 'con', 'por', 'para', 'al', 'quiere', 'quieren', 'cliente', 'clientes', 'como', 'dice', 'decir',
]);

// Accents dropped so "cancelación" matches "cancelacion".
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Best guesses first; empty when nothing lines up. Words match on their start, so "cancel" finds "cancelled". */
export function matchSituations(query: string, limit = 3): Situation[] {
  const typed = norm(query).split(' ').filter((t) => t.length > 1 && !STOP.has(t));
  if (!typed.length) return [];
  const scored = SITUATIONS.map((s, order) => {
    const title = norm(situationTitle(s, { visit: 'appointment', person: 'customer', business: '', owner: '' })).split(' ');
    // Both languages' keywords count, so a Spanish speaker typing in English (or the other way) still finds it.
    const keywords = [...s.keywords, ...ES[s.id].keywords];
    let score = 0;
    if ([...(s.notWith ?? []), ...(ES[s.id].notWith ?? [])].some((x) => typed.includes(x))) return { s, score, order };
    for (const t of typed) {
      if (keywords.some((k) => k === t)) score += 3;
      else if (t.length >= 3 && keywords.some((k) => k.startsWith(t) || (k.length >= 4 && t.startsWith(k)))) score += 2;
      if (t.length >= 3 && title.some((x) => x.length >= 3 && x.startsWith(t))) score += 1;
    }
    return { s, score, order };
  });
  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((x) => x.s);
}

// ---------- "Paste their message" ----------

/** The closest existing card for a pasted message, shown when there's no written reply. Grows with the card set. */
export const suggestCard = (message: string): Situation | null => matchSituations(message, 1)[0] ?? null;

// ---------- Saved draft ----------

/** Where they are in the helper, saved as they go so a reload or the back gesture keeps their place. */
export interface ReplyDraft {
  category: CategoryId;
  situationId: string;
  details: Details;
  tone: Tone;
  channel: Channel;
  /** Their own edit of the message, or null to show the written one. */
  edited: string | null;
  query: string;
  /** The language the message goes out in; unset means the language the app is in. */
  sendIn?: Lang;
  /** Finished messages kept on this phone to copy again, newest first. */
  saved: SavedReply[];
}

export interface SavedReply {
  id: string;
  /** The moment it was written for, like "Your prices are going up". */
  title: string;
  lang: Lang;
  channel: Channel;
  subject: string;
  body: string;
  /** Epoch ms. */
  at: number;
}

export const MAX_SAVED = 50;

export const BLANK_DRAFT: ReplyDraft = { category: 'money', situationId: '', details: {}, tone: 'friendly', channel: 'text', edited: null, query: '', saved: [] };

const readSaved = (v: unknown): SavedReply[] =>
  (Array.isArray(v) ? v : [])
    .filter((x): x is SavedReply => !!x && typeof x === 'object'
      && isString(x.id) && isString(x.title) && isString(x.subject) && isString(x.body) && typeof x.at === 'number')
    .map((x) => ({ ...x, lang: x.lang === 'es' ? 'es' : 'en', channel: x.channel === 'email' ? 'email' : 'text' } as SavedReply))
    .slice(0, MAX_SAVED);

const isString = (v: unknown): v is string => typeof v === 'string';

/** Older or hand-edited saves can hold anything, so each part is checked and falls back to blank. */
export function readDraft(saved: unknown): ReplyDraft {
  if (!saved || typeof saved !== 'object') return BLANK_DRAFT;
  const d = saved as Record<string, unknown>;
  const details: Details = {};
  if (d.details && typeof d.details === 'object') {
    for (const [id, value] of Object.entries(d.details)) if (id in FIELDS && isString(value)) details[id as FieldId] = value;
  }
  return {
    category: CATEGORIES.some((c) => c.id === d.category) ? (d.category as CategoryId) : BLANK_DRAFT.category,
    situationId: isString(d.situationId) && situationById(d.situationId) ? d.situationId : '',
    details,
    tone: TONE_IDS.includes(d.tone as Tone) ? (d.tone as Tone) : BLANK_DRAFT.tone,
    channel: d.channel === 'email' ? 'email' : 'text',
    edited: isString(d.edited) ? d.edited : null,
    query: isString(d.query) ? d.query : '',
    sendIn: d.sendIn === 'en' || d.sendIn === 'es' ? d.sendIn : undefined,
    saved: readSaved(d.saved),
  };
}

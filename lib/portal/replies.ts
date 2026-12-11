// The free reply helper: tricky customer moments, the few details each one needs, and the message for each tone.
// Everything is filled in on the device from these templates. Pure on purpose: no store, no DOM, so it can be tested alone.
// Templates speak in the owner's words through `visit` (appointment, job, order...) and `person` (client, customer...).
// Public repo: every example name is invented.
import type { Person, Visit } from './kinds';
import { readNumber } from './tools/idea';

export type Tone = 'friendly' | 'firm' | 'short';
export type Channel = 'text' | 'email';
export type CategoryId = 'money' | 'schedule' | 'upset' | 'thanks' | 'no' | 'winback';
export type FieldId =
  | 'name' | 'amount' | 'payBy' | 'when' | 'late' | 'newTime' | 'opening' | 'offer'
  | 'price' | 'starting' | 'what' | 'request' | 'friend' | 'item';

export const TONES: { id: Tone; label: string }[] = [
  { id: 'friendly', label: 'Friendly' },
  { id: 'firm', label: 'Firm' },
  { id: 'short', label: 'Short' },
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

export const FIELDS: Record<FieldId, Field> = {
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
  what: { label: 'What it was about', placeholder: 'the bathroom grout' },
  request: { label: 'What they asked for', placeholder: 'an extra room' },
  friend: { label: 'Who they sent your way', placeholder: 'Jordan' },
  item: { label: 'What the quote was for', placeholder: 'the fence repair' },
};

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
  what: string;
  request: string;
  friend: string;
  item: string;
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

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Trims and drops trailing punctuation so "Friday." doesn't end up as "by Friday..". */
const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().replace(/[.,!?;:]+$/, '');

/** "The bathroom grout" reads as "the bathroom grout" mid-sentence; "TV mount" stays as typed. */
const lowerStart = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

const dollars = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 !== 0 ? 2 : 0, maximumFractionDigits: 2 })}`;

const AMOUNT_PROBLEM = {
  nan: 'Just the number, like 120 or 1,250.50',
  negative: 'Can’t be below zero',
  zero: 'More than 0, or leave it blank',
  huge: 'That looks too big. Check for an extra zero',
} as const;

function readAmount(raw: string): { value: number } | { problem: string } {
  const n = readNumber(raw);
  if (!n.ok) return { problem: AMOUNT_PROBLEM[n.reason === 'empty' ? 'nan' : n.reason] };
  if (n.value === 0) return { problem: AMOUNT_PROBLEM.zero };
  if (/\.\d{3,}$/.test(raw.trim())) return { problem: 'Up to 2 decimals' };
  return { value: n.value };
}

/** "$1,250.50" or "17,50" as dollars; '' when blank or not a usable amount (the details screen says why). */
export function formatMoney(raw: string | undefined): string {
  if (!raw?.trim()) return '';
  const a = readAmount(raw);
  return 'value' in a ? dollars(a.value) : '';
}

type Offer = { free: true } | { percent: number } | { off: number };

/** "free", "10%", "$20", "$20 off" or a plain "20" (dollars). Blank keeps their price. */
function readOffer(raw: string): Offer | { problem: string } | null {
  const s = clean(raw).toLowerCase();
  if (!s) return null;
  if (/^(for )?free( of charge)?$|^no charge$/.test(s)) return { free: true };
  const bare = s.replace(/\s*off$/, '');
  const percent = bare.endsWith('%');
  const a = readAmount(bare.replace(/\s*%$/, ''));
  if ('problem' in a) return { problem: a.problem === AMOUNT_PROBLEM.nan ? 'A number, a percent like 10%, or free' : a.problem };
  if (!percent) return { off: a.value };
  if (a.value > 100) return { problem: 'Up to 100%' };
  return a.value === 100 ? { free: true } : { percent: a.value };
}

/** Finishes "I can do ___ this time": "10% off", "$20 off", "it for free". */
export function formatOffer(raw: string | undefined): string {
  const o = readOffer(raw ?? '');
  if (!o || 'problem' in o) return '';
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

function words(d: Details, c: Context): W {
  const vw = VISIT_WORDS[c.visit];
  return {
    name: cap(clean(d.name)),
    amount: formatMoney(d.amount),
    payBy: clean(d.payBy),
    when: clean(d.when),
    late: clean(d.late),
    newTime: clean(d.newTime),
    opening: clean(d.opening),
    offer: formatOffer(d.offer),
    price: formatMoney(d.price),
    starting: clean(d.starting),
    what: lowerStart(clean(d.what)),
    request: lowerStart(clean(d.request)),
    friend: cap(clean(d.friend)),
    item: lowerStart(clean(d.item)),
    visit: c.visit,
    v: c.visit,
    vs: vw.plural,
    appt: vw.appt,
    aAppt: vw.aAppt,
    done: vw.done,
    each: vw.each,
    p: c.person,
    ps: `${c.person}s`,
    fix: vw.fix,
    again: vw.again,
    setUp: vw.setUp,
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
  line: string;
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
  { id: 'money', label: () => 'Money', line: 'Unpaid, discounts, deposits' },
  { id: 'schedule', label: () => 'Scheduling', line: 'Running late, moving, no-shows' },
  { id: 'upset', label: (c) => `A ${c.person} is upset`, line: 'Complaints and mistakes' },
  { id: 'thanks', label: () => 'Reviews and thanks', line: 'Asking, replying, thank-yous' },
  { id: 'no', label: () => 'Saying no or changing prices', line: 'Price changes, extras, policies' },
  { id: 'winback', label: () => 'Winning them back', line: 'Quiet, gone, or never replied' },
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
    id: 'price-up', category: 'no', title: () => 'Your prices are going up', fields: ['name', 'price', 'starting'], tones: ALL,
    keywords: ['price', 'prices', 'increase', 'raise', 'raising', 'rates', 'expensive'],
    subject: () => 'A heads up on pricing',
    write: {
      friendly: (w) => [
        'I wanted to give you a heads up before anything changes.',
        `Starting ${w.starting || 'next month'}, my price for ${w.each} goes up${w.price ? ` to ${w.price}` : ' a little'}.`,
        'Costs have gone up on my end, and this lets me keep doing the work right. Thanks for sticking with me, it means a lot.',
      ],
      firm: (w) => [
        `Starting ${w.starting || 'next month'}, my prices are going up${w.price ? ` and ${w.each} will be ${w.price}` : ''}.`,
        `This applies to all my ${w.ps}. Let me know if you have any questions.`,
      ],
      short: (w) => [`Heads up, starting ${w.starting || 'next month'} ${w.each} will be ${w.price || 'a little more'}. Thanks for understanding!`],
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

export const situationsIn = (category: CategoryId) => SITUATIONS.filter((s) => s.category === category);

/** Health review replies stay generic, so there's nothing to fill in. */
export const fieldsFor = (situation: Situation, c: Context): FieldId[] => (situation.public && c.health ? [] : situation.fields);
export const situationById = (id: string) => SITUATIONS.find((s) => s.id === id);

// ---------- Putting the message together ----------

/** Collapses stray spaces and the space-before-comma a blank detail can leave behind. */
const tidy = (s: string) => s.replace(/[ \t]+/g, ' ').replace(/ ([,.!?])/g, '$1').trim();

const CLOSINGS: Record<Tone, string> = { friendly: 'Thanks so much', firm: 'Thank you', short: 'Thanks' };

export interface Reply {
  subject: string;
  body: string;
}

export function writeReply(situation: Situation, details: Details, context: Context, tone: Tone, channel: Channel): Reply {
  const w = words(details, context);
  const use = situation.tones.includes(tone) ? tone : situation.tones[0];
  const paragraphs = (situation.write[use]!(w).filter(Boolean) as string[]).map(tidy);
  const subject = tidy(situation.subject(w));

  if (situation.public) {
    return { subject, body: [paragraphs.join(' '), w.owner].filter(Boolean).join('\n\n') };
  }

  if (channel === 'email') {
    const signature = [w.owner, w.business].filter(Boolean);
    const closing = signature.length ? `${CLOSINGS[use]},\n${signature.join('\n')}` : `${CLOSINGS[use]}.`;
    return { subject, body: [`Hi ${w.name || 'there'},`, ...paragraphs, closing].join('\n\n') };
  }

  const hello = use === 'firm' ? `Hi ${w.name || 'there'}.` : `Hi ${w.name || 'there'}!`;
  const sign = use === 'short' ? w.owner || w.business : [w.owner, w.business].filter(Boolean).join(' at ');
  return { subject, body: [`${hello} ${paragraphs.join(' ')}`, sign].filter(Boolean).join('\n\n') };
}

// ---------- "Something else": closest situations by keyword ----------

const STOP = new Set(['the', 'a', 'an', 'my', 'i', 'to', 'is', 'it', 'they', 'them', 'their', 'he', 'she', 'his', 'her', 'and', 'of', 'for', 'on', 'in', 'me', 'you', 'was', 'be', 'have', 'has', 'with', 'at', 'this', 'that', 'what', 'how', 'do', 'say', 'want', 'wants', 'customer', 'client']);

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Best guesses first; empty when nothing lines up. Words match on their start, so "cancel" finds "cancelled". */
export function matchSituations(query: string, limit = 3): Situation[] {
  const typed = norm(query).split(' ').filter((t) => t.length > 1 && !STOP.has(t));
  if (!typed.length) return [];
  const scored = SITUATIONS.map((s, order) => {
    const title = norm(s.title({ visit: 'appointment', person: 'customer', business: '', owner: '' })).split(' ');
    let score = 0;
    if (s.notWith?.some((x) => typed.includes(x))) return { s, score, order };
    for (const t of typed) {
      if (s.keywords.some((k) => k === t)) score += 3;
      else if (t.length >= 3 && s.keywords.some((k) => k.startsWith(t) || (k.length >= 4 && t.startsWith(k)))) score += 2;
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
}

export const BLANK_DRAFT: ReplyDraft = { category: 'money', situationId: '', details: {}, tone: 'friendly', channel: 'text', edited: null, query: '' };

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
    tone: TONES.some((t) => t.id === d.tone) ? (d.tone as Tone) : BLANK_DRAFT.tone,
    channel: d.channel === 'email' ? 'email' : 'text',
    edited: isString(d.edited) ? d.edited : null,
    query: isString(d.query) ? d.query : '',
  };
}

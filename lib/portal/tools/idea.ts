// Idea starter: the free tool for someone with an idea and no business yet.
// Everything here is pure: the price math, the first-10 prompts, the checklist and the ask message.
// Prices come only from the owner's own numbers; nothing here claims a market rate.
import type { Kind } from '@/lib/portal/kinds';

export type AskStatus = 'not' | 'asked' | 'yes' | 'later';
export type CheckId =
  | 'name' | 'prices' | 'paid' | 'bank' | 'rules' | 'cottage' | 'dba' | 'ein' | 'insurance' | 'taxes' | 'google' | 'post' | 'reviews';
/** What one price covers. 'kind' is their kind of work's own word (appointment, class, order…). */
export type Unit = 'kind' | 'job' | 'hour' | 'item';

export interface IdeaPlan {
  /** Finishes "I'm starting…", e.g. "a dog walking business". Missing means use the guess; '' means they skipped it. */
  what?: string;
  /** Missing means the default for their kind of work. */
  unit?: Unit;
  /** Kept as typed so a half-typed "1." survives a reload; parsed by readNumber. */
  hours: string;
  costs: string;
  pay: string;
  /** Product mode: what one batch costs to make, how many it makes, and hands-on minutes per item. */
  batchCost: string;
  perBatch: string;
  itemMinutes: string;
  /** Share of their pay added on top for slow weeks and taxes, 0 to 0.3. */
  cushion: number;
  /** How many of the unit they picture selling in a week. */
  jobsPerWeek: number;
  /** Monthly side-hustle goal for the reality line, in dollars. */
  goal: number;
  people: { name: string; status: AskStatus }[];
  done: CheckId[];
  /** Whether the suggested ask message mentions their price. */
  sharePrice: boolean;
  /** Their edited "What to say" message, without a name. Missing means use the suggested one. */
  message?: string;
}

export const CUSHIONS = [0, 0.1, 0.2, 0.3];
export const SLOT_COUNT = 10;
export const MIN_HOURS = 0.25;
export const MAX_PRICE = 100_000;
const MAX_INPUT = 100_000;
const DEFAULT_GOAL = 500;

export const STATUSES: { id: AskStatus; label: string }[] = [
  { id: 'not', label: 'Not asked' },
  { id: 'asked', label: 'Asked' },
  { id: 'yes', label: 'Said yes' },
  { id: 'later', label: 'Not now' },
];

export type CheckLink = { label: string; href: string } | { label: string; to: 'price' };

export const CHECKS: { id: CheckId; title: string; line: string; links?: CheckLink[]; food?: true }[] = [
  { id: 'name', title: 'Pick a name', line: 'Short and easy to say. Check nobody nearby already uses it.' },
  {
    id: 'prices', title: 'Write a simple price list', line: 'Two or three options is plenty.',
    links: [{ label: 'Work out your price', to: 'price' }, { label: 'Send quotes with the free Quote maker', href: '/portal/desk/quote' }],
  },
  { id: 'paid', title: 'Pick a way to get paid', line: 'Cash, a payment app or card. Have it ready before the first job.' },
  {
    id: 'bank', title: 'Open a separate bank account', line: 'Keep business money apart from your own. Tax time gets much easier.',
    links: [{ label: 'SBA: business bank accounts', href: 'https://www.sba.gov/business-guide/launch-your-business/open-business-bank-account' }],
  },
  { id: 'rules', title: 'Check your city’s rules', line: 'Some work needs a license, permit or insurance. Your city or county website will say.' },
  {
    id: 'cottage', food: true, title: 'Check your state’s cottage food rules',
    line: 'Selling food made at home has its own rules in each state. Your state’s agriculture or health department will say.',
    links: [{ label: 'SBA: licenses and permits', href: 'https://www.sba.gov/business-guide/launch-your-business/apply-licenses-permits' }],
  },
  {
    id: 'dba', title: 'Register your business name', line: 'Using a name other than your own? File a DBA with your city, county or state.',
    links: [{ label: 'SBA: register your business', href: 'https://www.sba.gov/business-guide/launch-your-business/register-your-business' }],
  },
  {
    id: 'ein', title: 'Get an EIN if you need one', line: 'It’s a free tax number from the IRS. You need it if you’ll hire, or if your bank asks.',
    links: [{ label: 'IRS: do you need an EIN?', href: 'https://www.irs.gov/businesses/small-businesses-self-employed/do-you-need-an-ein' }],
  },
  {
    id: 'insurance', title: 'Ask about simple insurance', line: 'A basic liability policy can be cheap. Ask an agent what fits your kind of work.',
    links: [{ label: 'SBA: business insurance', href: 'https://www.sba.gov/business-guide/launch-your-business/get-business-insurance' }],
  },
  {
    id: 'taxes', title: 'Set money aside for taxes', line: 'Move a share of every payment into savings so tax time isn’t a surprise.',
    links: [{ label: 'IRS: self-employed tax center', href: 'https://www.irs.gov/businesses/small-businesses-self-employed/self-employed-individuals-tax-center' }],
  },
  { id: 'google', title: 'Set up a Google Business Profile', line: 'It’s free and puts you on Google Maps for people nearby.' },
  { id: 'post', title: 'Post where your people are', line: 'A neighborhood group, your own page, a group chat. Say what you do and how to book.' },
  {
    id: 'reviews', title: 'Ask your first 3 customers for a review', line: 'Right after a good job, while it’s fresh.',
    links: [{ label: 'Make a free review card', href: '/portal/desk/review-card' }],
  },
];

const FOOD_WORDS = /bak|cake|cookie|bread|pie|food|meal|jam|candy|sweet|treat|snack|cater|chef|tamale|salsa/i;

/** The checklist for them: the food rules only show for food kinds or food ideas. */
export function checksFor(kind: Kind, what: string) {
  const food = kind.group === 'Food and drink' || FOOD_WORDS.test(what);
  return CHECKS.filter((c) => !c.food || food);
}

/** Who to think of for each of the ten slots, two per group. */
export const SLOT_GROUPS: { title: string; prompts: [string, string] }[] = [
  { title: 'Friends and family', prompts: ['A friend who’ll tell you the truth', 'Family with a busy week'] },
  { title: 'Neighbors', prompts: ['Someone on your street', 'Someone in your building or block'] },
  { title: 'Old coworkers', prompts: ['Someone from a past job', 'Someone who always needed a hand'] },
  { title: 'Local groups', prompts: ['A club, team or group chat', 'A parent from school or practice'] },
  { title: 'People who already asked', prompts: ['Someone who asked about it', 'Someone who said “you should do this”'] },
];

export function emptyPlan(): IdeaPlan {
  return {
    hours: '', costs: '', pay: '', batchCost: '', perBatch: '', itemMinutes: '', cushion: 0.2, jobsPerWeek: 5, goal: DEFAULT_GOAL,
    people: Array.from({ length: SLOT_COUNT }, () => ({ name: '', status: 'not' as AskStatus })),
    done: [], sharePrice: true,
  };
}

/** Makers who sell orders get per-item pricing first; they can still switch. */
export const defaultUnit = (kind: Kind): Unit => (kind.visit === 'order' ? 'item' : 'kind');

/** Their unit, with 'kind' folded into 'job' when their kind's word is already "job". */
export function unitOf(plan: IdeaPlan, kind: Kind): Unit {
  const unit = plan.unit ?? defaultUnit(kind);
  return unit === 'kind' && kind.visit === 'job' ? 'job' : unit;
}

export const unitWord = (unit: Unit, kind: Kind): string => (unit === 'kind' ? kind.visit : unit);

const COUNT_LIMITS: Record<Unit, { max: number; step: number }> = {
  kind: { max: 40, step: 1 }, job: { max: 40, step: 1 }, hour: { max: 80, step: 1 }, item: { max: 1000, step: 5 },
};
export const countLimits = (unit: Unit) => COUNT_LIMITS[unit];

export const clampCount = (n: number, unit: Unit = 'job') =>
  Math.min(COUNT_LIMITS[unit].max, Math.max(1, Math.round(Number.isFinite(n) ? n : 1)));

const UNITS: Unit[] = ['kind', 'job', 'hour', 'item'];

/** Fills any gaps and drops wrong types, so a plan saved by an older build (or hand-edited storage) never breaks the screen. */
export function readPlan(saved: unknown): IdeaPlan {
  const base = emptyPlan();
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return base;
  const raw = saved as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  const goal = num(raw.goal);
  return {
    what: typeof raw.what === 'string' ? raw.what : undefined,
    unit: UNITS.includes(raw.unit as Unit) ? (raw.unit as Unit) : undefined,
    hours: text(raw.hours),
    costs: text(raw.costs),
    pay: text(raw.pay),
    batchCost: text(raw.batchCost),
    perBatch: text(raw.perBatch),
    itemMinutes: text(raw.itemMinutes),
    cushion: CUSHIONS.includes(num(raw.cushion) ?? -1) ? (raw.cushion as number) : base.cushion,
    jobsPerWeek: clampCount(num(raw.jobsPerWeek) ?? base.jobsPerWeek, 'item'),
    goal: goal !== undefined && goal >= 1 && goal <= MAX_INPUT ? Math.round(goal) : base.goal,
    people: base.people.map((slot, i) => {
      const p: unknown = list(raw.people)[i];
      if (!p || typeof p !== 'object') return slot;
      const { name, status } = p as { name?: unknown; status?: unknown };
      if (typeof name !== 'string') return slot;
      const known = STATUSES.find((s) => s.id === status);
      return { name, status: known && name.trim() ? known.id : 'not' };
    }),
    done: list(raw.done).filter((id): id is CheckId => CHECKS.some((c) => c.id === id)),
    sharePrice: typeof raw.sharePrice === 'boolean' ? raw.sharePrice : true,
    message: typeof raw.message === 'string' ? raw.message : undefined,
  };
}

export type Parsed = { ok: true; value: number } | { ok: false; reason: 'empty' | 'nan' | 'negative' | 'huge' };

/**
 * "$1,250.50" → 1250.5, "17,50" → 17.5. A comma before exactly one or two final digits is a decimal point;
 * commas in thousands places are thousands. Anything else (letters, "1e3", "0x10") comes back with a reason.
 */
export function readNumber(raw: string): Parsed {
  let clean = raw.replace(/[$\s]/g, '');
  if (clean === '') return { ok: false, reason: 'empty' };
  const negative = clean.startsWith('-');
  if (negative) clean = clean.slice(1);
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(clean)) clean = clean.replace(/,/g, '');
  else if (/^\d+,\d{1,2}$/.test(clean)) clean = clean.replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return { ok: false, reason: 'nan' };
  const value = Number(clean);
  if (negative && value > 0) return { ok: false, reason: 'negative' };
  if (value > MAX_INPUT) return { ok: false, reason: 'huge' };
  return { ok: true, value };
}

export const PARSE_PROBLEM: Record<Exclude<Parsed, { ok: true }>['reason'], string> = {
  empty: '',
  nan: 'Just the number, like 2 or 2.5.',
  negative: 'Use 0 or more.',
  huge: 'That looks too big. Check for an extra zero.',
};

/**
 * Rounds up, never down, so rounding doesn't eat the cushion: $5 steps under $200, $10 under $1,000, then $50.
 * Fine mode (per item, per hour) uses 25¢ steps under $20 and $1 under $100, where $5 jumps would be too big.
 */
export function roundNice(n: number, fine = false): number {
  if (n <= 0) return 0;
  const step = fine && n < 20 ? 0.25 : fine && n < 100 ? 1 : n < 200 ? 5 : n < 1000 ? 10 : 50;
  return Math.round(Math.ceil(n / step - 1e-9) * step * 100) / 100;
}

export interface PriceResult {
  unit: Unit;
  /** Hours of their work in one unit: the job's hours, 1 for per hour, minutes ÷ 60 per item. */
  workHours: number;
  pay: number;
  /** Costs for one unit. */
  costs: number;
  time: number;
  cushion: number;
  exact: number;
  price: number;
  /** What the costs came from, for the math lines. */
  source: { kind: 'job'; jobCosts: number } | { kind: 'hour'; jobCosts: number; jobHours: number } | { kind: 'item'; batchCost: number; perBatch: number };
  week: { count: number; income: number; afterCosts: number; hours: number };
  notes: string[];
}

type Parts = Omit<PriceResult, 'price' | 'week' | 'notes'>;

function partsFor(plan: IdeaPlan, kind: Kind): Parts | null {
  const unit = unitOf(plan, kind);
  const p = readNumber(plan.pay);
  if (!p.ok) return null;
  const pay = p.value;
  let workHours: number;
  let costs: number;
  let source: Parts['source'];
  if (unit === 'item') {
    const b = readNumber(plan.batchCost.trim() === '' ? '0' : plan.batchCost);
    const n = readNumber(plan.perBatch);
    const m = readNumber(plan.itemMinutes.trim() === '' ? '0' : plan.itemMinutes);
    if (!b.ok || !n.ok || !m.ok || n.value < 1) return null;
    workHours = m.value / 60;
    costs = b.value / n.value;
    source = { kind: 'item', batchCost: b.value, perBatch: n.value };
  } else {
    const h = readNumber(plan.hours);
    const c = readNumber(plan.costs.trim() === '' ? '0' : plan.costs);
    if (!h.ok || !c.ok || h.value < MIN_HOURS) return null;
    if (unit === 'hour') {
      workHours = 1;
      costs = c.value / h.value;
      source = { kind: 'hour', jobCosts: c.value, jobHours: h.value };
    } else {
      workHours = h.value;
      costs = c.value;
      source = { kind: 'job', jobCosts: c.value };
    }
  }
  const time = workHours * pay;
  const cushion = time * plan.cushion;
  const exact = time + cushion + costs;
  if (exact <= 0) return null;
  return { unit, workHours, pay, costs, time, cushion, exact, source };
}

/** True when their numbers work out to more than MAX_PRICE for one unit. */
export function priceTooBig(plan: IdeaPlan, kind: Kind): boolean {
  const parts = partsFor(plan, kind);
  return parts !== null && parts.exact > MAX_PRICE;
}

/** Their pay for the time, a cushion on top of that pay, then costs passed straight through. Null until the numbers are usable. */
export function priceFor(plan: IdeaPlan, kind: Kind): PriceResult | null {
  const parts = partsFor(plan, kind);
  if (!parts || parts.exact > MAX_PRICE) return null;
  const { unit, workHours, pay, costs, time } = parts;
  const price = roundNice(parts.exact, unit === 'item' || unit === 'hour');
  const count = clampCount(plan.jobsPerWeek, unit);
  const week = { count, income: price * count, afterCosts: (price - costs) * count, hours: workHours * count };

  const notes: string[] = [];
  if (pay === 0) notes.push('With $0 for your time, this price only covers your costs.');
  else if (pay < 10) notes.push('That’s very little for an hour of your time. Worth a second look.');
  else if (pay > 500) notes.push('That’s a high hourly number. Make sure it’s per hour, not per job.');
  if (parts.source.kind !== 'item' && unit !== 'hour' && workHours > 24) notes.push('That’s more than a day of work. Fine for a big job, just double-check it’s hours.');
  if (costs > time && time > 0) notes.push(`Your costs are more than your pay on each ${unitWord(unit, kind)}. See if any can come down.`);
  if (week.hours > 168) notes.push('That’s more hours than a week has. Try fewer.');
  else if (week.hours > 60) notes.push(`That week is ${formatHours(week.hours)} of work before travel. Leave room to rest.`);
  return { ...parts, price, week, notes };
}

/** About how many units a month it takes to clear their goal after costs, or null if each unit loses money. */
export function unitsForGoal(price: PriceResult, goal: number): number | null {
  const profit = price.price - price.costs;
  if (profit <= 0) return null;
  return Math.ceil(goal / profit - 1e-9);
}

export const money = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

export const formatHours = (h: number) => {
  const r = Math.round(h * 100) / 100;
  return `${r.toLocaleString('en-US')} ${r === 1 ? 'hour' : 'hours'}`;
};

/** "1.5 hours = 1 h 30 min". */
export function hoursInMinutes(h: number): string {
  const total = Math.round(h * 60);
  const parts = [Math.floor(total / 60) ? `${Math.floor(total / 60)} h` : '', total % 60 ? `${total % 60} min` : ''].filter(Boolean);
  return `${formatHours(h)} = ${parts.join(' ') || '0 min'}`;
}

/** "class" → "classes", "job" → "jobs". */
export const plural = (word: string, n: number) => (n === 1 ? word : /(s|sh|ch|x|z)$/.test(word) ? `${word}es` : `${word}s`);

export interface PeopleCount { named: number; asked: number; yes: number }

export function countPeople(plan: IdeaPlan): PeopleCount {
  const named = plan.people.filter((p) => p.name.trim() !== '');
  return {
    named: named.length,
    asked: named.filter((p) => p.status !== 'not').length,
    yes: named.filter((p) => p.status === 'yes').length,
  };
}

const article = (word: string) => (/^([aeiou]|hour)/i.test(word) ? 'an' : 'a');

/** "a job", "an appointment", "an hour". */
export const aVisit = (visit: string) => `${article(visit)} ${visit}`;

/** What follows a price: "a job", "an hour", "each" for items. */
export const perUnit = (word: string) => (word === 'item' ? 'each' : aVisit(word));

/** "a dog walking business" from their kind of work, or '' when they haven't said what it is. */
export function guessWhat(kindLabel: string | null): string {
  if (!kindLabel) return '';
  // Keeps acronyms like HVAC as they are.
  const words = kindLabel.split(' ').map((w) => (w === w.toUpperCase() ? w : w.toLowerCase())).join(' ');
  return `${article(words)} ${words} business`;
}

/** Trims what they typed into something that reads after "I'm starting". */
export function cleanWhat(raw: string): string {
  return raw.trim().replace(/^i['’]?m starting\s+/i, '').replace(/[.!\s]+$/, '');
}

export const priceSentence = (price: number, word: string) => `My starting price is ${money(price)} ${perUnit(word)}.`;

export function askMessage({ what, owner, price, unit }: { what: string; owner: string; price?: number; unit: string }): string {
  const lines = [
    `Hi! I’m starting ${what || 'something new'} and I’m looking for my first few customers.`,
    price ? priceSentence(price, unit) : '',
    'If you or someone you know could use it, I’d love the chance. Honest feedback is welcome too.',
  ].filter(Boolean);
  return `${lines.join(' ')}${owner ? `\n\n${owner}` : ''}`;
}

const GREETING = /^(hi|hey|hello)( there| all| everyone)?[!,.]\s*/i;
const PRICE_LINE = /[^\S\n]*My starting price is \$[\d,.]+[^.!?\n]*[.!?]/i;

export const hasPriceLine = (text: string) => PRICE_LINE.test(text);

export const withoutPriceLine = (text: string) => text.replace(PRICE_LINE, '');

/** Puts the price line back where the suggested message has it: right after the first sentence. */
export function withPriceLine(text: string, sentence: string): string {
  if (hasPriceLine(text)) return text.replace(PRICE_LINE, ` ${sentence}`);
  const start = text.match(GREETING)?.[0].length ?? 0;
  const end = text.slice(start).search(/[.!?](?=\s|$)/);
  const paragraph = text.indexOf('\n');
  const at = end >= 0 ? start + end + 1 : paragraph >= 0 ? paragraph : text.length;
  return `${text.slice(0, at)} ${sentence}${text.slice(at)}`;
}

/** The shared message with their name in the greeting: "Hi Sam! I'm starting…". */
export function forPerson(text: string, name: string): string {
  const who = name.trim();
  if (!who) return text;
  const greeting = text.match(GREETING);
  if (!greeting) return `Hi ${who}! ${text}`;
  const word = greeting[1].charAt(0).toUpperCase() + greeting[1].slice(1).toLowerCase();
  return `${word} ${who}! ${text.slice(greeting[0].length)}`;
}

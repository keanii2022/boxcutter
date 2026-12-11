// Idea starter: the free tool for someone with an idea and no business yet.
// Everything here is pure: the price math, the first-10 prompts, the checklist and the ask message.
// Prices come only from the owner's own numbers; nothing here claims a market rate.

export type AskStatus = 'not' | 'asked' | 'yes' | 'later';
export type CheckId = 'name' | 'prices' | 'paid' | 'rules' | 'google' | 'post' | 'reviews';

export interface IdeaPlan {
  /** Finishes "I'm starting…", e.g. "a dog walking business". Missing means use the guess from their kind of work. */
  what?: string;
  /** Kept as typed so a half-typed "1." survives a reload; parsed by readNumber. */
  hours: string;
  costs: string;
  pay: string;
  /** Share of their pay added on top for slow weeks and taxes, 0 to 0.3. */
  cushion: number;
  jobsPerWeek: number;
  people: { name: string; status: AskStatus }[];
  done: CheckId[];
  /** Whether the ask message mentions their price. */
  sharePrice: boolean;
}

export const CUSHIONS = [0, 0.1, 0.2, 0.3];
export const SLOT_COUNT = 10;
export const MAX_JOBS = 40;
const MAX_INPUT = 100_000;

export const STATUSES: { id: AskStatus; label: string }[] = [
  { id: 'not', label: 'Not asked' },
  { id: 'asked', label: 'Asked' },
  { id: 'yes', label: 'Said yes' },
  { id: 'later', label: 'Not now' },
];

export type CheckLink = { label: string; href: string } | { label: string; to: 'price' };

export const CHECKS: { id: CheckId; title: string; line: string; links?: CheckLink[] }[] = [
  { id: 'name', title: 'Pick a name', line: 'Short and easy to say. Check nobody nearby already uses it.' },
  {
    id: 'prices', title: 'Write a simple price list', line: 'Two or three options is plenty.',
    links: [{ label: 'Work out your price', to: 'price' }, { label: 'Send quotes with the free Quote maker', href: '/portal/desk/quote' }],
  },
  { id: 'paid', title: 'Pick a way to get paid', line: 'Cash, a payment app or card. Have it ready before the first job.' },
  { id: 'rules', title: 'Check your city’s rules', line: 'Some work needs a license, permit or insurance. Your city or county website will say.' },
  { id: 'google', title: 'Set up a Google Business Profile', line: 'It’s free and puts you on Google Maps for people nearby.' },
  { id: 'post', title: 'Post where your people are', line: 'A neighborhood group, your own page, a group chat. Say what you do and how to book.' },
  {
    id: 'reviews', title: 'Ask your first 3 customers for a review', line: 'Right after a good job, while it’s fresh.',
    links: [{ label: 'Make a free review card', href: '/portal/desk/review-card' }],
  },
];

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
    hours: '', costs: '', pay: '', cushion: 0.2, jobsPerWeek: 5,
    people: Array.from({ length: SLOT_COUNT }, () => ({ name: '', status: 'not' as AskStatus })),
    done: [], sharePrice: true,
  };
}

export const clampJobs = (n: number) => Math.min(MAX_JOBS, Math.max(1, Math.round(Number.isFinite(n) ? n : 1)));

/** Fills any gaps, so a plan saved by an older build (or hand-edited storage) never breaks the screen. */
export function readPlan(saved: Partial<IdeaPlan> | undefined): IdeaPlan {
  const base = emptyPlan();
  if (!saved) return base;
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    what: typeof saved.what === 'string' ? saved.what : undefined,
    hours: text(saved.hours),
    costs: text(saved.costs),
    pay: text(saved.pay),
    cushion: CUSHIONS.includes(saved.cushion ?? -1) ? saved.cushion! : base.cushion,
    jobsPerWeek: clampJobs(saved.jobsPerWeek ?? base.jobsPerWeek),
    people: base.people.map((slot, i) => {
      const p = saved.people?.[i];
      if (!p || typeof p.name !== 'string') return slot;
      return { name: p.name, status: STATUSES.some((s) => s.id === p.status) ? p.status : 'not' };
    }),
    done: (saved.done ?? []).filter((id) => CHECKS.some((c) => c.id === id)),
    sharePrice: saved.sharePrice ?? true,
  };
}

export type Parsed = { ok: true; value: number } | { ok: false; reason: 'empty' | 'nan' | 'negative' | 'huge' };

/** "$1,250.50" → 1250.5. Empty, negative and absurd values come back with a reason instead of a number. */
export function readNumber(raw: string): Parsed {
  const clean = raw.replace(/[$,\s]/g, '');
  if (clean === '') return { ok: false, reason: 'empty' };
  const value = Number(clean);
  if (!Number.isFinite(value)) return { ok: false, reason: 'nan' };
  if (value < 0) return { ok: false, reason: 'negative' };
  if (value > MAX_INPUT) return { ok: false, reason: 'huge' };
  return { ok: true, value };
}

export const PARSE_PROBLEM: Record<Exclude<Parsed, { ok: true }>['reason'], string> = {
  empty: '',
  nan: 'Just the number, like 2 or 2.5.',
  negative: 'Use 0 or more.',
  huge: 'That looks too big. Check for an extra zero.',
};

/** Rounds up, never down, so rounding doesn't eat the cushion: $5 steps under $200, $10 under $1,000, then $50. */
export function roundNice(n: number): number {
  if (n <= 0) return 0;
  const step = n < 200 ? 5 : n < 1000 ? 10 : 50;
  return Math.ceil(n / step - 1e-9) * step;
}

export interface PriceResult {
  hours: number;
  pay: number;
  costs: number;
  time: number;
  cushion: number;
  exact: number;
  price: number;
  week: { jobs: number; income: number; afterCosts: number; hours: number };
  notes: string[];
}

/** Their pay for the hours, a cushion on top of that pay, then costs passed straight through. Null until the numbers are usable. */
export function priceFor(plan: IdeaPlan): PriceResult | null {
  const h = readNumber(plan.hours);
  const c = readNumber(plan.costs.trim() === '' ? '0' : plan.costs);
  const p = readNumber(plan.pay);
  if (!h.ok || !c.ok || !p.ok || h.value === 0 || h.value * p.value + c.value === 0) return null;
  const time = h.value * p.value;
  const cushion = time * plan.cushion;
  const exact = time + cushion + c.value;
  const price = roundNice(exact);
  const jobs = clampJobs(plan.jobsPerWeek);
  const week = { jobs, income: price * jobs, afterCosts: (price - c.value) * jobs, hours: h.value * jobs };

  const notes: string[] = [];
  if (p.value === 0) notes.push('With $0 for your time, this price only covers your costs.');
  else if (p.value < 10) notes.push('That’s very little for an hour of your time. Worth a second look.');
  else if (p.value > 500) notes.push('That’s a high hourly number. Make sure it’s per hour, not per job.');
  if (h.value > 24) notes.push('That’s more than a day of work. Fine for a big job, just double-check it’s hours.');
  if (c.value > time && time > 0) notes.push('Your costs are more than your pay on each job. See if any can come down.');
  if (week.hours > 168) notes.push('That’s more hours than a week has. Try fewer jobs.');
  else if (week.hours > 60) notes.push(`That week is ${formatHours(week.hours)} of work before travel. Leave room to rest.`);
  return { hours: h.value, pay: p.value, costs: c.value, time, cushion, exact, price, week, notes };
}

export const money = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

export const formatHours = (h: number) => {
  const r = Math.round(h * 10) / 10;
  return `${r.toLocaleString('en-US')} ${r === 1 ? 'hour' : 'hours'}`;
};

export interface PeopleCount { named: number; asked: number; yes: number }

export function countPeople(plan: IdeaPlan): PeopleCount {
  const named = plan.people.filter((p) => p.name.trim() !== '');
  return {
    named: named.length,
    asked: named.filter((p) => p.status !== 'not').length,
    yes: named.filter((p) => p.status === 'yes').length,
  };
}

const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

/** "a job", "an appointment". */
export const aVisit = (visit: string) => `${article(visit)} ${visit}`;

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

export function askMessage({ what, owner, name, price, visit }: {
  what: string; owner: string; name?: string; price?: number; visit: string;
}): string {
  const hi = name?.trim() ? `Hi ${name.trim()}!` : 'Hi!';
  const lines = [
    `${hi} I’m starting ${what || 'something new'} and I’m looking for my first few customers.`,
    price ? `My starting price is ${money(price)} ${aVisit(visit)}.` : '',
    'If you or someone you know could use it, I’d love the chance. Honest feedback is welcome too.',
  ].filter(Boolean);
  return `${lines.join(' ')}${owner ? `\n\n${owner}` : ''}`;
}

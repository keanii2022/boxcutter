// The plan built for one person's own idea: its fixed sections, the context form's answers, and the
// checks both sides run. Pure and free of browser-only imports so the /api/idea route can use it too.

export const PITCH_MAX = 500;
export const PLACE_MAX = 60;
export const HAVE_MAX = 300;

export const BUDGETS = ['zero', 'under100', 'under500', 'under2000', 'more'] as const;
export type Budget = (typeof BUDGETS)[number];
export const BUDGET_DOLLARS: Record<Budget, string> = {
  zero: '$0', under100: 'under $100', under500: '$100 to $500', under2000: '$500 to $2,000', more: 'more than $2,000',
};

export const WEEK_HOURS = ['5', '10', '20', '40'] as const;
export type WeekHours = (typeof WEEK_HOURS)[number];

export type Helpers = 'solo' | 'help';

/** What the plain form gathers before the plan is built. */
export interface IdeaContext {
  budget: Budget;
  hours: WeekHours;
  /** City or area, in their words. */
  place: string;
  /** Gear, skills or contacts they already have. */
  have: string;
  help: Helpers;
}

export interface BuiltPlan {
  /** Finishes "I'm starting…", e.g. "a mobile dog grooming business". */
  name: string;
  summary: string;
  charge: { price: number; per: string; why: string; options: { name: string; price: number; includes: string }[] };
  spend: { items: { item: string; cost: number }[]; note: string };
  customers: { who: string; how: string }[];
  message: string;
  checklist: { title: string; detail: string }[];
  /** One focus per week for the first four weeks. */
  month: string[];
  watch: string[];
  /** What the plan had to assume because the form didn't say. */
  assumed: string[];
}

const MAX_DOLLARS = 100_000;

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const record = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const list = (v: unknown) => (Array.isArray(v) ? v : []);
const dollars = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_DOLLARS ? Math.round(v * 100) / 100 : null);

export function readPitch(v: unknown): string {
  return typeof v === 'string' ? v.trim().slice(0, PITCH_MAX) : '';
}

/** Their form answers, or null when something is missing or not one of the choices. */
export function readContext(v: unknown): IdeaContext | null {
  const raw = record(v);
  if (!raw) return null;
  const budget = BUDGETS.find((b) => b === raw.budget);
  const hours = WEEK_HOURS.find((h) => h === raw.hours);
  const help = raw.help === 'solo' || raw.help === 'help' ? raw.help : null;
  if (!budget || !hours || !help) return null;
  return { budget, hours, help, place: text(raw.place, PLACE_MAX), have: text(raw.have, HAVE_MAX) };
}

/**
 * The model's reply (or a saved copy) as a plan, or null when it doesn't fit the sections.
 * Null means show the written-in plan instead; a half-filled plan is never shown.
 */
export function readBuilt(v: unknown): BuiltPlan | null {
  const raw = record(v);
  const charge = record(raw?.charge);
  const spend = record(raw?.spend);
  if (!raw || !charge || !spend) return null;

  const price = dollars(charge.price);
  const options = list(charge.options).slice(0, 3).map((o) => {
    const r = record(o);
    const cost = dollars(r?.price);
    return r && cost !== null ? { name: text(r.name, 40), price: cost, includes: text(r.includes, 160) } : null;
  });
  const spendItems = list(spend.items).slice(0, 8).map((o) => {
    const r = record(o);
    const cost = dollars(r?.cost);
    return r && cost !== null ? { item: text(r.item, 80), cost } : null;
  });
  const customers = list(raw.customers).slice(0, 10).map((o) => {
    const r = record(o);
    return r ? { who: text(r.who, 80), how: text(r.how, 200) } : null;
  });
  const checklist = list(raw.checklist).slice(0, 12).map((o) => {
    const r = record(o);
    return r ? { title: text(r.title, 80), detail: text(r.detail, 220) } : null;
  });
  const lines = (v: unknown, max: number) => list(v).slice(0, max).map((x) => text(x, 220));

  const plan: BuiltPlan = {
    name: text(raw.name, 80),
    summary: text(raw.summary, 400),
    charge: { price: price ?? 0, per: text(charge.per, 30), why: text(charge.why, 300), options: options.filter((o) => o !== null) },
    spend: { items: spendItems.filter((o) => o !== null), note: text(spend.note, 300) },
    customers: customers.filter((o) => o !== null),
    message: typeof raw.message === 'string' ? raw.message.trim().slice(0, 600) : '',
    checklist: checklist.filter((o) => o !== null),
    month: lines(raw.month, 4),
    watch: lines(raw.watch, 4).filter(Boolean),
    assumed: lines(raw.assumed, 3).filter(Boolean),
  };

  const filled = <T>(items: T[], keys: (keyof T)[]) => items.every((item) => keys.every((k) => item[k] !== ''));
  const fits =
    plan.name && plan.summary && price !== null && price > 0 && plan.charge.per && plan.charge.why &&
    options.length >= 1 && options.length === plan.charge.options.length && filled(plan.charge.options, ['name', 'includes']) &&
    spendItems.length === plan.spend.items.length && filled(plan.spend.items, ['item']) &&
    plan.customers.length >= 5 && filled(plan.customers, ['who', 'how']) &&
    plan.message &&
    plan.checklist.length >= 4 && filled(plan.checklist, ['title', 'detail']) &&
    plan.month.length === 4 && plan.month.every(Boolean);
  return fits ? plan : null;
}

const str = { type: 'string' } as const;
const num = { type: 'number' } as const;
const obj = (properties: Record<string, unknown>) => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
});
const arr = (items: unknown, description: string) => ({ type: 'array', items, description });

/** The fixed sections the model must fill (structured output). Counts and lengths are checked by readBuilt. */
export const BUILT_PLAN_SCHEMA = obj({
  name: { ...str, description: 'Finishes the sentence "I\'m starting…", e.g. "a mobile dog grooming business". Lowercase start, no period.' },
  summary: { ...str, description: 'One or two plain sentences: the plan in a nutshell.' },
  charge: obj({
    price: { ...num, description: 'The main starting price in US dollars.' },
    per: { ...str, description: 'What one price covers, one or two words: "groom", "hour", "dozen".' },
    why: { ...str, description: 'Why this price works for their time, costs and area, in one or two sentences.' },
    options: arr(obj({ name: str, price: num, includes: str }), 'One to three simple options for a price list, cheapest first.'),
  }),
  spend: obj({
    items: arr(obj({ item: str, cost: num }), 'What to buy or pay for before the first customer, in US dollars. Zero to eight items, inside their budget.'),
    note: { ...str, description: 'One sentence on what can wait until money comes in.' },
  }),
  customers: arr(obj({ who: str, how: str }), 'Exactly ten specific kinds of people or places that could be the first ten customers, and how to reach each.'),
  message: { ...str, description: 'A short, friendly text they can send to someone they know asking for a first booking. No name in the greeting.' },
  checklist: arr(obj({ title: str, detail: str }), 'Six to ten launch steps in order, each small enough to finish in a day.'),
  month: arr(str, 'Exactly four items: the main focus for week 1, 2, 3 and 4.'),
  watch: arr(str, 'Up to four things to watch out for: rules, permits, insurance or risks specific to this idea.'),
  assumed: arr(str, 'Up to three things you had to assume because they did not say. Empty if none.'),
});

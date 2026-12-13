// Idea starter: the free tool for someone with an idea and no business yet.
// Everything here is pure: the price math, the first-10 prompts, the checklist and the ask message.
// Prices come only from the owner's own numbers; nothing here claims a market rate.
import type { BuiltPlan, IdeaContext } from '@/components/portal/desk/idea/builtPlan';
import { readBuilt, readContext, readPitch } from '@/components/portal/desk/idea/builtPlan';
import type { Kind } from '@/lib/portal/kinds';
import { getLang, localeOf, tr } from '@/lib/portal/lang';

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
  /** The idea in their own words, however messy. */
  pitch?: string;
  /** The plain form's answers, saved so the plan can be built after they sign in. */
  context?: IdeaContext;
  /** The plan built for their exact idea. Once saved, every later click reads this; nothing calls again. */
  built?: BuiltPlan;
  /** Indexes of the built checklist they've ticked. */
  builtDone?: number[];
  /** Their one free built plan is used (here or on another device). */
  usedUp?: boolean;
}

export const CUSHIONS = [0, 0.1, 0.2, 0.3];
export const SLOT_COUNT = 10;
export const MIN_HOURS = 0.25;
export const MAX_PRICE = 100_000;
const MAX_INPUT = 100_000;
const DEFAULT_GOAL = 500;

const STATUS_IDS: AskStatus[] = ['not', 'asked', 'yes', 'later'];

export const statuses = (): { id: AskStatus; label: string }[] => [
  { id: 'not', label: tr('Not asked', 'Sin preguntar') },
  { id: 'asked', label: tr('Asked', 'Preguntado') },
  { id: 'yes', label: tr('Said yes', 'Dijo que sí') },
  { id: 'later', label: tr('Not now', 'Ahora no') },
];

export type CheckLink = { label: string; href: string } | { label: string; to: 'price' };

const CHECK_IDS: CheckId[] = ['name', 'prices', 'paid', 'bank', 'rules', 'cottage', 'dba', 'ein', 'insurance', 'taxes', 'google', 'post', 'reviews'];

// The official pages behind the links are in English only; the labels say so in Spanish.
export const checks = (): { id: CheckId; title: string; line: string; links?: CheckLink[]; food?: true }[] => [
  { id: 'name', title: tr('Pick a name', 'Elige un nombre'), line: tr('Short and easy to say. Check nobody nearby already uses it.', 'Corto y fácil de decir. Revisa que nadie cerca ya lo use.') },
  {
    id: 'prices', title: tr('Write a simple price list', 'Haz una lista de precios sencilla'), line: tr('Two or three options is plenty.', 'Con dos o tres opciones basta.'),
    links: [
      { label: tr('Work out your price', 'Calcula tu precio'), to: 'price' },
      { label: tr('Send quotes with the free Quote maker', 'Manda cotizaciones con el Cotizador gratis'), href: '/portal/desk/quote' },
    ],
  },
  { id: 'paid', title: tr('Pick a way to get paid', 'Elige cómo te van a pagar'), line: tr('Cash, a payment app or card. Have it ready before the first job.', 'Efectivo, una app de pagos o tarjeta. Tenlo listo antes del primer trabajo.') },
  {
    id: 'bank', title: tr('Open a separate bank account', 'Abre una cuenta de banco aparte'), line: tr('Keep business money apart from your own. Tax time gets much easier.', 'Separa el dinero del negocio del tuyo. Los impuestos se vuelven mucho más fáciles.'),
    links: [{ label: tr('SBA: business bank accounts', 'SBA: cuentas de banco para negocios (en inglés)'), href: 'https://www.sba.gov/business-guide/launch-your-business/open-business-bank-account' }],
  },
  { id: 'rules', title: tr('Check your city’s rules', 'Revisa las reglas de tu ciudad'), line: tr('Some work needs a license, permit or insurance. Your city or county website will say.', 'Algunos trabajos necesitan licencia, permiso o seguro. La página de tu ciudad o condado lo dice.') },
  {
    id: 'cottage', food: true, title: tr('Check your state’s cottage food rules', 'Revisa las reglas de comida casera de tu estado'),
    line: tr(
      'Selling food made at home has its own rules in each state. Your state’s agriculture or health department will say.',
      'Vender comida hecha en casa tiene sus propias reglas en cada estado. El departamento de agricultura o de salud de tu estado lo dice.',
    ),
    links: [{ label: tr('SBA: licenses and permits', 'SBA: licencias y permisos (en inglés)'), href: 'https://www.sba.gov/business-guide/launch-your-business/apply-licenses-permits' }],
  },
  {
    id: 'dba', title: tr('Register your business name', 'Registra el nombre de tu negocio'), line: tr('Using a name other than your own? File a DBA with your city, county or state.', '¿Usas un nombre distinto al tuyo? Registra un DBA con tu ciudad, condado o estado.'),
    links: [{ label: tr('SBA: register your business', 'SBA: registra tu negocio (en inglés)'), href: 'https://www.sba.gov/business-guide/launch-your-business/register-your-business' }],
  },
  {
    id: 'ein', title: tr('Get an EIN if you need one', 'Saca un EIN si lo necesitas'), line: tr('It’s a free tax number from the IRS. You need it if you’ll hire, or if your bank asks.', 'Es un número de impuestos gratis del IRS. Lo necesitas si vas a contratar, o si tu banco lo pide.'),
    links: [{ label: tr('IRS: do you need an EIN?', 'IRS: ¿necesitas un EIN? (en inglés)'), href: 'https://www.irs.gov/businesses/small-businesses-self-employed/do-you-need-an-ein' }],
  },
  {
    id: 'insurance', title: tr('Ask about simple insurance', 'Pregunta por un seguro sencillo'), line: tr('A basic liability policy can be cheap. Ask an agent what fits your kind of work.', 'Una póliza básica de responsabilidad puede ser barata. Pregúntale a un agente cuál va con tu trabajo.'),
    links: [{ label: tr('SBA: business insurance', 'SBA: seguros para negocios (en inglés)'), href: 'https://www.sba.gov/business-guide/launch-your-business/get-business-insurance' }],
  },
  {
    id: 'taxes', title: tr('Set money aside for taxes', 'Aparta dinero para impuestos'), line: tr('Move a share of every payment into savings so tax time isn’t a surprise.', 'Pasa una parte de cada pago a tus ahorros para que los impuestos no te tomen por sorpresa.'),
    links: [{ label: tr('IRS: self-employed tax center', 'IRS: impuestos si trabajas por tu cuenta (en inglés)'), href: 'https://www.irs.gov/businesses/small-businesses-self-employed/self-employed-individuals-tax-center' }],
  },
  { id: 'google', title: tr('Set up a Google Business Profile', 'Crea tu Perfil de Negocio en Google'), line: tr('It’s free and puts you on Google Maps for people nearby.', 'Es gratis y te pone en Google Maps para la gente de tu zona.') },
  { id: 'post', title: tr('Post where your people are', 'Publica donde está tu gente'), line: tr('A neighborhood group, your own page, a group chat. Say what you do and how to book.', 'Un grupo del barrio, tu propia página, un chat de grupo. Di qué haces y cómo agendar.') },
  {
    id: 'reviews', title: tr('Ask your first 3 customers for a review', 'Pídeles una reseña a tus primeros 3 clientes'), line: tr('Right after a good job, while it’s fresh.', 'Justo después de un buen trabajo, mientras está fresco.'),
    links: [{ label: tr('Make a free review card', 'Haz una tarjeta de reseñas gratis'), href: '/portal/desk/review-card' }],
  },
];

const FOOD_WORDS = /bak|cake|cookie|bread|pie|food|meal|jam|candy|sweet|treat|snack|cater|chef|tamale|salsa|pan|pastel|galleta|comida|tamal|dulce|postre|reposter|cocin|antojito/i;

/** The checklist for them: the food rules only show for food kinds or food ideas. */
export function checksFor(kind: Kind, what: string) {
  const food = kind.group === 'Food and drink' || FOOD_WORDS.test(what);
  return checks().filter((c) => !c.food || food);
}

/** Who to think of for each of the ten slots, two per group. */
export const slotGroups = (): { title: string; prompts: [string, string] }[] => [
  { title: tr('Friends and family', 'Amigos y familia'), prompts: [tr('A friend who’ll tell you the truth', 'Un amigo que te diga la verdad'), tr('Family with a busy week', 'Familia con una semana ocupada')] },
  { title: tr('Neighbors', 'Vecinos'), prompts: [tr('Someone on your street', 'Alguien de tu calle'), tr('Someone in your building or block', 'Alguien de tu edificio o cuadra')] },
  { title: tr('Old coworkers', 'Excompañeros de trabajo'), prompts: [tr('Someone from a past job', 'Alguien de un trabajo anterior'), tr('Someone who always needed a hand', 'Alguien que siempre necesitaba una mano')] },
  { title: tr('Local groups', 'Grupos de tu zona'), prompts: [tr('A club, team or group chat', 'Un club, equipo o chat de grupo'), tr('A parent from school or practice', 'Un papá o mamá de la escuela o el entrenamiento')] },
  { title: tr('People who already asked', 'Gente que ya preguntó'), prompts: [tr('Someone who asked about it', 'Alguien que ya preguntó'), tr('Someone who said “you should do this”', 'Alguien que te dijo “deberías hacerlo”')] },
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

// Spanish words for each unit, keyed by the English one; `fem` picks "una" or "un".
const UNIT_ES: Record<string, { word: string; many: string; fem: boolean }> = {
  appointment: { word: 'cita', many: 'citas', fem: true },
  job: { word: 'trabajo', many: 'trabajos', fem: false },
  order: { word: 'pedido', many: 'pedidos', fem: false },
  project: { word: 'proyecto', many: 'proyectos', fem: false },
  class: { word: 'clase', many: 'clases', fem: true },
  booking: { word: 'reserva', many: 'reservas', fem: true },
  session: { word: 'sesión', many: 'sesiones', fem: true },
  hour: { word: 'hora', many: 'horas', fem: true },
  item: { word: 'pieza', many: 'piezas', fem: true },
};
const esUnit = (word: string) => Object.values(UNIT_ES).find((u) => u.word === word);

/** The unit as a word in the current language: "appointment" or "cita". */
export function unitWord(unit: Unit, kind: Kind): string {
  const english = unit === 'kind' ? kind.visit : unit;
  return getLang() === 'es' ? UNIT_ES[english]?.word ?? english : english;
}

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
      const known = STATUS_IDS.find((id) => id === status);
      return { name, status: known && name.trim() ? known : 'not' };
    }),
    done: list(raw.done).filter((id): id is CheckId => CHECK_IDS.includes(id as CheckId)),
    sharePrice: typeof raw.sharePrice === 'boolean' ? raw.sharePrice : true,
    message: typeof raw.message === 'string' ? raw.message : undefined,
    pitch: readPitch(raw.pitch) || undefined,
    context: readContext(raw.context) ?? undefined,
    built: readBuilt(raw.built) ?? undefined,
    builtDone: list(raw.builtDone).filter((i): i is number => Number.isInteger(i) && i >= 0),
    usedUp: raw.usedUp === true || undefined,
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

export const parseProblem = (reason: Exclude<Parsed, { ok: true }>['reason']): string => ({
  empty: '',
  nan: tr('Just the number, like 2 or 2.5.', 'Solo el número, como 2 o 2.5.'),
  negative: tr('Use 0 or more.', 'Usa 0 o más.'),
  huge: tr('That looks too big. Check for an extra zero.', 'Se ve muy grande. Revisa si sobra un cero.'),
})[reason];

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
  if (pay === 0) notes.push(tr('With $0 for your time, this price only covers your costs.', 'Con $0 por tu tiempo, este precio solo cubre tus costos.'));
  else if (pay < 10) notes.push(tr('That’s very little for an hour of your time. Worth a second look.', 'Es muy poco por una hora de tu tiempo. Vale la pena revisarlo.'));
  else if (pay > 500) notes.push(tr('That’s a high hourly number. Make sure it’s per hour, not per job.', 'Es mucho por hora. Asegúrate de que sea por hora, no por trabajo.'));
  if (parts.source.kind !== 'item' && unit !== 'hour' && workHours > 24) {
    notes.push(tr('That’s more than a day of work. Fine for a big job, just double-check it’s hours.', 'Es más de un día de trabajo. Está bien para un trabajo grande, solo revisa que sean horas.'));
  }
  if (costs > time && time > 0) {
    notes.push(tr(
      `Your costs are more than your pay on each ${unitWord(unit, kind)}. See if any can come down.`,
      `Tus costos son más que tu pago en cada ${unitWord(unit, kind)}. Mira si alguno puede bajar.`,
    ));
  }
  if (week.hours > 168) notes.push(tr('That’s more hours than a week has. Try fewer.', 'Son más horas de las que tiene una semana. Prueba con menos.'));
  else if (week.hours > 60) {
    notes.push(tr(
      `That week is ${formatHours(week.hours)} of work before travel. Leave room to rest.`,
      `Esa semana son ${formatHours(week.hours)} de trabajo sin contar traslados. Deja tiempo para descansar.`,
    ));
  }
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
  return `${r.toLocaleString(localeOf())} ${r === 1 ? tr('hour', 'hora') : tr('hours', 'horas')}`;
};

/** "1.5 hours = 1 h 30 min". */
export function hoursInMinutes(h: number): string {
  const total = Math.round(h * 60);
  const parts = [Math.floor(total / 60) ? `${Math.floor(total / 60)} h` : '', total % 60 ? `${total % 60} min` : ''].filter(Boolean);
  return `${formatHours(h)} = ${parts.join(' ') || '0 min'}`;
}

/** "class" → "classes", "job" → "jobs"; in Spanish "sesión" → "sesiones". */
export function plural(word: string, n: number) {
  if (n === 1) return word;
  const es = esUnit(word);
  if (es) return es.many;
  return /(s|sh|ch|x|z)$/.test(word) ? `${word}es` : `${word}s`;
}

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

/** "a job", "an appointment", "an hour"; in Spanish "un trabajo", "una cita". */
export function aVisit(visit: string) {
  const es = esUnit(visit);
  if (es) return `${es.fem ? 'una' : 'un'} ${visit}`;
  return `${article(visit)} ${visit}`;
}

/** What follows a price: "a job", "an hour", "each" for items; in Spanish "por cita", "por pieza". */
export function perUnit(word: string) {
  if (esUnit(word)) return `por ${word}`;
  return word === 'item' ? 'each' : aVisit(word);
}

/** "a dog walking business" from their kind of work, or '' when they haven't said what it is. */
export function guessWhat(kindLabel: string | null): string {
  if (!kindLabel) return '';
  // Keeps acronyms like HVAC as they are.
  const words = kindLabel.split(' ').map((w) => (w === w.toUpperCase() ? w : w.toLowerCase())).join(' ');
  return tr(`${article(words)} ${words} business`, `un negocio de ${words}`);
}

/** Trims what they typed into something that reads after "I'm starting". */
export function cleanWhat(raw: string): string {
  return raw.trim().replace(/^(i['’]?m starting|estoy empezando)\s+/i, '').replace(/[.!\s]+$/, '');
}

export const priceSentence = (price: number, word: string) =>
  tr(`My starting price is ${money(price)} ${perUnit(word)}.`, `Mi precio inicial es ${money(price)} ${perUnit(word)}.`);

export function askMessage({ what, owner, price, unit }: { what: string; owner: string; price?: number; unit: string }): string {
  const lines = [
    tr(
      `Hi! I’m starting ${what || 'something new'} and I’m looking for my first few customers.`,
      `¡Hola! Estoy empezando ${what || 'algo nuevo'} y busco a mis primeros clientes.`,
    ),
    price ? priceSentence(price, unit) : '',
    tr(
      'If you or someone you know could use it, I’d love the chance. Honest feedback is welcome too.',
      'Si tú o alguien que conoces lo necesita, me encantaría la oportunidad. También me sirven tus comentarios sinceros.',
    ),
  ].filter(Boolean);
  return `${lines.join(' ')}${owner ? `\n\n${owner}` : ''}`;
}

const GREETING = /^(hi|hey|hello|¡?hola)( there| all| everyone| a todos)?[!,.]\s*/i;
const PRICE_LINE = /[^\S\n]*(?:My starting price is|Mi precio inicial es) \$[\d,.]+[^.!?\n]*[.!?]/i;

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
  if (!greeting) return tr(`Hi ${who}! ${text}`, `¡Hola, ${who}! ${text}`);
  if (/hola/i.test(greeting[1])) return `¡Hola, ${who}! ${text.slice(greeting[0].length)}`;
  const word = greeting[1].charAt(0).toUpperCase() + greeting[1].slice(1).toLowerCase();
  return `${word} ${who}! ${text.slice(greeting[0].length)}`;
}

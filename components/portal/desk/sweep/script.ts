// The sweep's timeline: which items fly in from which app, when they land in which tray, and what Jack says.
// Both the 3D scene and the counters read the same schedule against one shared clock, so they never drift apart.
import { accountInfo } from '@/lib/portal/catalog';
import { SWEEP_RANGES } from '@/lib/portal/desk/sweep';
import { localeOf, tr } from '@/lib/portal/lang';
import type { AccountId, Sweep, SweepRange } from '@/lib/portal/types';

export type FoundKey = keyof Sweep['found'];
export type PropName = 'envelope' | 'receipt' | 'calendar_page' | 'coin' | 'star_small' | 'speech_bubble';

/** Seconds the demo sort takes. A real sweep would stream for as long as it needs. */
export const SORT_SECONDS = 13.5;
const FLY = 1.0;
const SIT = 0.34;
const HOP = 0.5;

/** Tray order on the desk, left to right: people, repeat, money owed, stars. */
export const TRAY_OF: Record<FoundKey, number> = { clients: 0, regulars: 1, quotes: 2, unpaid: 2, reviews: 3 };

const STREAMS: Partial<Record<AccountId, { props: PropName[]; keys: FoundKey[] }>> = {
  gmail: { props: ['envelope'], keys: ['clients', 'quotes', 'clients', 'unpaid', 'clients', 'reviews'] },
  outlook: { props: ['envelope'], keys: ['clients', 'quotes', 'clients', 'unpaid'] },
  'google-calendar': { props: ['calendar_page'], keys: ['regulars', 'clients', 'regulars'] },
  quickbooks: { props: ['receipt'], keys: ['unpaid', 'quotes', 'clients'] },
  square: { props: ['receipt', 'coin'], keys: ['clients', 'regulars', 'unpaid'] },
  stripe: { props: ['coin'], keys: ['clients', 'unpaid'] },
  'google-business': { props: ['star_small'], keys: ['reviews'] },
  yelp: { props: ['star_small'], keys: ['reviews'] },
  facebook: { props: ['speech_bubble'], keys: ['clients', 'reviews'] },
  instagram: { props: ['speech_bubble'], keys: ['clients'] },
  spreadsheet: { props: ['receipt'], keys: ['clients'] },
};

export interface SweepItem {
  id: number;
  source: AccountId;
  prop: PropName;
  key: FoundKey;
  tray: number;
  /** Which edge slot it flies in from: side -1 left / 1 right, row 0 top to 2 low. */
  side: -1 | 1;
  row: number;
  /** Landing spot jitter on the desk, -1..1. */
  jitter: number;
  spawn: number;
  land: number;
  lift: number;
  done: number;
  /** Its place in its tray's pile (0 = first in). */
  pileIndex: number;
}

export interface SweepLine { at: number; text: string }

export interface SweepScript {
  items: SweepItem[];
  lines: SweepLine[];
  /** Items per counter, so each counter climbs as its own items land. */
  perKey: Record<FoundKey, number>;
}

/** Stable pseudo-random so a given sweep plays the same every time. */
function rand(seed: number) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const slotOf = (sourceIndex: number) => {
  const slot = sourceIndex % 6;
  return { side: (slot % 2 === 0 ? -1 : 1) as -1 | 1, row: Math.floor(slot / 2) };
};

const shortLabel = (id: AccountId) =>
  id === 'google-calendar' ? tr('your calendar', 'tu calendario')
  : id === 'google-business' ? tr('your Google reviews', 'tus reseñas de Google')
  : id === 'spreadsheet' ? tr('your sheet', 'tu hoja de cálculo')
  : accountInfo(id).label;

function readingDates(range: SweepRange, count: number) {
  const years = SWEEP_RANGES.find((r) => r.id === range)!.years;
  const now = Date.now();
  const start = now - years * 365 * 86_400_000;
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(start + ((now - start) * i) / Math.max(1, count - 1));
    return years <= 1 ? d.toLocaleDateString(localeOf(), { month: 'long', year: 'numeric' }) : String(d.getFullYear());
  });
}

export function buildScript(sources: AccountId[], range: SweepRange, found: Sweep['found']): SweepScript {
  const streams = sources.filter((s) => STREAMS[s]);
  const total = Math.max(14, Math.min(34, 8 + streams.length * 5));
  const firstSpawn = 0.5;
  const lastSpawn = SORT_SECONDS - FLY - SIT - HOP - 0.35;
  const piles = [0, 0, 0, 0];
  const perKey: Record<FoundKey, number> = { clients: 0, regulars: 0, quotes: 0, unpaid: 0, reviews: 0 };
  const turn: Record<string, number> = {};

  const items: SweepItem[] = Array.from({ length: streams.length ? total : 0 }, (_, i) => {
    const sourceIndex = i % streams.length;
    const source = streams[sourceIndex];
    const stream = STREAMS[source]!;
    const k = (turn[source] = (turn[source] ?? -1) + 1);
    const key = stream.keys[k % stream.keys.length];
    const tray = TRAY_OF[key];
    perKey[key] += 1;
    const spawn = firstSpawn + ((lastSpawn - firstSpawn) * i) / (total - 1) + (rand(i) - 0.5) * 0.16;
    const land = spawn + FLY;
    return {
      id: i, source, prop: stream.props[k % stream.props.length], key, tray, ...slotOf(sourceIndex),
      jitter: rand(i + 99) * 2 - 1, spawn, land, lift: land + SIT, done: land + SIT + HOP, pileIndex: piles[tray]++,
    };
  });

  // Plain status lines: what he's reading (moving forward through time), then what he just noticed.
  // Four reading lines and up to five finds keeps each line on screen long enough to read (about 1.3s).
  const readCount = 4;
  const dates = readingDates(range, readCount);
  const reading = dates.map((date, i) => {
    const what = shortLabel(streams[i % Math.max(1, streams.length)] ?? 'gmail');
    return tr(`Reading ${what}, ${date}...`, `Leyendo ${what}, ${date}...`);
  });
  const has = (...ids: AccountId[]) => ids.some((id) => sources.includes(id));
  const noticed: string[] = [
    has('gmail', 'outlook') && tr('Sam Whitaker asked for a quote and never heard back', 'Sam Whitaker pidió una cotización y nadie le respondió'),
    has('quickbooks') && tr('Tom Okafor still owes $120', 'Tom Okafor todavía debe $120'),
    has('google-business') && tr('Dev Patel left you 5 stars', 'Dev Patel te dejó 5 estrellas'),
    has('google-calendar') && tr('Rosa Alvarez is overdue, usually every 6 weeks', 'Rosa Alvarez ya se pasó, suele venir cada 6 semanas'),
    has('instagram') && tr('Grace Kim found you on Instagram', 'Grace Kim te encontró en Instagram'),
    has('square') && tr('Priya Nair always tips', 'Priya Nair siempre deja propina'),
  ].filter((x): x is string => Boolean(x)).slice(0, 4);
  // The headline find goes last, when the counter has caught up with it.
  if (has('google-calendar', 'square') && found.regulars > 0) noticed.push(found.regulars === 1
      ? tr('Found 1 person who books on a schedule', 'Encontré 1 persona que reserva con regularidad')
      : tr(`Found ${found.regulars} people who book on a schedule`, `Encontré ${found.regulars} personas que reservan con regularidad`));
  const texts: string[] = [];
  for (let i = 0; i < Math.max(reading.length, noticed.length); i++) {
    if (reading[i]) texts.push(reading[i]);
    if (noticed[i]) texts.push(noticed[i]);
  }
  const span = SORT_SECONDS - 1.2;
  const lines: SweepLine[] = texts.map((text, i) => ({ at: (span * i) / texts.length, text }));
  lines.push({ at: SORT_SECONDS - 0.9, text: tr('Sorting the last few...', 'Ordenando los últimos...') });

  return { items, lines, perKey };
}

/** Counter value at time t: each counter climbs as its own items land; counters with no items follow overall progress. */
export function countAt(script: SweepScript, found: Sweep['found'], t: number): Sweep['found'] {
  const landed: Record<FoundKey, number> = { clients: 0, regulars: 0, quotes: 0, unpaid: 0, reviews: 0 };
  for (const item of script.items) if (item.done <= t) landed[item.key] += 1;
  const progress = Math.min(1, t / SORT_SECONDS);
  const out = { ...found };
  for (const key of Object.keys(found) as FoundKey[]) {
    const share = script.perKey[key] ? landed[key] / script.perKey[key] : progress;
    out[key] = Math.round(found[key] * share);
  }
  return out;
}

// Google Calendar through its REST API with plain fetch, on the same Google sign-in as Gmail.

import type { OfferedSlot, SlotHold } from './types.ts';

const CALENDAR = 'https://www.googleapis.com/calendar/v3';

/** See when the owner is busy (not what the events are), and add holds to calendars they own. */
export const CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar.freebusy', 'https://www.googleapis.com/auth/calendar.events.owned'];

/** Owners who connected before the calendar was asked for only have the Gmail scopes. */
export const hasCalendarScopes = (granted: string[]) => CALENDAR_SCOPES.every((s) => granted.includes(s));

export interface WorkingHours {
  /** 0 = Sunday. */
  days: number[];
  /** "HH:MM", in the owner's time zone. */
  start: string;
  end: string;
}

export const WORKING_HOURS: WorkingHours = { days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00' };
export const SLOT_MINUTES = 60;
export const OFFER_COUNT = 3;
/** Nothing sooner than this is offered: the reply still has to be approved, sent and read. */
const LEAD_MS = 12 * 60 * 60_000;
const HORIZON_DAYS = 14;

export interface Span {
  start: number;
  end: number;
}

interface Slot extends Span {
  /** The owner's local date, "YYYY-M-D". */
  day: string;
  /** Minutes after local midnight. */
  minute: number;
}

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

// ---- Time zones, without a date library ----

function wallClock(at: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: part('year'), month: part('month'), day: part('day'), hour: part('hour'), minute: part('minute'), second: part('second') };
}

const offsetAt = (at: number, timeZone: string) => {
  const w = wallClock(at, timeZone);
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - Math.floor(at / 1000) * 1000;
};

/** A wall-clock time in a zone as an instant. The offset is taken twice so a DST change that day lands right. */
export function zonedTime(year: number, month: number, day: number, minutes: number, timeZone: string) {
  const asUtc = Date.UTC(year, month - 1, day, 0, minutes);
  return asUtc - offsetAt(asUtc - offsetAt(asUtc, timeZone), timeZone);
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/** Every slot inside working hours from `from` + the lead time on, busy or not. Same input, same slots. */
function workingSlots(from: number, timeZone: string, hours: WorkingHours, slotMinutes: number): Slot[] {
  const earliest = from + LEAD_MS;
  const first = wallClock(earliest, timeZone);
  const open = toMinutes(hours.start);
  const close = toMinutes(hours.end);
  const slots: Slot[] = [];
  for (let i = 0; i < HORIZON_DAYS; i++) {
    const date = new Date(Date.UTC(first.year, first.month - 1, first.day + i));
    if (!hours.days.includes(date.getUTCDay())) continue;
    const [y, m, d] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
    for (let minute = open; minute + slotMinutes <= close; minute += slotMinutes) {
      const start = zonedTime(y, m, d, minute, timeZone);
      if (start >= earliest) slots.push({ start, end: start + slotMinutes * 60_000, day: `${y}-${m}-${d}`, minute });
    }
  }
  return slots;
}

export interface SlotOptions {
  now: number;
  timeZone: string;
  hours?: WorkingHours;
  slotMinutes?: number;
}

/** Open times to offer: one a day, alternating morning and afternoon, so the customer gets a real choice. */
export function openSlots(opts: SlotOptions & { busy: Span[]; count?: number }): Span[] {
  const hours = opts.hours ?? WORKING_HOURS;
  const free = workingSlots(opts.now, opts.timeZone, hours, opts.slotMinutes ?? SLOT_MINUTES).filter((s) => !opts.busy.some((b) => overlaps(s, b)));
  const byDay = new Map<string, Slot[]>();
  for (const slot of free) byDay.set(slot.day, [...(byDay.get(slot.day) ?? []), slot]);
  const midday = (toMinutes(hours.start) + toMinutes(hours.end)) / 2;
  const picks: Span[] = [];
  for (const day of byDay.values()) {
    if (picks.length >= (opts.count ?? OFFER_COUNT)) break;
    const pick = picks.length % 2 === 1 ? day.find((s) => s.minute >= midday) ?? day[0] : day[0];
    picks.push({ start: pick.start, end: pick.end });
  }
  return picks;
}

type Language = 'en' | 'es';

function labelParts(start: number, timeZone: string, language: Language) {
  const locale = language === 'es' ? 'es' : 'en-US';
  const name = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone, ...opts }).format(start);
  const w = wallClock(start, timeZone);
  const hour = w.hour % 12 || 12;
  const clock = `${hour}:${String(w.minute).padStart(2, '0')}`;
  return language === 'es'
    ? { weekday: name({ weekday: 'long' }), date: `${w.day} de ${name({ month: 'long' })}`, time: `${clock} ${w.hour < 12 ? 'a.m.' : 'p.m.'}`, at: hour === 1 ? 'a la' : 'a las' }
    : { weekday: name({ weekday: 'long' }), date: `${name({ month: 'long' })} ${w.day}`, time: `${clock} ${w.hour < 12 ? 'AM' : 'PM'}`, at: 'at' };
}

/** How a time reads in the reply. Built by hand, not by Intl's full format, so the text is stable to match later. */
export function slotLabel(start: number, timeZone: string, language: Language) {
  const p = labelParts(start, timeZone, language);
  return language === 'es' ? `${p.weekday} ${p.date} ${p.at} ${p.time}` : `${p.weekday}, ${p.date} ${p.at} ${p.time}`;
}

export const toOffered = (span: Span, timeZone: string): OfferedSlot => ({
  start: span.start,
  end: span.end,
  labels: { en: slotLabel(span.start, timeZone, 'en'), es: slotLabel(span.start, timeZone, 'es') },
});

/**
 * Text cut down to what says a time: no accents, case, punctuation, ":00", "at"/"a las", or space before am/pm.
 * So "Wed, Dec 16 at 9 AM" style rewording and "a las 9:00 a.m." vs "9am" still compare equal. Padded with
 * spaces so a match can't start or end inside a number.
 */
function plain(text: string) {
  const cut = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\b([ap])\.\s?m\./g, '$1m')
    .replace(/:00\b/g, '')
    .replace(/[^a-z0-9:]+/g, ' ')
    .replace(/\b(at|a las|a la|el)\b/g, ' ')
    .replace(/(\d) (am|pm)\b/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
  return ` ${cut} `;
}

/** Every way a slot can be written that still pins it down: with or without the weekday, or weekday only when that's unambiguous. */
function wordings(slot: OfferedSlot, weekdayIsUnique: boolean): string[] {
  const out = [plain(slot.labels.en), plain(slot.labels.es)];
  for (const language of ['en', 'es'] as const) {
    const p = partsFromLabel(slot.labels[language], language);
    if (!p) continue;
    out.push(plain(`${p.date} ${p.time}`));
    if (weekdayIsUnique) out.push(plain(`${p.weekday} ${p.time}`));
  }
  return out;
}

// Stored slots carry only their labels, so the weekday/date/time split is read back out of them.
function partsFromLabel(label: string, language: Language) {
  const m = language === 'es'
    ? label.match(/^(\S+) (\d+ de \S+) a las? (.+)$/)
    : label.match(/^([^,]+), (.+) at (.+)$/);
  return m ? { weekday: m[1], date: m[2], time: m[3] } : null;
}

/** The offered slots the sent body still mentions, in either language. A slot the owner deleted while editing drops out. */
export function stillOffered(body: string, slots: OfferedSlot[]): OfferedSlot[] {
  const text = plain(body);
  const weekdays = slots.map((s) => plain(s.labels.en).split(' ')[1]);
  return slots.filter((slot, i) => {
    const unique = weekdays.filter((w) => w === weekdays[i]).length === 1;
    return wordings(slot, unique).some((w) => text.includes(w));
  });
}

/** Items drafted before offered times were kept: every slot the draft could have offered, to look for in the body. */
export function candidateSlots(draftedAt: number, timeZone: string, hours: WorkingHours = WORKING_HOURS, slotMinutes = SLOT_MINUTES): OfferedSlot[] {
  return workingSlots(draftedAt, timeZone, hours, slotMinutes).map((s) => toOffered(s, timeZone));
}

// ---- The API ----

export interface CalendarApi {
  busy(from: number, to: number, timeZone: string): Promise<Span[]>;
  hold(span: Span, timeZone: string, event: { title: string; note: string }): Promise<void>;
}

export function calendarApi(token: () => Promise<string>, http: typeof fetch = fetch): CalendarApi {
  async function post<T>(path: string, body: unknown): Promise<T> {
    const res = await http(`${CALENDAR}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Calendar ${path} failed (${res.status})`);
    return (await res.json()) as T;
  }

  return {
    async busy(from, to, timeZone) {
      const found = await post<{ calendars?: Record<string, { busy?: { start: string; end: string }[]; errors?: unknown[] }> }>('/freeBusy', {
        timeMin: new Date(from).toISOString(),
        timeMax: new Date(to).toISOString(),
        timeZone,
        items: [{ id: 'primary' }],
      });
      const primary = found.calendars?.primary;
      // A calendar Google couldn't read comes back with no busy times, which would look wide open.
      if (!primary || primary.errors?.length) throw new Error('Calendar free/busy unreadable');
      return (primary.busy ?? []).map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }));
    },
    async hold(span, timeZone, event) {
      await post('/calendars/primary/events', {
        summary: event.title,
        description: event.note,
        start: { dateTime: new Date(span.start).toISOString(), timeZone },
        end: { dateTime: new Date(span.end).toISOString(), timeZone },
        status: 'tentative',
        transparency: 'opaque',
      });
    },
  };
}

/** Real open times on the owner's calendar, with how each reads in English and Spanish. */
export async function offerTimes(api: CalendarApi, opts: SlotOptions): Promise<OfferedSlot[]> {
  const hours = opts.hours ?? WORKING_HOURS;
  const all = workingSlots(opts.now, opts.timeZone, hours, opts.slotMinutes ?? SLOT_MINUTES);
  if (!all.length) return [];
  const busy = await api.busy(all[0].start, all[all.length - 1].end, opts.timeZone);
  return openSlots({ ...opts, busy }).map((s) => toOffered(s, opts.timeZone));
}

/**
 * Runs once the owner-approved reply has gone out: holds each offered time the body still mentions, if it's still free.
 * A time someone else took during the outbox hold is reported, not double-booked. Never throws: the mail is
 * already out, so every failure is reported per time instead. No api = the calendar couldn't be reached.
 */
export async function holdOffered(api: CalendarApi | null, opts: { slots: OfferedSlot[]; body: string; now: number; timeZone: string; language: Language; who: string }): Promise<SlotHold[]> {
  const offered = stillOffered(opts.body, opts.slots).filter((s) => s.start > opts.now);
  const failed = (slot: OfferedSlot): SlotHold => ({ ...slot, outcome: 'failed' });
  if (!offered.length) return [];
  if (!api) return offered.map(failed);
  let busy: Span[];
  try {
    busy = await api.busy(Math.min(...offered.map((s) => s.start)), Math.max(...offered.map((s) => s.end)), opts.timeZone);
  } catch {
    return offered.map(failed);
  }
  const event = opts.language === 'es'
    ? { title: `Apartado para ${opts.who}`, note: 'Se le ofreció por correo. Aún no confirma: bórralo si no lo toma.' }
    : { title: `Held for ${opts.who}`, note: "Offered by email. Not confirmed yet: delete this if they don't take it." };
  const holds: SlotHold[] = [];
  for (const slot of offered) {
    if (busy.some((b) => overlaps(slot, b))) {
      holds.push({ ...slot, outcome: 'taken' });
      continue;
    }
    try {
      await api.hold({ start: slot.start, end: slot.end }, opts.timeZone, event);
      holds.push({ ...slot, outcome: 'held' });
    } catch {
      holds.push(failed(slot));
    }
  }
  return holds;
}
